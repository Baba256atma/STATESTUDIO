/**
 * NEM-MGT-04/05 — canonical Management Actions.
 * Actions belong to an Execution Plan. This is not a separate project-management platform.
 */

import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import { listDecisionRelationships, listExecutionPlans } from "./canonicalDecisionDomain.ts";

export const MANAGEMENT_ACTION_STORAGE_KEY = "nexora.management-action.v1" as const;
export const MANAGEMENT_ACTION_SCHEMA_VERSION = 1 as const;

export const MANAGEMENT_ACTION_STATUSES = Object.freeze([
  "PROPOSED",
  "ASSIGNED",
  "IN_PROGRESS",
  "BLOCKED",
  "COMPLETED",
  "CANCELLED",
] as const);

export type ManagementActionStatus = (typeof MANAGEMENT_ACTION_STATUSES)[number];

export const MANAGEMENT_ACTION_TRANSITIONS: Readonly<Record<ManagementActionStatus, readonly ManagementActionStatus[]>> = Object.freeze({
  PROPOSED: Object.freeze(["ASSIGNED", "CANCELLED"] as const),
  ASSIGNED: Object.freeze(["IN_PROGRESS", "CANCELLED"] as const),
  IN_PROGRESS: Object.freeze(["BLOCKED", "COMPLETED", "CANCELLED"] as const),
  BLOCKED: Object.freeze(["IN_PROGRESS", "CANCELLED"] as const),
  COMPLETED: Object.freeze([] as const),
  CANCELLED: Object.freeze([] as const),
});

export type ManagementAction = Readonly<{
  actionId: string;
  workspaceId: string;
  deckId: string;
  planId: string;
  decisionId: string | null;
  title: string;
  description: string;
  canonicalObjectId: string | null;
  assignedPerson: string | null;
  plannedStartDate: string | null;
  dueDate: string | null;
  priority: "LOW" | "MEDIUM" | "HIGH";
  lifecycleStatus: ManagementActionStatus;
  required: boolean;
  blockingReason: string | null;
  completedAt: string | null;
  evidenceRefs: readonly string[];
  dependsOnActionIds: readonly string[];
  createdAt: string;
  updatedAt: string;
}>;

export type ManagementActionFailure =
  | "storage-unavailable"
  | "storage-failed"
  | "corrupt"
  | "invalid-workspace"
  | "protected-workspace"
  | "invalid-name"
  | "invalid-deck"
  | "missing"
  | "wrong-deck"
  | "invalid-status"
  | "unauthorized"
  | "cycle"
  | "self-dependency";

export type ManagementActionResult<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; reason: ManagementActionFailure }>;

type Bucket = Readonly<{
  nextAction: number;
  actions: readonly ManagementAction[];
}>;

type Snapshot = Readonly<{
  schemaVersion: typeof MANAGEMENT_ACTION_SCHEMA_VERSION;
  workspaces: Readonly<Record<string, Bucket>>;
}>;

const listeners = new Set<() => void>();
let storageOverride: Storage | null | undefined;
let snapshot: Snapshot = emptySnapshot();
let hydrated = false;
let revision = 0;

function emptySnapshot(): Snapshot {
  return Object.freeze({ schemaVersion: MANAGEMENT_ACTION_SCHEMA_VERSION, workspaces: Object.freeze({}) });
}

function emptyBucket(): Bucket {
  return Object.freeze({ nextAction: 1, actions: Object.freeze([]) });
}

function storage(): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  if (typeof window === "undefined") return null;
  try {
    return readNexoraBusinessStorage();
  } catch {
    return null;
  }
}

function nowIso(value?: string): string {
  return value ?? new Date().toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function parseAction(value: unknown, workspaceId: string): ManagementAction | null {
  if (!isRecord(value) || value.workspaceId !== workspaceId) return null;
  if (typeof value.actionId !== "string" || typeof value.deckId !== "string" || typeof value.planId !== "string") return null;
  if (typeof value.title !== "string" || typeof value.description !== "string") return null;
  if (!MANAGEMENT_ACTION_STATUSES.includes(value.lifecycleStatus as ManagementActionStatus)) return null;
  if (value.priority !== "LOW" && value.priority !== "MEDIUM" && value.priority !== "HIGH") return null;
  if (typeof value.required !== "boolean") return null;
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") return null;
  return Object.freeze({
    actionId: value.actionId,
    workspaceId,
    deckId: value.deckId,
    planId: value.planId,
    decisionId: typeof value.decisionId === "string" ? value.decisionId : null,
    title: value.title,
    description: value.description,
    canonicalObjectId: typeof value.canonicalObjectId === "string" ? value.canonicalObjectId : null,
    assignedPerson: typeof value.assignedPerson === "string" ? value.assignedPerson : null,
    plannedStartDate: typeof value.plannedStartDate === "string" ? value.plannedStartDate : null,
    dueDate: typeof value.dueDate === "string" ? value.dueDate : null,
    priority: value.priority,
    lifecycleStatus: value.lifecycleStatus as ManagementActionStatus,
    required: value.required,
    blockingReason: typeof value.blockingReason === "string" ? value.blockingReason : null,
    completedAt: typeof value.completedAt === "string" ? value.completedAt : null,
    evidenceRefs: Object.freeze(Array.isArray(value.evidenceRefs) ? value.evidenceRefs.filter((entry): entry is string => typeof entry === "string") : []),
    dependsOnActionIds: Object.freeze(Array.isArray(value.dependsOnActionIds) ? value.dependsOnActionIds.filter((entry): entry is string => typeof entry === "string") : []),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  });
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const current = storage();
  if (!current) return;
  const raw = current.getItem(MANAGEMENT_ACTION_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.schemaVersion !== MANAGEMENT_ACTION_SCHEMA_VERSION || !isRecord(parsed.workspaces)) return;
    const workspaces: Record<string, Bucket> = {};
    for (const [workspaceId, value] of Object.entries(parsed.workspaces)) {
      if (!isRecord(value) || typeof value.nextAction !== "number" || !Array.isArray(value.actions)) continue;
      const actions = value.actions.map((entry) => parseAction(entry, workspaceId)).filter((entry): entry is ManagementAction => entry != null);
      workspaces[workspaceId] = Object.freeze({ nextAction: value.nextAction, actions: Object.freeze(actions) });
    }
    snapshot = Object.freeze({ schemaVersion: MANAGEMENT_ACTION_SCHEMA_VERSION, workspaces: Object.freeze(workspaces) });
  } catch {
    snapshot = emptySnapshot();
  }
}

function persist(next: Snapshot): ManagementActionFailure | null {
  snapshot = next;
  revision += 1;
  const current = storage();
  if (!current) {
    for (const listener of listeners) listener();
    return null;
  }
  try {
    current.setItem(MANAGEMENT_ACTION_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return "storage-failed";
  }
  for (const listener of listeners) listener();
  return null;
}

function bucket(workspaceId: string): Bucket {
  hydrate();
  return snapshot.workspaces[workspaceId] ?? emptyBucket();
}

function writeBucket(workspaceId: string, next: Bucket): ManagementActionFailure | null {
  return persist(Object.freeze({
    schemaVersion: MANAGEMENT_ACTION_SCHEMA_VERSION,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: next }),
  }));
}

function blocked(workspaceId: string): ManagementActionFailure | null {
  if (isProtectedDemoWorkspaceId(workspaceId)) return "protected-workspace";
  const authority = evaluateWorkspaceAuthority(workspaceId);
  if (!authority.ok) return "unauthorized";
  if (requireWorkspaceMutationCoordination()) return "unauthorized";
  return null;
}

function wouldCycle(actions: readonly ManagementAction[], actionId: string, dependsOn: readonly string[]): boolean {
  const graph = new Map(actions.map((entry) => [entry.actionId, entry.dependsOnActionIds]));
  graph.set(actionId, dependsOn);
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const walk = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const next of graph.get(id) ?? []) {
      if (walk(next)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  return walk(actionId);
}

export function subscribeManagementActions(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function managementActionRevision(): number {
  hydrate();
  return revision;
}

export function listManagementActions(workspaceId: string, deckId: string): readonly ManagementAction[] {
  return bucket(workspaceId).actions.filter((entry) => entry.deckId === deckId);
}

export function getManagementAction(workspaceId: string, actionId: string): ManagementAction | null {
  return bucket(workspaceId).actions.find((entry) => entry.actionId === actionId) ?? null;
}

export function exportManagementActionWorkspace(workspaceId: string): Bucket {
  return bucket(workspaceId);
}

export function installHostedManagementActionWorkspace(input: {
  readonly workspaceId: string;
  readonly bucket: unknown;
}): ManagementActionResult<Bucket> {
  if (!isRecord(input.bucket) || typeof input.bucket.nextAction !== "number" || !Array.isArray(input.bucket.actions)) {
    return { ok: false, reason: "corrupt" };
  }
  const actions = input.bucket.actions.map((entry) => parseAction(entry, input.workspaceId));
  if (actions.includes(null)) return { ok: false, reason: "corrupt" };
  const next = Object.freeze({ nextAction: input.bucket.nextAction, actions: Object.freeze(actions as ManagementAction[]) });
  const write = writeBucket(input.workspaceId, next);
  return write ? { ok: false, reason: write } : { ok: true, value: next };
}

export function createManagementAction(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly planId: string;
  readonly title: string;
  readonly description?: string;
  readonly canonicalObjectId?: string | null;
  readonly assignedPerson?: string | null;
  readonly plannedStartDate?: string | null;
  readonly dueDate?: string | null;
  readonly priority?: "LOW" | "MEDIUM" | "HIGH";
  readonly required?: boolean;
  readonly dependsOnActionIds?: readonly string[];
  readonly now?: string;
}): ManagementActionResult<ManagementAction> {
  const workspaceId = input.workspaceId.trim();
  const rejected = blocked(workspaceId);
  if (rejected) return { ok: false, reason: rejected };
  const deckId = input.deckId.trim();
  if (!deckId) return { ok: false, reason: "invalid-deck" };
  if (!input.title.trim()) return { ok: false, reason: "invalid-name" };
  const plan = listExecutionPlans(workspaceId, deckId).find((entry) => entry.planId === input.planId);
  if (!plan || plan.lifecycleStatus === "DELETED" || plan.lifecycleStatus === "ARCHIVED" || plan.lifecycleStatus === "CANCELLED") {
    return { ok: false, reason: "missing" };
  }
  if (input.canonicalObjectId) {
    const object = getCanonicalObject(workspaceId, input.canonicalObjectId);
    if (!object || object.lifecycleStatus !== "ACTIVE" || !object.deckIds.includes(deckId)) return { ok: false, reason: "unauthorized" };
  }
  const current = bucket(workspaceId);
  const dependsOn = Object.freeze([...(input.dependsOnActionIds ?? [])]);
  if (dependsOn.some((id) => !current.actions.some((entry) => entry.actionId === id && entry.deckId === deckId))) {
    return { ok: false, reason: "missing" };
  }
  const stamp = nowIso(input.now);
  const decisionId = listDecisionRelationships(workspaceId).find((entry) =>
    entry.status === "ACTIVE" && entry.relationshipType === "AUTHORIZES" && entry.targetId === plan.planId)?.sourceId ?? null;
  const action: ManagementAction = Object.freeze({
    actionId: `act:${encodeURIComponent(workspaceId)}:${current.nextAction}`,
    workspaceId,
    deckId,
    planId: plan.planId,
    decisionId,
    title: input.title.trim().slice(0, 120),
    description: (input.description ?? "").trim().slice(0, 500),
    canonicalObjectId: input.canonicalObjectId ?? null,
    assignedPerson: input.assignedPerson?.trim() || null,
    plannedStartDate: input.plannedStartDate ?? null,
    dueDate: input.dueDate ?? null,
    priority: input.priority ?? "MEDIUM",
    lifecycleStatus: input.assignedPerson || input.canonicalObjectId ? "ASSIGNED" : "PROPOSED",
    required: input.required !== false,
    blockingReason: null,
    completedAt: null,
    evidenceRefs: Object.freeze([]),
    dependsOnActionIds: dependsOn,
    createdAt: stamp,
    updatedAt: stamp,
  });
  if (dependsOn.includes(action.actionId)) return { ok: false, reason: "self-dependency" };
  if (wouldCycle([...current.actions, action], action.actionId, dependsOn)) return { ok: false, reason: "cycle" };
  const write = writeBucket(workspaceId, Object.freeze({
    nextAction: current.nextAction + 1,
    actions: Object.freeze([...current.actions, action]),
  }));
  return write ? { ok: false, reason: write } : { ok: true, value: action };
}

export function transitionManagementAction(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly actionId: string;
  readonly lifecycleStatus: ManagementActionStatus;
  readonly blockingReason?: string | null;
  readonly now?: string;
}): ManagementActionResult<ManagementAction> {
  const rejected = blocked(input.workspaceId.trim());
  if (rejected) return { ok: false, reason: rejected };
  const current = bucket(input.workspaceId);
  const action = current.actions.find((entry) => entry.actionId === input.actionId);
  if (!action) return { ok: false, reason: "missing" };
  if (action.deckId !== input.deckId.trim()) return { ok: false, reason: "wrong-deck" };
  if (!MANAGEMENT_ACTION_TRANSITIONS[action.lifecycleStatus].includes(input.lifecycleStatus)) {
    return { ok: false, reason: "invalid-status" };
  }
  if (input.lifecycleStatus === "IN_PROGRESS") {
    const blockedBy = action.dependsOnActionIds
      .map((id) => current.actions.find((entry) => entry.actionId === id))
      .filter((entry) => entry && entry.lifecycleStatus !== "COMPLETED" && entry.lifecycleStatus !== "CANCELLED");
    if (blockedBy.length > 0) return { ok: false, reason: "invalid-status" };
  }
  const stamp = nowIso(input.now);
  const next = Object.freeze({
    ...action,
    lifecycleStatus: input.lifecycleStatus,
    blockingReason: input.lifecycleStatus === "BLOCKED" ? (input.blockingReason?.trim() || "Blocked") : null,
    completedAt: input.lifecycleStatus === "COMPLETED" ? stamp : action.completedAt,
    updatedAt: stamp,
  });
  const write = writeBucket(input.workspaceId, Object.freeze({
    ...current,
    actions: Object.freeze(current.actions.map((entry) => entry.actionId === next.actionId ? next : entry)),
  }));
  return write ? { ok: false, reason: write } : { ok: true, value: next };
}

export function evaluateActionSchedule(action: ManagementAction, today: string): "UPCOMING" | "DUE" | "OVERDUE" | "BLOCKED" | "COMPLETED" | "NONE" {
  if (action.lifecycleStatus === "COMPLETED") return "COMPLETED";
  if (action.lifecycleStatus === "CANCELLED") return "NONE";
  if (action.lifecycleStatus === "BLOCKED") return "BLOCKED";
  if (!action.dueDate) return "NONE";
  if (action.dueDate > today) return "UPCOMING";
  if (action.dueDate === today) return "DUE";
  return "OVERDUE";
}

export function executionProgress(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly planId: string;
}): Readonly<{ required: number; completed: number; percent: number | null; label: string }> {
  const actions = listManagementActions(input.workspaceId, input.deckId).filter((entry) =>
    entry.planId === input.planId && entry.required && entry.lifecycleStatus !== "CANCELLED");
  const completed = actions.filter((entry) => entry.lifecycleStatus === "COMPLETED").length;
  if (actions.length === 0) return Object.freeze({ required: 0, completed: 0, percent: null, label: "No required Actions are recorded." });
  const percent = Math.round((completed / actions.length) * 100);
  return Object.freeze({
    required: actions.length,
    completed,
    percent,
    label: `${completed} of ${actions.length} required Actions completed (${percent}%). Action completion is not Goal achievement.`,
  });
}

export function resetManagementActionsForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  snapshot = emptySnapshot();
  hydrated = false;
  revision = 0;
}
