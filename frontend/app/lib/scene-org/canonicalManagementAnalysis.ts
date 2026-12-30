/**
 * NEM-MGT-FINAL-R — persistent management Analysis records.
 * Saves a completed NexoFamily calculation. Does not approve a Scenario,
 * Decision, or causal relationship, and does not copy source datasets.
 */

import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import type { NexoFamilyAnalyticalResultContract } from "../nexo-family/nexoFamilyAnalyticalPath.ts";
import { resolveManagementApprovalActor } from "./managementApprovalActor.ts";

export const MANAGEMENT_ANALYSIS_STORAGE_KEY = "nexora.management-analysis.v1" as const;
export const MANAGEMENT_ANALYSIS_SCHEMA_VERSION = 1 as const;

export type ManagementAnalysis = Readonly<{
  analysisId: string;
  workspaceId: string;
  deckId: string;
  title: string;
  question: string;
  subjectType: string | null;
  subjectId: string | null;
  investigationId: string | null;
  problemId: string | null;
  goalId: string | null;
  canonicalObjectId: string | null;
  assignmentId: string | null;
  method: string;
  methodId: string;
  datasetId: string | null;
  datasetRevision: string | null;
  reportingPeriod: string | null;
  semanticContext: string | null;
  resultLabel: string | null;
  resultValue: number | null;
  resultUnit: string | null;
  interpretation: string;
  evidenceRefs: readonly string[];
  calculatedAt: string;
  savedAt: string;
  actorId: string | null;
  actorLimitation: string | null;
  limitations: readonly string[];
}>;

export type ManagementAnalysisFailure =
  | "storage-failed"
  | "corrupt"
  | "invalid-workspace"
  | "protected-workspace"
  | "invalid-deck"
  | "invalid-name"
  | "unauthorized"
  | "incomplete";

export type ManagementAnalysisWrite<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; reason: ManagementAnalysisFailure }>;

type Bucket = Readonly<{ nextAnalysis: number; analyses: readonly ManagementAnalysis[] }>;
type Snapshot = Readonly<{ schemaVersion: typeof MANAGEMENT_ANALYSIS_SCHEMA_VERSION; workspaces: Readonly<Record<string, Bucket>> }>;

const listeners = new Set<() => void>();
let storageOverride: Storage | null | undefined;
let snapshot: Snapshot = emptySnapshot();
let hydrated = false;
let revision = 0;
let pendingCompleted: NexoFamilyAnalyticalResultContract | null = null;

function emptySnapshot(): Snapshot {
  return Object.freeze({ schemaVersion: MANAGEMENT_ANALYSIS_SCHEMA_VERSION, workspaces: Object.freeze({}) });
}

function emptyBucket(): Bucket {
  return Object.freeze({ nextAnalysis: 1, analyses: Object.freeze([]) });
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function parseAnalysis(value: unknown, workspaceId: string): ManagementAnalysis | null {
  if (!isRecord(value) || value.workspaceId !== workspaceId) return null;
  if (typeof value.analysisId !== "string" || typeof value.deckId !== "string") return null;
  if (typeof value.title !== "string" || typeof value.question !== "string") return null;
  if (typeof value.method !== "string" || typeof value.interpretation !== "string") return null;
  if (typeof value.calculatedAt !== "string" || typeof value.savedAt !== "string") return null;
  return Object.freeze({
    analysisId: value.analysisId,
    workspaceId,
    deckId: value.deckId,
    title: value.title,
    question: value.question,
    subjectType: typeof value.subjectType === "string" ? value.subjectType : null,
    subjectId: typeof value.subjectId === "string" ? value.subjectId : null,
    investigationId: typeof value.investigationId === "string" ? value.investigationId : null,
    problemId: typeof value.problemId === "string" ? value.problemId : null,
    goalId: typeof value.goalId === "string" ? value.goalId : null,
    canonicalObjectId: typeof value.canonicalObjectId === "string" ? value.canonicalObjectId : null,
    assignmentId: typeof value.assignmentId === "string" ? value.assignmentId : null,
    method: value.method,
    methodId: typeof value.methodId === "string" ? value.methodId : value.method,
    datasetId: typeof value.datasetId === "string" ? value.datasetId : null,
    datasetRevision: typeof value.datasetRevision === "string" ? value.datasetRevision : null,
    reportingPeriod: typeof value.reportingPeriod === "string" ? value.reportingPeriod : null,
    semanticContext: typeof value.semanticContext === "string" ? value.semanticContext : null,
    resultLabel: typeof value.resultLabel === "string" ? value.resultLabel : null,
    resultValue: typeof value.resultValue === "number" && Number.isFinite(value.resultValue) ? value.resultValue : null,
    resultUnit: typeof value.resultUnit === "string" ? value.resultUnit : null,
    interpretation: value.interpretation,
    evidenceRefs: Object.freeze(Array.isArray(value.evidenceRefs) ? value.evidenceRefs.filter((entry): entry is string => typeof entry === "string") : []),
    calculatedAt: value.calculatedAt,
    savedAt: value.savedAt,
    actorId: typeof value.actorId === "string" ? value.actorId : null,
    actorLimitation: typeof value.actorLimitation === "string" ? value.actorLimitation : null,
    limitations: Object.freeze(Array.isArray(value.limitations) ? value.limitations.filter((entry): entry is string => typeof entry === "string") : []),
  });
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const current = storage();
  if (!current) return;
  const raw = current.getItem(MANAGEMENT_ANALYSIS_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.schemaVersion !== MANAGEMENT_ANALYSIS_SCHEMA_VERSION || !isRecord(parsed.workspaces)) return;
    const workspaces: Record<string, Bucket> = {};
    for (const [workspaceId, value] of Object.entries(parsed.workspaces)) {
      if (!isRecord(value) || typeof value.nextAnalysis !== "number" || !Array.isArray(value.analyses)) continue;
      const analyses = value.analyses.map((entry) => parseAnalysis(entry, workspaceId)).filter((entry): entry is ManagementAnalysis => entry != null);
      workspaces[workspaceId] = Object.freeze({ nextAnalysis: value.nextAnalysis, analyses: Object.freeze(analyses) });
    }
    snapshot = Object.freeze({ schemaVersion: MANAGEMENT_ANALYSIS_SCHEMA_VERSION, workspaces: Object.freeze(workspaces) });
  } catch {
    snapshot = emptySnapshot();
  }
}

function persist(next: Snapshot): ManagementAnalysisFailure | null {
  snapshot = next;
  revision += 1;
  const current = storage();
  if (!current) {
    for (const listener of listeners) listener();
    return null;
  }
  try {
    current.setItem(MANAGEMENT_ANALYSIS_STORAGE_KEY, JSON.stringify(next));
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

function writeBucket(workspaceId: string, next: Bucket): ManagementAnalysisFailure | null {
  return persist(Object.freeze({
    schemaVersion: MANAGEMENT_ANALYSIS_SCHEMA_VERSION,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: next }),
  }));
}

function blocked(workspaceId: string): ManagementAnalysisFailure | null {
  if (isProtectedDemoWorkspaceId(workspaceId)) return "protected-workspace";
  if (!evaluateWorkspaceAuthority(workspaceId).ok) return "unauthorized";
  if (requireWorkspaceMutationCoordination()) return "unauthorized";
  return null;
}

export function subscribeManagementAnalyses(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function managementAnalysisRevision(): number {
  hydrate();
  return revision;
}

export function rememberCompletedAnalysis(result: NexoFamilyAnalyticalResultContract | null): void {
  pendingCompleted = result && result.status === "SUCCESS" ? result : null;
}

export function readPendingCompletedAnalysis(): NexoFamilyAnalyticalResultContract | null {
  return pendingCompleted;
}

export function listManagementAnalyses(workspaceId: string, deckId: string): readonly ManagementAnalysis[] {
  return bucket(workspaceId).analyses.filter((entry) => entry.deckId === deckId);
}

export function getManagementAnalysis(workspaceId: string, analysisId: string): ManagementAnalysis | null {
  return bucket(workspaceId).analyses.find((entry) => entry.analysisId === analysisId) ?? null;
}

export function exportManagementAnalysisWorkspace(workspaceId: string): Bucket {
  return bucket(workspaceId);
}

export function installHostedManagementAnalysisWorkspace(input: {
  readonly workspaceId: string;
  readonly bucket: unknown;
}): ManagementAnalysisWrite<Bucket> {
  if (!isRecord(input.bucket) || typeof input.bucket.nextAnalysis !== "number" || !Array.isArray(input.bucket.analyses)) {
    return { ok: false, reason: "corrupt" };
  }
  const analyses = input.bucket.analyses.map((entry) => parseAnalysis(entry, input.workspaceId));
  if (analyses.includes(null)) return { ok: false, reason: "corrupt" };
  const next = Object.freeze({ nextAnalysis: input.bucket.nextAnalysis, analyses: Object.freeze(analyses as ManagementAnalysis[]) });
  const write = writeBucket(input.workspaceId, next);
  return write ? { ok: false, reason: write } : { ok: true, value: next };
}

export function saveManagementAnalysis(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly result: NexoFamilyAnalyticalResultContract;
  readonly title?: string;
  readonly subjectType?: string | null;
  readonly subjectId?: string | null;
  readonly investigationId?: string | null;
  readonly problemId?: string | null;
  readonly goalId?: string | null;
  readonly canonicalObjectId?: string | null;
  readonly assignmentId?: string | null;
  readonly reportingPeriod?: string | null;
  readonly now?: string;
}): ManagementAnalysisWrite<ManagementAnalysis> {
  const workspaceId = input.workspaceId.trim();
  const rejected = blocked(workspaceId);
  if (rejected) return { ok: false, reason: rejected };
  const deckId = input.deckId.trim();
  if (deckId.length === 0) return { ok: false, reason: "invalid-deck" };
  if (input.result.status !== "SUCCESS") return { ok: false, reason: "incomplete" };
  const question = input.result.businessQuestion.trim();
  if (question.length === 0) return { ok: false, reason: "invalid-name" };
  const actor = resolveManagementApprovalActor();
  const stamp = input.now ?? new Date().toISOString();
  const current = bucket(workspaceId);
  const top = input.result.paretoResult?.groups[0];
  const analysis: ManagementAnalysis = Object.freeze({
    analysisId: `anl:${encodeURIComponent(workspaceId)}:${current.nextAnalysis}`,
    workspaceId,
    deckId,
    title: (input.title ?? question).trim().slice(0, 180),
    question,
    subjectType: input.subjectType ?? null,
    subjectId: input.subjectId ?? null,
    investigationId: input.investigationId ?? null,
    problemId: input.problemId ?? null,
    goalId: input.goalId ?? null,
    canonicalObjectId: input.canonicalObjectId ?? input.result.objectId,
    assignmentId: input.assignmentId ?? null,
    method: input.result.method,
    methodId: input.result.methodId,
    datasetId: input.result.datasetId,
    datasetRevision: input.result.importId,
    reportingPeriod: input.reportingPeriod ?? input.result.chart?.period ?? null,
    semanticContext: input.result.selectionReason || null,
    resultLabel: top ? `${top.group} — ${top.contributionPercent ?? top.contribution}` : null,
    resultValue: top?.contributionPercent ?? (input.result.result?.status === "known" ? input.result.result.value : null),
    resultUnit: top ? "%" : null,
    interpretation: input.result.interpretation,
    evidenceRefs: Object.freeze([input.result.datasetId, input.result.importId].filter((entry): entry is string => typeof entry === "string")),
    calculatedAt: input.result.calculatedAt,
    savedAt: stamp,
    actorId: actor.actorId,
    actorLimitation: actor.limitation,
    limitations: Object.freeze([...input.result.limitations, "Saved Analysis is not a manager-approved conclusion."]),
  });
  const write = writeBucket(workspaceId, Object.freeze({
    nextAnalysis: current.nextAnalysis + 1,
    analyses: Object.freeze([...current.analyses, analysis]),
  }));
  if (write) return { ok: false, reason: write };
  pendingCompleted = null;
  return { ok: true, value: analysis };
}

export function resetManagementAnalysesForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  snapshot = emptySnapshot();
  hydrated = false;
  revision = 0;
  pendingCompleted = null;
}
