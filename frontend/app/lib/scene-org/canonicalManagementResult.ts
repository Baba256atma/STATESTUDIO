/**
 * NEM-MGT-04/05 — canonical Management Results.
 * Calculated values use the existing Indicator engine. Missing data is not zero.
 */

import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { listDecisionRelationships, listExecutionPlans } from "./canonicalDecisionDomain.ts";

export const MANAGEMENT_RESULT_STORAGE_KEY = "nexora.management-result.v1" as const;
export const MANAGEMENT_RESULT_SCHEMA_VERSION = 1 as const;

export const MANAGEMENT_RESULT_STATUSES = Object.freeze([
  "TARGET_ACHIEVED",
  "TARGET_NOT_ACHIEVED",
  "RESULT_PENDING",
  "RESULT_UNAVAILABLE",
  "INSUFFICIENT_EVIDENCE",
] as const);

export type ManagementResultStatus = (typeof MANAGEMENT_RESULT_STATUSES)[number];

export type ManagementResult = Readonly<{
  resultId: string;
  workspaceId: string;
  deckId: string;
  planId: string;
  decisionId: string | null;
  goalId: string | null;
  assignmentId: string | null;
  kpiId: string | null;
  canonicalObjectId: string | null;
  evaluationPeriod: string | null;
  baselineValue: number | null;
  expectedValue: number | null;
  actualValue: number | null;
  targetValue: number | null;
  unit: string | null;
  evaluationMethod: "INDICATOR_ENGINE" | "MANAGER_REPORTED";
  evidenceRefs: readonly string[];
  status: ManagementResultStatus;
  reviewNote: string | null;
  reviewedAt: string | null;
  recordedAt: string;
  historicalTimestamp: string;
}>;

export type ManagementResultFailure =
  | "storage-failed"
  | "corrupt"
  | "invalid-workspace"
  | "protected-workspace"
  | "invalid-deck"
  | "missing"
  | "unauthorized";

export type ManagementResultWrite<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; reason: ManagementResultFailure }>;

type Bucket = Readonly<{ nextResult: number; results: readonly ManagementResult[] }>;
type Snapshot = Readonly<{ schemaVersion: typeof MANAGEMENT_RESULT_SCHEMA_VERSION; workspaces: Readonly<Record<string, Bucket>> }>;

const listeners = new Set<() => void>();
let storageOverride: Storage | null | undefined;
let snapshot: Snapshot = Object.freeze({ schemaVersion: MANAGEMENT_RESULT_SCHEMA_VERSION, workspaces: Object.freeze({}) });
let hydrated = false;
let revision = 0;

function storage(): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  if (typeof window === "undefined") return null;
  try {
    return readNexoraBusinessStorage();
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function parseResult(value: unknown, workspaceId: string): ManagementResult | null {
  if (!isRecord(value) || value.workspaceId !== workspaceId) return null;
  if (typeof value.resultId !== "string" || typeof value.deckId !== "string" || typeof value.planId !== "string") return null;
  if (!MANAGEMENT_RESULT_STATUSES.includes(value.status as ManagementResultStatus)) return null;
  if (value.evaluationMethod !== "INDICATOR_ENGINE" && value.evaluationMethod !== "MANAGER_REPORTED") return null;
  if (typeof value.recordedAt !== "string" || typeof value.historicalTimestamp !== "string") return null;
  const numberOrNull = (entry: unknown) => typeof entry === "number" && Number.isFinite(entry) ? entry : null;
  return Object.freeze({
    resultId: value.resultId,
    workspaceId,
    deckId: value.deckId,
    planId: value.planId,
    decisionId: typeof value.decisionId === "string" ? value.decisionId : null,
    goalId: typeof value.goalId === "string" ? value.goalId : null,
    assignmentId: typeof value.assignmentId === "string" ? value.assignmentId : null,
    kpiId: typeof value.kpiId === "string" ? value.kpiId : null,
    canonicalObjectId: typeof value.canonicalObjectId === "string" ? value.canonicalObjectId : null,
    evaluationPeriod: typeof value.evaluationPeriod === "string" ? value.evaluationPeriod : null,
    baselineValue: numberOrNull(value.baselineValue),
    expectedValue: numberOrNull(value.expectedValue),
    actualValue: numberOrNull(value.actualValue),
    targetValue: numberOrNull(value.targetValue),
    unit: typeof value.unit === "string" ? value.unit : null,
    evaluationMethod: value.evaluationMethod,
    evidenceRefs: Object.freeze(Array.isArray(value.evidenceRefs) ? value.evidenceRefs.filter((entry): entry is string => typeof entry === "string") : []),
    status: value.status as ManagementResultStatus,
    reviewNote: typeof value.reviewNote === "string" ? value.reviewNote : null,
    reviewedAt: typeof value.reviewedAt === "string" ? value.reviewedAt : null,
    recordedAt: value.recordedAt,
    historicalTimestamp: value.historicalTimestamp,
  });
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const current = storage();
  if (!current) return;
  const raw = current.getItem(MANAGEMENT_RESULT_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.schemaVersion !== MANAGEMENT_RESULT_SCHEMA_VERSION || !isRecord(parsed.workspaces)) return;
    const workspaces: Record<string, Bucket> = {};
    for (const [workspaceId, value] of Object.entries(parsed.workspaces)) {
      if (!isRecord(value) || typeof value.nextResult !== "number" || !Array.isArray(value.results)) continue;
      const results = value.results.map((entry) => parseResult(entry, workspaceId)).filter((entry): entry is ManagementResult => entry != null);
      workspaces[workspaceId] = Object.freeze({ nextResult: value.nextResult, results: Object.freeze(results) });
    }
    snapshot = Object.freeze({ schemaVersion: MANAGEMENT_RESULT_SCHEMA_VERSION, workspaces: Object.freeze(workspaces) });
  } catch {
    snapshot = Object.freeze({ schemaVersion: MANAGEMENT_RESULT_SCHEMA_VERSION, workspaces: Object.freeze({}) });
  }
}

function persist(next: Snapshot): ManagementResultFailure | null {
  snapshot = next;
  revision += 1;
  const current = storage();
  if (current) {
    try {
      current.setItem(MANAGEMENT_RESULT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      return "storage-failed";
    }
  }
  for (const listener of listeners) listener();
  return null;
}

function bucket(workspaceId: string): Bucket {
  hydrate();
  return snapshot.workspaces[workspaceId] ?? Object.freeze({ nextResult: 1, results: Object.freeze([]) });
}

function writeBucket(workspaceId: string, next: Bucket): ManagementResultFailure | null {
  return persist(Object.freeze({
    schemaVersion: MANAGEMENT_RESULT_SCHEMA_VERSION,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: next }),
  }));
}

function blocked(workspaceId: string): ManagementResultFailure | null {
  if (isProtectedDemoWorkspaceId(workspaceId)) return "protected-workspace";
  if (!evaluateWorkspaceAuthority(workspaceId).ok) return "unauthorized";
  if (requireWorkspaceMutationCoordination()) return "unauthorized";
  return null;
}

export function subscribeManagementResults(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function managementResultRevision(): number {
  hydrate();
  return revision;
}

export function listManagementResults(workspaceId: string, deckId: string): readonly ManagementResult[] {
  return bucket(workspaceId).results.filter((entry) => entry.deckId === deckId);
}

export function getManagementResult(workspaceId: string, resultId: string): ManagementResult | null {
  return bucket(workspaceId).results.find((entry) => entry.resultId === resultId) ?? null;
}

export function exportManagementResultWorkspace(workspaceId: string): Bucket {
  return bucket(workspaceId);
}

export function installHostedManagementResultWorkspace(input: {
  readonly workspaceId: string;
  readonly bucket: unknown;
}): ManagementResultWrite<Bucket> {
  if (!isRecord(input.bucket) || typeof input.bucket.nextResult !== "number" || !Array.isArray(input.bucket.results)) {
    return { ok: false, reason: "corrupt" };
  }
  const results = input.bucket.results.map((entry) => parseResult(entry, input.workspaceId));
  if (results.includes(null)) return { ok: false, reason: "corrupt" };
  const next = Object.freeze({ nextResult: input.bucket.nextResult, results: Object.freeze(results as ManagementResult[]) });
  const write = writeBucket(input.workspaceId, next);
  return write ? { ok: false, reason: write } : { ok: true, value: next };
}

export function percentagePointDelta(actual: number, baseline: number): number {
  return Math.round((actual - baseline) * 1000) / 1000;
}

export function evaluateResultStatus(input: {
  readonly actualValue: number | null;
  readonly targetValue: number | null;
}): ManagementResultStatus {
  if (input.actualValue == null) return "INSUFFICIENT_EVIDENCE";
  if (input.targetValue == null) return "RESULT_UNAVAILABLE";
  return input.actualValue >= input.targetValue ? "TARGET_ACHIEVED" : "TARGET_NOT_ACHIEVED";
}

export function recordManagementResult(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly planId: string;
  readonly goalId?: string | null;
  readonly assignmentId?: string | null;
  readonly baselineValue?: number | null;
  readonly expectedValue?: number | null;
  readonly actualValue?: number | null;
  readonly evaluationMethod?: "INDICATOR_ENGINE" | "MANAGER_REPORTED";
  readonly evaluationPeriod?: string | null;
  readonly now?: string;
}): ManagementResultWrite<ManagementResult> {
  const workspaceId = input.workspaceId.trim();
  const rejected = blocked(workspaceId);
  if (rejected) return { ok: false, reason: rejected };
  const deckId = input.deckId.trim();
  const plan = listExecutionPlans(workspaceId, deckId).find((entry) => entry.planId === input.planId);
  if (!plan) return { ok: false, reason: "missing" };
  const assignment = input.assignmentId
    ? listActiveDeckGoalKpiRelationships({ workspaceId, deckId }).find((entry) => entry.relationshipId === input.assignmentId) ?? null
    : listActiveDeckGoalKpiRelationships({ workspaceId, deckId }).find((entry) => entry.goalId === input.goalId) ?? null;
  const method = input.evaluationMethod ?? "INDICATOR_ENGINE";
  let actualValue = input.actualValue ?? null;
  let unit: string | null = assignment ? "%" : null;
  let evidenceRefs: readonly string[] = Object.freeze([]);
  if (method === "INDICATOR_ENGINE" && assignment) {
    const assessed = assessCanonicalObjectKpi({
      canonicalObjectId: assignment.canonicalObjectId,
      kpiId: assignment.kpiId,
      evidence: readWorkspaceProductionMetricEvidence(workspaceId),
      reportingMonth: input.evaluationPeriod ?? null,
    });
    actualValue = assessed?.value ?? null;
    unit = assessed?.unit ?? unit;
    evidenceRefs = Object.freeze(assessed?.contributingDatasetId ? [assessed.contributingDatasetId] : []);
  }
  const targetValue = assignment?.assignment.target ?? null;
  const stamp = input.now ?? new Date().toISOString();
  const current = bucket(workspaceId);
  const decisionId = listDecisionRelationships(workspaceId).find((entry) =>
    entry.status === "ACTIVE" && entry.relationshipType === "AUTHORIZES" && entry.targetId === plan.planId)?.sourceId ?? null;
  const result: ManagementResult = Object.freeze({
    resultId: `res:${encodeURIComponent(workspaceId)}:${current.nextResult}`,
    workspaceId,
    deckId,
    planId: plan.planId,
    decisionId,
    goalId: input.goalId ?? assignment?.goalId ?? null,
    assignmentId: assignment?.relationshipId ?? input.assignmentId ?? null,
    kpiId: assignment?.kpiId ?? null,
    canonicalObjectId: assignment?.canonicalObjectId ?? null,
    evaluationPeriod: input.evaluationPeriod ?? null,
    baselineValue: input.baselineValue ?? null,
    expectedValue: input.expectedValue ?? null,
    actualValue,
    targetValue,
    unit,
    evaluationMethod: method,
    evidenceRefs,
    status: actualValue == null && method === "INDICATOR_ENGINE" ? "INSUFFICIENT_EVIDENCE" : evaluateResultStatus({ actualValue, targetValue }),
    reviewNote: null,
    reviewedAt: null,
    recordedAt: stamp,
    historicalTimestamp: stamp,
  });
  const write = writeBucket(workspaceId, Object.freeze({
    nextResult: current.nextResult + 1,
    results: Object.freeze([...current.results, result]),
  }));
  return write ? { ok: false, reason: write } : { ok: true, value: result };
}

export function reviewManagementResult(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly resultId: string;
  readonly reviewNote: string;
  readonly now?: string;
}): ManagementResultWrite<ManagementResult> {
  const rejected = blocked(input.workspaceId.trim());
  if (rejected) return { ok: false, reason: rejected };
  const current = bucket(input.workspaceId);
  const result = current.results.find((entry) => entry.resultId === input.resultId);
  if (!result) return { ok: false, reason: "missing" };
  if (result.deckId !== input.deckId.trim()) return { ok: false, reason: "missing" };
  const next = Object.freeze({
    ...result,
    reviewNote: input.reviewNote.trim().slice(0, 500),
    reviewedAt: input.now ?? new Date().toISOString(),
  });
  const write = writeBucket(input.workspaceId, Object.freeze({
    ...current,
    results: Object.freeze(current.results.map((entry) => entry.resultId === next.resultId ? next : entry)),
  }));
  return write ? { ok: false, reason: write } : { ok: true, value: next };
}

export function compareResultOutcome(result: ManagementResult): Readonly<{
  improvementPoints: number | null;
  remainingTargetGapPoints: number | null;
  expectedGapPoints: number | null;
  explanation: string;
}> {
  const improvementPoints = result.actualValue != null && result.baselineValue != null
    ? percentagePointDelta(result.actualValue, result.baselineValue)
    : null;
  const remainingTargetGapPoints = result.actualValue != null && result.targetValue != null
    ? percentagePointDelta(result.targetValue, result.actualValue)
    : null;
  const expectedGapPoints = result.actualValue != null && result.expectedValue != null
    ? percentagePointDelta(result.actualValue, result.expectedValue)
    : null;
  const parts = [
    improvementPoints == null ? "Improvement is unavailable because baseline or actual value is missing." : `Improvement: ${improvementPoints} percentage points.`,
    remainingTargetGapPoints == null ? "Remaining target gap is unavailable." : `Remaining target gap: ${remainingTargetGapPoints} percentage points.`,
    expectedGapPoints == null
      ? "Expected Scenario outcome is not recorded."
      : expectedGapPoints < 0
        ? `Difference from expected outcome: ${Math.abs(expectedGapPoints)} percentage points below expectation.`
        : `Difference from expected outcome: ${expectedGapPoints} percentage points.`,
  ];
  return Object.freeze({ improvementPoints, remainingTargetGapPoints, expectedGapPoints, explanation: parts.join(" ") });
}

export function resetManagementResultsForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  snapshot = Object.freeze({ schemaVersion: MANAGEMENT_RESULT_SCHEMA_VERSION, workspaces: Object.freeze({}) });
  hydrated = false;
  revision = 0;
}
