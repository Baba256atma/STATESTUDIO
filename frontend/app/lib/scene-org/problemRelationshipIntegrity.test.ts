import assert from "node:assert/strict";
import { test } from "node:test";

import { assignManagerDatasetReference, removeManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { deleteWorkspaceKeyResult } from "../okr/workspaceOkrContract.ts";
import { archiveDecisionNode, createDecisionGoal, deleteDecisionNode, renameDecisionGoal, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { assignCanonicalObjectToDeck, createCanonicalObject, deleteCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY, getKpiApprovalContinuity, resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { resetDecisionGoalKeyResultsForTests, saveDecisionGoalKeyResult } from "./decisionGoalKeyResult.ts";
import {
  PROBLEM_STORAGE_KEY,
  applyProblemRelationships,
  createProblemProposal,
  getActiveProblemRelationships,
  getArchivedProblemRelationships,
  getCanonicalProblem,
  getProblemRelationshipHistory,
  linkProblemEvidence,
  linkProblemGoal,
  linkProblemKeyResult,
  linkProblemKpiContext,
  linkProblemObject,
  listProblemsForKpiContext,
  listProblemsForObject,
  reconcileProblemRelationshipIntegrity,
  resetProblemProposalsForTests,
  resolveProblemContext,
  restoreProblemRelationship,
} from "./problemManagement.ts";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  failProblemWrites = 0;
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void {
    if (key === PROBLEM_STORAGE_KEY && this.failProblemWrites > 0) {
      this.failProblemWrites -= 1;
      throw new Error("quota");
    }
    this.values.set(key, value);
  }
}

const NOW = "2026-12-15T12:00:00.000Z";
const LATER = "2026-12-15T13:00:00.000Z";
const DELIVERY = "kpi.shipping.on-time-rate";
const COST = "kpi.cost.monthly-operating-cost";
const CAPACITY = "kpi.production.capacity-utilization";

function isolate(problemStorage: MemoryStorage = new MemoryStorage()) {
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalMutationJournalForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetDecisionGoalKeyResultsForTests(new MemoryStorage());
  setDeckDatasetReferenceStorageForTests(new MemoryStorage());
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
  resetProblemProposalsForTests(problemStorage);
  return problemStorage;
}

function company(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  return created;
}

function deck(workspaceId: string, name: string) {
  const created = createManagerDeck({ workspaceId, name, kind: "DEPARTMENT" });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("deck");
  return created.value.deckId;
}

function object(workspaceId: string, deckId: string, displayName: string) {
  const created = createCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName, deckId });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("object");
  return created.value;
}

function approve(workspaceId: string, canonicalObjectId: string, kpiIds: readonly string[]) {
  const saved = saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId, kpiIds });
  assert.equal(saved.ok, true);
}

function problem(workspaceId: string, deckId: string, statement: string, operationId: string) {
  const created = createProblemProposal({ workspaceId, deckId, statement, operationId, now: NOW });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("problem");
  return created.value;
}

test("A03 A04 removal and reapproval without a Problem read stays inactive across reload", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  const linked = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  assert.equal(linked.ok, true, "A01");
  if (!linked.ok) return;
  const relationshipId = linked.value.relationshipId ?? "";
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [] });
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [DELIVERY] });
  resetProblemProposalsForTests(store);
  const reloaded = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(reloaded.ok && reloaded.value.kpiContexts[0]?.validity, "archived", "A03 A04");
  assert.equal(reloaded.ok && reloaded.value.kpiContexts[0]?.validityReason, "KPI_APPROVAL_WITHDRAWN", "B02");
  assert.equal(reloaded.ok && reloaded.value.problemId, created.problemId, "problem remains");
  const bypass = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  assert.equal(bypass.ok, false, "C12");
  if (bypass.ok) return;
  assert.equal(bypass.reason, "restoration-required", "C13");
  const active = getActiveProblemRelationships(workspace.workspaceId, project, created.problemId);
  assert.equal(active.ok && active.value.kpiContexts.length, 0, "G01");
  const archived = getArchivedProblemRelationships(workspace.workspaceId, project, created.problemId);
  assert.equal(archived.ok && archived.value.kpiContexts.length, 1, "B07");
  const restored = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, relationshipId, now: LATER });
  assert.equal(restored.ok && restored.value.problem.status, "PROPOSED", "C01 C11");
  const again = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(again.ok && again.value.kpiContexts[0]?.validity, "active", "C01");
  assert.equal(again.ok && again.value.kpiContexts[0]?.relationship.history.filter((entry) => entry.kind === "ARCHIVED").length, 1, "C08");
  assert.equal(again.ok && again.value.kpiContexts[0]?.relationship.createdAt, LATER, "B04");
  const replay = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, relationshipId, now: LATER });
  assert.equal(replay.ok && replay.value.replayed, true, "C07");
  const history = getProblemRelationshipHistory(workspace.workspaceId, project, created.problemId);
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "RESTORED").length, 1, "C07");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [] });
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [DELIVERY] });
  const secondRestore = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, relationshipId, now: LATER });
  assert.equal(secondRestore.ok, true, "B09");
  const cycles = getProblemRelationshipHistory(workspace.workspaceId, project, created.problemId);
  assert.equal(cycles.ok && cycles.value.filter((entry) => entry.kind === "ARCHIVED").length, 2, "B09");
  assert.equal(cycles.ok && cycles.value.filter((entry) => entry.kind === "RESTORED").length, 2, "B09");
  assert.equal(cycles.ok && cycles.value[0]?.kind, "CREATED", "B03");
});

test("A05-A10 unrelated KPI edits and shared approval stay scoped", () => {
  isolate();
  const workspace = company("Construction Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const schedule = object(workspace.workspaceId, project1, "Schedule");
  assignCanonicalObjectToDeck({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, deckId: project2 });
  const finance = object(workspace.workspaceId, project1, "Finance");
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY, COST, CAPACITY]);
  approve(workspace.workspaceId, finance.canonicalObjectId, [COST]);
  const first = problem(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const second = problem(workspace.workspaceId, project2, "A second project delivery concern.", "delivery-2");
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: "2026-03", now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project2, problemId: second.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: "2026-04", now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: finance.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [COST, DELIVERY, CAPACITY] });
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [DELIVERY, COST, CAPACITY] });
  const unchanged = resolveProblemContext(workspace.workspaceId, project1, first.problemId);
  assert.equal(unchanged.ok && unchanged.value.kpiContexts.filter((entry) => entry.validity === "active").length, 3, "A05 A06 A08");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [DELIVERY, COST] });
  const removedUnrelated = resolveProblemContext(workspace.workspaceId, project1, first.problemId);
  assert.equal(removedUnrelated.ok && removedUnrelated.value.kpiContexts.filter((entry) => entry.relationship.canonicalObjectId === schedule.canonicalObjectId && entry.validity === "active").length, 2, "A07");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: finance.canonicalObjectId, kpiIds: [] });
  const otherObject = resolveProblemContext(workspace.workspaceId, project1, first.problemId);
  assert.equal(otherObject.ok && otherObject.value.kpiContexts.find((entry) => entry.relationship.canonicalObjectId === schedule.canonicalObjectId && entry.relationship.kpiId === DELIVERY)?.validity, "active", "A09");
  assert.equal(otherObject.ok && otherObject.value.kpiContexts.find((entry) => entry.relationship.canonicalObjectId === finance.canonicalObjectId)?.validity, "archived", "A09");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [COST] });
  const project1View = resolveProblemContext(workspace.workspaceId, project1, first.problemId);
  const project2View = resolveProblemContext(workspace.workspaceId, project2, second.problemId);
  assert.equal(project1View.ok && project1View.value.kpiContexts.find((entry) => entry.relationship.kpiId === DELIVERY)?.validity, "archived", "A10 A12");
  assert.equal(project2View.ok && project2View.value.kpiContexts[0]?.validity, "archived", "A12");
  assert.equal(project1View.ok && JSON.stringify(project1View.value).includes(second.problemId), false, "deck isolation");
  const restored = project1View.ok ? restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, relationshipId: project1View.value.kpiContexts.find((entry) => entry.relationship.kpiId === DELIVERY)?.relationship.relationshipId ?? "", now: LATER }) : null;
  assert.equal(restored?.ok, false, "C02 still unapproved");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [COST, DELIVERY] });
  const eligible = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, relationshipId: project1View.ok ? project1View.value.kpiContexts.find((entry) => entry.relationship.kpiId === DELIVERY && entry.relationship.period === "2026-03")?.relationship.relationshipId ?? "" : "", now: LATER });
  assert.equal(eligible.ok, true, "A11 C01");
  const otherDeck = resolveProblemContext(workspace.workspaceId, project2, second.problemId);
  assert.equal(otherDeck.ok && otherDeck.value.kpiContexts[0]?.validity, "archived", "A12 restore is deck local");
  const reverse = listProblemsForKpiContext(workspace.workspaceId, project2, schedule.canonicalObjectId, DELIVERY, "2026-04");
  assert.equal(reverse.ok && reverse.value.length, 0, "G04");
});

test("D01-D09 object goal and key result identity does not inherit across recreation", () => {
  isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  const finance = object(workspace.workspaceId, project, "Finance");
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: finance.canonicalObjectId, now: LATER });
  const delivery = createDecisionGoal({ workspaceId: workspace.workspaceId, deckId: project, name: "Complete deliveries on time", now: NOW });
  const quality = createDecisionGoal({ workspaceId: workspace.workspaceId, deckId: project, name: "Maintain production quality", now: NOW });
  assert.equal(delivery.ok && quality.ok, true);
  if (!delivery.ok || !quality.ok) return;
  linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, goalId: delivery.value.goalId, now: LATER });
  linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, goalId: quality.value.goalId, now: LATER });
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const approved = approveDeckGoalKpiRelationship({ workspaceId: workspace.workspaceId, deckId: project, goalId: delivery.value.goalId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, reason: "On-time delivery is the approved indicator for this goal.", now: NOW });
  assert.equal(approved.ok, true);
  const measurable = saveDecisionGoalKeyResult({ workspaceId: workspace.workspaceId, deckId: project, goalId: delivery.value.goalId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, baseline: 70, target: 90, dueDate: "2026-06-30", now: NOW });
  assert.equal(measurable.ok, true);
  if (!measurable.ok) return;
  linkProblemKeyResult({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, resultId: measurable.value.resultId, now: LATER });
  renameDecisionGoal({ workspaceId: workspace.workspaceId, deckId: project, goalId: quality.value.goalId, name: "Maintain production quality this quarter", now: LATER });
  const renamed = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(renamed.ok && renamed.value.explicitGoals.find((entry) => entry.relationship.goalId === quality.value.goalId)?.validity, "active", "D05");
  deleteCanonicalObject({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  const deleted = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(deleted.ok && deleted.value.explicitObjects.find((entry) => entry.relationship.canonicalObjectId === schedule.canonicalObjectId)?.validityReason, "OBJECT_DELETED", "D01");
  assert.equal(deleted.ok && deleted.value.explicitObjects.find((entry) => entry.relationship.canonicalObjectId === finance.canonicalObjectId)?.validity, "active", "D03");
  const recreated = object(workspace.workspaceId, project, "Schedule");
  assert.notEqual(recreated.canonicalObjectId, schedule.canonicalObjectId, "D02");
  const inherited = listProblemsForObject(workspace.workspaceId, project, recreated.canonicalObjectId);
  assert.equal(inherited.ok && inherited.value.length, 0, "D02");
  archiveDecisionNode({ workspaceId: workspace.workspaceId, deckId: project, nodeId: quality.value.goalId, now: LATER });
  const goalArchived = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(goalArchived.ok && goalArchived.value.explicitGoals.find((entry) => entry.relationship.goalId === quality.value.goalId)?.validityReason, "GOAL_ARCHIVED", "D04");
  assert.equal(goalArchived.ok && goalArchived.value.explicitGoals.find((entry) => entry.relationship.goalId === delivery.value.goalId)?.validity, "active", "D04");
  deleteDecisionNode({ workspaceId: workspace.workspaceId, deckId: project, nodeId: delivery.value.goalId, now: LATER });
  const removedGoal = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(removedGoal.ok && removedGoal.value.keyResults[0]?.validityReason, "KEY_RESULT_PARENT_INVALID", "D08");
  const replacement = createDecisionGoal({ workspaceId: workspace.workspaceId, deckId: project, name: "Complete deliveries on time", now: LATER });
  assert.equal(replacement.ok, true);
  if (!replacement.ok) return;
  const adopted = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(adopted.ok && adopted.value.explicitGoals.some((entry) => entry.relationship.goalId === replacement.value.goalId), false, "D06");
  const independent = problem(workspace.workspaceId, project, "Quality remains a separate concern.", "quality");
  const freshGoal = createDecisionGoal({ workspaceId: workspace.workspaceId, deckId: project, name: "Keep the line stable", now: LATER });
  assert.equal(freshGoal.ok, true);
  if (!freshGoal.ok) return;
  approve(workspace.workspaceId, finance.canonicalObjectId, [COST]);
  const secondApproval = approveDeckGoalKpiRelationship({ workspaceId: workspace.workspaceId, deckId: project, goalId: freshGoal.value.goalId, canonicalObjectId: finance.canonicalObjectId, kpiId: COST, reason: "Cost is the approved indicator.", now: LATER });
  assert.equal(secondApproval.ok, true);
  const secondResult = saveDecisionGoalKeyResult({ workspaceId: workspace.workspaceId, deckId: project, goalId: freshGoal.value.goalId, canonicalObjectId: finance.canonicalObjectId, kpiId: COST, baseline: 10, target: 8, dueDate: "2026-06-30", now: LATER });
  assert.equal(secondResult.ok, true);
  if (!secondResult.ok) return;
  linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project, problemId: independent.problemId, goalId: freshGoal.value.goalId, now: LATER });
  linkProblemKeyResult({ workspaceId: workspace.workspaceId, deckId: project, problemId: independent.problemId, resultId: secondResult.value.resultId, now: LATER });
  deleteWorkspaceKeyResult(workspace.workspaceId, secondResult.value.keyResultId);
  const keptGoal = resolveProblemContext(workspace.workspaceId, project, independent.problemId);
  assert.equal(keptGoal.ok && keptGoal.value.keyResults[0]?.validityReason, "KEY_RESULT_REMOVED", "D07");
  assert.equal(keptGoal.ok && keptGoal.value.explicitGoals.find((entry) => entry.relationship.goalId === freshGoal.value.goalId)?.validity, "active", "D09");
});

test("E05 E06 deck detachment does not reactivate on reassignment", () => {
  isolate();
  const workspace = company("Construction Company");
  setActiveWorkspace(workspace.workspaceId);
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const created = problem(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const other = problem(workspace.workspaceId, project2, "Project 2 has its own evidence.", "delivery-2");
  const csvText = "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,8,10\n";
  const input = { workspaceId: workspace.workspaceId, fileName: "deliveries.csv", fileSize: csvText.length, csvText, importId: "import-1", importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(product);
  const prepared = prepareCsvRealDataImport(input, updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product"));
  const committed = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspace.workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  assert.equal(committed.committed, true);
  assert.ok(committed.current);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project1, datasetId: committed.current.sourceContextId });
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project2, datasetId: committed.current.sourceContextId });
  linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, datasetId: committed.current.sourceContextId, now: LATER });
  linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project2, problemId: other.problemId, datasetId: committed.current.sourceContextId, now: LATER });
  removeManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project1, datasetId: committed.current.sourceContextId });
  const detached = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  const kept = resolveProblemContext(workspace.workspaceId, project2, other.problemId);
  assert.equal(detached.ok && detached.value.evidence[0]?.validityReason, "EVIDENCE_DETACHED", "E05");
  assert.equal(kept.ok && kept.value.evidence[0]?.validity, "active", "E07");
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project1, datasetId: committed.current.sourceContextId });
  const reassigned = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(reassigned.ok && reassigned.value.evidence[0]?.validity, "archived", "E06");
  const relink = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, datasetId: committed.current.sourceContextId, now: LATER });
  assert.equal(relink.ok, false, "E06");
});

test("F08 archival write failure still blocks reactivation and reconcile is idempotent", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY, COST]);
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  store.failProblemWrites = 1;
  const withdrawn = saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [COST] });
  assert.equal(withdrawn.ok, true, "F07 target write succeeds");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [COST, DELIVERY] });
  resetProblemProposalsForTests(store);
  const protectedLink = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(protectedLink.ok && protectedLink.value.kpiContexts.find((entry) => entry.relationship.kpiId === DELIVERY)?.validity, "archived", "F08");
  assert.equal(protectedLink.ok && protectedLink.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST)?.validity, "active", "F15");
  const first = reconcileProblemRelationshipIntegrity({ workspaceId: workspace.workspaceId, now: LATER });
  const second = reconcileProblemRelationshipIntegrity({ workspaceId: workspace.workspaceId, now: LATER });
  assert.equal(first.ok && first.value.archived, 1, "F10");
  assert.equal(second.ok && second.value.archived, 0, "F11");
  const history = getProblemRelationshipHistory(workspace.workspaceId, project, created.problemId);
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "ARCHIVED" && entry.reason === "KPI_APPROVAL_WITHDRAWN").length, 1, "F11");
  const continuity = getKpiApprovalContinuity(workspace.workspaceId, schedule.canonicalObjectId, COST);
  assert.equal(continuity.status === "tracked" && continuity.continuity.withdrawals, 0, "A09 continuity stays local");
});

test("B08 G05 a temporary unreadable KPI authority does not archive a valid relationship", () => {
  const problems = new MemoryStorage();
  const selections = new MemoryStorage();
  isolate(problems);
  resetCanonicalObjectKpiSelectionsForTests(selections);
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  const before = problems.getItem(PROBLEM_STORAGE_KEY);
  selections.setItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY, "{");
  resetCanonicalObjectKpiSelectionsForTests(selections);
  const unresolved = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(unresolved.ok && unresolved.value.kpiContexts[0]?.validity, "unavailable", "B08");
  assert.equal(unresolved.ok && unresolved.value.kpiContexts[0]?.validityReason, "target-unverified", "B08");
  assert.equal(problems.getItem(PROBLEM_STORAGE_KEY), before, "G05");
  const stored = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(stored.ok && stored.value.links.kpiContexts[0]?.lifecycle, "ACTIVE", "B08");
});

test("F01 F02 legacy relationship records remain readable without invented history", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  const raw = JSON.parse(store.getItem(PROBLEM_STORAGE_KEY) ?? "{}") as { workspaces: Record<string, { problems: Array<Record<string, unknown>> }> };
  const bucket = raw.workspaces[workspace.workspaceId];
  assert.ok(bucket);
  const record = bucket.problems[0];
  record.links = { ...(record.links as object), objects: [schedule.canonicalObjectId] };
  store.setItem(PROBLEM_STORAGE_KEY, JSON.stringify(raw));
  resetProblemProposalsForTests(store);
  const loaded = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(loaded.ok && loaded.value.links.objects[0]?.canonicalObjectId, schedule.canonicalObjectId, "F02");
  assert.equal(loaded.ok && loaded.value.links.objects[0]?.lifecycle, "ACTIVE", "F02");
  assert.equal(loaded.ok && loaded.value.links.objects[0]?.history.length, 0, "F02");
  assert.equal(loaded.ok && loaded.value.statement, created.statement, "F01");
});

test("C05 C06 C14 restoration and batch writes stay inside authority", () => {
  isolate();
  const workspace = company("Construction Company");
  const other = company("Other Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const foreignDeck = deck(other.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  approve(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  const linked = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  assert.equal(linked.ok, true);
  if (!linked.ok || !linked.value.relationshipId) return;
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [] });
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [DELIVERY] });
  const cross = restoreProblemRelationship({ workspaceId: other.workspaceId, deckId: foreignDeck, problemId: created.problemId, relationshipId: linked.value.relationshipId, now: LATER });
  assert.equal(cross.ok, false, "C05");
  const wrongDeck = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: deck(workspace.workspaceId, "Project 2"), problemId: created.problemId, relationshipId: linked.value.relationshipId, now: LATER });
  assert.equal(wrongDeck.ok, false, "C06");
  const batch = applyProblemRelationships({
    workspaceId: workspace.workspaceId,
    deckId: project,
    problemId: created.problemId,
    now: LATER,
    changes: [{ op: "link-kpi", canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: null }],
  });
  assert.equal(batch.ok, false, "C14");
  const after = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(after.ok && after.value.kpiContexts[0]?.validity, "archived", "C14");
});
