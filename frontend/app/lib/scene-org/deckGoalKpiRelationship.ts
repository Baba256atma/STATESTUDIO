/**
 * Manager-approved link from one Deck's Decision Goal to one Object KPI.
 * KPI approval stays in canonicalObjectKpiSelection. Prompt 3 reads
 * listActiveDeckGoalKpiRelationships, which hides stale links.
 */
import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { workspaceMutationsBlocked } from "../workspace/workspaceDeletionGuard.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { listDecisionGoals } from "./canonicalDecisionDomain.ts";
import { getCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import {
  EMPTY_INDICATOR_ASSIGNMENT,
  parseIndicatorAssignment,
  type IndicatorManagementAssignment,
} from "./indicatorAssignmentContract.ts";

export const DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY = "nexora.deckGoalKpiRelationship.v1" as const;
const RELATIONSHIP_IDENTITY = "nexora.deck-goal-kpi-relationship" as const;
const RELATIONSHIP_SCHEMA_VERSION = 1 as const;

export type DeckGoalKpiRelationship = Readonly<{
  relationshipId: string;
  workspaceId: string;
  deckId: string;
  goalId: string;
  canonicalObjectId: string;
  kpiId: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
  assignment: IndicatorManagementAssignment;
}>;

export type DeckGoalKpiRelationshipFailure =
  | "coordination-required"
  | "coordination-unavailable"
  | "protected-workspace"
  | "invalid-workspace"
  | "inactive-goal"
  | "wrong-deck"
  | "out-of-scope"
  | "kpi-not-approved"
  | "invalid-attribute"
  | "deletion-in-progress"
  | "storage-failed"
  | "storage-unavailable"
  | "revision-conflict"
  | "corrupt"
  | "unsupported-version";

type Snapshot = Readonly<{
  identity: typeof RELATIONSHIP_IDENTITY;
  schemaVersion: typeof RELATIONSHIP_SCHEMA_VERSION;
  workspaces: Readonly<Record<string, readonly DeckGoalKpiRelationship[]>>;
}>;

type Listener = () => void;
const listeners = new Set<Listener>();
let revision = 0;
let storageOverride: Storage | null | undefined;
let hydrated = false;
let baseRaw: string | null = null;
let snapshot: Snapshot = emptySnapshot();
let authority: "ready" | "empty" | "corrupt" | "unsupported-version" = "empty";

function emptySnapshot(): Snapshot {
  return Object.freeze({
    identity: RELATIONSHIP_IDENTITY,
    schemaVersion: RELATIONSHIP_SCHEMA_VERSION,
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

export function subscribeDeckGoalKpiRelationships(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function deckGoalKpiRelationshipRevision(): number {
  hydrate();
  return revision;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function sameLink(left: DeckGoalKpiRelationship, right: { deckId: string; goalId: string; canonicalObjectId: string; kpiId: string }): boolean {
  return left.deckId === right.deckId && left.goalId === right.goalId && left.canonicalObjectId === right.canonicalObjectId && left.kpiId === right.kpiId;
}

function parseRelationship(value: unknown, workspaceId: string): DeckGoalKpiRelationship | null {
  if (!isRecord(value) || value.workspaceId !== workspaceId) return null;
  if (typeof value.relationshipId !== "string" || typeof value.deckId !== "string" || typeof value.goalId !== "string") return null;
  if (typeof value.canonicalObjectId !== "string" || typeof value.kpiId !== "string" || typeof value.reason !== "string") return null;
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") return null;
  if (value.reason.trim().length === 0 || value.reason.length > 500) return null;
  const assignment = parseIndicatorAssignment(value.assignment);
  if (!assignment) return null;
  return Object.freeze({
    relationshipId: value.relationshipId,
    workspaceId,
    deckId: value.deckId,
    goalId: value.goalId,
    canonicalObjectId: value.canonicalObjectId,
    kpiId: value.kpiId,
    reason: value.reason,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    assignment,
  });
}

function parseSnapshot(raw: string): { authority: typeof authority; snapshot: Snapshot } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { authority: "corrupt", snapshot: emptySnapshot() };
  }
  if (!isRecord(parsed) || parsed.identity !== RELATIONSHIP_IDENTITY) return { authority: "corrupt", snapshot: emptySnapshot() };
  if (parsed.schemaVersion !== RELATIONSHIP_SCHEMA_VERSION) return { authority: "unsupported-version", snapshot: emptySnapshot() };
  if (!isRecord(parsed.workspaces)) return { authority: "corrupt", snapshot: emptySnapshot() };
  const workspaces: Record<string, readonly DeckGoalKpiRelationship[]> = {};
  for (const [workspaceId, entries] of Object.entries(parsed.workspaces)) {
    if (!Array.isArray(entries)) return { authority: "corrupt", snapshot: emptySnapshot() };
    const relationships: DeckGoalKpiRelationship[] = [];
    for (const entry of entries) {
      const relationship = parseRelationship(entry, workspaceId);
      if (!relationship) return { authority: "corrupt", snapshot: emptySnapshot() };
      if (relationships.some((current) => sameLink(current, relationship))) return { authority: "corrupt", snapshot: emptySnapshot() };
      relationships.push(relationship);
    }
    workspaces[workspaceId] = Object.freeze(relationships);
  }
  return {
    authority: Object.keys(workspaces).length === 0 ? "empty" : "ready",
    snapshot: Object.freeze({
      identity: RELATIONSHIP_IDENTITY,
      schemaVersion: RELATIONSHIP_SCHEMA_VERSION,
      workspaces: Object.freeze(workspaces),
    }),
  };
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const current = storage();
  baseRaw = current?.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY) ?? null;
  if (baseRaw == null) {
    authority = "empty";
    snapshot = emptySnapshot();
    return;
  }
  const parsed = parseSnapshot(baseRaw);
  authority = parsed.authority;
  snapshot = parsed.snapshot;
}

function refresh(): void {
  const raw = storage()?.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY) ?? null;
  if (hydrated && raw === baseRaw) return;
  hydrated = false;
  hydrate();
}

function storedRelationships(workspaceId: string): readonly DeckGoalKpiRelationship[] {
  hydrate();
  if (authority === "corrupt" || authority === "unsupported-version") return Object.freeze([]);
  return snapshot.workspaces[workspaceId] ?? Object.freeze([]);
}

function activeReason(relationship: DeckGoalKpiRelationship): boolean {
  const goal = listDecisionGoals(relationship.workspaceId, relationship.deckId).find((entry) => entry.goalId === relationship.goalId);
  if (!goal || goal.lifecycleStatus !== "ACTIVE" || goal.deckId !== relationship.deckId) return false;
  const object = getCanonicalObject(relationship.workspaceId, relationship.canonicalObjectId);
  if (!object || object.lifecycleStatus !== "ACTIVE" || !object.deckIds.includes(relationship.deckId)) return false;
  const selection = getCanonicalObjectKpiSelection(relationship.workspaceId, relationship.canonicalObjectId);
  return selection?.kpiIds.includes(relationship.kpiId) === true;
}

export function listStoredDeckGoalKpiRelationships(workspaceId: string): readonly DeckGoalKpiRelationship[] {
  return storedRelationships(workspaceId);
}

export function installHostedDeckGoalKpiRelationships(input: {
  readonly workspaceId: string;
  readonly relationships: readonly unknown[];
}): { ok: true } | { ok: false; reason: DeckGoalKpiRelationshipFailure } {
  const workspaceId = input.workspaceId.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  refresh();
  if (authority === "corrupt" || authority === "unsupported-version") {
    return { ok: false, reason: authority === "corrupt" ? "corrupt" : "unsupported-version" };
  }
  const relationships: DeckGoalKpiRelationship[] = [];
  for (const entry of input.relationships) {
    const relationship = parseRelationship(entry, workspaceId);
    if (!relationship) return { ok: false, reason: "corrupt" };
    if (relationships.some((current) => sameLink(current, relationship))) return { ok: false, reason: "corrupt" };
    relationships.push(relationship);
  }
  const next = Object.freeze({
    identity: RELATIONSHIP_IDENTITY,
    schemaVersion: RELATIONSHIP_SCHEMA_VERSION,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze(relationships),
    }),
  });
  const current = storage();
  if (!current) return { ok: false, reason: "storage-unavailable" };
  const encoded = JSON.stringify(next);
  try {
    current.setItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY, encoded);
    if (current.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY) !== encoded) return { ok: false, reason: "storage-failed" };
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

/** Links Prompt 3 can treat as current. Stale scope or approval is omitted. */
export function listActiveDeckGoalKpiRelationships(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly canonicalObjectId?: string;
}): readonly DeckGoalKpiRelationship[] {
  return Object.freeze(storedRelationships(input.workspaceId).filter((relationship) =>
    relationship.deckId === input.deckId &&
    (input.canonicalObjectId == null || relationship.canonicalObjectId === input.canonicalObjectId) &&
    activeReason(relationship)));
}

export function approveDeckGoalKpiRelationship(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly reason: string;
  readonly assignment?: IndicatorManagementAssignment;
  readonly now?: string;
}): { ok: true; value: DeckGoalKpiRelationship } | { ok: false; reason: DeckGoalKpiRelationshipFailure } {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return { ok: false, reason: coordination };
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const goalId = input.goalId.trim();
  const canonicalObjectId = input.canonicalObjectId.trim();
  const kpiId = input.kpiId.trim();
  const reason = input.reason.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  if (isProtectedDemoWorkspaceId(workspaceId)) return { ok: false, reason: "protected-workspace" };
  const verdict = evaluateWorkspaceAuthority(workspaceId);
  if (!verdict.ok) return { ok: false, reason: verdict.reason as DeckGoalKpiRelationshipFailure };
  if (workspaceMutationsBlocked(workspaceId)) return { ok: false, reason: "deletion-in-progress" };
  if (deckId.length === 0 || goalId.length === 0 || reason.length === 0 || reason.length > 500) {
    return { ok: false, reason: "invalid-attribute" };
  }
  if (!getExecutiveOperationsKpiDefinitions().some((entry) => entry.id === kpiId)) {
    return { ok: false, reason: "invalid-attribute" };
  }
  const goal = listDecisionGoals(workspaceId, deckId).find((entry) => entry.goalId === goalId);
  if (!goal || goal.deckId !== deckId) return { ok: false, reason: "wrong-deck" };
  if (goal.lifecycleStatus !== "ACTIVE") return { ok: false, reason: "inactive-goal" };
  const object = getCanonicalObject(workspaceId, canonicalObjectId);
  if (!object || object.lifecycleStatus !== "ACTIVE" || !object.deckIds.includes(deckId)) {
    return { ok: false, reason: "out-of-scope" };
  }
  const selection = getCanonicalObjectKpiSelection(workspaceId, canonicalObjectId);
  if (!selection?.kpiIds.includes(kpiId)) return { ok: false, reason: "kpi-not-approved" };
  refresh();
  if (authority === "corrupt" || authority === "unsupported-version") {
    return { ok: false, reason: authority === "corrupt" ? "corrupt" : "unsupported-version" };
  }
  const current = storage();
  if (!current) return { ok: false, reason: "storage-unavailable" };
  const raw = current.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY);
  if (raw !== baseRaw) {
    hydrated = false;
    hydrate();
    return { ok: false, reason: "revision-conflict" };
  }
  const existing = storedRelationships(workspaceId).find((entry) => sameLink(entry, { deckId, goalId, canonicalObjectId, kpiId }));
  if (existing) return { ok: true, value: existing };
  const assignment = parseIndicatorAssignment(input.assignment ?? EMPTY_INDICATOR_ASSIGNMENT);
  if (!assignment) return { ok: false, reason: "invalid-attribute" };
  const stamp = input.now ?? new Date().toISOString();
  const relationship: DeckGoalKpiRelationship = Object.freeze({
    relationshipId: `dgkr:${encodeURIComponent(workspaceId)}:${storedRelationships(workspaceId).length + 1}`,
    workspaceId,
    deckId,
    goalId,
    canonicalObjectId,
    kpiId,
    reason,
    createdAt: stamp,
    updatedAt: stamp,
    assignment,
  });
  const next = Object.freeze({
    identity: RELATIONSHIP_IDENTITY,
    schemaVersion: RELATIONSHIP_SCHEMA_VERSION,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze([...(snapshot.workspaces[workspaceId] ?? []), relationship]),
    }),
  });
  const encoded = JSON.stringify(next);
  try {
    current.setItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY, encoded);
    if (current.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY) !== encoded) return { ok: false, reason: "storage-failed" };
  } catch {
    return { ok: false, reason: "storage-failed" };
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  notify();
  return { ok: true, value: relationship };
}

export function updateDeckGoalKpiAssignment(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly assignment: IndicatorManagementAssignment;
  readonly now?: string;
}): { ok: true; value: DeckGoalKpiRelationship } | { ok: false; reason: DeckGoalKpiRelationshipFailure } {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return { ok: false, reason: coordination };
  const workspaceId = input.workspaceId.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  if (isProtectedDemoWorkspaceId(workspaceId)) return { ok: false, reason: "protected-workspace" };
  const verdict = evaluateWorkspaceAuthority(workspaceId);
  if (!verdict.ok) return { ok: false, reason: verdict.reason as DeckGoalKpiRelationshipFailure };
  if (workspaceMutationsBlocked(workspaceId)) return { ok: false, reason: "deletion-in-progress" };
  const assignment = parseIndicatorAssignment(input.assignment);
  if (!assignment) return { ok: false, reason: "invalid-attribute" };
  refresh();
  if (authority === "corrupt" || authority === "unsupported-version") {
    return { ok: false, reason: authority === "corrupt" ? "corrupt" : "unsupported-version" };
  }
  const current = storage();
  if (!current) return { ok: false, reason: "storage-unavailable" };
  const raw = current.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY);
  if (raw !== baseRaw) {
    hydrated = false;
    hydrate();
    return { ok: false, reason: "revision-conflict" };
  }
  const existing = storedRelationships(workspaceId).find((entry) => sameLink(entry, input));
  if (!existing || !activeReason(existing)) return { ok: false, reason: "kpi-not-approved" };
  const stamp = input.now ?? new Date().toISOString();
  const updated: DeckGoalKpiRelationship = Object.freeze({ ...existing, assignment, updatedAt: stamp });
  const next = Object.freeze({
    identity: RELATIONSHIP_IDENTITY,
    schemaVersion: RELATIONSHIP_SCHEMA_VERSION,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze(storedRelationships(workspaceId).map((entry) => entry.relationshipId === existing.relationshipId ? updated : entry)),
    }),
  });
  const encoded = JSON.stringify(next);
  try {
    current.setItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY, encoded);
    if (current.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY) !== encoded) return { ok: false, reason: "storage-failed" };
  } catch {
    return { ok: false, reason: "storage-failed" };
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  notify();
  return { ok: true, value: updated };
}

export function resetDeckGoalKpiRelationshipsForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  hydrated = false;
  baseRaw = null;
  snapshot = emptySnapshot();
  authority = "empty";
  revision = 0;
}
