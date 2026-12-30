/**
 * Approved KPI selection for one canonical Object.
 * The executive catalog owns KPI definitions. This store owns only the
 * manager-approved set. Absence means never reviewed. An empty set means
 * the manager saved zero KPIs. Nothing here calls suggestKpiObjectBindings.
 */
import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { workspaceMutationsBlocked } from "../workspace/workspaceDeletionGuard.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import {
  EMPTY_INDICATOR_ASSIGNMENT,
  parseIndicatorAssignment,
  parseIndicatorAssignmentMap,
  type IndicatorManagementAssignment,
} from "./indicatorAssignmentContract.ts";

export const CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY = "nexora.canonicalObjectKpiSelection.v1" as const;
const SELECTION_IDENTITY = "nexora.canonical-object-kpi-selection" as const;
const SELECTION_SCHEMA_VERSION = 1 as const;

export type CanonicalObjectKpiSelection = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  kpiIds: readonly string[];
}>;

export type CanonicalObjectKpiSelectionFailure =
  | "coordination-required"
  | "coordination-unavailable"
  | "protected-workspace"
  | "invalid-workspace"
  | "missing"
  | "invalid-attribute"
  | "deletion-in-progress"
  | "storage-failed"
  | "storage-unavailable"
  | "revision-conflict"
  | "corrupt"
  | "unsupported-version";

type KpiContinuity = Readonly<{ generation: number; withdrawals: number }>;
type StoredSelection = Readonly<{
  kpiIds: readonly string[];
  continuity: Readonly<Record<string, KpiContinuity>>;
  assignments: Readonly<Record<string, IndicatorManagementAssignment>>;
}>;
type Snapshot = Readonly<{
  identity: typeof SELECTION_IDENTITY;
  schemaVersion: typeof SELECTION_SCHEMA_VERSION;
  workspaces: Readonly<Record<string, Readonly<Record<string, StoredSelection>>>>;
}>;

type Listener = () => void;
export type KpiApprovalContinuity = Readonly<{ generation: number; withdrawals: number; approved: boolean }>;
export type KpiSelectionCommit = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  withdrawn: readonly Readonly<{ kpiId: string; generation: number; withdrawals: number }>[];
}>;
type CommitListener = (commit: KpiSelectionCommit) => void;
const listeners = new Set<Listener>();
const commitListeners = new Set<CommitListener>();
let revision = 0;
let storageOverride: Storage | null | undefined;
let hydrated = false;
let baseRaw: string | null = null;
let snapshot: Snapshot = emptySnapshot();
let authority: "ready" | "empty" | "corrupt" | "unsupported-version" = "empty";

function emptySnapshot(): Snapshot {
  return Object.freeze({
    identity: SELECTION_IDENTITY,
    schemaVersion: SELECTION_SCHEMA_VERSION,
    workspaces: Object.freeze({}),
  });
}

function storage(): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  if (typeof window === "undefined") return null;
  return readNexoraBusinessStorage();
}

function notify(): void {
  revision += 1;
  listeners.forEach((listener) => listener());
}

export function subscribeCanonicalObjectKpiSelections(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Problem integrity observes successful selection writes. This store does not import Problem records. */
export function subscribeCanonicalObjectKpiSelectionCommits(listener: CommitListener): () => void {
  commitListeners.add(listener);
  return () => commitListeners.delete(listener);
}

export function canonicalObjectKpiSelectionAuthority(): "ready" | "empty" | "corrupt" | "unsupported-version" {
  hydrate();
  return authority;
}

export function canonicalObjectKpiSelectionRevision(): number {
  hydrate();
  return revision;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function catalogIds(): readonly string[] {
  return getExecutiveOperationsKpiDefinitions().map((entry) => entry.id);
}

function normalizeKpiIds(kpiIds: readonly string[]): string[] | null {
  const allowed = new Set(catalogIds());
  const seen = new Set<string>();
  for (const kpiId of kpiIds) {
    if (!allowed.has(kpiId)) return null;
    seen.add(kpiId);
  }
  return catalogIds().filter((kpiId) => seen.has(kpiId));
}

function parseSnapshot(raw: string): { authority: typeof authority; snapshot: Snapshot } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { authority: "corrupt", snapshot: emptySnapshot() };
  }
  if (!isRecord(parsed) || parsed.identity !== SELECTION_IDENTITY) return { authority: "corrupt", snapshot: emptySnapshot() };
  if (parsed.schemaVersion !== SELECTION_SCHEMA_VERSION) return { authority: "unsupported-version", snapshot: emptySnapshot() };
  if (!isRecord(parsed.workspaces)) return { authority: "corrupt", snapshot: emptySnapshot() };
  const workspaces: Record<string, Record<string, StoredSelection>> = {};
  for (const [workspaceId, objects] of Object.entries(parsed.workspaces)) {
    if (!isRecord(objects)) return { authority: "corrupt", snapshot: emptySnapshot() };
    const nextObjects: Record<string, StoredSelection> = {};
    for (const [canonicalObjectId, entry] of Object.entries(objects)) {
      if (!isRecord(entry) || !Array.isArray(entry.kpiIds)) return { authority: "corrupt", snapshot: emptySnapshot() };
      const kpiIds = normalizeKpiIds(entry.kpiIds.filter((kpiId): kpiId is string => typeof kpiId === "string"));
      if (!kpiIds) return { authority: "corrupt", snapshot: emptySnapshot() };
      const continuity = parseContinuity(entry.continuity);
      if (continuity == null) return { authority: "corrupt", snapshot: emptySnapshot() };
      const assignments = parseIndicatorAssignmentMap(entry.assignments, new Set(kpiIds));
      if (assignments == null) return { authority: "corrupt", snapshot: emptySnapshot() };
      nextObjects[canonicalObjectId] = Object.freeze({ kpiIds: Object.freeze(kpiIds), continuity, assignments });
    }
    workspaces[workspaceId] = Object.freeze(nextObjects);
  }
  return {
    authority: Object.keys(workspaces).length === 0 ? "empty" : "ready",
    snapshot: Object.freeze({
      identity: SELECTION_IDENTITY,
      schemaVersion: SELECTION_SCHEMA_VERSION,
      workspaces: Object.freeze(workspaces),
    }),
  };
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const current = storage();
  baseRaw = current?.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) ?? null;
  if (baseRaw == null) {
    authority = "empty";
    snapshot = emptySnapshot();
    return;
  }
  const parsed = parseSnapshot(baseRaw);
  authority = parsed.authority;
  snapshot = parsed.snapshot;
}

function parseContinuity(value: unknown): Readonly<Record<string, KpiContinuity>> | null {
  if (value == null) return Object.freeze({});
  if (!isRecord(value)) return null;
  const continuity: Record<string, KpiContinuity> = {};
  for (const [kpiId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.generation !== "number" || typeof entry.withdrawals !== "number") return null;
    if (!Number.isInteger(entry.generation) || !Number.isInteger(entry.withdrawals) || entry.generation < 1 || entry.withdrawals < 0) return null;
    continuity[kpiId] = Object.freeze({ generation: entry.generation, withdrawals: entry.withdrawals });
  }
  return Object.freeze(continuity);
}

function advanceContinuity(previousIds: readonly string[], previous: Readonly<Record<string, KpiContinuity>>, nextIds: readonly string[]) {
  const continuity: Record<string, KpiContinuity> = { ...previous };
  const withdrawn: { kpiId: string; generation: number; withdrawals: number }[] = [];
  const previousSet = new Set(previousIds);
  const nextSet = new Set(nextIds);
  for (const kpiId of previousIds) {
    if (nextSet.has(kpiId)) continue;
    const current = continuity[kpiId] ?? { generation: 1, withdrawals: 0 };
    const updated = Object.freeze({ generation: current.generation, withdrawals: current.withdrawals + 1 });
    continuity[kpiId] = updated;
    withdrawn.push({ kpiId, generation: updated.generation, withdrawals: updated.withdrawals });
  }
  for (const kpiId of nextIds) {
    if (previousSet.has(kpiId)) {
      if (!continuity[kpiId]) continuity[kpiId] = Object.freeze({ generation: 1, withdrawals: 0 });
      continue;
    }
    const current = continuity[kpiId];
    continuity[kpiId] = Object.freeze(current
      ? { generation: current.generation + 1, withdrawals: current.withdrawals }
      : { generation: 1, withdrawals: 0 });
  }
  return { continuity: Object.freeze(continuity), withdrawn: Object.freeze(withdrawn) };
}

function refresh(): void {
  const raw = storage()?.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) ?? null;
  if (hydrated && raw === baseRaw) return;
  hydrated = false;
  hydrate();
}

export function getKpiApprovalContinuity(workspaceId: string, canonicalObjectId: string, kpiId: string):
  | Readonly<{ status: "unverified" }>
  | Readonly<{ status: "untracked" }>
  | Readonly<{ status: "tracked"; continuity: KpiApprovalContinuity }> {
  hydrate();
  if (authority === "corrupt" || authority === "unsupported-version") return Object.freeze({ status: "unverified" });
  const entry = snapshot.workspaces[workspaceId]?.[canonicalObjectId];
  if (!entry) return Object.freeze({ status: "untracked" });
  const tracked = entry.continuity[kpiId];
  if (!tracked) return Object.freeze({ status: "untracked" });
  return Object.freeze({
    status: "tracked",
    continuity: Object.freeze({ ...tracked, approved: entry.kpiIds.includes(kpiId) }),
  });
}

export type CanonicalObjectKpiSelectionRecord = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  kpiIds: readonly string[];
  continuity: Readonly<Record<string, KpiContinuity>>;
  assignments?: Readonly<Record<string, IndicatorManagementAssignment>>;
}>;

export function getCanonicalObjectIndicatorAssignment(
  workspaceId: string,
  canonicalObjectId: string,
  kpiId: string,
): IndicatorManagementAssignment | null {
  hydrate();
  if (authority === "corrupt" || authority === "unsupported-version") return null;
  const entry = snapshot.workspaces[workspaceId]?.[canonicalObjectId];
  if (!entry || !entry.kpiIds.includes(kpiId)) return null;
  return entry.assignments[kpiId] ?? EMPTY_INDICATOR_ASSIGNMENT;
}

export function listCanonicalObjectKpiSelectionRecords(workspaceId: string): readonly CanonicalObjectKpiSelectionRecord[] {
  hydrate();
  if (authority === "corrupt" || authority === "unsupported-version") return Object.freeze([]);
  const objects = snapshot.workspaces[workspaceId] ?? {};
  return Object.freeze(Object.entries(objects).map(([canonicalObjectId, entry]) => Object.freeze({
    workspaceId,
    canonicalObjectId,
    kpiIds: entry.kpiIds,
    continuity: entry.continuity,
    assignments: entry.assignments,
  })));
}

export function installHostedCanonicalObjectKpiSelections(input: {
  readonly workspaceId: string;
  readonly selections: readonly CanonicalObjectKpiSelectionRecord[];
}): { ok: true } | { ok: false; reason: CanonicalObjectKpiSelectionFailure } {
  const workspaceId = input.workspaceId.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  refresh();
  if (authority === "corrupt" || authority === "unsupported-version") {
    return { ok: false, reason: authority === "corrupt" ? "corrupt" : "unsupported-version" };
  }
  const objects: Record<string, StoredSelection> = {};
  for (const selection of input.selections) {
    if (selection.workspaceId !== workspaceId) return { ok: false, reason: "invalid-workspace" };
    const kpiIds = normalizeKpiIds(selection.kpiIds);
    if (!kpiIds) return { ok: false, reason: "invalid-attribute" };
    const continuity = parseContinuity(selection.continuity);
    if (continuity == null) return { ok: false, reason: "corrupt" };
    const assignments = parseIndicatorAssignmentMap(selection.assignments, new Set(kpiIds));
    if (assignments == null) return { ok: false, reason: "invalid-attribute" };
    objects[selection.canonicalObjectId] = Object.freeze({ kpiIds: Object.freeze(kpiIds), continuity, assignments });
  }
  const next = Object.freeze({
    identity: SELECTION_IDENTITY,
    schemaVersion: SELECTION_SCHEMA_VERSION,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze(objects),
    }),
  });
  const current = storage();
  if (!current) return { ok: false, reason: "storage-unavailable" };
  const encoded = JSON.stringify(next);
  try {
    current.setItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY, encoded);
    if (current.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) !== encoded) return { ok: false, reason: "storage-failed" };
  } catch {
    return { ok: false, reason: "storage-failed" };
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  hydrated = true;
  notify();
  return { ok: true };
}

export function getCanonicalObjectKpiSelection(workspaceId: string, canonicalObjectId: string): CanonicalObjectKpiSelection | null {
  hydrate();
  if (authority === "corrupt" || authority === "unsupported-version") return null;
  const entry = snapshot.workspaces[workspaceId]?.[canonicalObjectId];
  if (!entry) return null;
  return Object.freeze({
    workspaceId,
    canonicalObjectId,
    kpiIds: entry.kpiIds,
  });
}

function retainedAssignments(
  kpiIds: readonly string[],
  previous: Readonly<Record<string, IndicatorManagementAssignment>> | undefined,
  incoming: Readonly<Record<string, IndicatorManagementAssignment>> | undefined,
): Readonly<Record<string, IndicatorManagementAssignment>> | null {
  const next: Record<string, IndicatorManagementAssignment> = {};
  for (const kpiId of kpiIds) {
    if (incoming && Object.prototype.hasOwnProperty.call(incoming, kpiId)) {
      const parsed = parseIndicatorAssignment(incoming[kpiId]);
      if (!parsed) return null;
      next[kpiId] = parsed;
      continue;
    }
    next[kpiId] = previous?.[kpiId] ?? EMPTY_INDICATOR_ASSIGNMENT;
  }
  return Object.freeze(next);
}

export function saveCanonicalObjectKpiSelection(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly kpiIds: readonly string[];
  readonly assignments?: Readonly<Record<string, IndicatorManagementAssignment>>;
}): { ok: true; value: CanonicalObjectKpiSelection } | { ok: false; reason: CanonicalObjectKpiSelectionFailure } {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return { ok: false, reason: coordination };
  const workspaceId = input.workspaceId.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  if (isProtectedDemoWorkspaceId(workspaceId)) return { ok: false, reason: "protected-workspace" };
  const verdict = evaluateWorkspaceAuthority(workspaceId);
  if (!verdict.ok) return { ok: false, reason: verdict.reason as CanonicalObjectKpiSelectionFailure };
  if (workspaceMutationsBlocked(workspaceId)) return { ok: false, reason: "deletion-in-progress" };
  const object = getCanonicalObject(workspaceId, input.canonicalObjectId);
  if (!object || object.lifecycleStatus === "DELETED") return { ok: false, reason: "missing" };
  const kpiIds = normalizeKpiIds(input.kpiIds);
  if (!kpiIds) return { ok: false, reason: "invalid-attribute" };
  refresh();
  if (authority === "corrupt" || authority === "unsupported-version") {
    return { ok: false, reason: authority === "corrupt" ? "corrupt" : "unsupported-version" };
  }
  const current = storage();
  if (!current) return { ok: false, reason: "storage-unavailable" };
  const raw = current.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY);
  if (raw !== baseRaw) {
    hydrated = false;
    hydrate();
    return { ok: false, reason: "revision-conflict" };
  }
  const previous = snapshot.workspaces[workspaceId]?.[input.canonicalObjectId];
  const advanced = advanceContinuity(previous?.kpiIds ?? [], previous?.continuity ?? {}, kpiIds);
  const assignments = retainedAssignments(kpiIds, previous?.assignments, input.assignments);
  if (!assignments) return { ok: false, reason: "invalid-attribute" };
  const objects = { ...(snapshot.workspaces[workspaceId] ?? {}) };
  objects[input.canonicalObjectId] = Object.freeze({ kpiIds: Object.freeze(kpiIds), continuity: advanced.continuity, assignments });
  const next = Object.freeze({
    identity: SELECTION_IDENTITY,
    schemaVersion: SELECTION_SCHEMA_VERSION,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze(objects),
    }),
  });
  const encoded = JSON.stringify(next);
  try {
    current.setItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY, encoded);
    if (current.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) !== encoded) return { ok: false, reason: "storage-failed" };
  } catch {
    return { ok: false, reason: "storage-failed" };
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  notify();
  if (advanced.withdrawn.length > 0) {
    const commit = Object.freeze({ workspaceId, canonicalObjectId: input.canonicalObjectId, withdrawn: advanced.withdrawn });
    for (const listener of commitListeners) listener(commit);
  }
  return {
    ok: true,
    value: Object.freeze({ workspaceId, canonicalObjectId: input.canonicalObjectId, kpiIds: Object.freeze(kpiIds) }),
  };
}

export function saveCanonicalObjectIndicatorAssignment(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly assignment: IndicatorManagementAssignment;
}): { ok: true; value: IndicatorManagementAssignment } | { ok: false; reason: CanonicalObjectKpiSelectionFailure } {
  const current = getCanonicalObjectKpiSelection(input.workspaceId, input.canonicalObjectId);
  if (!current?.kpiIds.includes(input.kpiId)) return { ok: false, reason: "missing" };
  const parsed = parseIndicatorAssignment(input.assignment);
  if (!parsed) return { ok: false, reason: "invalid-attribute" };
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: input.workspaceId,
    canonicalObjectId: input.canonicalObjectId,
    kpiIds: current.kpiIds,
    assignments: { [input.kpiId]: parsed },
  });
  if (!saved.ok) return saved;
  return { ok: true, value: parsed };
}

export function resetCanonicalObjectKpiSelectionsForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  hydrated = false;
  baseRaw = null;
  snapshot = emptySnapshot();
  authority = "empty";
  revision = 0;
}
