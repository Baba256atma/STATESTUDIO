/**
 * Workspace-owned management subjects.
 *
 * Managed-subject identity declares which KPI evidence is Capacity.
 * The organizational object registry owns MACHINE, RESOURCE, and the
 * other entity types, and rejects any other record. A management subject
 * is neither of those, so activation is stored here.
 * KPI definitions stay in the executive operations registry.
 */

import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";
import { EXECUTIVE_OPERATIONS_KPI_DEFINITIONS } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import type { CsvCommittedImport } from "../data-reality/csvRealDataImportStore.ts";
import { CANONICAL_MANAGED_SUBJECT_BINDINGS } from "./managedSubjectIdentity.ts";
import type { NexoraMVPObjectInteractionCatalog } from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import type { NexoraMVPStageObjectFixture } from "../nex-mvp/nexoraMVPStageFixtures.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";

export const WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY = "nexora.workspace-management-subjects.v1" as const;
export const WORKSPACE_MANAGEMENT_SUBJECT_KIND = "management-subject" as const;

const CAPACITY_BINDING = CANONICAL_MANAGED_SUBJECT_BINDINGS.find(
  (entry) => entry.evidenceId === "kpi.production.capacity-utilization",
);

export type WorkspaceManagementSubject = Readonly<{
  schemaVersion: 1;
  workspaceId: string;
  subjectId: string;
  kind: typeof WORKSPACE_MANAGEMENT_SUBJECT_KIND;
  displayName: string;
  evidenceId: string;
  referenceId: string;
  mappingId: string;
  sourceContextId: string;
  deckIds: readonly string[];
  status: "active";
  approvedAt: string;
}>;

export type CapacityActivationProposal = Readonly<{
  displayName: "Capacity" | "Operating Cost";
  kpiId: string;
  kpiName: string;
  unit: string;
  mappingId: string;
  fileName: string;
  sourceContextId: string;
  workspaceId: string;
  workspaceName: string;
  deckId: string;
  pending: boolean;
  existingSubjectId: string | null;
}>;

const listeners = new Set<() => void>();
let subjects: readonly WorkspaceManagementSubject[] = Object.freeze([]);
let revision = 0;
let hydrated = false;

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return readNexoraBusinessStorage();
  } catch {
    return null;
  }
}

function emit(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

function persist(): void {
  const current = storage();
  if (!current) return;
  current.setItem(
    WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY,
    JSON.stringify({ identity: "workspace-management-subject", schemaVersion: 1, subjects }),
  );
}

function parseSubject(value: unknown): WorkspaceManagementSubject | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<WorkspaceManagementSubject>;
  if (record.schemaVersion !== 1 || record.kind !== WORKSPACE_MANAGEMENT_SUBJECT_KIND) return null;
  if (record.status !== "active") return null;
  if (typeof record.workspaceId !== "string" || typeof record.subjectId !== "string") return null;
  if (typeof record.evidenceId !== "string" || typeof record.referenceId !== "string") return null;
  if (typeof record.mappingId !== "string" || typeof record.sourceContextId !== "string") return null;
  if (typeof record.displayName !== "string" || typeof record.approvedAt !== "string") return null;
  if (!Array.isArray(record.deckIds) || record.deckIds.some((id) => typeof id !== "string")) return null;
  if (record.subjectId !== managementSubjectId(record.workspaceId, record.evidenceId)) return null;
  return Object.freeze({
    schemaVersion: 1,
    workspaceId: record.workspaceId,
    subjectId: record.subjectId,
    kind: WORKSPACE_MANAGEMENT_SUBJECT_KIND,
    displayName: record.displayName,
    evidenceId: record.evidenceId,
    referenceId: record.referenceId,
    mappingId: record.mappingId,
    sourceContextId: record.sourceContextId,
    deckIds: Object.freeze([...record.deckIds]),
    status: "active",
    approvedAt: record.approvedAt,
  });
}

export function ensureWorkspaceManagementSubjectsHydrated(): void {
  if (hydrated) return;
  hydrated = true;
  const raw = storage()?.getItem(WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as { subjects?: unknown };
    if (!Array.isArray(parsed.subjects)) return;
    subjects = Object.freeze(parsed.subjects.flatMap((entry) => {
      const subject = parseSubject(entry);
      return subject ? [subject] : [];
    }));
  } catch {
    subjects = Object.freeze([]);
  }
}

export function subscribeWorkspaceManagementSubjects(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getWorkspaceManagementSubjectRevision(): number {
  ensureWorkspaceManagementSubjectsHydrated();
  return revision;
}

export function resetWorkspaceManagementSubjectsForTests(): void {
  subjects = Object.freeze([]);
  hydrated = true;
  revision += 1;
  storage()?.removeItem(WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY);
}

export function reloadWorkspaceManagementSubjectsForTests(): void {
  subjects = Object.freeze([]);
  hydrated = false;
  ensureWorkspaceManagementSubjectsHydrated();
}

export function managementSubjectId(workspaceId: string, evidenceId: string): string {
  return `ms:${encodeURIComponent(workspaceId)}:${evidenceId}`;
}

export function findWorkspaceManagementSubject(subjectId: string): WorkspaceManagementSubject | null {
  ensureWorkspaceManagementSubjectsHydrated();
  return subjects.find((subject) => subject.subjectId === subjectId) ?? null;
}

export function isActiveWorkspaceManagementSubject(subjectId: string | null | undefined): boolean {
  if (!subjectId) return false;
  const subject = findWorkspaceManagementSubject(subjectId);
  return subject?.kind === WORKSPACE_MANAGEMENT_SUBJECT_KIND && subject.status === "active";
}

/**
 * Object identities named by the evidence binding for an activated subject.
 * The workspace id stays the subject. These ids let KPI publication and
 * outcome capture recognize that subject without accepting an id prefix.
 */
export function canonicalObjectIdsForManagementSubject(subjectId: string): readonly string[] {
  const subject = findWorkspaceManagementSubject(subjectId);
  if (!subject) return Object.freeze([]);
  const binding = CANONICAL_MANAGED_SUBJECT_BINDINGS.find((entry) => entry.evidenceId === subject.evidenceId);
  if (!binding) return Object.freeze([]);
  return Object.freeze([binding.canonicalSubjectId, binding.referenceId]);
}

/** Demo fixture or an activated workspace subject bound to the capacity-utilization KPI. */
export function carriesCapacityUtilizationEvidence(subjectId: string): boolean {
  if (subjectId === "obj-capacity") return true;
  const subject = findWorkspaceManagementSubject(subjectId);
  return subject?.evidenceId === CAPACITY_BINDING?.evidenceId && subject?.status === "active";
}

export function resolveWorkspaceManagementSubject(input: {
  readonly workspaceId: string;
  readonly subjectId: string;
  readonly deckId: string;
}):
  | Readonly<{ ok: true; subject: WorkspaceManagementSubject }>
  | Readonly<{ ok: false; reason: "unknown" | "wrong-workspace" | "wrong-kind" | "not-visible" }> {
  const subject = findWorkspaceManagementSubject(input.subjectId);
  if (!subject) return Object.freeze({ ok: false, reason: "unknown" });
  if (subject.kind !== WORKSPACE_MANAGEMENT_SUBJECT_KIND) return Object.freeze({ ok: false, reason: "wrong-kind" });
  if (subject.workspaceId !== input.workspaceId) return Object.freeze({ ok: false, reason: "wrong-workspace" });
  if (!subject.deckIds.includes(input.deckId)) return Object.freeze({ ok: false, reason: "not-visible" });
  return Object.freeze({ ok: true, subject });
}

export function listVisibleWorkspaceManagementSubjects(
  workspaceId: string,
  deckId: string,
): readonly WorkspaceManagementSubject[] {
  ensureWorkspaceManagementSubjectsHydrated();
  return Object.freeze(subjects.filter((subject) =>
    resolveWorkspaceManagementSubject({ workspaceId, subjectId: subject.subjectId, deckId }).ok));
}

function capacityDefinition() {
  return EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.find(
    (definition) => definition.id === CAPACITY_BINDING?.evidenceId && definition.objectKey === "production",
  ) ?? null;
}

const OPERATING_COST_BINDING = CANONICAL_MANAGED_SUBJECT_BINDINGS.find(
  (entry) => entry.evidenceId === "kpi.cost.monthly-operating-cost",
);

function operatingCostDefinition() {
  return EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.find(
    (definition) => definition.id === OPERATING_COST_BINDING?.evidenceId && definition.objectKey === "cost",
  ) ?? null;
}

function proposalForPublishedKpi(input: {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly deckId: string;
  readonly source: CsvCommittedImport;
  readonly definition: { readonly id: string; readonly name: string; readonly unit: string };
  readonly objectKey: string;
  readonly displayName: "Capacity" | "Operating Cost";
}): CapacityActivationProposal | null {
  if (input.source.workspaceId !== input.workspaceId) return null;
  const published = input.source.prepared.dataReality?.kpis.some(
    (kpi) => kpi.kpiId === input.definition.id && kpi.objectKey === input.objectKey,
  );
  if (!published) return null;
  const existing = subjects.find(
    (subject) => subject.workspaceId === input.workspaceId && subject.evidenceId === input.definition.id,
  ) ?? null;
  return Object.freeze({
    displayName: input.displayName,
    kpiId: input.definition.id,
    kpiName: input.definition.name,
    unit: input.definition.unit,
    mappingId: input.source.prepared.mapping.mappingId,
    fileName: input.source.prepared.fileName,
    sourceContextId: input.source.sourceContextId,
    workspaceId: input.workspaceId,
    workspaceName: input.workspaceName,
    deckId: input.deckId,
    pending: existing == null,
    existingSubjectId: existing?.subjectId ?? null,
  });
}

export function proposeCapacityManagementSubject(input: {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly deckId: string;
  readonly source: CsvCommittedImport;
}): CapacityActivationProposal | null {
  ensureWorkspaceManagementSubjectsHydrated();
  const definition = capacityDefinition();
  if (!definition || !CAPACITY_BINDING?.referenceId) return null;
  return proposalForPublishedKpi({ ...input, definition, objectKey: "production", displayName: "Capacity" });
}

export function proposeOperatingCostManagementSubject(input: {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly deckId: string;
  readonly source: CsvCommittedImport;
}): CapacityActivationProposal | null {
  ensureWorkspaceManagementSubjectsHydrated();
  const definition = operatingCostDefinition();
  if (!definition || !OPERATING_COST_BINDING?.referenceId) return null;
  return proposalForPublishedKpi({ ...input, definition, objectKey: "cost", displayName: "Operating Cost" });
}

/** The published KPI on this import, if it has a canonical management-subject binding. */
export function proposeManagementSubjectActivation(input: {
  readonly workspaceId: string;
  readonly workspaceName: string;
  readonly deckId: string;
  readonly source: CsvCommittedImport;
}): CapacityActivationProposal | null {
  return proposeCapacityManagementSubject(input) ?? proposeOperatingCostManagementSubject(input);
}

export function activateCapacityManagementSubject(
  proposal: CapacityActivationProposal,
  approvedAt: string,
):
  | Readonly<{ ok: true; subject: WorkspaceManagementSubject; reused: boolean }>
  | Readonly<{ ok: false; reason: "protected-workspace" | "pending-only" }> {
  if (isProtectedDemoWorkspaceId(proposal.workspaceId)) return Object.freeze({ ok: false, reason: "protected-workspace" });
  ensureWorkspaceManagementSubjectsHydrated();
  const evidenceId = proposal.kpiId;
  const binding = CANONICAL_MANAGED_SUBJECT_BINDINGS.find((entry) => entry.evidenceId === evidenceId);
  const referenceId = binding?.referenceId;
  if (!referenceId || !binding?.evidenceId) return Object.freeze({ ok: false, reason: "pending-only" });
  const subjectId = managementSubjectId(proposal.workspaceId, evidenceId);
  const existing = subjects.find((subject) => subject.subjectId === subjectId) ?? null;
  const deckIds = Object.freeze([...new Set([...(existing?.deckIds ?? []), proposal.deckId])]);
  const subject = Object.freeze({
    schemaVersion: 1 as const,
    workspaceId: proposal.workspaceId,
    subjectId,
    kind: WORKSPACE_MANAGEMENT_SUBJECT_KIND,
    displayName: proposal.displayName,
    evidenceId,
    referenceId,
    mappingId: proposal.mappingId,
    sourceContextId: proposal.sourceContextId,
    deckIds,
    status: "active" as const,
    approvedAt: existing?.approvedAt ?? approvedAt,
  });
  subjects = Object.freeze([
    ...subjects.filter((entry) => entry.subjectId !== subjectId),
    subject,
  ]);
  persist();
  emit();
  return Object.freeze({ ok: true, subject, reused: existing != null });
}

export function managementSubjectStageObject(subject: WorkspaceManagementSubject): NexoraMVPStageObjectFixture {
  return Object.freeze({
    id: subject.subjectId,
    label: subject.displayName,
    kind: "object" as const,
    managerWorkspaceId: subject.workspaceId,
    position: [0, 0.2, 0] as const,
    status: "watch" as const,
    attention: "important" as const,
  });
}

export function catalogWithVisibleManagementSubjects(
  catalog: NexoraMVPObjectInteractionCatalog,
  workspaceId: string,
  deckId: string,
): NexoraMVPObjectInteractionCatalog {
  const visible = listVisibleWorkspaceManagementSubjects(workspaceId, deckId);
  if (visible.length === 0) return catalog;
  const objects = [...catalog.objects];
  for (const subject of visible) {
    if (objects.some((object) => object.id === subject.subjectId)) continue;
    objects.push(managementSubjectStageObject(subject));
  }
  return Object.freeze({
    ...catalog,
    objects: Object.freeze(objects),
  });
}
