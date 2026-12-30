/**
 * Canonical Problem proposals and manager-requested relationships.
 * A proposal is a manager-reported concern. Linking does not confirm it,
 * approve a KPI or Goal, or copy evidence values.
 * Relationship rows live on the Problem record. Reverse queries are derived.
 */
import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { listDeckDatasetReferences, subscribeDeckDatasetDetachment } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { listWorkspaceDecks } from "../deck/nexoraDeckRegistry.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { getCsvRealDataImport, subscribeCsvImportLifecycle } from "../data-reality/csvRealDataImportStore.ts";
import { isDemoProfileId } from "../demo-profile/demoProfileContract.ts";
import { getWorkspaceKeyResult, subscribeWorkspaceKeyResultDeletion } from "../okr/workspaceOkrContract.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { workspaceMutationsBlocked } from "../workspace/workspaceDeletionGuard.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { listDecisionGoals, subscribeDecisionGoalLifecycle } from "./canonicalDecisionDomain.ts";
import { getCanonicalObject, subscribeCanonicalObjectLifecycle } from "./canonicalObjectRegistry.ts";
import { canonicalObjectKpiSelectionAuthority, getCanonicalObjectKpiSelection, getKpiApprovalContinuity, subscribeCanonicalObjectKpiSelectionCommits } from "./canonicalObjectKpiSelection.ts";
import { listDecisionGoalKeyResults, type DecisionGoalKeyResult } from "./decisionGoalKeyResult.ts";

export const PROBLEM_STORAGE_KEY = "nexora.problem.v1" as const;
export const PROBLEM_SCHEMA_VERSION = 1 as const;
const PROBLEM_IDENTITY = "nexora.problem" as const;
const TITLE_LIMIT = 120;
const TEXT_LIMIT = 4000;
const OPERATION_LIMIT = 80;

export const PROBLEM_SOURCES = Object.freeze([
  "MANAGER_REPORTED",
  "SIGNAL_SUGGESTED",
  "GOAL_DEVIATION_SUGGESTED",
] as const);

export const PROBLEM_STATUSES = Object.freeze([
  "PROPOSED",
  "CONFIRMED",
  "DISMISSED",
  "CLOSED",
  "REOPENED",
] as const);

export type ProblemSource = (typeof PROBLEM_SOURCES)[number];
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];
export const PROBLEM_LIFECYCLE_EVENTS = Object.freeze([
  "PROBLEM_PROPOSED",
  "PROBLEM_CONFIRMED",
  "PROBLEM_DISMISSED",
  "PROBLEM_CLOSED",
  "PROBLEM_REOPENED",
] as const);
export type ProblemLifecycleEventKind = (typeof PROBLEM_LIFECYCLE_EVENTS)[number];
export type ProblemLifecycleEvent = Readonly<{
  eventId: string;
  sequence: number;
  kind: ProblemLifecycleEventKind;
  operationId: string;
  fromStatus: ProblemStatus | null;
  toStatus: ProblemStatus;
  at: string;
  reason: string | null;
  origin: "MANAGER";
  revision: number;
}>;
export type ProblemLifecycleAction = "confirm" | "dismiss" | "close" | "reopen";

export const PROBLEM_RELATIONSHIP_ORIGIN = "MANAGER_REQUESTED" as const;
export const PROBLEM_ARCHIVE_REASONS = Object.freeze([
  "KPI_APPROVAL_WITHDRAWN",
  "OBJECT_DELETED",
  "OBJECT_NO_LONGER_ELIGIBLE",
  "GOAL_REMOVED",
  "GOAL_ARCHIVED",
  "KEY_RESULT_REMOVED",
  "KEY_RESULT_PARENT_INVALID",
  "EVIDENCE_DELETED",
  "EVIDENCE_DETACHED",
  "EVIDENCE_REVISION_REPLACED",
  "MANAGER_UNLINKED",
] as const);
export type ProblemArchiveReason = (typeof PROBLEM_ARCHIVE_REASONS)[number];
export type ProblemRelationshipLifecycle = "ACTIVE" | "ARCHIVED";
export type ProblemRelationshipTransition = Readonly<{
  transitionId: string;
  kind: "CREATED" | "ARCHIVED" | "RESTORED";
  reason: ProblemArchiveReason | null;
  at: string;
  origin: "INTEGRITY" | "MANAGER";
  generation: number | null;
}>;

type ProblemLinkLifecycle = Readonly<{
  lifecycle: ProblemRelationshipLifecycle;
  archivedAt: string | null;
  archiveReason: ProblemArchiveReason | null;
  archiveOrigin: "INTEGRITY" | "MANAGER" | null;
  restoredAt: string | null;
  history: readonly ProblemRelationshipTransition[];
}>;

export type ProblemObjectLink = Readonly<{
  relationshipId: string;
  canonicalObjectId: string;
  origin: typeof PROBLEM_RELATIONSHIP_ORIGIN;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
} & ProblemLinkLifecycle>;

export type ProblemKpiLink = Readonly<{
  relationshipId: string;
  canonicalObjectId: string;
  kpiId: string;
  /** Null means relevance only. A period is not a stored measurement. */
  period: string | null;
  /** Generation observed when the manager linked this approval. Null means a legacy link. */
  approvalGeneration: number | null;
  origin: typeof PROBLEM_RELATIONSHIP_ORIGIN;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
} & ProblemLinkLifecycle>;

export type ProblemGoalLink = Readonly<{
  relationshipId: string;
  goalId: string;
  origin: typeof PROBLEM_RELATIONSHIP_ORIGIN;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
} & ProblemLinkLifecycle>;

export type ProblemKeyResultLink = Readonly<{
  relationshipId: string;
  resultId: string;
  goalId: string;
  keyResultId: string;
  origin: typeof PROBLEM_RELATIONSHIP_ORIGIN;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
} & ProblemLinkLifecycle>;

export type ProblemEvidenceLink = Readonly<{
  relationshipId: string;
  datasetId: string;
  revisionId: string;
  origin: typeof PROBLEM_RELATIONSHIP_ORIGIN;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
} & ProblemLinkLifecycle>;

export type ProblemLinks = Readonly<{
  objects: readonly ProblemObjectLink[];
  kpiContexts: readonly ProblemKpiLink[];
  goals: readonly ProblemGoalLink[];
  keyResults: readonly ProblemKeyResultLink[];
  evidence: readonly ProblemEvidenceLink[];
  investigations: readonly string[];
  scenarios: readonly string[];
  decisions: readonly string[];
}>;

export type ProblemLinkValidity = "active" | "unavailable" | "stale" | "archived";

export type ResolvedProblemRelationship<T> = Readonly<{
  relationship: T;
  validity: ProblemLinkValidity;
  validityReason: string | null;
  provenance: "EXPLICIT" | "DERIVED";
}>;

export type CanonicalProblem = Readonly<{
  schemaVersion: typeof PROBLEM_SCHEMA_VERSION;
  problemId: string;
  workspaceId: string;
  deckId: string;
  title: string | null;
  statement: string;
  description: string | null;
  source: "MANAGER_REPORTED";
  status: ProblemStatus;
  evidenceStatus: "MISSING";
  detectedAt: null;
  /** First confirmation time. Remains set after closure and reopening. */
  confirmedAt: string | null;
  confirmedByLabel: null;
  ownerLabel: null;
  severity: null;
  urgency: null;
  /** Latest closure reason. Earlier reasons remain on lifecycle events. */
  closureReason: string | null;
  dismissalReason: string | null;
  /** Latest reopening reason. Earlier reasons remain on lifecycle events. */
  reopenReason: string | null;
  /** Dismissal time. Dismissal is terminal in this phase. */
  dismissedAt: string | null;
  /** Latest closure time. It does not mean the Problem is currently closed. */
  closedAt: string | null;
  /** Latest reopening time. */
  reopenedAt: string | null;
  /** Always false. Closure does not record a verified outcome. */
  outcomeVerified: false;
  revision: number;
  lifecycle: readonly ProblemLifecycleEvent[];
  links: ProblemLinks;
  createdAt: string;
  updatedAt: string;
}>;

export type ProblemFailure =
  | "coordination-required"
  | "coordination-unavailable"
  | "protected-workspace"
  | "invalid-workspace"
  | "invalid-deck"
  | "missing-statement"
  | "invalid-attribute"
  | "unauthorized-status"
  | "confirmation-metadata"
  | "unsupported-source"
  | "ownership-override"
  | "invalid-operation"
  | "operation-conflict"
  | "deletion-in-progress"
  | "storage-unavailable"
  | "storage-failed"
  | "revision-conflict"
  | "corrupt"
  | "unsupported-version"
  | "missing"
  | "missing-target"
  | "demo-fixture"
  | "cross-workspace"
  | "inactive-target"
  | "out-of-scope"
  | "duplicate-relationship"
  | "kpi-not-approved"
  | "unknown-kpi"
  | "invalid-period"
  | "unknown-source"
  | "filename-only"
  | "evidence-unassigned"
  | "invalid-revision"
  | "unsupported-lifecycle"
  | "invalid-combination"
  | "restoration-required"
  | "batch-rejected"
  | "invalid-transition"
  | "missing-intent"
  | "missing-reason";

export type ProblemBatchItem = Readonly<{ index: number; ok: true } | { index: number; ok: false; reason: ProblemFailure }>;

export type ProblemResult<T> =
  | Readonly<{ ok: true; value: T; replayed?: boolean }>
  | Readonly<{ ok: false; reason: ProblemFailure; items?: readonly ProblemBatchItem[]; relationshipId?: string }>;

export type ProblemProposalInput = Readonly<{
  workspaceId: string;
  deckId: string;
  statement: unknown;
  title?: unknown;
  description?: unknown;
  operationId: string;
  now?: string;
  source?: unknown;
  status?: unknown;
  confirmedAt?: unknown;
  confirmedByLabel?: unknown;
  severity?: unknown;
  urgency?: unknown;
  ownerLabel?: unknown;
  problemId?: unknown;
  workspaceIdOverride?: unknown;
  deckIdOverride?: unknown;
}>;

type OperationReceipt = Readonly<{ problemId: string; fingerprint: string; action: "create" | ProblemLifecycleAction }>;
type Bucket = Readonly<{
  next: number;
  nextLink: number;
  problems: readonly CanonicalProblem[];
  operations: Readonly<Record<string, OperationReceipt>>;
}>;
type Snapshot = Readonly<{
  identity: typeof PROBLEM_IDENTITY;
  schemaVersion: typeof PROBLEM_SCHEMA_VERSION;
  workspaces: Readonly<Record<string, Bucket>>;
}>;

const EMPTY_LINKS: ProblemLinks = Object.freeze({
  objects: Object.freeze([]),
  kpiContexts: Object.freeze([]),
  goals: Object.freeze([]),
  keyResults: Object.freeze([]),
  evidence: Object.freeze([]),
  investigations: Object.freeze([]),
  scenarios: Object.freeze([]),
  decisions: Object.freeze([]),
});

let storageOverride: Storage | null | undefined;
let hydrated = false;
let baseRaw: string | null = null;
let snapshot: Snapshot = emptySnapshot();
let authority: "ready" | "empty" | "corrupt" | "unsupported-version" | "storage-failed" = "empty";

function emptySnapshot(): Snapshot {
  return Object.freeze({
    identity: PROBLEM_IDENTITY,
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    workspaces: Object.freeze({}),
  });
}

function storage(): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  if (typeof window === "undefined") return null;
  return readNexoraBusinessStorage();
}

function emptyBucket(): Bucket {
  return Object.freeze({ next: 1, nextLink: 1, problems: Object.freeze([]), operations: Object.freeze({}) });
}

function endsTrimmed(value: string): string {
  return value.replace(/^\s+/, "").replace(/\s+$/, "");
}

function validIso(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) && !Number.isNaN(Date.parse(value));
}

function validPeriod(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value) || /^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(value);
}

const ACTIVE_LIFECYCLE: ProblemLinkLifecycle = Object.freeze({
  lifecycle: "ACTIVE",
  archivedAt: null,
  archiveReason: null,
  archiveOrigin: null,
  restoredAt: null,
  history: Object.freeze([]),
});

function parseHistory(value: unknown): readonly ProblemRelationshipTransition[] | null {
  if (value == null) return Object.freeze([]);
  if (!Array.isArray(value)) return null;
  const history: ProblemRelationshipTransition[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) return null;
    if (entry.kind !== "CREATED" && entry.kind !== "ARCHIVED" && entry.kind !== "RESTORED") return null;
    if (entry.origin !== "INTEGRITY" && entry.origin !== "MANAGER") return null;
    if (typeof entry.transitionId !== "string" || typeof entry.at !== "string" || !validIso(entry.at)) return null;
    if (entry.reason != null && !PROBLEM_ARCHIVE_REASONS.includes(entry.reason as ProblemArchiveReason)) return null;
    if (entry.generation != null && (typeof entry.generation !== "number" || !Number.isInteger(entry.generation))) return null;
    history.push(Object.freeze({
      transitionId: entry.transitionId,
      kind: entry.kind,
      reason: entry.reason == null ? null : entry.reason as ProblemArchiveReason,
      at: entry.at,
      origin: entry.origin,
      generation: entry.generation == null ? null : entry.generation,
    }));
  }
  return Object.freeze(history);
}

function parseLifecycle(value: Record<string, unknown>, fallbackAt: string): ProblemLinkLifecycle | null {
  const lifecycle = value.lifecycle == null ? "ACTIVE" : value.lifecycle;
  if (lifecycle !== "ACTIVE" && lifecycle !== "ARCHIVED") return null;
  const history = parseHistory(value.history);
  if (!history) return null;
  const archivedAt = value.archivedAt == null ? null : value.archivedAt;
  const restoredAt = value.restoredAt == null ? null : value.restoredAt;
  if (archivedAt != null && (typeof archivedAt !== "string" || !validIso(archivedAt))) return null;
  if (restoredAt != null && (typeof restoredAt !== "string" || !validIso(restoredAt))) return null;
  const archiveReason = value.archiveReason == null ? null : value.archiveReason;
  if (archiveReason != null && !PROBLEM_ARCHIVE_REASONS.includes(archiveReason as ProblemArchiveReason)) return null;
  const archiveOrigin = value.archiveOrigin == null ? null : value.archiveOrigin;
  if (archiveOrigin != null && archiveOrigin !== "INTEGRITY" && archiveOrigin !== "MANAGER") return null;
  void fallbackAt;
  return Object.freeze({
    lifecycle,
    archivedAt,
    archiveReason: archiveReason as ProblemArchiveReason | null,
    archiveOrigin,
    restoredAt,
    history,
  });
}

function textField(value: unknown, limit: number): string | null | "invalid" {
  if (value == null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = endsTrimmed(value);
  if (trimmed.length === 0) return null;
  if (trimmed.length > limit) return "invalid";
  return trimmed;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function cloneProblem(problem: CanonicalProblem): CanonicalProblem {
  return Object.freeze({
    ...problem,
    links: Object.freeze({
      objects: Object.freeze(problem.links.objects.map((entry) => Object.freeze({ ...entry }))),
      kpiContexts: Object.freeze(problem.links.kpiContexts.map((entry) => Object.freeze({ ...entry }))),
      goals: Object.freeze(problem.links.goals.map((entry) => Object.freeze({ ...entry }))),
      keyResults: Object.freeze(problem.links.keyResults.map((entry) => Object.freeze({ ...entry }))),
      evidence: Object.freeze(problem.links.evidence.map((entry) => Object.freeze({ ...entry }))),
      investigations: Object.freeze([...problem.links.investigations]),
      scenarios: Object.freeze([...problem.links.scenarios]),
      decisions: Object.freeze([...problem.links.decisions]),
    }),
    lifecycle: Object.freeze(problem.lifecycle.map((entry) => Object.freeze({ ...entry }))),
  });
}

function legacyLinkId(problemId: string, kind: string, key: string): string {
  return `legacy:${problemId}:${kind}:${key}`;
}

function parseReason(value: unknown): string | null | "invalid" {
  if (value == null) return null;
  if (typeof value !== "string") return "invalid";
  const trimmed = endsTrimmed(value);
  if (trimmed.length === 0 || trimmed.length > 500) return "invalid";
  return trimmed;
}

function parseObjectLink(value: unknown, problemId: string, createdAt: string): ProblemObjectLink | null {
  if (typeof value === "string" && value.length > 0) {
    return Object.freeze({
      relationshipId: legacyLinkId(problemId, "object", value),
      canonicalObjectId: value,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt,
      updatedAt: createdAt,
      ...ACTIVE_LIFECYCLE,
    });
  }
  if (!isRecord(value) || value.origin !== PROBLEM_RELATIONSHIP_ORIGIN) return null;
  if (typeof value.relationshipId !== "string" || typeof value.canonicalObjectId !== "string") return null;
  if (value.relationshipId.length === 0 || value.canonicalObjectId.length === 0) return null;
  const reason = parseReason(value.reason);
  const created = typeof value.createdAt === "string" && validIso(value.createdAt) ? value.createdAt : null;
  const updated = typeof value.updatedAt === "string" && validIso(value.updatedAt) ? value.updatedAt : null;
  const lifecycle = parseLifecycle(value, createdAt);
  if (reason === "invalid" || !created || !updated || !lifecycle) return null;
  return Object.freeze({
    relationshipId: value.relationshipId,
    canonicalObjectId: value.canonicalObjectId,
    origin: PROBLEM_RELATIONSHIP_ORIGIN,
    reason,
    createdAt: created,
    updatedAt: updated,
    ...lifecycle,
  });
}

function parseKpiLink(value: unknown, problemId: string, createdAt: string): ProblemKpiLink | null {
  if (!isRecord(value)) return null;
  const canonicalObjectId = value.canonicalObjectId;
  const kpiId = value.kpiId;
  if (typeof canonicalObjectId !== "string" || typeof kpiId !== "string" || canonicalObjectId.length === 0 || kpiId.length === 0) return null;
  if (value.period != null && typeof value.period !== "string") return null;
  const period = value.period == null ? null : value.period;
  if (period != null && !validPeriod(period)) return null;
  if (value.relationshipId == null) {
    return Object.freeze({
      relationshipId: legacyLinkId(problemId, "kpi", `${canonicalObjectId}\u0000${kpiId}\u0000${period ?? ""}`),
      canonicalObjectId,
      kpiId,
      period,
      approvalGeneration: null,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt,
      updatedAt: createdAt,
      ...ACTIVE_LIFECYCLE,
    });
  }
  if (value.origin !== PROBLEM_RELATIONSHIP_ORIGIN || typeof value.relationshipId !== "string" || value.relationshipId.length === 0) return null;
  const reason = parseReason(value.reason);
  const created = typeof value.createdAt === "string" && validIso(value.createdAt) ? value.createdAt : null;
  const updated = typeof value.updatedAt === "string" && validIso(value.updatedAt) ? value.updatedAt : null;
  const lifecycle = parseLifecycle(value, createdAt);
  const approvalGeneration = value.approvalGeneration == null ? null : value.approvalGeneration;
  if (approvalGeneration != null && (typeof approvalGeneration !== "number" || !Number.isInteger(approvalGeneration) || approvalGeneration < 1)) return null;
  if (reason === "invalid" || !created || !updated || !lifecycle) return null;
  return Object.freeze({
    relationshipId: value.relationshipId,
    canonicalObjectId,
    kpiId,
    period,
    approvalGeneration,
    origin: PROBLEM_RELATIONSHIP_ORIGIN,
    reason,
    createdAt: created,
    updatedAt: updated,
    ...lifecycle,
  });
}

function parseGoalLink(value: unknown, problemId: string, createdAt: string): ProblemGoalLink | null {
  if (typeof value === "string" && value.length > 0) {
    return Object.freeze({
      relationshipId: legacyLinkId(problemId, "goal", value),
      goalId: value,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt,
      updatedAt: createdAt,
      ...ACTIVE_LIFECYCLE,
    });
  }
  if (!isRecord(value) || value.origin !== PROBLEM_RELATIONSHIP_ORIGIN) return null;
  if (typeof value.relationshipId !== "string" || typeof value.goalId !== "string") return null;
  if (value.relationshipId.length === 0 || value.goalId.length === 0) return null;
  const reason = parseReason(value.reason);
  const created = typeof value.createdAt === "string" && validIso(value.createdAt) ? value.createdAt : null;
  const updated = typeof value.updatedAt === "string" && validIso(value.updatedAt) ? value.updatedAt : null;
  const lifecycle = parseLifecycle(value, createdAt);
  if (reason === "invalid" || !created || !updated || !lifecycle) return null;
  return Object.freeze({
    relationshipId: value.relationshipId,
    goalId: value.goalId,
    origin: PROBLEM_RELATIONSHIP_ORIGIN,
    reason,
    createdAt: created,
    updatedAt: updated,
    ...lifecycle,
  });
}

function parseKeyResultLink(value: unknown, problemId: string, createdAt: string): ProblemKeyResultLink | null {
  if (typeof value === "string" && value.length > 0) {
    return Object.freeze({
      relationshipId: legacyLinkId(problemId, "key-result", value),
      resultId: value,
      goalId: "",
      keyResultId: value,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt,
      updatedAt: createdAt,
      ...ACTIVE_LIFECYCLE,
    });
  }
  if (!isRecord(value) || value.origin !== PROBLEM_RELATIONSHIP_ORIGIN) return null;
  const fields = ["relationshipId", "resultId", "goalId", "keyResultId"] as const;
  if (fields.some((field) => typeof value[field] !== "string" || String(value[field]).length === 0)) return null;
  const reason = parseReason(value.reason);
  const created = typeof value.createdAt === "string" && validIso(value.createdAt) ? value.createdAt : null;
  const updated = typeof value.updatedAt === "string" && validIso(value.updatedAt) ? value.updatedAt : null;
  const lifecycle = parseLifecycle(value, createdAt);
  if (reason === "invalid" || !created || !updated || !lifecycle) return null;
  return Object.freeze({
    relationshipId: String(value.relationshipId),
    resultId: String(value.resultId),
    goalId: String(value.goalId),
    keyResultId: String(value.keyResultId),
    origin: PROBLEM_RELATIONSHIP_ORIGIN,
    reason,
    createdAt: created,
    updatedAt: updated,
    ...lifecycle,
  });
}

function parseEvidenceLink(value: unknown, problemId: string, createdAt: string): ProblemEvidenceLink | null {
  if (typeof value === "string" && value.length > 0 && !value.endsWith(".csv")) {
    return Object.freeze({
      relationshipId: legacyLinkId(problemId, "evidence", value),
      datasetId: value,
      revisionId: "unspecified",
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt,
      updatedAt: createdAt,
      ...ACTIVE_LIFECYCLE,
    });
  }
  if (!isRecord(value) || value.origin !== PROBLEM_RELATIONSHIP_ORIGIN) return null;
  if (typeof value.relationshipId !== "string" || typeof value.datasetId !== "string" || typeof value.revisionId !== "string") return null;
  if (value.relationshipId.length === 0 || value.datasetId.length === 0 || value.revisionId.length === 0) return null;
  const reason = parseReason(value.reason);
  const created = typeof value.createdAt === "string" && validIso(value.createdAt) ? value.createdAt : null;
  const updated = typeof value.updatedAt === "string" && validIso(value.updatedAt) ? value.updatedAt : null;
  const lifecycle = parseLifecycle(value, createdAt);
  if (reason === "invalid" || !created || !updated || !lifecycle) return null;
  return Object.freeze({
    relationshipId: value.relationshipId,
    datasetId: value.datasetId,
    revisionId: value.revisionId,
    origin: PROBLEM_RELATIONSHIP_ORIGIN,
    reason,
    createdAt: created,
    updatedAt: updated,
    ...lifecycle,
  });
}

function uniqueIds(ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length;
}

function optionalIso(value: unknown): string | null | "invalid" {
  if (value == null) return null;
  if (typeof value !== "string" || !validIso(value)) return "invalid";
  return value;
}

function parseProblemLifecycle(value: unknown): readonly ProblemLifecycleEvent[] | null {
  if (value == null) return Object.freeze([]);
  if (!Array.isArray(value)) return null;
  const events: ProblemLifecycleEvent[] = [];
  for (const [index, entry] of value.entries()) {
    if (!isRecord(entry) || entry.origin !== "MANAGER") return null;
    if (!PROBLEM_LIFECYCLE_EVENTS.includes(entry.kind as ProblemLifecycleEventKind)) return null;
    if (typeof entry.eventId !== "string" || typeof entry.operationId !== "string" || typeof entry.at !== "string" || !validIso(entry.at)) return null;
    if (entry.fromStatus != null && !PROBLEM_STATUSES.includes(entry.fromStatus as ProblemStatus)) return null;
    if (!PROBLEM_STATUSES.includes(entry.toStatus as ProblemStatus)) return null;
    if (entry.sequence !== index || typeof entry.revision !== "number" || !Number.isInteger(entry.revision)) return null;
    const reason = parseReason(entry.reason);
    if (reason === "invalid") return null;
    events.push(Object.freeze({
      eventId: entry.eventId,
      sequence: index,
      kind: entry.kind as ProblemLifecycleEventKind,
      operationId: entry.operationId,
      fromStatus: entry.fromStatus == null ? null : entry.fromStatus as ProblemStatus,
      toStatus: entry.toStatus as ProblemStatus,
      at: entry.at,
      reason,
      origin: "MANAGER",
      revision: entry.revision,
    }));
  }
  return Object.freeze(events);
}

function parseOperations(value: unknown): Bucket["operations"] | null {
  if (!isRecord(value)) return null;
  const operations: Record<string, OperationReceipt> = {};
  for (const [key, receipt] of Object.entries(value)) {
    if (!isRecord(receipt) || typeof receipt.problemId !== "string" || typeof receipt.fingerprint !== "string") return null;
    const action = receipt.action == null ? "create" : receipt.action;
    if (action !== "create" && action !== "confirm" && action !== "dismiss" && action !== "close" && action !== "reopen") return null;
    operations[key] = Object.freeze({ problemId: receipt.problemId, fingerprint: receipt.fingerprint, action });
  }
  return Object.freeze(operations);
}

function parseProblem(value: unknown): CanonicalProblem | null {
  if (!isRecord(value) || !isRecord(value.links)) return null;
  if (value.schemaVersion !== PROBLEM_SCHEMA_VERSION) return null;
  if (typeof value.problemId !== "string" || !value.problemId.startsWith("prb_")) return null;
  if (typeof value.workspaceId !== "string" || typeof value.deckId !== "string") return null;
  if (value.source !== "MANAGER_REPORTED" || value.evidenceStatus !== "MISSING") return null;
  if (!PROBLEM_STATUSES.includes(value.status as ProblemStatus)) return null;
  if (typeof value.statement !== "string" || value.statement.length === 0) return null;
  const lifecycle = parseProblemLifecycle(value.lifecycle);
  if (!lifecycle) return null;
  if (lifecycle.length > 0 && lifecycle[lifecycle.length - 1]?.toStatus !== value.status) return null;
  const revision = value.revision == null ? 1 : value.revision;
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) return null;
  const confirmedAt = optionalIso(value.confirmedAt);
  const dismissedAt = optionalIso(value.dismissedAt);
  const closedAt = optionalIso(value.closedAt);
  const reopenedAt = optionalIso(value.reopenedAt);
  if (confirmedAt === "invalid" || dismissedAt === "invalid" || closedAt === "invalid" || reopenedAt === "invalid") return null;
  if (value.outcomeVerified === true) return null;
  const closureReason = parseReason(value.closureReason);
  const dismissalReason = parseReason(value.dismissalReason);
  const reopenReason = parseReason(value.reopenReason);
  if (closureReason === "invalid" || dismissalReason === "invalid" || reopenReason === "invalid") return null;
  if (typeof value.createdAt !== "string" || !validIso(value.createdAt)) return null;
  if (typeof value.updatedAt !== "string" || !validIso(value.updatedAt)) return null;
  const links = value.links;
  if (!Array.isArray(links.objects) || !Array.isArray(links.kpiContexts) || !Array.isArray(links.goals)) return null;
  if (!Array.isArray(links.keyResults) || !Array.isArray(links.evidence)) return null;
  if (!Array.isArray(links.investigations) || !Array.isArray(links.scenarios) || !Array.isArray(links.decisions)) return null;
  if (links.investigations.some((entry) => typeof entry !== "string")) return null;
  if (links.scenarios.some((entry) => typeof entry !== "string")) return null;
  if (links.decisions.some((entry) => typeof entry !== "string")) return null;
  const objects = links.objects.map((entry) => parseObjectLink(entry, value.problemId as string, value.createdAt as string));
  const kpiContexts = links.kpiContexts.map((entry) => parseKpiLink(entry, value.problemId as string, value.createdAt as string));
  const goals = links.goals.map((entry) => parseGoalLink(entry, value.problemId as string, value.createdAt as string));
  const keyResults = links.keyResults.map((entry) => parseKeyResultLink(entry, value.problemId as string, value.createdAt as string));
  const evidence = links.evidence.map((entry) => parseEvidenceLink(entry, value.problemId as string, value.createdAt as string));
  if (objects.some((entry) => entry == null) || kpiContexts.some((entry) => entry == null)) return null;
  if (goals.some((entry) => entry == null) || keyResults.some((entry) => entry == null) || evidence.some((entry) => entry == null)) return null;
  const objectLinks = objects as ProblemObjectLink[];
  const kpiLinks = kpiContexts as ProblemKpiLink[];
  const goalLinks = goals as ProblemGoalLink[];
  const keyResultLinks = keyResults as ProblemKeyResultLink[];
  const evidenceLinks = evidence as ProblemEvidenceLink[];
  if (!uniqueIds(objectLinks.map((entry) => entry.relationshipId))) return null;
  if (!uniqueIds(kpiLinks.map((entry) => entry.relationshipId))) return null;
  if (!uniqueIds([...objectLinks.map((entry) => entry.relationshipId), ...kpiLinks.map((entry) => entry.relationshipId)])) return null;
  return cloneProblem({
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    problemId: value.problemId,
    workspaceId: value.workspaceId,
    deckId: value.deckId,
    title: typeof value.title === "string" ? value.title : null,
    statement: value.statement,
    description: typeof value.description === "string" ? value.description : null,
    source: "MANAGER_REPORTED",
    status: value.status as ProblemStatus,
    evidenceStatus: "MISSING",
    detectedAt: null,
    confirmedAt,
    confirmedByLabel: null,
    ownerLabel: null,
    severity: null,
    urgency: null,
    closureReason,
    dismissalReason,
    reopenReason,
    dismissedAt,
    closedAt,
    reopenedAt,
    outcomeVerified: false,
    revision,
    lifecycle,
    links: {
      objects: objectLinks,
      kpiContexts: kpiLinks,
      goals: goalLinks,
      keyResults: keyResultLinks,
      evidence: evidenceLinks,
      investigations: links.investigations as string[],
      scenarios: links.scenarios as string[],
      decisions: links.decisions as string[],
    },
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  });
}

function parseSnapshot(raw: string): Snapshot | ProblemFailure {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return "corrupt";
  }
  if (parsed == null || typeof parsed !== "object") return "corrupt";
  const body = parsed as Snapshot;
  if (body.identity !== PROBLEM_IDENTITY) return "corrupt";
  if (body.schemaVersion !== PROBLEM_SCHEMA_VERSION) return "unsupported-version";
  if (body.workspaces == null || typeof body.workspaces !== "object") return "corrupt";
  const workspaces: Record<string, Bucket> = {};
  for (const [workspaceId, bucket] of Object.entries(body.workspaces)) {
    if (bucket == null || typeof bucket !== "object" || !Array.isArray(bucket.problems)) return "corrupt";
    if (typeof bucket.next !== "number") return "corrupt";
    const operations = parseOperations(bucket.operations);
    if (bucket.nextLink != null && typeof bucket.nextLink !== "number") return "corrupt";
    const problems = bucket.problems.map(parseProblem);
    if (operations == null || problems.some((problem) => problem == null)) return "corrupt";
    workspaces[workspaceId] = Object.freeze({
      next: bucket.next,
      nextLink: typeof bucket.nextLink === "number" ? bucket.nextLink : 1,
      problems: Object.freeze(problems as CanonicalProblem[]),
      operations,
    });
  }
  return Object.freeze({
    identity: PROBLEM_IDENTITY,
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    workspaces: Object.freeze(workspaces),
  });
}

function hydrate(): ProblemFailure | null {
  if (hydrated) return authority === "ready" || authority === "empty" ? null : authority;
  hydrated = true;
  const current = storage();
  if (!current) {
    authority = "storage-failed";
    snapshot = emptySnapshot();
    return "storage-unavailable";
  }
  let raw: string | null;
  try {
    raw = current.getItem(PROBLEM_STORAGE_KEY);
  } catch {
    authority = "storage-failed";
    snapshot = emptySnapshot();
    baseRaw = null;
    return "storage-failed";
  }
  baseRaw = raw;
  if (raw == null) {
    authority = "empty";
    snapshot = emptySnapshot();
    return null;
  }
  const parsed = parseSnapshot(raw);
  if (typeof parsed === "string") {
    authority = parsed === "unsupported-version" ? "unsupported-version" : "corrupt";
    snapshot = emptySnapshot();
    return parsed;
  }
  snapshot = parsed;
  authority = "ready";
  return null;
}

function readFailure(): ProblemFailure | null {
  const failure = hydrate();
  if (failure) return failure;
  if (authority === "corrupt") return "corrupt";
  if (authority === "unsupported-version") return "unsupported-version";
  if (authority === "storage-failed") return "storage-failed";
  return null;
}

function scope(workspaceId: string, deckId: string): ProblemFailure | null {
  const workspace = workspaceId.trim();
  const deck = deckId.trim();
  if (workspace.length === 0) return "invalid-workspace";
  if (deck.length === 0) return "invalid-deck";
  if (isProtectedDemoWorkspaceId(workspace) || isDemoProfileId(workspace)) return "protected-workspace";
  const verdict = evaluateWorkspaceAuthority(workspace);
  if (!verdict.ok) return verdict.reason === "deletion-in-progress" ? "deletion-in-progress" : "invalid-workspace";
  if (workspaceMutationsBlocked(workspace)) return "deletion-in-progress";
  const decks = listWorkspaceDecks(workspace);
  if (!decks.some((entry) => entry.deckId === deck && entry.status === "ACTIVE")) return "invalid-deck";
  return null;
}

function fingerprint(input: Readonly<{ title: string | null; statement: string; description: string | null }>): string {
  return JSON.stringify(input);
}

export function validateProblemProposalInput(input: ProblemProposalInput): ProblemResult<Readonly<{
  workspaceId: string;
  deckId: string;
  title: string | null;
  statement: string;
  description: string | null;
  operationId: string;
  now: string;
}>> {
  if (input == null || typeof input !== "object") return Object.freeze({ ok: false, reason: "invalid-attribute" });
  if (input.status !== undefined) return Object.freeze({ ok: false, reason: "unauthorized-status" });
  if (input.confirmedAt !== undefined || input.confirmedByLabel !== undefined || input.severity !== undefined || input.urgency !== undefined || input.ownerLabel !== undefined) {
    return Object.freeze({ ok: false, reason: "confirmation-metadata" });
  }
  if (input.problemId !== undefined || input.workspaceIdOverride !== undefined || input.deckIdOverride !== undefined) {
    return Object.freeze({ ok: false, reason: "ownership-override" });
  }
  if (input.source !== undefined && input.source !== "MANAGER_REPORTED") {
    return Object.freeze({ ok: false, reason: "unsupported-source" });
  }
  const operationId = typeof input.operationId === "string" ? input.operationId.trim() : "";
  if (operationId.length === 0 || operationId.length > OPERATION_LIMIT) return Object.freeze({ ok: false, reason: "invalid-operation" });
  if (typeof input.statement !== "string") return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const statement = endsTrimmed(input.statement);
  if (statement.length === 0) return Object.freeze({ ok: false, reason: "missing-statement" });
  if (statement.length > TEXT_LIMIT) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const title = textField(input.title, TITLE_LIMIT);
  if (title === "invalid") return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const description = textField(input.description, TEXT_LIMIT);
  if (description === "invalid") return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const now = input.now ?? new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const bounded = scope(input.workspaceId, input.deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  return Object.freeze({
    ok: true,
    value: Object.freeze({
      workspaceId: input.workspaceId.trim(),
      deckId: input.deckId.trim(),
      title,
      statement,
      description,
      operationId,
      now,
    }),
  });
}

function operationKey(deckId: string, operationId: string): string {
  return `${deckId}\u0000${operationId}`;
}

export function createProblemProposal(input: ProblemProposalInput): ProblemResult<CanonicalProblem> {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return Object.freeze({ ok: false, reason: coordination });
  const validated = validateProblemProposalInput(input);
  if (!validated.ok) return validated;
  const failure = readFailure();
  if (failure) return Object.freeze({ ok: false, reason: failure });
  const current = storage();
  if (!current) return Object.freeze({ ok: false, reason: "storage-unavailable" });
  let raw: string | null;
  try {
    raw = current.getItem(PROBLEM_STORAGE_KEY);
  } catch {
    return Object.freeze({ ok: false, reason: "storage-failed" });
  }
  if (raw !== baseRaw) {
    hydrated = false;
    return Object.freeze({ ok: false, reason: "revision-conflict" });
  }
  const { workspaceId, deckId, title, statement, description, operationId, now } = validated.value;
  const mark = fingerprint({ title, statement, description });
  const bucket = snapshot.workspaces[workspaceId] ?? emptyBucket();
  const key = operationKey(deckId, operationId);
  const existing = bucket.operations[key];
  if (existing) {
    if (existing.fingerprint !== mark) return Object.freeze({ ok: false, reason: "operation-conflict" });
    const found = bucket.problems.find((problem) => problem.problemId === existing.problemId);
    if (!found) return Object.freeze({ ok: false, reason: "corrupt" });
    return Object.freeze({ ok: true, value: cloneProblem(found), replayed: true });
  }
  const problem = cloneProblem(Object.freeze({
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    problemId: `prb_${workspaceId}_${bucket.next}`,
    workspaceId,
    deckId,
    title,
    statement,
    description,
    source: "MANAGER_REPORTED" as const,
    status: "PROPOSED" as const,
    evidenceStatus: "MISSING" as const,
    detectedAt: null,
    confirmedAt: null,
    confirmedByLabel: null,
    ownerLabel: null,
    severity: null,
    urgency: null,
    closureReason: null,
    dismissalReason: null,
    reopenReason: null,
    dismissedAt: null,
    closedAt: null,
    reopenedAt: null,
    outcomeVerified: false as const,
    revision: 1,
    lifecycle: Object.freeze([Object.freeze({
      eventId: `prb_${workspaceId}_${bucket.next}:life:0`,
      sequence: 0,
      kind: "PROBLEM_PROPOSED" as const,
      operationId,
      fromStatus: null,
      toStatus: "PROPOSED" as const,
      at: now,
      reason: null,
      origin: "MANAGER" as const,
      revision: 1,
    })]),
    links: EMPTY_LINKS,
    createdAt: now,
    updatedAt: now,
  }));
  const nextBucket = Object.freeze({
    next: bucket.next + 1,
    nextLink: bucket.nextLink,
    problems: Object.freeze([...bucket.problems, problem]),
    operations: Object.freeze({ ...bucket.operations, [key]: Object.freeze({ problemId: problem.problemId, fingerprint: mark, action: "create" as const }) }),
  });
  const next = Object.freeze({
    identity: PROBLEM_IDENTITY,
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: nextBucket }),
  });
  const encoded = JSON.stringify(next);
  try {
    current.setItem(PROBLEM_STORAGE_KEY, encoded);
    if (current.getItem(PROBLEM_STORAGE_KEY) !== encoded) return Object.freeze({ ok: false, reason: "storage-failed" });
  } catch {
    return Object.freeze({ ok: false, reason: "storage-failed" });
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  hydrated = true;
  notifyProblemRecords();
  return Object.freeze({ ok: true, value: cloneProblem(problem), replayed: false });
}

export function getCanonicalProblem(workspaceId: string, deckId: string, problemId: string): ProblemResult<CanonicalProblem> {
  const bounded = scope(workspaceId, deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const failure = readFailure();
  if (failure) return Object.freeze({ ok: false, reason: failure });
  const found = snapshot.workspaces[workspaceId.trim()]?.problems.find((problem) => problem.problemId === problemId && problem.deckId === deckId.trim());
  if (!found) return Object.freeze({ ok: false, reason: "missing" });
  return Object.freeze({ ok: true, value: cloneProblem(found) });
}

export type ProblemWorkspaceBucket = Bucket;

export function exportProblemWorkspace(workspaceId: string): ProblemWorkspaceBucket {
  hydrate();
  return snapshot.workspaces[workspaceId] ?? emptyBucket();
}

export function installHostedProblemWorkspace(input: {
  readonly workspaceId: string;
  readonly bucket: unknown;
}): ProblemResult<ProblemWorkspaceBucket> {
  const workspaceId = input.workspaceId.trim();
  if (workspaceId.length === 0) return Object.freeze({ ok: false, reason: "invalid-workspace" });
  const failure = hydrate();
  if (failure && failure !== "storage-unavailable") return Object.freeze({ ok: false, reason: failure });
  if (input.bucket == null || typeof input.bucket !== "object") return Object.freeze({ ok: false, reason: "corrupt" });
  const rawBucket = input.bucket as Bucket;
  if (!Array.isArray(rawBucket.problems) || typeof rawBucket.next !== "number") return Object.freeze({ ok: false, reason: "corrupt" });
  const operations = parseOperations(rawBucket.operations);
  const problems = rawBucket.problems.map(parseProblem);
  if (operations == null || problems.some((problem) => problem == null || problem.workspaceId !== workspaceId)) {
    return Object.freeze({ ok: false, reason: "corrupt" });
  }
  const nextBucket = Object.freeze({
    next: rawBucket.next,
    nextLink: typeof rawBucket.nextLink === "number" ? rawBucket.nextLink : 1,
    problems: Object.freeze(problems as CanonicalProblem[]),
    operations,
  });
  const current = storage();
  if (!current) return Object.freeze({ ok: false, reason: "storage-unavailable" });
  const next = Object.freeze({
    identity: PROBLEM_IDENTITY,
    schemaVersion: PROBLEM_SCHEMA_VERSION,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: nextBucket }),
  });
  const write = persistSnapshot(next, current);
  if (write) return Object.freeze({ ok: false, reason: write });
  return Object.freeze({ ok: true, value: nextBucket });
}

export function listCanonicalProblems(workspaceId: string, deckId: string): ProblemResult<readonly CanonicalProblem[]> {
  const bounded = scope(workspaceId, deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const failure = readFailure();
  if (failure) return Object.freeze({ ok: false, reason: failure });
  const problems = snapshot.workspaces[workspaceId.trim()]?.problems.filter((problem) => problem.deckId === deckId.trim()) ?? [];
  return Object.freeze({ ok: true, value: Object.freeze(problems.map(cloneProblem)) });
}

export type ProblemRelationshipChange =
  | Readonly<{ op: "link-object"; canonicalObjectId: string; reason?: string | null }>
  | Readonly<{ op: "unlink-object"; canonicalObjectId: string }>
  | Readonly<{ op: "link-kpi"; canonicalObjectId: string; kpiId: string; period?: string | null; reason?: string | null }>
  | Readonly<{ op: "unlink-kpi"; canonicalObjectId: string; kpiId: string; period?: string | null }>
  | Readonly<{ op: "link-goal"; goalId: string; reason?: string | null }>
  | Readonly<{ op: "unlink-goal"; goalId: string }>
  | Readonly<{ op: "link-key-result"; resultId: string; reason?: string | null }>
  | Readonly<{ op: "unlink-key-result"; resultId: string }>
  | Readonly<{ op: "link-evidence"; datasetId: string; revisionId?: string | null; reason?: string | null }>
  | Readonly<{ op: "unlink-evidence"; datasetId: string; revisionId: string }>;

export type ProblemRelationshipMutation = Readonly<{
  problem: CanonicalProblem;
  relationshipId: string | null;
  removed: boolean;
  replayed: boolean;
}>;

export type ProblemEvidenceAvailability = "MISSING" | "AVAILABLE_REFERENCE" | "STALE" | "UNAVAILABLE";

export type ProblemContext = Readonly<{
  problemId: string;
  statement: string;
  status: ProblemStatus;
  workspaceId: string;
  deckId: string;
  evidenceStatus: "MISSING";
  confirmedAt: string | null;
  dismissedAt: string | null;
  closedAt: string | null;
  reopenedAt: string | null;
  closureReason: string | null;
  dismissalReason: string | null;
  reopenReason: string | null;
  outcomeVerified: false;
  revision: number;
  evidenceAvailability: ProblemEvidenceAvailability;
  explicitObjects: readonly ResolvedProblemRelationship<ProblemObjectLink>[];
  derivedObjects: readonly ResolvedProblemRelationship<ProblemObjectLink>[];
  kpiContexts: readonly ResolvedProblemRelationship<ProblemKpiLink>[];
  explicitGoals: readonly ResolvedProblemRelationship<ProblemGoalLink>[];
  derivedGoals: readonly ResolvedProblemRelationship<ProblemGoalLink>[];
  keyResults: readonly ResolvedProblemRelationship<ProblemKeyResultLink>[];
  evidence: readonly ResolvedProblemRelationship<ProblemEvidenceLink>[];
}>;

export type ProblemReverseHit = Readonly<{
  problemId: string;
  problemStatus: ProblemStatus;
  validity: ProblemLinkValidity;
  provenance: "EXPLICIT" | "DERIVED" | "BOTH";
}>;

type LinkDraft = {
  problem: CanonicalProblem;
  nextLink: number;
  changed: boolean;
  relationshipId: string | null;
  removed: boolean;
  replayed: boolean;
};

function optionalReason(value: string | null | undefined): string | null | "invalid-attribute" {
  if (value == null) return null;
  const parsed = parseReason(value);
  return parsed === "invalid" ? "invalid-attribute" : parsed;
}

function objectOwner(canonicalObjectId: string): string | null {
  const encoded = /^org:([^:]+):/.exec(canonicalObjectId);
  return encoded ? decodeURIComponent(encoded[1] ?? "") : null;
}

function objectTarget(workspaceId: string, deckId: string, canonicalObjectId: string): ProblemFailure | null {
  const owner = objectOwner(canonicalObjectId);
  if (owner && owner !== workspaceId) {
    return isProtectedDemoWorkspaceId(owner) || isDemoProfileId(owner) ? "demo-fixture" : "cross-workspace";
  }
  if (!owner && (canonicalObjectId.startsWith("ctx-") || canonicalObjectId.startsWith("demo"))) return "demo-fixture";
  const object = getCanonicalObject(workspaceId, canonicalObjectId);
  if (!object || object.workspaceId !== workspaceId) return "missing-target";
  if (object.lifecycleStatus !== "ACTIVE") return "inactive-target";
  if (!object.deckIds.includes(deckId)) return "out-of-scope";
  return null;
}

function kpiTarget(workspaceId: string, deckId: string, canonicalObjectId: string, kpiId: string, period: string | null): ProblemFailure | null {
  const objectFailure = objectTarget(workspaceId, deckId, canonicalObjectId);
  if (objectFailure) return objectFailure;
  if (period != null && !validPeriod(period)) return "invalid-period";
  if (!getExecutiveOperationsKpiDefinitions().some((entry) => entry.id === kpiId)) return "unknown-kpi";
  const selection = getCanonicalObjectKpiSelection(workspaceId, canonicalObjectId);
  if (!selection?.kpiIds.includes(kpiId)) return "kpi-not-approved";
  return null;
}

function goalTarget(workspaceId: string, deckId: string, goalId: string): ProblemFailure | null {
  if (goalId.trim().length === 0) return "missing-target";
  const goal = listDecisionGoals(workspaceId, deckId).find((entry) => entry.goalId === goalId);
  if (!goal || goal.workspaceId !== workspaceId || goal.deckId !== deckId) return "out-of-scope";
  if (goal.lifecycleStatus !== "ACTIVE") return "inactive-target";
  return null;
}

function keyResultTarget(workspaceId: string, deckId: string, resultId: string): { failure: ProblemFailure } | { value: DecisionGoalKeyResult } {
  if (resultId.trim().length === 0) return { failure: "missing-target" as const };
  const found = listDecisionGoalKeyResults({ workspaceId, deckId }).find((entry) => entry.resultId === resultId);
  if (!found || found.workspaceId !== workspaceId || found.deckId !== deckId) return { failure: "out-of-scope" as const };
  const goalFailure = goalTarget(workspaceId, deckId, found.goalId);
  if (goalFailure) return { failure: goalFailure };
  const keyResult = getWorkspaceKeyResult(workspaceId, found.keyResultId);
  if (!keyResult) return { failure: "missing-target" as const };
  return { value: found };
}

function evidenceTarget(workspaceId: string, deckId: string, datasetId: string, revisionId: string | null): ProblemFailure | { revisionId: string } {
  const dataset = datasetId.trim();
  if (dataset.length === 0) return "unknown-source";
  if (dataset.endsWith(".csv") || dataset.includes("/") || dataset.includes("\\")) return "filename-only";
  const imported = getCsvRealDataImport(workspaceId, dataset);
  if (!imported || imported.workspaceId !== workspaceId || imported.sourceContextId !== dataset) return "unknown-source";
  const assigned = listDeckDatasetReferences(workspaceId, deckId).some((entry) => entry.datasetId === dataset);
  if (!assigned) return "evidence-unassigned";
  if (revisionId != null && revisionId !== imported.importId) return "invalid-revision";
  return { revisionId: imported.importId };
}

function objectValidity(workspaceId: string, deckId: string, canonicalObjectId: string): { validity: ProblemLinkValidity; validityReason: string | null } {
  const failure = objectTarget(workspaceId, deckId, canonicalObjectId);
  if (!failure) return { validity: "active", validityReason: null };
  return { validity: "unavailable", validityReason: failure };
}

function kpiContinuity(workspaceId: string, link: ProblemKpiLink): { blocked: boolean; unverified: boolean; generation: number | null } {
  const authority = canonicalObjectKpiSelectionAuthority();
  if (authority === "corrupt" || authority === "unsupported-version") return { blocked: false, unverified: true, generation: link.approvalGeneration };
  const tracked = getKpiApprovalContinuity(workspaceId, link.canonicalObjectId, link.kpiId);
  if (tracked.status === "unverified") return { blocked: false, unverified: true, generation: link.approvalGeneration };
  if (tracked.status !== "tracked") return { blocked: false, unverified: false, generation: null };
  const interrupted = tracked.continuity.withdrawals > 0 && (link.approvalGeneration == null || link.approvalGeneration !== tracked.continuity.generation);
  const rebound = link.approvalGeneration != null && link.approvalGeneration !== tracked.continuity.generation;
  return { blocked: interrupted || rebound || !tracked.continuity.approved, unverified: false, generation: tracked.continuity.generation };
}

function kpiValidity(workspaceId: string, deckId: string, link: ProblemKpiLink): { validity: ProblemLinkValidity; validityReason: string | null } {
  if (link.lifecycle === "ARCHIVED") return { validity: "archived", validityReason: link.archiveReason ?? "KPI_APPROVAL_WITHDRAWN" };
  const continuity = kpiContinuity(workspaceId, link);
  if (continuity.unverified) return { validity: "unavailable", validityReason: "target-unverified" };
  if (continuity.blocked) return { validity: "archived", validityReason: "KPI_APPROVAL_WITHDRAWN" };
  const failure = kpiTarget(workspaceId, deckId, link.canonicalObjectId, link.kpiId, link.period);
  if (!failure) return { validity: "active", validityReason: null };
  return { validity: "unavailable", validityReason: failure === "kpi-not-approved" ? "kpi-approval-removed" : failure };
}

function goalValidity(workspaceId: string, deckId: string, goalId: string): { validity: ProblemLinkValidity; validityReason: string | null } {
  const goal = listDecisionGoals(workspaceId, deckId).find((entry) => entry.goalId === goalId);
  if (!goal) return { validity: "unavailable", validityReason: "missing-target" };
  if (goal.lifecycleStatus === "ARCHIVED") return { validity: "archived", validityReason: "goal-archived" };
  if (goal.lifecycleStatus !== "ACTIVE") return { validity: "unavailable", validityReason: "inactive-target" };
  return { validity: "active", validityReason: null };
}

function keyResultValidity(workspaceId: string, deckId: string, link: ProblemKeyResultLink): { validity: ProblemLinkValidity; validityReason: string | null } {
  const found = listDecisionGoalKeyResults({ workspaceId, deckId }).find((entry) => entry.resultId === link.resultId);
  if (!found || found.goalId !== link.goalId || found.keyResultId !== link.keyResultId) {
    return { validity: "unavailable", validityReason: "missing-target" };
  }
  if (!getWorkspaceKeyResult(workspaceId, link.keyResultId)) return { validity: "unavailable", validityReason: "missing-target" };
  const goal = goalValidity(workspaceId, deckId, link.goalId);
  if (goal.validity !== "active") return goal;
  return { validity: "active", validityReason: null };
}

function evidenceValidity(workspaceId: string, deckId: string, link: ProblemEvidenceLink): { validity: ProblemLinkValidity; validityReason: string | null } {
  if (link.lifecycle === "ARCHIVED") return { validity: "archived", validityReason: link.archiveReason };
  const imported = getCsvRealDataImport(workspaceId, link.datasetId);
  if (!imported || imported.workspaceId !== workspaceId) return { validity: "unavailable", validityReason: "removed-evidence" };
  const assigned = listDeckDatasetReferences(workspaceId, deckId).some((entry) => entry.datasetId === link.datasetId);
  if (!assigned) return { validity: "unavailable", validityReason: "evidence-unassigned" };
  if (imported.importId !== link.revisionId) return { validity: "stale", validityReason: "revision-mismatch" };
  return { validity: "active", validityReason: null };
}

function resolved<T>(relationship: T, validity: { validity: ProblemLinkValidity; validityReason: string | null }, provenance: "EXPLICIT" | "DERIVED"): ResolvedProblemRelationship<T> {
  return Object.freeze({ relationship, ...validity, provenance });
}

function replaceProblem(bucket: Bucket, problem: CanonicalProblem, nextLink: number): Bucket {
  return Object.freeze({
    ...bucket,
    nextLink,
    problems: Object.freeze(bucket.problems.map((entry) => entry.problemId === problem.problemId ? problem : entry)),
  });
}

function managerLifecycle(relationshipId: string, now: string, generation: number | null = null): ProblemLinkLifecycle {
  return Object.freeze({
    lifecycle: "ACTIVE",
    archivedAt: null,
    archiveReason: null,
    archiveOrigin: null,
    restoredAt: null,
    history: Object.freeze([Object.freeze({
      transitionId: `${relationshipId}:created`,
      kind: "CREATED" as const,
      reason: null,
      at: now,
      origin: "MANAGER" as const,
      generation,
    })]),
  });
}

function archiveRow<T extends ProblemLinkLifecycle & { updatedAt: string }>(
  link: T,
  reason: ProblemArchiveReason,
  origin: "INTEGRITY" | "MANAGER",
  now: string,
  generation: number | null,
  transitionId: string,
): T {
  if (link.history.some((entry) => entry.kind === "ARCHIVED" && entry.reason === reason && entry.generation === generation)) return link;
  return Object.freeze({
    ...link,
    lifecycle: "ARCHIVED",
    archivedAt: now,
    archiveReason: reason,
    archiveOrigin: origin,
    updatedAt: now,
    history: Object.freeze([...link.history, Object.freeze({
      transitionId,
      kind: "ARCHIVED" as const,
      reason,
      at: now,
      origin,
      generation,
    })]),
  });
}

function relationshipEditingAllowed(status: ProblemStatus): boolean {
  return status === "PROPOSED" || status === "CONFIRMED" || status === "REOPENED";
}

function repeatsExistingRelationship(problem: CanonicalProblem, change: ProblemRelationshipChange): boolean {
  if (change.op === "link-object") {
    const existing = problem.links.objects.find((entry) => entry.canonicalObjectId === change.canonicalObjectId);
    return existing != null && existing.lifecycle !== "ARCHIVED";
  }
  if (change.op === "unlink-object") return !problem.links.objects.some((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.lifecycle === "ACTIVE");
  if (change.op === "link-kpi") {
    const period = change.period ?? null;
    const existing = problem.links.kpiContexts.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.kpiId === change.kpiId && entry.period === period);
    return existing != null && existing.lifecycle === "ACTIVE" && !kpiContinuity(problem.workspaceId, existing).blocked;
  }
  if (change.op === "unlink-kpi") {
    const period = change.period ?? null;
    return !problem.links.kpiContexts.some((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.kpiId === change.kpiId && entry.period === period && entry.lifecycle === "ACTIVE");
  }
  if (change.op === "link-goal") {
    const existing = problem.links.goals.find((entry) => entry.goalId === change.goalId);
    return existing != null && existing.lifecycle !== "ARCHIVED";
  }
  if (change.op === "unlink-goal") return !problem.links.goals.some((entry) => entry.goalId === change.goalId && entry.lifecycle === "ACTIVE");
  if (change.op === "link-key-result") {
    const existing = problem.links.keyResults.find((entry) => entry.resultId === change.resultId);
    return existing != null && existing.lifecycle !== "ARCHIVED";
  }
  if (change.op === "unlink-key-result") return !problem.links.keyResults.some((entry) => entry.resultId === change.resultId && entry.lifecycle === "ACTIVE");
  if (change.op === "link-evidence") {
    const existing = problem.links.evidence.find((entry) => entry.datasetId === change.datasetId && entry.lifecycle !== "ARCHIVED");
    return existing != null;
  }
  return !problem.links.evidence.some((entry) => entry.datasetId === change.datasetId && entry.revisionId === change.revisionId && entry.lifecycle === "ACTIVE");
}

function applyChange(draft: LinkDraft, change: ProblemRelationshipChange, now: string): ProblemFailure | LinkDraft {
  const problem = draft.problem;
  if (!relationshipEditingAllowed(problem.status) && !repeatsExistingRelationship(problem, change)) return "unsupported-lifecycle";
  if (change.op === "link-object") {
    const failure = objectTarget(problem.workspaceId, problem.deckId, change.canonicalObjectId);
    if (failure) return failure;
    const reason = optionalReason(change.reason);
    if (reason === "invalid-attribute") return reason;
    const existing = problem.links.objects.find((entry) => entry.canonicalObjectId === change.canonicalObjectId);
    if (existing?.lifecycle === "ARCHIVED") return "restoration-required";
    if (existing) return { ...draft, relationshipId: existing.relationshipId, removed: false, replayed: true };
    const relationshipId = `prl_${problem.workspaceId}_${draft.nextLink}`;
    const link: ProblemObjectLink = Object.freeze({
      relationshipId, canonicalObjectId: change.canonicalObjectId, origin: PROBLEM_RELATIONSHIP_ORIGIN, reason, createdAt: now, updatedAt: now,
      ...managerLifecycle(relationshipId, now),
    });
    return {
      problem: cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, objects: [...problem.links.objects, link] } }),
      nextLink: draft.nextLink + 1,
      changed: true,
      relationshipId,
      removed: false,
      replayed: false,
    };
  }
  if (change.op === "unlink-object") {
    const existing = problem.links.objects.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.lifecycle === "ACTIVE");
    if (!existing) return { ...draft, relationshipId: null, removed: false, replayed: true };
    const archived = archiveRow(existing, "MANAGER_UNLINKED", "MANAGER", now, null, `${existing.relationshipId}:manager:${existing.history.length}`);
    return {
      problem: cloneProblem({
        ...problem,
        updatedAt: now,
        links: { ...problem.links, objects: problem.links.objects.map((entry) => entry.relationshipId === existing.relationshipId ? archived : entry) },
      }),
      nextLink: draft.nextLink,
      changed: true,
      relationshipId: existing.relationshipId,
      removed: true,
      replayed: false,
    };
  }
  if (change.op === "link-kpi") {
    const period = change.period ?? null;
    const failure = kpiTarget(problem.workspaceId, problem.deckId, change.canonicalObjectId, change.kpiId, period);
    if (failure) return failure;
    const reason = optionalReason(change.reason);
    if (reason === "invalid-attribute") return reason;
    const existing = problem.links.kpiContexts.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.kpiId === change.kpiId && entry.period === period);
    if (existing?.lifecycle === "ARCHIVED" || (existing && kpiContinuity(problem.workspaceId, existing).blocked)) return "restoration-required";
    if (existing) return { ...draft, relationshipId: existing.relationshipId, removed: false, replayed: true };
    const relationshipId = `prl_${problem.workspaceId}_${draft.nextLink}`;
    const tracked = getKpiApprovalContinuity(problem.workspaceId, change.canonicalObjectId, change.kpiId);
    const approvalGeneration = tracked.status === "tracked" ? tracked.continuity.generation : null;
    const link: ProblemKpiLink = Object.freeze({
      relationshipId, canonicalObjectId: change.canonicalObjectId, kpiId: change.kpiId, period, approvalGeneration, origin: PROBLEM_RELATIONSHIP_ORIGIN, reason, createdAt: now, updatedAt: now,
      ...managerLifecycle(relationshipId, now, approvalGeneration),
    });
    return {
      problem: cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, kpiContexts: [...problem.links.kpiContexts, link] } }),
      nextLink: draft.nextLink + 1,
      changed: true,
      relationshipId,
      removed: false,
      replayed: false,
    };
  }
  if (change.op === "unlink-kpi") {
    const period = change.period ?? null;
    const existing = problem.links.kpiContexts.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.kpiId === change.kpiId && entry.period === period && entry.lifecycle === "ACTIVE");
    if (!existing) return { ...draft, relationshipId: null, removed: false, replayed: true };
    const archived = archiveRow(existing, "MANAGER_UNLINKED", "MANAGER", now, existing.approvalGeneration, `${existing.relationshipId}:manager:${existing.history.length}`);
    return {
      problem: cloneProblem({
        ...problem,
        updatedAt: now,
        links: { ...problem.links, kpiContexts: problem.links.kpiContexts.map((entry) => entry.relationshipId === existing.relationshipId ? archived : entry) },
      }),
      nextLink: draft.nextLink,
      changed: true,
      relationshipId: existing.relationshipId,
      removed: true,
      replayed: false,
    };
  }
  if (change.op === "link-goal") {
    const failure = goalTarget(problem.workspaceId, problem.deckId, change.goalId);
    if (failure) return failure;
    const reason = optionalReason(change.reason);
    if (reason === "invalid-attribute") return reason;
    const existing = problem.links.goals.find((entry) => entry.goalId === change.goalId);
    if (existing?.lifecycle === "ARCHIVED") return "restoration-required";
    if (existing) return { ...draft, relationshipId: existing.relationshipId, removed: false, replayed: true };
    const relationshipId = `prl_${problem.workspaceId}_${draft.nextLink}`;
    const link: ProblemGoalLink = Object.freeze({
      relationshipId, goalId: change.goalId, origin: PROBLEM_RELATIONSHIP_ORIGIN, reason, createdAt: now, updatedAt: now,
      ...managerLifecycle(relationshipId, now),
    });
    return {
      problem: cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, goals: [...problem.links.goals, link] } }),
      nextLink: draft.nextLink + 1,
      changed: true,
      relationshipId,
      removed: false,
      replayed: false,
    };
  }
  if (change.op === "unlink-goal") {
    const existing = problem.links.goals.find((entry) => entry.goalId === change.goalId && entry.lifecycle === "ACTIVE");
    if (!existing) return { ...draft, relationshipId: null, removed: false, replayed: true };
    const archived = archiveRow(existing, "MANAGER_UNLINKED", "MANAGER", now, null, `${existing.relationshipId}:manager:${existing.history.length}`);
    return {
      problem: cloneProblem({
        ...problem,
        updatedAt: now,
        links: { ...problem.links, goals: problem.links.goals.map((entry) => entry.relationshipId === existing.relationshipId ? archived : entry) },
      }),
      nextLink: draft.nextLink,
      changed: true,
      relationshipId: existing.relationshipId,
      removed: true,
      replayed: false,
    };
  }
  if (change.op === "link-key-result") {
    const target = keyResultTarget(problem.workspaceId, problem.deckId, change.resultId);
    if ("failure" in target) return target.failure;
    const reason = optionalReason(change.reason);
    if (reason === "invalid-attribute") return reason;
    const existing = problem.links.keyResults.find((entry) => entry.resultId === change.resultId);
    if (existing?.lifecycle === "ARCHIVED") return "restoration-required";
    if (existing) return { ...draft, relationshipId: existing.relationshipId, removed: false, replayed: true };
    const relationshipId = `prl_${problem.workspaceId}_${draft.nextLink}`;
    const link: ProblemKeyResultLink = Object.freeze({
      relationshipId,
      resultId: target.value.resultId,
      goalId: target.value.goalId,
      keyResultId: target.value.keyResultId,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason,
      createdAt: now,
      updatedAt: now,
      ...managerLifecycle(relationshipId, now),
    });
    return {
      problem: cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, keyResults: [...problem.links.keyResults, link] } }),
      nextLink: draft.nextLink + 1,
      changed: true,
      relationshipId,
      removed: false,
      replayed: false,
    };
  }
  if (change.op === "unlink-key-result") {
    const existing = problem.links.keyResults.find((entry) => entry.resultId === change.resultId && entry.lifecycle === "ACTIVE");
    if (!existing) return { ...draft, relationshipId: null, removed: false, replayed: true };
    const archived = archiveRow(existing, "MANAGER_UNLINKED", "MANAGER", now, null, `${existing.relationshipId}:manager:${existing.history.length}`);
    return {
      problem: cloneProblem({
        ...problem,
        updatedAt: now,
        links: { ...problem.links, keyResults: problem.links.keyResults.map((entry) => entry.relationshipId === existing.relationshipId ? archived : entry) },
      }),
      nextLink: draft.nextLink,
      changed: true,
      relationshipId: existing.relationshipId,
      removed: true,
      replayed: false,
    };
  }
  if (change.op === "link-evidence") {
    const target = evidenceTarget(problem.workspaceId, problem.deckId, change.datasetId, change.revisionId ?? null);
    if (typeof target === "string") return target;
    const reason = optionalReason(change.reason);
    if (reason === "invalid-attribute") return reason;
    const existing = problem.links.evidence.find((entry) => entry.datasetId === change.datasetId.trim() && entry.revisionId === target.revisionId);
    if (existing?.lifecycle === "ARCHIVED") return "restoration-required";
    if (existing) return { ...draft, relationshipId: existing.relationshipId, removed: false, replayed: true };
    const relationshipId = `prl_${problem.workspaceId}_${draft.nextLink}`;
    const link: ProblemEvidenceLink = Object.freeze({
      relationshipId,
      datasetId: change.datasetId.trim(),
      revisionId: target.revisionId,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason,
      createdAt: now,
      updatedAt: now,
      ...managerLifecycle(relationshipId, now),
    });
    return {
      problem: cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, evidence: [...problem.links.evidence, link] } }),
      nextLink: draft.nextLink + 1,
      changed: true,
      relationshipId,
      removed: false,
      replayed: false,
    };
  }
  const existing = problem.links.evidence.find((entry) => entry.datasetId === change.datasetId && entry.revisionId === change.revisionId && entry.lifecycle === "ACTIVE");
  if (!existing) return { ...draft, relationshipId: null, removed: false, replayed: true };
  const archived = archiveRow(existing, "MANAGER_UNLINKED", "MANAGER", now, null, `${existing.relationshipId}:manager:${existing.history.length}`);
  return {
    problem: cloneProblem({
      ...problem,
      updatedAt: now,
      links: { ...problem.links, evidence: problem.links.evidence.map((entry) => entry.relationshipId === existing.relationshipId ? archived : entry) },
    }),
    nextLink: draft.nextLink,
    changed: true,
    relationshipId: existing.relationshipId,
    removed: true,
    replayed: false,
  };
}

function conflictingBatch(changes: readonly ProblemRelationshipChange[]): boolean {
  const keys = changes.map(changeKey);
  return keys.some((key, index) => {
    const first = keys.indexOf(key);
    if (first === index) return false;
    const left = changes[first]?.op.startsWith("unlink-") === true;
    const right = changes[index]?.op.startsWith("unlink-") === true;
    return left !== right;
  });
}

function changeKey(change: ProblemRelationshipChange): string {
  if (change.op === "link-object" || change.op === "unlink-object") return `object:${change.canonicalObjectId}`;
  if (change.op === "link-kpi" || change.op === "unlink-kpi") return `kpi:${change.canonicalObjectId}:${change.kpiId}:${change.period ?? ""}`;
  if (change.op === "link-goal" || change.op === "unlink-goal") return `goal:${change.goalId}`;
  if (change.op === "link-key-result" || change.op === "unlink-key-result") return `kr:${change.resultId}`;
  return `evidence:${change.datasetId}:${"revisionId" in change ? change.revisionId ?? "" : ""}`;
}

function prepareProblemWrite(): { current: Storage } | ProblemFailure {
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) return coordination;
  const failure = readFailure();
  if (failure) return failure;
  const current = storage();
  if (!current) return "storage-unavailable";
  let raw: string | null;
  try {
    raw = current.getItem(PROBLEM_STORAGE_KEY);
  } catch {
    return "storage-failed";
  }
  if (raw !== baseRaw) {
    hydrated = false;
    return "revision-conflict";
  }
  return { current };
}

function persistSnapshot(next: Snapshot, current: Storage): ProblemFailure | null {
  const encoded = JSON.stringify(next);
  try {
    current.setItem(PROBLEM_STORAGE_KEY, encoded);
    if (current.getItem(PROBLEM_STORAGE_KEY) !== encoded) return "storage-failed";
  } catch {
    return "storage-failed";
  }
  snapshot = next;
  baseRaw = encoded;
  authority = "ready";
  hydrated = true;
  notifyProblemRecords();
  return null;
}

const problemRecordListeners = new Set<() => void>();
let problemRecordVersion = 0;

function notifyProblemRecords(): void {
  problemRecordVersion += 1;
  for (const listener of problemRecordListeners) listener();
}

export function getProblemRecordVersion(): number {
  return problemRecordVersion;
}

/** Presentation may refresh after a successful Problem write. Listeners must not write. */
export function subscribeProblemRecords(listener: () => void): () => void {
  problemRecordListeners.add(listener);
  return () => {
    problemRecordListeners.delete(listener);
  };
}

export function applyProblemRelationships(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly problemId: string;
  readonly changes: readonly ProblemRelationshipChange[];
  readonly now?: string;
}): ProblemResult<ProblemRelationshipMutation> {
  const bounded = scope(input.workspaceId, input.deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const now = input.now ?? new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return Object.freeze({ ok: false, reason: prepared });
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const bucket = snapshot.workspaces[workspaceId];
  const problem = bucket?.problems.find((entry) => entry.problemId === input.problemId && entry.deckId === deckId);
  if (!problem || !bucket) return Object.freeze({ ok: false, reason: "missing" });
  if (conflictingBatch(input.changes)) {
    return Object.freeze({
      ok: false,
      reason: "batch-rejected",
      items: Object.freeze(input.changes.map((_, index) => Object.freeze({ index, ok: false as const, reason: "invalid-combination" as const }))),
    });
  }
  let draft: LinkDraft = { problem, nextLink: bucket.nextLink, changed: false, relationshipId: null, removed: false, replayed: false };
  const items: ProblemBatchItem[] = [];
  for (const [index, change] of input.changes.entries()) {
    const next = applyChange(draft, change, now);
    if (typeof next === "string") items.push(Object.freeze({ index, ok: false, reason: next }));
    else {
      draft = next;
      items.push(Object.freeze({ index, ok: true }));
    }
  }
  if (items.some((item) => !item.ok)) return Object.freeze({ ok: false, reason: "batch-rejected", items: Object.freeze(items) });
  if (!draft.changed) {
    return Object.freeze({
      ok: true,
      replayed: true,
      value: Object.freeze({ problem: cloneProblem(problem), relationshipId: draft.relationshipId, removed: draft.removed, replayed: true }),
    });
  }
  const storedProblem = cloneProblem({ ...draft.problem, revision: problem.revision + 1, updatedAt: now });
  const next = Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: replaceProblem(bucket, storedProblem, draft.nextLink) }),
  });
  const failure = persistSnapshot(next, prepared.current);
  if (failure) return Object.freeze({ ok: false, reason: failure });
  return Object.freeze({
    ok: true,
    replayed: false,
    value: Object.freeze({
      problem: cloneProblem(storedProblem),
      relationshipId: draft.relationshipId,
      removed: draft.removed,
      replayed: false,
    }),
  });
}

function oneChange(input: {
  workspaceId: string;
  deckId: string;
  problemId: string;
  change: ProblemRelationshipChange;
  now?: string;
}): ProblemResult<ProblemRelationshipMutation> {
  const result = applyProblemRelationships({ ...input, changes: [input.change] });
  if (result.ok) return result;
  const item = result.items?.find((entry) => !entry.ok);
  const reason = item && !item.ok ? item.reason : result.reason;
  if (reason !== "restoration-required") return Object.freeze({ ok: false, reason });
  const loaded = getCanonicalProblem(input.workspaceId, input.deckId, input.problemId);
  const relationshipId = loaded.ok ? archivedMatch(loaded.value, input.change) : undefined;
  return Object.freeze({ ok: false, reason, relationshipId });
}

function archivedMatch(problem: CanonicalProblem, change: ProblemRelationshipChange): string | undefined {
  if (change.op === "link-object") return problem.links.objects.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.lifecycle === "ARCHIVED")?.relationshipId;
  if (change.op === "link-kpi") return problem.links.kpiContexts.find((entry) => entry.canonicalObjectId === change.canonicalObjectId && entry.kpiId === change.kpiId && entry.period === (change.period ?? null) && (entry.lifecycle === "ARCHIVED" || kpiContinuity(problem.workspaceId, entry).blocked))?.relationshipId;
  if (change.op === "link-goal") return problem.links.goals.find((entry) => entry.goalId === change.goalId && entry.lifecycle === "ARCHIVED")?.relationshipId;
  if (change.op === "link-key-result") return problem.links.keyResults.find((entry) => entry.resultId === change.resultId && entry.lifecycle === "ARCHIVED")?.relationshipId;
  if (change.op === "link-evidence") return problem.links.evidence.find((entry) => entry.datasetId === change.datasetId && entry.lifecycle === "ARCHIVED")?.relationshipId;
  return undefined;
}

export function linkProblemObject(input: { workspaceId: string; deckId: string; problemId: string; canonicalObjectId: string; reason?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "link-object", canonicalObjectId: input.canonicalObjectId, reason: input.reason } });
}

export function unlinkProblemObject(input: { workspaceId: string; deckId: string; problemId: string; canonicalObjectId: string; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "unlink-object", canonicalObjectId: input.canonicalObjectId } });
}

export function linkProblemKpiContext(input: { workspaceId: string; deckId: string; problemId: string; canonicalObjectId: string; kpiId: string; period?: string | null; reason?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "link-kpi", canonicalObjectId: input.canonicalObjectId, kpiId: input.kpiId, period: input.period, reason: input.reason } });
}

export function unlinkProblemKpiContext(input: { workspaceId: string; deckId: string; problemId: string; canonicalObjectId: string; kpiId: string; period?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "unlink-kpi", canonicalObjectId: input.canonicalObjectId, kpiId: input.kpiId, period: input.period } });
}

export function linkProblemGoal(input: { workspaceId: string; deckId: string; problemId: string; goalId: string; reason?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "link-goal", goalId: input.goalId, reason: input.reason } });
}

export function unlinkProblemGoal(input: { workspaceId: string; deckId: string; problemId: string; goalId: string; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "unlink-goal", goalId: input.goalId } });
}

export function linkProblemKeyResult(input: { workspaceId: string; deckId: string; problemId: string; resultId: string; reason?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "link-key-result", resultId: input.resultId, reason: input.reason } });
}

export function unlinkProblemKeyResult(input: { workspaceId: string; deckId: string; problemId: string; resultId: string; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "unlink-key-result", resultId: input.resultId } });
}

export function linkProblemEvidence(input: { workspaceId: string; deckId: string; problemId: string; datasetId: string; revisionId?: string | null; reason?: string | null; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "link-evidence", datasetId: input.datasetId, revisionId: input.revisionId, reason: input.reason } });
}

/** Records an explicit Investigation identity on the Problem. Names are never used. */
export function linkProblemInvestigation(input: {
  workspaceId: string;
  deckId: string;
  problemId: string;
  investigationId: string;
  now?: string;
}): ProblemResult<CanonicalProblem> {
  const bounded = scope(input.workspaceId, input.deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const now = input.now ?? new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const investigationId = input.investigationId.trim();
  if (investigationId.length === 0) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return Object.freeze({ ok: false, reason: prepared });
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const bucket = snapshot.workspaces[workspaceId];
  const problem = bucket?.problems.find((entry) => entry.problemId === input.problemId && entry.deckId === deckId);
  if (!problem || !bucket) return Object.freeze({ ok: false, reason: "missing" });
  if (!relationshipEditingAllowed(problem.status)) return Object.freeze({ ok: false, reason: "unsupported-lifecycle" });
  if (problem.links.investigations.includes(investigationId)) {
    return Object.freeze({ ok: true, replayed: true, value: cloneProblem(problem) });
  }
  const storedProblem = cloneProblem({
    ...problem,
    revision: problem.revision + 1,
    updatedAt: now,
    links: { ...problem.links, investigations: [...problem.links.investigations, investigationId] },
  });
  const next = Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: replaceProblem(bucket, storedProblem, bucket.nextLink) }),
  });
  const failure = persistSnapshot(next, prepared.current);
  if (failure) return Object.freeze({ ok: false, reason: failure });
  return Object.freeze({ ok: true, replayed: false, value: cloneProblem(storedProblem) });
}

export function unlinkProblemEvidence(input: { workspaceId: string; deckId: string; problemId: string; datasetId: string; revisionId: string; now?: string }): ProblemResult<ProblemRelationshipMutation> {
  return oneChange({ ...input, change: { op: "unlink-evidence", datasetId: input.datasetId, revisionId: input.revisionId } });
}

export function getProblemRelationships(workspaceId: string, deckId: string, problemId: string): ProblemResult<ProblemContext> {
  return resolveProblemContext(workspaceId, deckId, problemId);
}

export function resolveProblemContext(workspaceId: string, deckId: string, problemId: string): ProblemResult<ProblemContext> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  const problem = loaded.value;
  const explicitObjects = problem.links.objects.map((relationship) => resolved(relationship, relationship.lifecycle === "ARCHIVED" ? { validity: "archived", validityReason: relationship.archiveReason } : objectValidity(problem.workspaceId, problem.deckId, relationship.canonicalObjectId), "EXPLICIT"));
  const kpiContexts = problem.links.kpiContexts.map((relationship) => resolved(relationship, kpiValidity(problem.workspaceId, problem.deckId, relationship), "EXPLICIT"));
  const explicitIds = new Set(problem.links.objects.filter((entry) => entry.lifecycle === "ACTIVE").map((entry) => entry.canonicalObjectId));
  const derivedObjects = [...new Set(kpiContexts.filter((entry) => entry.validity === "active").map((entry) => entry.relationship.canonicalObjectId))]
    .filter((canonicalObjectId) => !explicitIds.has(canonicalObjectId))
    .map((canonicalObjectId) => resolved(Object.freeze({
      relationshipId: `derived:${problem.problemId}:object:${canonicalObjectId}`,
      canonicalObjectId,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt: problem.createdAt,
      updatedAt: problem.updatedAt,
      ...ACTIVE_LIFECYCLE,
    }), objectValidity(problem.workspaceId, problem.deckId, canonicalObjectId), "DERIVED"));
  const explicitGoals = problem.links.goals.map((relationship) => resolved(relationship, relationship.lifecycle === "ARCHIVED" ? { validity: "archived", validityReason: relationship.archiveReason } : goalValidity(problem.workspaceId, problem.deckId, relationship.goalId), "EXPLICIT"));
  const keyResults = problem.links.keyResults.map((relationship) => resolved(relationship, relationship.lifecycle === "ARCHIVED" ? { validity: "archived", validityReason: relationship.archiveReason } : keyResultValidity(problem.workspaceId, problem.deckId, relationship), "EXPLICIT"));
  const explicitGoalIds = new Set(problem.links.goals.filter((entry) => entry.lifecycle === "ACTIVE").map((entry) => entry.goalId));
  const derivedGoals = [...new Set(keyResults.filter((entry) => entry.validity === "active").map((entry) => entry.relationship.goalId))]
    .filter((goalId) => goalId.length > 0 && !explicitGoalIds.has(goalId))
    .map((goalId) => resolved(Object.freeze({
      relationshipId: `derived:${problem.problemId}:goal:${goalId}`,
      goalId,
      origin: PROBLEM_RELATIONSHIP_ORIGIN,
      reason: null,
      createdAt: problem.createdAt,
      updatedAt: problem.updatedAt,
      ...ACTIVE_LIFECYCLE,
    }), goalValidity(problem.workspaceId, problem.deckId, goalId), "DERIVED"));
  const evidence = problem.links.evidence.map((relationship) => resolved(relationship, evidenceValidity(problem.workspaceId, problem.deckId, relationship), "EXPLICIT"));
  const evidenceAvailability: ProblemEvidenceAvailability = evidence.length === 0
    ? "MISSING"
    : evidence.some((entry) => entry.validity === "active")
      ? "AVAILABLE_REFERENCE"
      : evidence.some((entry) => entry.validity === "stale" || entry.validityReason === "EVIDENCE_REVISION_REPLACED")
        ? "STALE"
        : "UNAVAILABLE";
  return Object.freeze({
    ok: true,
    value: Object.freeze({
      problemId: problem.problemId,
      statement: problem.statement,
      status: problem.status,
      workspaceId: problem.workspaceId,
      deckId: problem.deckId,
      evidenceStatus: problem.evidenceStatus,
      confirmedAt: problem.confirmedAt,
      dismissedAt: problem.dismissedAt,
      closedAt: problem.closedAt,
      reopenedAt: problem.reopenedAt,
      closureReason: problem.closureReason,
      dismissalReason: problem.dismissalReason,
      reopenReason: problem.reopenReason,
      outcomeVerified: problem.outcomeVerified,
      revision: problem.revision,
      evidenceAvailability,
      explicitObjects: Object.freeze(explicitObjects),
      derivedObjects: Object.freeze(derivedObjects),
      kpiContexts: Object.freeze(kpiContexts),
      explicitGoals: Object.freeze(explicitGoals),
      derivedGoals: Object.freeze(derivedGoals),
      keyResults: Object.freeze(keyResults),
      evidence: Object.freeze(evidence),
    }),
  });
}

function problemsInDeck(workspaceId: string, deckId: string): ProblemResult<readonly CanonicalProblem[]> {
  return listCanonicalProblems(workspaceId, deckId);
}

function stronger(left: ProblemLinkValidity, right: ProblemLinkValidity): ProblemLinkValidity {
  const rank = { active: 3, stale: 2, archived: 1, unavailable: 0 };
  return rank[left] >= rank[right] ? left : right;
}

export function listProblemsForObject(workspaceId: string, deckId: string, canonicalObjectId: string): ProblemResult<readonly ProblemReverseHit[]> {
  const listed = problemsInDeck(workspaceId, deckId);
  if (!listed.ok) return listed;
  const hits: ProblemReverseHit[] = [];
  for (const problem of listed.value) {
    const explicit = problem.links.objects.find((entry) => entry.canonicalObjectId === canonicalObjectId && entry.lifecycle === "ACTIVE");
    const derived = problem.links.kpiContexts.some((entry) => entry.canonicalObjectId === canonicalObjectId && kpiValidity(workspaceId, deckId, entry).validity === "active");
    if (!explicit && !derived) continue;
    const validity = explicit
      ? objectValidity(workspaceId, deckId, canonicalObjectId).validity
      : objectValidity(workspaceId, deckId, canonicalObjectId).validity;
    hits.push(Object.freeze({
      problemId: problem.problemId,
      problemStatus: problem.status,
      validity,
      provenance: explicit && derived ? "BOTH" : explicit ? "EXPLICIT" : "DERIVED",
    }));
  }
  return Object.freeze({ ok: true, value: Object.freeze(hits) });
}

export function listProblemsForKpiContext(workspaceId: string, deckId: string, canonicalObjectId: string, kpiId: string, period: string | null): ProblemResult<readonly ProblemReverseHit[]> {
  const listed = problemsInDeck(workspaceId, deckId);
  if (!listed.ok) return listed;
  const hits = listed.value.flatMap((problem) => {
    const link = problem.links.kpiContexts.find((entry) => entry.canonicalObjectId === canonicalObjectId && entry.kpiId === kpiId && entry.period === period);
    if (!link || kpiValidity(workspaceId, deckId, link).validity !== "active") return [];
    return [Object.freeze({ problemId: problem.problemId, problemStatus: problem.status, validity: "active" as const, provenance: "EXPLICIT" as const })];
  });
  return Object.freeze({ ok: true, value: Object.freeze(hits) });
}

export function listProblemsForGoal(workspaceId: string, deckId: string, goalId: string): ProblemResult<readonly ProblemReverseHit[]> {
  const listed = problemsInDeck(workspaceId, deckId);
  if (!listed.ok) return listed;
  const hits: ProblemReverseHit[] = [];
  for (const problem of listed.value) {
    const explicit = problem.links.goals.some((entry) => entry.goalId === goalId && entry.lifecycle === "ACTIVE");
    const derived = problem.links.keyResults.some((entry) => entry.goalId === goalId && entry.lifecycle === "ACTIVE" && keyResultValidity(workspaceId, deckId, entry).validity === "active");
    if (!explicit && !derived) continue;
    hits.push(Object.freeze({
      problemId: problem.problemId,
      problemStatus: problem.status,
      validity: goalValidity(workspaceId, deckId, goalId).validity,
      provenance: explicit && derived ? "BOTH" : explicit ? "EXPLICIT" : "DERIVED",
    }));
  }
  return Object.freeze({ ok: true, value: Object.freeze(hits) });
}

export function listProblemsForKeyResult(workspaceId: string, deckId: string, resultId: string): ProblemResult<readonly ProblemReverseHit[]> {
  const listed = problemsInDeck(workspaceId, deckId);
  if (!listed.ok) return listed;
  const hits = listed.value.flatMap((problem) => {
    const link = problem.links.keyResults.find((entry) => entry.resultId === resultId);
    if (!link) return [];
    return [Object.freeze({ problemId: problem.problemId, problemStatus: problem.status, validity: keyResultValidity(workspaceId, deckId, link).validity, provenance: "EXPLICIT" as const })];
  });
  return Object.freeze({ ok: true, value: Object.freeze(hits) });
}

export function listProblemsForEvidence(workspaceId: string, deckId: string, datasetId: string, revisionId?: string | null): ProblemResult<readonly ProblemReverseHit[]> {
  const listed = problemsInDeck(workspaceId, deckId);
  if (!listed.ok) return listed;
  const hits: ProblemReverseHit[] = [];
  for (const problem of listed.value) {
    const links = problem.links.evidence.filter((entry) => entry.datasetId === datasetId && (revisionId == null || entry.revisionId === revisionId));
    if (links.length === 0) continue;
    const validity = links.map((link) => evidenceValidity(workspaceId, deckId, link).validity).reduce(stronger);
    hits.push(Object.freeze({ problemId: problem.problemId, problemStatus: problem.status, validity, provenance: "EXPLICIT" as const }));
  }
  return Object.freeze({ ok: true, value: Object.freeze(hits) });
}

function rewriteWorkspace(workspaceId: string, now: string, revise: (problem: CanonicalProblem) => CanonicalProblem): boolean {
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return false;
  const bucket = snapshot.workspaces[workspaceId];
  if (!bucket) return true;
  let changed = false;
  const problems = bucket.problems.map((problem) => {
    const next = revise(problem);
    if (next === problem) return problem;
    changed = true;
    return cloneProblem({ ...next, revision: problem.revision + 1 });
  });
  if (!changed) return true;
  const failure = persistSnapshot(Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze({ ...bucket, problems: Object.freeze(problems) }),
    }),
  }), prepared.current);
  void now;
  return failure == null;
}

function bindProblemIntegrity(): void {
  subscribeCanonicalObjectKpiSelectionCommits((commit) => {
    const now = new Date().toISOString();
    rewriteWorkspace(commit.workspaceId, now, (problem) => {
      let changed = false;
      const kpiContexts = problem.links.kpiContexts.map((link) => {
        const withdrawn = commit.withdrawn.find((entry) => entry.kpiId === link.kpiId);
        if (!withdrawn || link.canonicalObjectId !== commit.canonicalObjectId || link.lifecycle !== "ACTIVE") return link;
        if (link.approvalGeneration != null && link.approvalGeneration !== withdrawn.generation) return link;
        changed = true;
        return archiveRow(link, "KPI_APPROVAL_WITHDRAWN", "INTEGRITY", now, withdrawn.generation, `${link.relationshipId}:withdrawn:${withdrawn.withdrawals}`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, kpiContexts } }) : problem;
    });
  });
  subscribeCanonicalObjectLifecycle((notice) => {
    const now = new Date().toISOString();
    const reason: ProblemArchiveReason = notice.kind === "delete-object" ? "OBJECT_DELETED" : "OBJECT_NO_LONGER_ELIGIBLE";
    rewriteWorkspace(notice.workspaceId, now, (problem) => {
      if (notice.deckId && problem.deckId !== notice.deckId) return problem;
      let changed = false;
      const objects = problem.links.objects.map((link) => {
        if (link.canonicalObjectId !== notice.canonicalObjectId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, reason, "INTEGRITY", now, null, `${link.relationshipId}:${notice.kind}`);
      });
      const kpiContexts = problem.links.kpiContexts.map((link) => {
        if (link.canonicalObjectId !== notice.canonicalObjectId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, reason, "INTEGRITY", now, link.approvalGeneration, `${link.relationshipId}:${notice.kind}`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, objects, kpiContexts } }) : problem;
    });
  });
  subscribeDecisionGoalLifecycle((notice) => {
    const now = new Date().toISOString();
    const reason: ProblemArchiveReason = notice.lifecycleStatus === "ARCHIVED" ? "GOAL_ARCHIVED" : "GOAL_REMOVED";
    rewriteWorkspace(notice.workspaceId, now, (problem) => {
      if (problem.deckId !== notice.deckId) return problem;
      let changed = false;
      const goals = problem.links.goals.map((link) => {
        if (link.goalId !== notice.goalId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, reason, "INTEGRITY", now, null, `${link.relationshipId}:${notice.lifecycleStatus}`);
      });
      const keyResults = problem.links.keyResults.map((link) => {
        if (link.goalId !== notice.goalId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, "KEY_RESULT_PARENT_INVALID", "INTEGRITY", now, null, `${link.relationshipId}:parent:${notice.lifecycleStatus}`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, goals, keyResults } }) : problem;
    });
  });
  subscribeWorkspaceKeyResultDeletion((notice) => {
    const now = new Date().toISOString();
    rewriteWorkspace(notice.workspaceId, now, (problem) => {
      let changed = false;
      const keyResults = problem.links.keyResults.map((link) => {
        if (link.keyResultId !== notice.keyResultId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, "KEY_RESULT_REMOVED", "INTEGRITY", now, null, `${link.relationshipId}:removed`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, keyResults } }) : problem;
    });
  });
  subscribeCsvImportLifecycle((notice) => {
    const now = new Date().toISOString();
    rewriteWorkspace(notice.workspaceId, now, (problem) => {
      let changed = false;
      const evidence = problem.links.evidence.map((link) => {
        if (link.datasetId !== notice.sourceContextId || link.lifecycle !== "ACTIVE") return link;
        if (notice.kind === "replaced" && link.revisionId !== notice.previousImportId) return link;
        changed = true;
        const reason: ProblemArchiveReason = notice.kind === "deleted" ? "EVIDENCE_DELETED" : "EVIDENCE_REVISION_REPLACED";
        return archiveRow(link, reason, "INTEGRITY", now, null, `${link.relationshipId}:${notice.kind}:${link.revisionId}`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, evidence } }) : problem;
    });
  });
  subscribeDeckDatasetDetachment((notice) => {
    const now = new Date().toISOString();
    rewriteWorkspace(notice.workspaceId, now, (problem) => {
      if (problem.deckId !== notice.deckId) return problem;
      let changed = false;
      const evidence = problem.links.evidence.map((link) => {
        if (link.datasetId !== notice.datasetId || link.lifecycle !== "ACTIVE") return link;
        changed = true;
        return archiveRow(link, "EVIDENCE_DETACHED", "INTEGRITY", now, null, `${link.relationshipId}:detached`);
      });
      return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, evidence } }) : problem;
    });
  });
}

bindProblemIntegrity();

export function reconcileProblemRelationshipIntegrity(input: { workspaceId: string; now?: string }): ProblemResult<Readonly<{ archived: number }>> {
  const now = input.now && validIso(input.now) ? input.now : new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return Object.freeze({ ok: false, reason: prepared });
  const workspaceId = input.workspaceId.trim();
  const bucket = snapshot.workspaces[workspaceId];
  if (!bucket) return Object.freeze({ ok: true, value: Object.freeze({ archived: 0 }) });
  let archived = 0;
  const problems = bucket.problems.map((problem) => {
    let changed = false;
    const kpiContexts = problem.links.kpiContexts.map((link) => {
      if (link.lifecycle !== "ACTIVE") return link;
      const continuity = kpiContinuity(workspaceId, link);
      if (continuity.unverified || !continuity.blocked) return link;
      changed = true;
      archived += 1;
      return archiveRow(link, "KPI_APPROVAL_WITHDRAWN", "INTEGRITY", now, continuity.generation, `${link.relationshipId}:reconcile:${continuity.generation ?? 0}`);
    });
    return changed ? cloneProblem({ ...problem, updatedAt: now, links: { ...problem.links, kpiContexts } }) : problem;
  });
  if (archived === 0) return Object.freeze({ ok: true, value: Object.freeze({ archived: 0 }) });
  const failure = persistSnapshot(Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: Object.freeze({ ...bucket, problems: Object.freeze(problems) }) }),
  }), prepared.current);
  return failure ? Object.freeze({ ok: false, reason: failure }) : Object.freeze({ ok: true, value: Object.freeze({ archived }) });
}

export function restoreProblemRelationship(input: {
  workspaceId: string;
  deckId: string;
  problemId: string;
  relationshipId: string;
  now?: string;
}): ProblemResult<ProblemRelationshipMutation> {
  const bounded = scope(input.workspaceId, input.deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const now = input.now ?? new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return Object.freeze({ ok: false, reason: prepared });
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const bucket = snapshot.workspaces[workspaceId];
  const problem = bucket?.problems.find((entry) => entry.problemId === input.problemId && entry.deckId === deckId);
  if (!problem || !bucket) return Object.freeze({ ok: false, reason: "missing" });
  const located = locateRelationship(problem, input.relationshipId);
  if (!located) return Object.freeze({ ok: false, reason: "missing" });
  if (located.link.lifecycle === "ACTIVE" && located.kind === "kpi" && !kpiContinuity(workspaceId, located.link).blocked) {
    return Object.freeze({ ok: true, replayed: true, value: Object.freeze({ problem: cloneProblem(problem), relationshipId: located.link.relationshipId, removed: false, replayed: true }) });
  }
  if (located.link.lifecycle === "ACTIVE" && located.kind !== "kpi") {
    return Object.freeze({ ok: true, replayed: true, value: Object.freeze({ problem: cloneProblem(problem), relationshipId: located.link.relationshipId, removed: false, replayed: true }) });
  }
  if (!relationshipEditingAllowed(problem.status)) return Object.freeze({ ok: false, reason: "unsupported-lifecycle" });
  const eligible = restorationBlock(problem, located);
  if (eligible) return Object.freeze({ ok: false, reason: eligible });
  const generation = located.kind === "kpi" ? currentKpiGeneration(workspaceId, located.link) : null;
  if (located.link.history.some((entry) => entry.kind === "RESTORED" && entry.generation === generation && located.link.lifecycle === "ACTIVE")) {
    return Object.freeze({ ok: true, replayed: true, value: Object.freeze({ problem: cloneProblem(problem), relationshipId: located.link.relationshipId, removed: false, replayed: true }) });
  }
  const restored = Object.freeze({
    ...located.link,
    lifecycle: "ACTIVE" as const,
    restoredAt: now,
    updatedAt: now,
    ...(located.kind === "kpi" ? { approvalGeneration: generation } : {}),
    history: Object.freeze([...located.link.history, Object.freeze({
      transitionId: `${located.link.relationshipId}:restored:${located.link.history.length}`,
      kind: "RESTORED" as const,
      reason: located.link.archiveReason,
      at: now,
      origin: "MANAGER" as const,
      generation,
    })]),
  });
  const nextProblem = cloneProblem({ ...replaceLocated(problem, located.kind, restored, now), revision: problem.revision + 1 });
  const failure = persistSnapshot(Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({ ...snapshot.workspaces, [workspaceId]: replaceProblem(bucket, nextProblem, bucket.nextLink) }),
  }), prepared.current);
  if (failure) return Object.freeze({ ok: false, reason: failure });
  return Object.freeze({ ok: true, replayed: false, value: Object.freeze({ problem: cloneProblem(nextProblem), relationshipId: located.link.relationshipId, removed: false, replayed: false }) });
}

type LocatedRelationship =
  | { kind: "object"; link: ProblemObjectLink }
  | { kind: "kpi"; link: ProblemKpiLink }
  | { kind: "goal"; link: ProblemGoalLink }
  | { kind: "key-result"; link: ProblemKeyResultLink }
  | { kind: "evidence"; link: ProblemEvidenceLink };

function locateRelationship(problem: CanonicalProblem, relationshipId: string): LocatedRelationship | null {
  const object = problem.links.objects.find((entry) => entry.relationshipId === relationshipId);
  if (object) return { kind: "object", link: object };
  const kpi = problem.links.kpiContexts.find((entry) => entry.relationshipId === relationshipId);
  if (kpi) return { kind: "kpi", link: kpi };
  const goal = problem.links.goals.find((entry) => entry.relationshipId === relationshipId);
  if (goal) return { kind: "goal", link: goal };
  const keyResult = problem.links.keyResults.find((entry) => entry.relationshipId === relationshipId);
  if (keyResult) return { kind: "key-result", link: keyResult };
  const evidence = problem.links.evidence.find((entry) => entry.relationshipId === relationshipId);
  if (evidence) return { kind: "evidence", link: evidence };
  return null;
}

function currentKpiGeneration(workspaceId: string, link: ProblemKpiLink): number | null {
  const tracked = getKpiApprovalContinuity(workspaceId, link.canonicalObjectId, link.kpiId);
  return tracked.status === "tracked" ? tracked.continuity.generation : null;
}

function restorationBlock(problem: CanonicalProblem, located: LocatedRelationship): ProblemFailure | null {
  if (located.kind === "object") return objectTarget(problem.workspaceId, problem.deckId, located.link.canonicalObjectId);
  if (located.kind === "kpi") return kpiTarget(problem.workspaceId, problem.deckId, located.link.canonicalObjectId, located.link.kpiId, located.link.period);
  if (located.kind === "goal") return goalTarget(problem.workspaceId, problem.deckId, located.link.goalId);
  if (located.kind === "key-result") {
    const target = keyResultTarget(problem.workspaceId, problem.deckId, located.link.resultId);
    return "failure" in target ? target.failure : null;
  }
  const target = evidenceTarget(problem.workspaceId, problem.deckId, located.link.datasetId, located.link.revisionId);
  return typeof target === "string" ? target : null;
}

function replaceLocated(problem: CanonicalProblem, kind: LocatedRelationship["kind"], link: LocatedRelationship["link"], now: string): CanonicalProblem {
  const links = { ...problem.links };
  if (kind === "object") links.objects = problem.links.objects.map((entry) => entry.relationshipId === link.relationshipId ? link as ProblemObjectLink : entry);
  if (kind === "kpi") links.kpiContexts = problem.links.kpiContexts.map((entry) => entry.relationshipId === link.relationshipId ? link as ProblemKpiLink : entry);
  if (kind === "goal") links.goals = problem.links.goals.map((entry) => entry.relationshipId === link.relationshipId ? link as ProblemGoalLink : entry);
  if (kind === "key-result") links.keyResults = problem.links.keyResults.map((entry) => entry.relationshipId === link.relationshipId ? link as ProblemKeyResultLink : entry);
  if (kind === "evidence") links.evidence = problem.links.evidence.map((entry) => entry.relationshipId === link.relationshipId ? link as ProblemEvidenceLink : entry);
  return cloneProblem({ ...problem, updatedAt: now, links });
}

export function getActiveProblemRelationships(workspaceId: string, deckId: string, problemId: string): ProblemResult<ProblemContext> {
  const context = resolveProblemContext(workspaceId, deckId, problemId);
  if (!context.ok) return context;
  return Object.freeze({
    ok: true,
    value: Object.freeze({
      ...context.value,
      explicitObjects: Object.freeze(context.value.explicitObjects.filter((entry) => entry.validity === "active")),
      derivedObjects: Object.freeze(context.value.derivedObjects.filter((entry) => entry.validity === "active")),
      kpiContexts: Object.freeze(context.value.kpiContexts.filter((entry) => entry.validity === "active")),
      explicitGoals: Object.freeze(context.value.explicitGoals.filter((entry) => entry.validity === "active")),
      derivedGoals: Object.freeze(context.value.derivedGoals.filter((entry) => entry.validity === "active")),
      keyResults: Object.freeze(context.value.keyResults.filter((entry) => entry.validity === "active")),
      evidence: Object.freeze(context.value.evidence.filter((entry) => entry.validity === "active")),
    }),
  });
}

export function getArchivedProblemRelationships(workspaceId: string, deckId: string, problemId: string): ProblemResult<ProblemContext> {
  const context = resolveProblemContext(workspaceId, deckId, problemId);
  if (!context.ok) return context;
  return Object.freeze({
    ok: true,
    value: Object.freeze({
      ...context.value,
      explicitObjects: Object.freeze(context.value.explicitObjects.filter((entry) => entry.validity === "archived")),
      derivedObjects: Object.freeze([]),
      kpiContexts: Object.freeze(context.value.kpiContexts.filter((entry) => entry.validity === "archived")),
      explicitGoals: Object.freeze(context.value.explicitGoals.filter((entry) => entry.validity === "archived")),
      derivedGoals: Object.freeze([]),
      keyResults: Object.freeze(context.value.keyResults.filter((entry) => entry.validity === "archived")),
      evidence: Object.freeze(context.value.evidence.filter((entry) => entry.validity === "archived")),
    }),
  });
}

export function getProblemRelationshipHistory(workspaceId: string, deckId: string, problemId: string): ProblemResult<readonly ProblemRelationshipTransition[]> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  const history = [
    ...loaded.value.links.objects,
    ...loaded.value.links.kpiContexts,
    ...loaded.value.links.goals,
    ...loaded.value.links.keyResults,
    ...loaded.value.links.evidence,
  ].flatMap((link) => link.history);
  return Object.freeze({ ok: true, value: Object.freeze(history) });
}

export function getProblemRelationshipRestorationEligibility(workspaceId: string, deckId: string, problemId: string, relationshipId: string): ProblemResult<Readonly<{ eligible: boolean; reason: ProblemFailure | null }>> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  const located = locateRelationship(loaded.value, relationshipId);
  if (!located) return Object.freeze({ ok: false, reason: "missing" });
  const block = restorationBlock(loaded.value, located);
  return Object.freeze({ ok: true, value: Object.freeze({ eligible: block == null && located.link.lifecycle !== "ACTIVE", reason: block }) });
}

const LIFECYCLE_TRANSITIONS: Readonly<Record<ProblemLifecycleAction, Readonly<{ from: readonly ProblemStatus[]; to: ProblemStatus; intent: string; reason: "optional" | "required"; kind: ProblemLifecycleEventKind }>>> = Object.freeze({
  confirm: Object.freeze({ from: Object.freeze(["PROPOSED" as const]), to: "CONFIRMED" as const, intent: "CONFIRM", reason: "optional" as const, kind: "PROBLEM_CONFIRMED" as const }),
  dismiss: Object.freeze({ from: Object.freeze(["PROPOSED" as const]), to: "DISMISSED" as const, intent: "DISMISS", reason: "required" as const, kind: "PROBLEM_DISMISSED" as const }),
  close: Object.freeze({ from: Object.freeze(["CONFIRMED" as const, "REOPENED" as const]), to: "CLOSED" as const, intent: "CLOSE", reason: "required" as const, kind: "PROBLEM_CLOSED" as const }),
  reopen: Object.freeze({ from: Object.freeze(["CLOSED" as const]), to: "REOPENED" as const, intent: "REOPEN", reason: "required" as const, kind: "PROBLEM_REOPENED" as const }),
});

export type ProblemLifecycleInput = Readonly<{
  workspaceId: string;
  deckId: string;
  problemId: string;
  operationId: string;
  expectedRevision: number;
  intent: string;
  reason?: string | null;
  now?: string;
  status?: unknown;
  confirmedAt?: unknown;
  dismissedAt?: unknown;
  closedAt?: unknown;
  reopenedAt?: unknown;
  history?: unknown;
  actorId?: unknown;
  confirmedByLabel?: unknown;
  userId?: unknown;
}>;

function lifecycleReason(action: ProblemLifecycleAction, value: string | null | undefined): string | null | ProblemFailure {
  if (typeof value === "string" && endsTrimmed(value).length === 0) value = null;
  const parsed = parseReason(value);
  if (parsed === "invalid") return "invalid-attribute";
  if (LIFECYCLE_TRANSITIONS[action].reason === "required" && parsed == null) return "missing-reason";
  return parsed;
}

function unavailableLifecycleReason(action: ProblemLifecycleAction, status: ProblemStatus): string | null {
  const allowed = (LIFECYCLE_TRANSITIONS[action].from as readonly ProblemStatus[]).includes(status);
  if (allowed) return null;
  if (action === "confirm" && status === "CONFIRMED") return "already-confirmed";
  if (action === "confirm" || action === "dismiss") return status === "DISMISSED" ? "already-dismissed" : status === "CLOSED" ? "already-closed" : "requires-proposed";
  if (action === "close") return status === "CLOSED" ? "already-closed" : status === "DISMISSED" ? "already-dismissed" : "must-be-confirmed";
  return "requires-closed";
}

function transitionProblem(action: ProblemLifecycleAction, input: ProblemLifecycleInput): ProblemResult<CanonicalProblem> {
  const spec = LIFECYCLE_TRANSITIONS[action];
  if (input == null || typeof input !== "object") return Object.freeze({ ok: false, reason: "invalid-attribute" });
  if (input.intent !== spec.intent) return Object.freeze({ ok: false, reason: "missing-intent" });
  if (input.status !== undefined || input.confirmedAt !== undefined || input.dismissedAt !== undefined || input.closedAt !== undefined || input.reopenedAt !== undefined || input.history !== undefined) {
    return Object.freeze({ ok: false, reason: "confirmation-metadata" });
  }
  if (input.actorId !== undefined || input.confirmedByLabel !== undefined || input.userId !== undefined) {
    return Object.freeze({ ok: false, reason: "ownership-override" });
  }
  const operationId = typeof input.operationId === "string" ? input.operationId.trim() : "";
  if (operationId.length === 0 || operationId.length > OPERATION_LIMIT) return Object.freeze({ ok: false, reason: "invalid-operation" });
  if (typeof input.expectedRevision !== "number" || !Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
    return Object.freeze({ ok: false, reason: "invalid-attribute" });
  }
  const reason = lifecycleReason(action, input.reason);
  if (reason === "invalid-attribute" || reason === "missing-reason") return Object.freeze({ ok: false, reason });
  const now = input.now ?? new Date().toISOString();
  if (!validIso(now)) return Object.freeze({ ok: false, reason: "invalid-attribute" });
  const bounded = scope(input.workspaceId, input.deckId);
  if (bounded) return Object.freeze({ ok: false, reason: bounded });
  const prepared = prepareProblemWrite();
  if (typeof prepared === "string") return Object.freeze({ ok: false, reason: prepared });
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const bucket = snapshot.workspaces[workspaceId];
  const problem = bucket?.problems.find((entry) => entry.problemId === input.problemId && entry.deckId === deckId);
  if (!problem || !bucket) return Object.freeze({ ok: false, reason: "missing" });
  const key = operationKey(deckId, operationId);
  const fingerprint = JSON.stringify({ reason });
  const existing = bucket.operations[key];
  if (existing) {
    if (existing.action !== action || existing.problemId !== problem.problemId || existing.fingerprint !== fingerprint) {
      return Object.freeze({ ok: false, reason: "operation-conflict" });
    }
    const current = bucket.problems.find((entry) => entry.problemId === existing.problemId);
    if (!current) return Object.freeze({ ok: false, reason: "corrupt" });
    return Object.freeze({ ok: true, value: cloneProblem(current), replayed: true });
  }
  if (input.expectedRevision !== problem.revision) return Object.freeze({ ok: false, reason: "revision-conflict" });
  if (!(spec.from as readonly ProblemStatus[]).includes(problem.status)) return Object.freeze({ ok: false, reason: "invalid-transition" });
  const sequence = problem.lifecycle.length;
  const event: ProblemLifecycleEvent = Object.freeze({
    eventId: `${problem.problemId}:life:${sequence}`,
    sequence,
    kind: spec.kind,
    operationId,
    fromStatus: problem.status,
    toStatus: spec.to,
    at: now,
    reason,
    origin: "MANAGER",
    revision: problem.revision + 1,
  });
  const nextProblem = cloneProblem({
    ...problem,
    status: spec.to,
    updatedAt: now,
    revision: problem.revision + 1,
    confirmedAt: action === "confirm" ? problem.confirmedAt ?? now : problem.confirmedAt,
    dismissedAt: action === "dismiss" ? now : problem.dismissedAt,
    dismissalReason: action === "dismiss" ? reason : problem.dismissalReason,
    closedAt: action === "close" ? now : problem.closedAt,
    closureReason: action === "close" ? reason : problem.closureReason,
    reopenedAt: action === "reopen" ? now : problem.reopenedAt,
    reopenReason: action === "reopen" ? reason : problem.reopenReason,
    outcomeVerified: false,
    lifecycle: Object.freeze([...problem.lifecycle, event]),
  });
  const failure = persistSnapshot(Object.freeze({
    ...snapshot,
    workspaces: Object.freeze({
      ...snapshot.workspaces,
      [workspaceId]: Object.freeze({
        ...bucket,
        problems: Object.freeze(bucket.problems.map((entry) => entry.problemId === nextProblem.problemId ? nextProblem : entry)),
        operations: Object.freeze({ ...bucket.operations, [key]: Object.freeze({ problemId: problem.problemId, fingerprint, action }) }),
      }),
    }),
  }), prepared.current);
  if (failure) return Object.freeze({ ok: false, reason: failure });
  return Object.freeze({ ok: true, value: cloneProblem(nextProblem), replayed: false });
}

export function confirmProblem(input: ProblemLifecycleInput): ProblemResult<CanonicalProblem> {
  return transitionProblem("confirm", input);
}

export function dismissProblem(input: ProblemLifecycleInput): ProblemResult<CanonicalProblem> {
  return transitionProblem("dismiss", input);
}

export function closeProblem(input: ProblemLifecycleInput): ProblemResult<CanonicalProblem> {
  return transitionProblem("close", input);
}

export function reopenProblem(input: ProblemLifecycleInput): ProblemResult<CanonicalProblem> {
  return transitionProblem("reopen", input);
}

export function getProblemLifecycleHistory(workspaceId: string, deckId: string, problemId: string): ProblemResult<readonly ProblemLifecycleEvent[]> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  return Object.freeze({ ok: true, value: Object.freeze(loaded.value.lifecycle.map((entry) => Object.freeze({ ...entry }))) });
}

export type ProblemLifecycleSummary = Readonly<{
  problemId: string;
  status: ProblemStatus;
  statement: string;
  createdAt: string;
  confirmedAt: string | null;
  dismissedAt: string | null;
  latestClosedAt: string | null;
  latestReopenedAt: string | null;
  closureReason: string | null;
  dismissalReason: string | null;
  reopenReason: string | null;
  outcomeVerified: false;
  revision: number;
  recordedEvents: number;
  legacyWithoutLifecycleHistory: boolean;
}>;

export function getProblemLifecycleSummary(workspaceId: string, deckId: string, problemId: string): ProblemResult<ProblemLifecycleSummary> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  const problem = loaded.value;
  return Object.freeze({
    ok: true,
    value: Object.freeze({
      problemId: problem.problemId,
      status: problem.status,
      statement: problem.statement,
      createdAt: problem.createdAt,
      confirmedAt: problem.confirmedAt,
      dismissedAt: problem.dismissedAt,
      latestClosedAt: problem.closedAt,
      latestReopenedAt: problem.reopenedAt,
      closureReason: problem.closureReason,
      dismissalReason: problem.dismissalReason,
      reopenReason: problem.reopenReason,
      outcomeVerified: false,
      revision: problem.revision,
      recordedEvents: problem.lifecycle.length,
      legacyWithoutLifecycleHistory: problem.lifecycle.length === 0,
    }),
  });
}

export type ProblemActionAvailability = Readonly<{
  action: ProblemLifecycleAction;
  available: boolean;
  reason: string | null;
}>;

export function getAvailableProblemActions(workspaceId: string, deckId: string, problemId: string): ProblemResult<readonly ProblemActionAvailability[]> {
  const loaded = getCanonicalProblem(workspaceId, deckId, problemId);
  if (!loaded.ok) return loaded;
  const actions = (["confirm", "dismiss", "close", "reopen"] as const).map((action) => Object.freeze({
    action,
    available: unavailableLifecycleReason(action, loaded.value.status) == null,
    reason: unavailableLifecycleReason(action, loaded.value.status),
  }));
  return Object.freeze({ ok: true, value: Object.freeze(actions) });
}

export type ProblemManagementGroup = "PENDING" | "ACTIVE" | "HISTORICAL" | "ALL";

export function listProblemsByLifecycle(workspaceId: string, deckId: string, group: ProblemManagementGroup): ProblemResult<readonly CanonicalProblem[]> {
  const listed = listCanonicalProblems(workspaceId, deckId);
  if (!listed.ok) return listed;
  const matches = listed.value.filter((problem) => {
    if (group === "ALL") return true;
    if (group === "PENDING") return problem.status === "PROPOSED";
    if (group === "ACTIVE") return problem.status === "CONFIRMED" || problem.status === "REOPENED";
    return problem.status === "CLOSED" || problem.status === "DISMISSED";
  });
  return Object.freeze({ ok: true, value: Object.freeze(matches) });
}

export function resetProblemProposalsForTests(nextStorage?: Storage | null): void {
  storageOverride = nextStorage === undefined ? undefined : nextStorage;
  hydrated = false;
  baseRaw = null;
  snapshot = emptySnapshot();
  authority = "empty";
  notifyProblemRecords();
}
