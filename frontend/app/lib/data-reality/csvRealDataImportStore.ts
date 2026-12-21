/** Workspace-scoped atomic commit store for prepared RDI:2 imports. */

import { dropDatasetReferences } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import {
  archiveRelationshipsForRemovedObject,
  canonicalDataObjectId,
} from "../scene-org/canonicalRelationshipGraph.ts";
import { detachCanonicalDatasetSource } from "../scene-org/canonicalObjectRegistry.ts";
import type { WorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { evaluateWorkspaceAuthority, requireWorkspaceMutationCoordination } from "../workspace/workspaceAuthorityFence.ts";
import { refuseCrossWorkspaceCsvTarget } from "../workspace/liveManagerDataWorkspaceGuard.ts";
import { recoverWorkspaceRegistryFromStorage } from "../workspace/workspaceRegistryStore.ts";
import { workspaceMutationsBlocked } from "../workspace/workspaceDeletionGuard.ts";
import type {
  CsvImportFlowState,
  CsvMappingReview,
  CsvParseResult,
  CsvPreparedImport,
  CsvVerticalSliceInput,
} from "./csvRealDataVerticalSlice.ts";
import { csvCanonicalSourceContextId, csvCanonicalSourceContextIdFromImport } from "./csvRealDataVerticalSlice.ts";
import { MONTHLY_OPERATING_COST_KPI_ID } from "./demo/executiveOperationsKPIDefinitions.ts";

export type CsvReimportMode = "new" | "replace" | "cancel";

export type CsvCommittedImport = Readonly<{
  workspaceId: WorkspaceId;
  sourceContextId: string;
  importId: string;
  committedAt: string;
  prepared: CsvPreparedImport;
}>;

export type CsvImportCommitResult = Readonly<{
  committed: boolean;
  reason:
    | "committed"
    | "replaced"
    | "cancelled"
    | "not_ready"
    | "workspace_mismatch"
    | "refused_workflow_key"
    | "wrong_workspace"
    | "source_exists"
    | "deletion-in-progress"
    | "coordination-required"
    | "coordination-unavailable";
  previous: CsvCommittedImport | null;
  current: CsvCommittedImport | null;
}>;

export type CsvImportRemoveResult = Readonly<{
  removed: boolean;
  reason: "removed" | "not_found" | "workspace_mismatch" | "active_source" | "wrong_workspace" | "refused_workflow_key";
  removedImport: CsvCommittedImport | null;
  historicalReference: CsvRemovedSourceReference | null;
}>;

/** Uncommitted review. Not Data Reality. Identity matches canonical CSV sourceContextId. */
export type CsvImportCandidate = Readonly<{
  workspaceId: WorkspaceId;
  candidateId: string;
  fileName: string;
  status: CsvImportFlowState;
  input: CsvVerticalSliceInput;
  parse: CsvParseResult | null;
  mapping: CsvMappingReview | null;
  prepared: CsvPreparedImport | null;
  error: string | null;
  replacementSourceContextId: string | null;
}>;

export type SaveCsvImportCandidateResult = Readonly<{
  saved: boolean;
  reason: "saved" | "pending_duplicate" | "refused_workflow_key" | "wrong_workspace" | "workspace_mismatch";
  candidate: CsvImportCandidate;
  existing: CsvImportCandidate | null;
}>;

export function csvImportCandidateId(workspaceId: WorkspaceId, fileName: string, importId?: string): string {
  if (importId && importId.trim()) return csvCanonicalSourceContextIdFromImport(workspaceId, importId);
  return csvCanonicalSourceContextId(workspaceId, fileName);
}

export type CsvRemovedSourceReference = Readonly<{
  workspaceId: WorkspaceId;
  sourceId: string;
  importId: string;
  label: string;
  sourceType: "csv";
  snapshotRef: string | null;
  mappingId: string;
  removedAt: string;
  historical: true;
  suppliesCurrentReality: false;
  transfersSemanticConfirmation: false;
}>;

export type CsvStoreLifecycleKind = "commit" | "remove" | "save-candidate" | "discard" | "hydrate" | "clear";

type CsvImportListener = () => void;
const listeners = new Set<CsvImportListener>();
const persistHooks = new Set<() => void>();
let committedByWorkspace: Readonly<Record<WorkspaceId, Readonly<Record<string, CsvCommittedImport>>>> = Object.freeze({});
let removedByWorkspace: Readonly<Record<WorkspaceId, Readonly<Record<string, CsvRemovedSourceReference>>>> = Object.freeze({});
let pendingByWorkspace: Readonly<Record<WorkspaceId, Readonly<Record<string, CsvImportCandidate>>>> = Object.freeze({});
let version = 0;
let commitInvocationCount = 0;
let lastLifecycleKind: CsvStoreLifecycleKind | null = null;
let csvPublishedKpiObservations: readonly CsvPublishedKpiObservation[] = Object.freeze([]);

export type CsvPublishedKpiObservation = Readonly<{
  observationId: string;
  workspaceId: WorkspaceId;
  sourceContextId: string;
  importId: string;
  kpiId: string;
  objectKey: string;
  nexoraObjectId: string;
  value: number;
  unit: string;
  observedAt: string;
  committedAt: string;
  /** Calendar month YYYY-MM. Independent of observedAt and committedAt. */
  reportingMonth?: string;
  /** Approved source mapping that published this observation. */
  mappingId?: string;
  /** Set when a later interpretation of the same source no longer publishes this KPI. */
  supersededAt?: string | null;
}>;

function recordCsvPublishedKpiObservations(committed: CsvCommittedImport): void {
  const kpis = committed.prepared.dataReality?.kpis ?? [];
  const observedAt =
    committed.prepared.handoff?.dataset.capturedAt ??
    committed.prepared.snapshot?.source.identity.observedAt ??
    committed.committedAt;
  const next = [...csvPublishedKpiObservations];
  for (const kpi of kpis) {
    if (!Number.isFinite(kpi.value)) continue;
    const identityKey = kpi.reportingMonth
      ? `${committed.sourceContextId}:${kpi.kpiId}:${kpi.nexoraObjectId}:${kpi.reportingMonth}:${kpi.unit}`
      : `${committed.sourceContextId}:${kpi.kpiId}:${kpi.nexoraObjectId}:${observedAt}`;
    const observation: CsvPublishedKpiObservation = Object.freeze({
      observationId: `csv:${committed.importId}:${kpi.kpiId}`,
      workspaceId: committed.workspaceId,
      sourceContextId: committed.sourceContextId,
      importId: committed.importId,
      kpiId: kpi.kpiId,
      objectKey: kpi.objectKey,
      nexoraObjectId: kpi.nexoraObjectId,
      value: kpi.value,
      unit: kpi.unit,
      observedAt,
      committedAt: committed.committedAt,
      ...(kpi.reportingMonth ? { reportingMonth: kpi.reportingMonth } : {}),
      ...(committed.prepared.mapping.mappingId ? { mappingId: committed.prepared.mapping.mappingId } : {}),
    });
    const existingIndex = next.findIndex(
      (entry) =>
        (entry.reportingMonth
          ? `${entry.sourceContextId}:${entry.kpiId}:${entry.nexoraObjectId}:${entry.reportingMonth}:${entry.unit}`
          : `${entry.sourceContextId}:${entry.kpiId}:${entry.nexoraObjectId}:${entry.observedAt}`) === identityKey,
    );
    if (existingIndex >= 0) {
      const existing = next[existingIndex]!;
      if (
        existing.importId === observation.importId &&
        existing.value === observation.value &&
        existing.unit === observation.unit
      ) {
        continue;
      }
      next[existingIndex] = observation;
      continue;
    }
    next.push(observation);
  }
  const currentKpiIds = new Set(kpis.map((kpi) => kpi.kpiId));
  for (let index = 0; index < next.length; index += 1) {
    const entry = next[index]!;
    if (
      entry.workspaceId === committed.workspaceId &&
      entry.sourceContextId === committed.sourceContextId &&
      !currentKpiIds.has(entry.kpiId) &&
      !entry.supersededAt
    ) {
      next[index] = Object.freeze({ ...entry, supersededAt: committed.committedAt });
    }
  }
  csvPublishedKpiObservations = Object.freeze(next);
}

export function listCsvPublishedKpiObservations(): readonly CsvPublishedKpiObservation[] {
  return csvPublishedKpiObservations;
}

/** One published monthly operating-cost actual. A different month or currency does not match. */
export function readCsvPublishedMonthlyOperatingCost(input: {
  readonly workspaceId: WorkspaceId;
  readonly reportingMonth: string;
  readonly currency: string;
}): CsvPublishedKpiObservation | null {
  const matches = csvPublishedKpiObservations.filter((entry) =>
    entry.workspaceId === input.workspaceId &&
    entry.kpiId === MONTHLY_OPERATING_COST_KPI_ID &&
    entry.reportingMonth === input.reportingMonth &&
    entry.unit === input.currency &&
    !entry.supersededAt
  );
  return matches.length === 1 ? matches[0]! : null;
}

/**
 * Drops published KPI observations that belong to sources just removed from one
 * workspace. Other workspaces and unrelated sources stay. This is the same
 * ownership filter used by removeCsvRealDataImport.
 */
export function releaseCsvPublishedKpiObservationsForRemovedSources(
  workspaceId: WorkspaceId,
  sources: readonly { readonly sourceContextId: string; readonly importId: string }[],
): void {
  if (sources.length === 0) return;
  const sourceIds = new Set(sources.map((source) => source.sourceContextId));
  const importIds = new Set(sources.map((source) => source.importId));
  csvPublishedKpiObservations = Object.freeze(
    csvPublishedKpiObservations.filter((entry) => {
      if (entry.workspaceId !== workspaceId) return true;
      if (sourceIds.has(entry.sourceContextId)) return false;
      if (importIds.has(entry.importId)) return false;
      return true;
    }),
  );
}

function notify(kind: CsvStoreLifecycleKind): void {
  lastLifecycleKind = kind;
  version += 1;
  listeners.forEach((listener) => listener());
  if (kind !== "hydrate" && kind !== "clear") {
    persistHooks.forEach((hook) => hook());
  }
}

function publish(next: typeof committedByWorkspace, kind: CsvStoreLifecycleKind = "commit"): void {
  committedByWorkspace = Object.freeze(next);
  notify(kind);
}

function freezeWorkspaceMap<T>(entries: Readonly<Record<string, T>>): Readonly<Record<string, T>> {
  return Object.freeze({ ...entries });
}

export function subscribeCsvRealDataImports(listener: CsvImportListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCsvRealDataImportVersion(): number {
  return version;
}

export function listCsvRealDataImports(workspaceId: WorkspaceId): readonly CsvCommittedImport[] {
  const imports = Object.values(committedByWorkspace[workspaceId] ?? {});
  return Object.freeze([...imports].sort((a, b) => a.sourceContextId.localeCompare(b.sourceContextId)));
}

export function listAllCsvRealDataImports(): readonly CsvCommittedImport[] {
  return Object.freeze(
    Object.values(committedByWorkspace)
      .flatMap((workspace) => Object.values(workspace))
      .sort((left, right) => left.committedAt.localeCompare(right.committedAt) || left.sourceContextId.localeCompare(right.sourceContextId)),
  );
}

export function getCsvRealDataImport(
  workspaceId: WorkspaceId,
  sourceContextId: string,
): CsvCommittedImport | null {
  return committedByWorkspace[workspaceId]?.[sourceContextId] ?? null;
}

export function listCsvRemovedSourceReferences(workspaceId: WorkspaceId): readonly CsvRemovedSourceReference[] {
  const refs = Object.values(removedByWorkspace[workspaceId] ?? {});
  return Object.freeze([...refs].sort((a, b) => a.sourceId.localeCompare(b.sourceId)));
}

export function getCsvRemovedSourceReference(
  workspaceId: WorkspaceId,
  sourceId: string,
): CsvRemovedSourceReference | null {
  return removedByWorkspace[workspaceId]?.[sourceId] ?? null;
}

export function listCsvImportCandidates(workspaceId: WorkspaceId): readonly CsvImportCandidate[] {
  const candidates = Object.values(pendingByWorkspace[workspaceId] ?? {}).filter((entry) => !entry.replacementSourceContextId);
  return Object.freeze([...candidates].sort((a, b) => a.candidateId.localeCompare(b.candidateId)));
}

export function getCsvImportCandidate(workspaceId: WorkspaceId, candidateId: string): CsvImportCandidate | null {
  return pendingByWorkspace[workspaceId]?.[candidateId] ?? null;
}

export function saveCsvImportCandidate(
  candidate: CsvImportCandidate,
  options?: Readonly<{ replaceCandidateId?: string | null }>,
): SaveCsvImportCandidateResult {
  const refusal = refuseCrossWorkspaceCsvTarget(candidate.workspaceId);
  if (refusal) {
    return Object.freeze({
      saved: false,
      reason: refusal,
      candidate,
      existing: null,
    });
  }
  if (candidate.input.workspaceId !== candidate.workspaceId) {
    return Object.freeze({
      saved: false,
      reason: "workspace_mismatch",
      candidate,
      existing: null,
    });
  }
  const current = pendingByWorkspace[candidate.workspaceId] ?? {};
  const occupant = current[candidate.candidateId] ?? null;
  if (occupant && occupant.input.importId !== candidate.input.importId && options?.replaceCandidateId !== candidate.candidateId) {
    return Object.freeze({ saved: false, reason: "pending_duplicate", candidate, existing: occupant });
  }
  const workspace = { ...current };
  if (options?.replaceCandidateId && options.replaceCandidateId !== candidate.candidateId) {
    delete workspace[options.replaceCandidateId];
  }
  workspace[candidate.candidateId] = Object.freeze(candidate);
  pendingByWorkspace = Object.freeze({
    ...pendingByWorkspace,
    [candidate.workspaceId]: Object.freeze(workspace),
  });
  notify("save-candidate");
  return Object.freeze({ saved: true, reason: "saved", candidate, existing: occupant });
}

export function discardCsvImportCandidate(workspaceId: WorkspaceId, candidateId: string): CsvImportCandidate | null {
  if (refuseCrossWorkspaceCsvTarget(workspaceId)) return null;
  const workspace = { ...(pendingByWorkspace[workspaceId] ?? {}) };
  const existing = workspace[candidateId] ?? null;
  if (!existing) return null;
  delete workspace[candidateId];
  pendingByWorkspace = Object.freeze({
    ...pendingByWorkspace,
    [workspaceId]: Object.freeze(workspace),
  });
  notify("discard");
  return existing;
}

/**
 * Prepare happens outside this function. Publication is one assignment after
 * every guard succeeds, so an invalid/failed replacement preserves prior truth.
 */
export function commitPreparedCsvRealDataImport(input: Readonly<{
  prepared: CsvPreparedImport;
  expectedWorkspaceId: WorkspaceId;
  mode: CsvReimportMode;
  committedAt: string;
}>): CsvImportCommitResult {
  if (
    input.prepared.workspaceId !== input.expectedWorkspaceId ||
    (input.prepared.handoff != null && input.prepared.handoff.workspaceId !== input.expectedWorkspaceId)
  ) {
    const existing = getCsvRealDataImport(input.expectedWorkspaceId, input.prepared.sourceContextId);
    return Object.freeze({ committed: false, reason: "workspace_mismatch", previous: existing, current: existing });
  }
  const coordination = requireWorkspaceMutationCoordination();
  if (coordination) {
    const existing = getCsvRealDataImport(input.expectedWorkspaceId, input.prepared.sourceContextId);
    return Object.freeze({ committed: false, reason: coordination, previous: existing, current: existing });
  }
  recoverWorkspaceRegistryFromStorage();
  const authority = evaluateWorkspaceAuthority(input.expectedWorkspaceId);
  if (!authority.ok || workspaceMutationsBlocked(input.expectedWorkspaceId)) {
    const existing = getCsvRealDataImport(input.expectedWorkspaceId, input.prepared.sourceContextId);
    const deleting = workspaceMutationsBlocked(input.expectedWorkspaceId) || authority.ok === false && authority.reason === "deletion-in-progress";
    return Object.freeze({
      committed: false,
      reason: deleting ? "deletion-in-progress" : "wrong_workspace",
      previous: existing,
      current: existing,
    });
  }
  const refusal = refuseCrossWorkspaceCsvTarget(input.expectedWorkspaceId);
  if (refusal) {
    const existing = getCsvRealDataImport(input.expectedWorkspaceId, input.prepared.sourceContextId);
    return Object.freeze({
      committed: false,
      reason: refusal,
      previous: existing,
      current: existing,
    });
  }
  const existing = getCsvRealDataImport(input.expectedWorkspaceId, input.prepared.sourceContextId);
  if (input.mode === "cancel") {
    return Object.freeze({ committed: false, reason: "cancelled", previous: existing, current: existing });
  }
  if (!input.prepared.ready || !input.prepared.handoff || !input.prepared.dataReality || !input.prepared.runtime || !input.prepared.advisor) {
    return Object.freeze({ committed: false, reason: "not_ready", previous: existing, current: existing });
  }
  if (existing && input.mode === "new") {
    return Object.freeze({ committed: false, reason: "source_exists", previous: existing, current: existing });
  }

  const committed: CsvCommittedImport = Object.freeze({
    workspaceId: input.expectedWorkspaceId,
    sourceContextId: input.prepared.sourceContextId,
    importId: input.prepared.importId,
    committedAt: input.committedAt,
    prepared: input.prepared,
  });
  const workspaceImports = Object.freeze({
    ...(committedByWorkspace[input.expectedWorkspaceId] ?? {}),
    [input.prepared.sourceContextId]: committed,
  });
  const workspacePending = { ...(pendingByWorkspace[input.expectedWorkspaceId] ?? {}) };
  delete workspacePending[input.prepared.sourceContextId];
  pendingByWorkspace = Object.freeze({
    ...pendingByWorkspace,
    [input.expectedWorkspaceId]: Object.freeze(workspacePending),
  });
  commitInvocationCount += 1;
  recordCsvPublishedKpiObservations(committed);
  publish({ ...committedByWorkspace, [input.expectedWorkspaceId]: workspaceImports }, "commit");
  if (existing && input.mode === "replace") {
    notifyCsvImportLifecycle(Object.freeze({
      kind: "replaced" as const,
      workspaceId: input.expectedWorkspaceId,
      sourceContextId: committed.sourceContextId,
      previousImportId: existing.importId,
      nextImportId: committed.importId,
    }));
  }
  return Object.freeze({ committed: true, reason: existing ? "replaced" : "committed", previous: existing, current: committed });
}

type CsvImportLifecycleNotice = Readonly<{ kind: "replaced" | "deleted"; workspaceId: string; sourceContextId: string; previousImportId: string | null; nextImportId: string | null }>;
const csvImportLifecycleListeners = new Set<(notice: CsvImportLifecycleNotice) => void>();

export function subscribeCsvImportLifecycle(listener: (notice: CsvImportLifecycleNotice) => void): () => void {
  csvImportLifecycleListeners.add(listener);
  return () => csvImportLifecycleListeners.delete(listener);
}

function notifyCsvImportLifecycle(notice: CsvImportLifecycleNotice): void {
  for (const listener of csvImportLifecycleListeners) listener(notice);
}

/**
 * Remove a committed source after DATA-UX:5 review. The store is the only
 * lifecycle writer. Active sources stay refused unless the manager already
 * confirmed destructive removal. Historical references are not active sources.
 */
export function removeCsvRealDataImport(input: Readonly<{
  workspaceId: WorkspaceId;
  sourceContextId: string;
  activeSourceContextId: string | null;
  confirmedActiveRemoval?: boolean;
  removedAt?: string;
}>): CsvImportRemoveResult {
  const removalRefusal = refuseCrossWorkspaceCsvTarget(input.workspaceId);
  if (removalRefusal) {
    return Object.freeze({
      removed: false,
      reason: removalRefusal,
      removedImport: null,
      historicalReference: null,
    });
  }
  const existing = getCsvRealDataImport(input.workspaceId, input.sourceContextId);
  if (!existing) {
    return Object.freeze({
      removed: false,
      reason: "not_found",
      removedImport: null,
      historicalReference: null,
    });
  }
  if (existing.workspaceId !== input.workspaceId) {
    return Object.freeze({
      removed: false,
      reason: "workspace_mismatch",
      removedImport: null,
      historicalReference: null,
    });
  }
  if (
    input.activeSourceContextId === input.sourceContextId &&
    input.confirmedActiveRemoval !== true
  ) {
    return Object.freeze({
      removed: false,
      reason: "active_source",
      removedImport: existing,
      historicalReference: null,
    });
  }
  const historicalReference: CsvRemovedSourceReference = Object.freeze({
    workspaceId: existing.workspaceId,
    sourceId: existing.sourceContextId,
    importId: existing.importId,
    label: existing.prepared.fileName,
    sourceType: "csv" as const,
    snapshotRef: existing.prepared.handoff?.sourceSnapshotId ?? existing.prepared.snapshot?.snapshotId ?? null,
    mappingId: existing.prepared.mapping.mappingId,
    removedAt: input.removedAt ?? existing.committedAt,
    historical: true as const,
    suppliesCurrentReality: false as const,
    transfersSemanticConfirmation: false as const,
  });
  const workspaceImports = { ...(committedByWorkspace[input.workspaceId] ?? {}) };
  delete workspaceImports[input.sourceContextId];
  const workspaceHistory = Object.freeze({
    ...(removedByWorkspace[input.workspaceId] ?? {}),
    [input.sourceContextId]: historicalReference,
  });
  committedByWorkspace = Object.freeze({
    ...committedByWorkspace,
    [input.workspaceId]: Object.freeze(workspaceImports),
  });
  removedByWorkspace = Object.freeze({
    ...removedByWorkspace,
    [input.workspaceId]: workspaceHistory,
  });
  releaseCsvPublishedKpiObservationsForRemovedSources(input.workspaceId, [{
    sourceContextId: input.sourceContextId,
    importId: existing.importId,
  }]);
  dropDatasetReferences(input.workspaceId, input.sourceContextId);
  archiveRelationshipsForRemovedObject(
    input.workspaceId,
    canonicalDataObjectId(input.workspaceId, input.sourceContextId),
  );
  detachCanonicalDatasetSource({
    workspaceId: input.workspaceId,
    datasetId: input.sourceContextId,
  });
  notify("remove");
  notifyCsvImportLifecycle(Object.freeze({
    kind: "deleted" as const,
    workspaceId: input.workspaceId,
    sourceContextId: input.sourceContextId,
    previousImportId: existing.importId,
    nextImportId: null,
  }));
  return Object.freeze({
    removed: true,
    reason: "removed",
    removedImport: existing,
    historicalReference,
  });
}

/**
 * Removes every CSV record owned by one workspace. Does not clear other workspaces.
 * Refuses a target that is not the canonical live workspace.
 */
export function removeWorkspaceCsvData(workspaceId: WorkspaceId): Readonly<{
  removed: boolean;
  reason: "removed" | "wrong_workspace" | "refused_workflow_key";
  removedSourceIds: readonly string[];
  discardedCandidateIds: readonly string[];
}> {
  const refusal = refuseCrossWorkspaceCsvTarget(workspaceId);
  if (refusal) {
    return Object.freeze({
      removed: false,
      reason: refusal,
      removedSourceIds: Object.freeze([]),
      discardedCandidateIds: Object.freeze([]),
    });
  }
  const removedSourceIds: string[] = [];
  for (const entry of listCsvRealDataImports(workspaceId)) {
    const result = removeCsvRealDataImport({
      workspaceId,
      sourceContextId: entry.sourceContextId,
      activeSourceContextId: null,
      removedAt: entry.committedAt,
    });
    if (result.removed) removedSourceIds.push(entry.sourceContextId);
  }
  const discardedCandidateIds: string[] = [];
  for (const candidate of listCsvImportCandidates(workspaceId)) {
    const discarded = discardCsvImportCandidate(workspaceId, candidate.candidateId);
    if (discarded) discardedCandidateIds.push(candidate.candidateId);
  }
  const replacements = Object.values(pendingByWorkspace[workspaceId] ?? {});
  for (const candidate of replacements) {
    const discarded = discardCsvImportCandidate(workspaceId, candidate.candidateId);
    if (discarded) discardedCandidateIds.push(candidate.candidateId);
  }
  forgetWorkspaceCsvRemovalHistory(workspaceId);
  return Object.freeze({
    removed: true,
    reason: "removed",
    removedSourceIds: Object.freeze(removedSourceIds),
    discardedCandidateIds: Object.freeze(discardedCandidateIds),
  });
}

/** Drops non-current removal history for one Workspace. Committed imports of other Workspaces stay. */
export function listCsvRemovalHistoryWorkspaceIds(): readonly WorkspaceId[] {
  return Object.freeze(Object.keys(removedByWorkspace));
}

export function forgetWorkspaceCsvRemovalHistory(workspaceId: WorkspaceId): boolean {
  if (!removedByWorkspace[workspaceId]) return false;
  const next = { ...removedByWorkspace };
  delete next[workspaceId];
  removedByWorkspace = Object.freeze(next);
  withoutWorkspaceKpis(workspaceId);
  notify("remove");
  return true;
}

export function getCsvRealDataImportCommitInvocationCount(): number {
  return commitInvocationCount;
}

export function getCsvRealDataImportLastLifecycleKind(): CsvStoreLifecycleKind | null {
  return lastLifecycleKind;
}

export function registerCsvDurabilityPersistHook(hook: () => void): () => void {
  persistHooks.add(hook);
  return () => persistHooks.delete(hook);
}

export type CsvRealDataImportExportedState = Readonly<{
  committed: readonly CsvCommittedImport[];
  pending: readonly CsvImportCandidate[];
  removed: readonly CsvRemovedSourceReference[];
  /** Present on snapshots taken after KPI history became part of the import transaction. */
  publishedKpiObservations?: readonly CsvPublishedKpiObservation[];
}>;

export function exportCsvRealDataImportState(): CsvRealDataImportExportedState {
  return Object.freeze({
    committed: Object.freeze(Object.values(committedByWorkspace).flatMap((workspace) => Object.values(workspace))),
    pending: Object.freeze(Object.values(pendingByWorkspace).flatMap((workspace) => Object.values(workspace))),
    removed: Object.freeze(Object.values(removedByWorkspace).flatMap((workspace) => Object.values(workspace))),
    publishedKpiObservations: Object.freeze(csvPublishedKpiObservations.map((entry) => Object.freeze({ ...entry }))),
  });
}

function groupByWorkspace<T extends { workspaceId: WorkspaceId }>(
  records: readonly T[],
  keyOf: (record: T) => string,
): Readonly<Record<WorkspaceId, Readonly<Record<string, T>>>> {
  const next: Record<string, Record<string, T>> = {};
  for (const record of records) {
    next[record.workspaceId] ??= {};
    next[record.workspaceId]![keyOf(record)] = record;
  }
  return Object.freeze(Object.fromEntries(
    Object.entries(next).map(([workspaceId, values]) => [workspaceId, freezeWorkspaceMap(values)]),
  ));
}

function withoutWorkspaceKpis(workspaceId: WorkspaceId): void {
  csvPublishedKpiObservations = Object.freeze(
    csvPublishedKpiObservations.filter((entry) => entry.workspaceId !== workspaceId),
  );
}

/** Drops one workspace from the runtime projection. Does not write browser durability. */
export function releaseWorkspaceCsvAuthority(workspaceId: WorkspaceId): void {
  const next = { ...committedByWorkspace };
  delete next[workspaceId];
  committedByWorkspace = Object.freeze(next);
  const pending = { ...pendingByWorkspace };
  delete pending[workspaceId];
  pendingByWorkspace = Object.freeze(pending);
  withoutWorkspaceKpis(workspaceId);
  notify("hydrate");
}

/**
 * Installs server-accepted imports for one workspace.
 * Hydration does not call the IndexedDB persist hook.
 */
export function installAuthoritativeWorkspaceCsv(imports: readonly CsvCommittedImport[]): void {
  if (imports.length === 0) return;
  const workspaceId = imports[0]!.workspaceId;
  const next = { ...committedByWorkspace };
  delete next[workspaceId];
  committedByWorkspace = Object.freeze(next);
  withoutWorkspaceKpis(workspaceId);
  const workspaceImports: Record<string, CsvCommittedImport> = {};
  for (const entry of imports) {
    if (entry.workspaceId !== workspaceId) continue;
    workspaceImports[entry.sourceContextId] = Object.freeze(entry);
    recordCsvPublishedKpiObservations(entry);
  }
  committedByWorkspace = Object.freeze({
    ...committedByWorkspace,
    [workspaceId]: Object.freeze(workspaceImports),
  });
  notify("hydrate");
}

export function hydrateCsvRealDataImportState(input: CsvRealDataImportExportedState): void {
  committedByWorkspace = groupByWorkspace(input.committed, (entry) => entry.sourceContextId);
  pendingByWorkspace = groupByWorkspace(input.pending, (entry) => entry.candidateId);
  removedByWorkspace = groupByWorkspace(input.removed, (entry) => entry.sourceId);
  csvPublishedKpiObservations = Object.freeze(
    input.publishedKpiObservations?.map((entry) => Object.freeze({ ...entry })) ?? [],
  );
  if (!input.publishedKpiObservations) {
    for (const entry of input.committed) recordCsvPublishedKpiObservations(entry);
  }
  notify("hydrate");
}

export function clearCsvRealDataImportStore(): void {
  committedByWorkspace = Object.freeze({});
  removedByWorkspace = Object.freeze({});
  pendingByWorkspace = Object.freeze({});
  csvPublishedKpiObservations = Object.freeze([]);
  notify("clear");
}

export function resetCsvRealDataImportStoreForTests(): void {
  committedByWorkspace = Object.freeze({});
  removedByWorkspace = Object.freeze({});
  pendingByWorkspace = Object.freeze({});
  csvPublishedKpiObservations = Object.freeze([]);
  version = 0;
  commitInvocationCount = 0;
  lastLifecycleKind = null;
  listeners.clear();
  persistHooks.clear();
}
