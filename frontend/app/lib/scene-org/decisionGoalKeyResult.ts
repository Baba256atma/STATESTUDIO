/**
 * Manager-approved measurable result for one Decision Goal relationship.
 * The Decision Goal stays the manager's goal. A DS-5 Objective is created
 * from that goal and linked by goal id. The DS-5 Key Result stores the
 * target and unit. Baseline, due date, and Deck scope stay on this record.
 * Current value and progress are derived from the approved KPI calculation.
 */
import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  createWorkspaceKeyResult,
  createWorkspaceObjective,
  getWorkspaceKeyResult,
  getWorkspaceObjectives,
  updateWorkspaceKeyResult,
} from "../okr/workspaceOkrContract.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { workspaceMutationsBlocked } from "../workspace/workspaceDeletionGuard.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { listDecisionGoals } from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";

export const DECISION_GOAL_KEY_RESULT_STORAGE_KEY = "nexora.decisionGoalKeyResult.v1" as const;
const IDENTITY = "nexora.decision-goal-key-result" as const;
const SCHEMA = 1 as const;

export type DecisionGoalKeyResult = Readonly<{
  resultId: string;
  workspaceId: string;
  deckId: string;
  goalId: string;
  canonicalObjectId: string;
  kpiId: string;
  objectiveId: string;
  keyResultId: string;
  baseline: number;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}>;

export type DecisionGoalKeyResultFailure =
  | "coordination-required"
  | "coordination-unavailable"
  | "protected-workspace"
  | "invalid-workspace"
  | "inactive-relationship"
  | "invalid-attribute"
  | "same-baseline-and-target"
  | "deletion-in-progress"
  | "storage-failed"
  | "okr-failed";

type Snapshot = Readonly<{
  identity: typeof IDENTITY;
  schemaVersion: typeof SCHEMA;
  workspaces: Readonly<Record<string, readonly DecisionGoalKeyResult[]>>;
}>;

type Listener = () => void;
const listeners = new Set<Listener>();
let revision = 0;
let storageOverride: Storage | null | undefined;
let hydrated = false;
let baseRaw: string | null = null;
let snapshot: Snapshot = emptySnapshot();

function emptySnapshot(): Snapshot {
  return Object.freeze({ identity: IDENTITY, schemaVersion: SCHEMA, workspaces: Object.freeze({}) });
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

export function subscribeDecisionGoalKeyResults(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function decisionGoalKeyResultRevision(): number {
  hydrate();
  return revision;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function parseResult(value: unknown, workspaceId: string): DecisionGoalKeyResult | null {
  if (!isRecord(value) || value.workspaceId !== workspaceId) return null;
  const fields = ["resultId", "deckId", "goalId", "canonicalObjectId", "kpiId", "objectiveId", "keyResultId", "dueDate", "createdAt", "updatedAt"] as const;
  if (fields.some((field) => typeof value[field] !== "string" || String(value[field]).length === 0)) return null;
  if (typeof value.baseline !== "number" || !Number.isFinite(value.baseline)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value.dueDate))) return null;
  return Object.freeze({
    resultId: String(value.resultId),
    workspaceId,
    deckId: String(value.deckId),
    goalId: String(value.goalId),
    canonicalObjectId: String(value.canonicalObjectId),
    kpiId: String(value.kpiId),
    objectiveId: String(value.objectiveId),
    keyResultId: String(value.keyResultId),
    baseline: value.baseline,
    dueDate: String(value.dueDate),
    createdAt: String(value.createdAt),
    updatedAt: String(value.updatedAt),
  });
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const raw = storage()?.getItem(DECISION_GOAL_KEY_RESULT_STORAGE_KEY) ?? null;
  baseRaw = raw;
  if (raw == null) {
    snapshot = emptySnapshot();
    return;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.identity !== IDENTITY || parsed.schemaVersion !== SCHEMA || !isRecord(parsed.workspaces)) {
      snapshot = emptySnapshot();
      return;
    }
    const workspaces: Record<string, readonly DecisionGoalKeyResult[]> = {};
    for (const [workspaceId, records] of Object.entries(parsed.workspaces)) {
      if (!Array.isArray(records)) continue;
      workspaces[workspaceId] = Object.freeze(records.flatMap((entry) => {
        const result = parseResult(entry, workspaceId);
        return result ? [result] : [];
      }));
    }
    snapshot = Object.freeze({ identity: IDENTITY, schemaVersion: SCHEMA, workspaces: Object.freeze(workspaces) });
  } catch {
    snapshot = emptySnapshot();
  }
}

function persist(next: Snapshot): boolean {
  const current = storage();
  if (!current) {
    snapshot = next;
    baseRaw = null;
    hydrated = true;
    notify();
    return true;
  }
  const encoded = JSON.stringify(next);
  try {
    current.setItem(DECISION_GOAL_KEY_RESULT_STORAGE_KEY, encoded);
    if (current.getItem(DECISION_GOAL_KEY_RESULT_STORAGE_KEY) !== encoded) return false;
  } catch {
    return false;
  }
  snapshot = next;
  baseRaw = encoded;
  hydrated = true;
  notify();
  return true;
}

function stored(workspaceId: string): readonly DecisionGoalKeyResult[] {
  hydrate();
  return snapshot.workspaces[workspaceId] ?? Object.freeze([]);
}

function sameScope(result: DecisionGoalKeyResult, input: { deckId: string; goalId: string; canonicalObjectId: string; kpiId: string }): boolean {
  return result.deckId === input.deckId && result.goalId === input.goalId && result.canonicalObjectId === input.canonicalObjectId && result.kpiId === input.kpiId;
}

export function listDecisionGoalKeyResults(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId?: string;
}): readonly DecisionGoalKeyResult[] {
  return Object.freeze(stored(input.workspaceId).filter((result) =>
    result.deckId === input.deckId && (input.goalId == null || result.goalId === input.goalId)));
}

export function measurableResultProgress(baseline: number, current: number, target: number): number | null {
  if (!Number.isFinite(baseline) || !Number.isFinite(current) || !Number.isFinite(target)) return null;
  const span = target - baseline;
  if (span === 0) return null;
  return ((current - baseline) / span) * 100;
}

export type PresentedDecisionGoalKeyResult = Readonly<{
  resultId: string;
  baseline: number;
  target: number;
  unit: string;
  dueDate: string;
  current: number | null;
  reportingMonth: string | null;
  progress: number | null;
  state: "tracking" | "no-evidence" | "unavailable";
}>;

export function presentDecisionGoalKeyResult(input: {
  readonly result: DecisionGoalKeyResult;
  readonly relationshipActive: boolean;
  readonly current: number | null;
  readonly reportingMonth: string | null;
}): PresentedDecisionGoalKeyResult | null {
  const keyResult = getWorkspaceKeyResult(input.result.workspaceId, input.result.keyResultId);
  if (!keyResult) return null;
  const base = {
    resultId: input.result.resultId,
    baseline: input.result.baseline,
    target: keyResult.targetValue,
    unit: keyResult.unit,
    dueDate: input.result.dueDate,
    reportingMonth: input.reportingMonth,
  };
  if (!input.relationshipActive) {
    return Object.freeze({ ...base, current: null, progress: null, state: "unavailable" as const });
  }
  if (input.current == null) {
    return Object.freeze({ ...base, current: null, progress: null, state: "no-evidence" as const });
  }
  return Object.freeze({
    ...base,
    current: input.current,
    progress: measurableResultProgress(input.result.baseline, input.current, keyResult.targetValue),
    state: "tracking" as const,
  });
}

export function saveDecisionGoalKeyResult(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly baseline: number;
  readonly target: number;
  readonly dueDate: string;
  readonly now?: string;
}): { ok: true; value: DecisionGoalKeyResult } | { ok: false; reason: DecisionGoalKeyResultFailure } {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return { ok: false, reason: coordination };
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const goalId = input.goalId.trim();
  const canonicalObjectId = input.canonicalObjectId.trim();
  const kpiId = input.kpiId.trim();
  const dueDate = input.dueDate.trim();
  if (workspaceId.length === 0) return { ok: false, reason: "invalid-workspace" };
  if (isProtectedDemoWorkspaceId(workspaceId)) return { ok: false, reason: "protected-workspace" };
  const verdict = evaluateWorkspaceAuthority(workspaceId);
  if (!verdict.ok) return { ok: false, reason: "invalid-workspace" };
  if (workspaceMutationsBlocked(workspaceId)) return { ok: false, reason: "deletion-in-progress" };
  if (!Number.isFinite(input.baseline) || !Number.isFinite(input.target) || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    return { ok: false, reason: "invalid-attribute" };
  }
  if (input.baseline === input.target) return { ok: false, reason: "same-baseline-and-target" };
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId);
  const goal = listDecisionGoals(workspaceId, deckId).find((entry) => entry.goalId === goalId && entry.lifecycleStatus === "ACTIVE");
  const relationship = listActiveDeckGoalKpiRelationships({ workspaceId, deckId }).find((entry) =>
    entry.goalId === goalId && entry.canonicalObjectId === canonicalObjectId && entry.kpiId === kpiId);
  if (!definition || !goal || !relationship) return { ok: false, reason: "inactive-relationship" };
  const now = input.now ?? new Date().toISOString();
  const existing = stored(workspaceId).find((entry) => sameScope(entry, { deckId, goalId, canonicalObjectId, kpiId }));
  if (existing) {
    const updated = updateWorkspaceKeyResult({
      workspaceId,
      keyResultId: existing.keyResultId,
      targetValue: input.target,
      unit: definition.unit,
    });
    if (!updated.success) return { ok: false, reason: "okr-failed" };
    const nextResult = Object.freeze({ ...existing, baseline: input.baseline, dueDate, updatedAt: now });
    const records = stored(workspaceId).map((entry) => entry.resultId === existing.resultId ? nextResult : entry);
    const ok = persist(Object.freeze({
      ...snapshot,
      workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: Object.freeze(records) }),
    }));
    return ok ? { ok: true, value: nextResult } : { ok: false, reason: "storage-failed" };
  }
  let objectiveId = stored(workspaceId).find((entry) => entry.goalId === goalId)?.objectiveId
    ?? getWorkspaceObjectives(workspaceId).find((objective) => objective.description === `decision-goal:${goalId}`)?.objectiveId
    ?? "";
  if (!objectiveId) {
    const createdObjective = createWorkspaceObjective({
      workspaceId,
      title: goal.name,
      description: `decision-goal:${goalId}`,
    });
    if (!createdObjective.success || !createdObjective.objective) return { ok: false, reason: "okr-failed" };
    objectiveId = createdObjective.objective.objectiveId;
  }
  const created = createWorkspaceKeyResult({
    workspaceId,
    objectiveId,
    title: definition.name,
    description: `object:${canonicalObjectId}`,
    targetValue: input.target,
    currentValue: input.baseline,
    unit: definition.unit,
  });
  if (!created.success || !created.keyResult) return { ok: false, reason: "okr-failed" };
  const result = Object.freeze({
    resultId: `dgkr:${encodeURIComponent(workspaceId)}:${stored(workspaceId).length + 1}`,
    workspaceId,
    deckId,
    goalId,
    canonicalObjectId,
    kpiId,
    objectiveId,
    keyResultId: created.keyResult.keyResultId,
    baseline: input.baseline,
    dueDate,
    createdAt: now,
    updatedAt: now,
  });
  const ok = persist(Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze([...stored(workspaceId), result]),
    }),
  }));
  return ok ? { ok: true, value: result } : { ok: false, reason: "storage-failed" };
}

export function resetDecisionGoalKeyResultsForTests(next: Storage | null): void {
  storageOverride = next;
  hydrated = false;
  baseRaw = null;
  snapshot = emptySnapshot();
  revision += 1;
}
