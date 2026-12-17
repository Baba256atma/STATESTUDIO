import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { assignManagerDatasetReference, removeManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { commitPreparedCsvRealDataImport, getCsvRealDataImport, removeCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { getWorkspaceKeyResults } from "../okr/workspaceOkrContract.ts";
import { approveSourceAssociation, previewSourceAssociation } from "./canonicalDatasetEntityPipeline.ts";
import { createDecisionGoal, listDecisionGoals, listDecisionScenarios, listExecutionPlans, listManagerDecisions, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { assignCanonicalObjectToDeck, createCanonicalObject, getCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection, resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, listActiveDeckGoalKpiRelationships, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { listDecisionGoalKeyResults, resetDecisionGoalKeyResultsForTests, saveDecisionGoalKeyResult } from "./decisionGoalKeyResult.ts";
import {
  PROBLEM_STORAGE_KEY,
  applyProblemRelationships,
  createProblemProposal,
  getCanonicalProblem,
  linkProblemEvidence,
  linkProblemGoal,
  linkProblemKeyResult,
  linkProblemKpiContext,
  linkProblemObject,
  listCanonicalProblems,
  listProblemsForEvidence,
  listProblemsForGoal,
  listProblemsForKpiContext,
  listProblemsForKeyResult,
  listProblemsForObject,
  resetProblemProposalsForTests,
  resolveProblemContext,
  restoreProblemRelationship,
  unlinkProblemEvidence,
  unlinkProblemGoal,
  unlinkProblemKpiContext,
  unlinkProblemObject,
  type ProblemProposalInput,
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

function proposal(input: Partial<ProblemProposalInput> & Pick<ProblemProposalInput, "workspaceId" | "deckId" | "statement" | "operationId">): ProblemProposalInput {
  return { now: NOW, ...input };
}

function object(workspaceId: string, deckId: string, displayName: string) {
  const created = createCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName, deckId });
  assert.equal(created.ok, true, "A09 object create");
  if (!created.ok) throw new Error("object");
  return created.value;
}

function goal(workspaceId: string, deckId: string, name: string) {
  const created = createDecisionGoal({ workspaceId, deckId, name, now: NOW });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("goal");
  return created.value;
}

function approveKpi(workspaceId: string, canonicalObjectId: string, kpiIds: readonly string[]) {
  const saved = saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId, kpiIds });
  assert.equal(saved.ok, true, "B01 approval");
  return saved.ok ? saved.value.kpiIds : [];
}

function problem(workspaceId: string, deckId: string, statement: string, operationId: string) {
  const created = createProblemProposal(proposal({ workspaceId, deckId, statement, operationId }));
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("problem");
  return created.value;
}

function commitCsv(workspaceId: string, fileName: string, importId: string, mode: "new" | "replace" = "new") {
  const csvText = "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,8,10\n";
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(product);
  const mapping = updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode, committedAt: "2026-03-31T00:00:01.000Z" });
  assert.equal(result.committed, true, result.reason);
  assert.ok(result.current);
  return result.current;
}

test("A01-A10 object relationships stay many-to-many and deck-scoped", () => {
  isolate();
  const workspace = company("Construction Company");
  const other = company("Other Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const schedule = object(workspace.workspaceId, project1, "Schedule");
  const finance = object(workspace.workspaceId, project1, "Finance");
  const shared = assignCanonicalObjectToDeck({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, deckId: project2 });
  assert.equal(shared.ok, true, "A10 share");
  const foreign = object(other.workspaceId, deck(other.workspaceId, "Project 1"), "Foreign");
  const first = problem(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const second = problem(workspace.workspaceId, project1, "Increasing defective units.", "defects");
  const linked = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  assert.equal(linked.ok, true, "A01");
  if (!linked.ok) return;
  assert.equal(linked.value.problem.links.objects.length, 1, "A01");
  assert.equal(linked.value.problem.status, "PROPOSED", "G01");
  const again = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  assert.equal(again.ok && again.value.replayed, true, "A07");
  assert.equal(again.ok && again.value.problem.links.objects.length, 1, "A07");
  const multi = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: finance.canonicalObjectId, now: LATER });
  assert.equal(multi.ok && multi.value.problem.links.objects.length, 2, "A02");
  const sharedProblem = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: second.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  assert.equal(sharedProblem.ok, true, "A03");
  const reverse = listProblemsForObject(workspace.workspaceId, project1, schedule.canonicalObjectId);
  assert.equal(reverse.ok && reverse.value.length, 2, "A03 E05");
  assert.equal(linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: "missing-object", now: LATER }).ok, false, "A04");
  assert.equal(linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: foreign.canonicalObjectId, now: LATER }).ok === false, true, "A05");
  const demo = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: `org:${encodeURIComponent(DEMO_WORKSPACE_ID)}:o1`, now: LATER });
  assert.equal(demo.ok, false, "A06");
  if (demo.ok) return;
  assert.equal(demo.reason, "demo-fixture", "A06");
  const removed = unlinkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, canonicalObjectId: finance.canonicalObjectId, now: LATER });
  assert.equal(removed.ok && removed.value.problem.links.objects.some((entry) => entry.canonicalObjectId === schedule.canonicalObjectId), true, "A08");
  assert.equal(getCanonicalObject(workspace.workspaceId, finance.canonicalObjectId)?.displayName, "Finance", "A09");
  const project2List = listProblemsForObject(workspace.workspaceId, project2, schedule.canonicalObjectId);
  assert.equal(project2List.ok && project2List.value.length, 0, "A10 E10");
  assert.equal(getCanonicalObject(workspace.workspaceId, schedule.canonicalObjectId)?.canonicalObjectId, schedule.canonicalObjectId, "A10");
});

test("B01-B14 approved KPI contexts stay distinct and unapproved KPIs stay unlinked", () => {
  isolate();
  const workspace = company("Manufacturing Test Company");
  const production = deck(workspace.workspaceId, "Production");
  const machine = object(workspace.workspaceId, production, "Machinery");
  const workforce = object(workspace.workspaceId, production, "Workforce");
  approveKpi(workspace.workspaceId, machine.canonicalObjectId, [COST, CAPACITY]);
  approveKpi(workspace.workspaceId, workforce.canonicalObjectId, [CAPACITY]);
  const created = problem(workspace.workspaceId, production, "Production costs have increased.", "cost");
  const other = problem(workspace.workspaceId, production, "Increasing defective units.", "units");
  const before = getCanonicalObjectKpiSelection(workspace.workspaceId, machine.canonicalObjectId)?.kpiIds.join(",");
  const first = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  assert.equal(first.ok, true, "B01");
  if (!first.ok) return;
  assert.equal("value" in first.value.problem, false, "B09");
  assert.equal(JSON.stringify(first.value.problem).includes("20%"), false, "B09");
  const second = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: CAPACITY, period: "2026-03", now: LATER });
  assert.equal(second.ok && second.value.problem.links.kpiContexts.length, 2, "B02");
  const march = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: CAPACITY, period: "2026-04", now: LATER });
  assert.equal(march.ok && march.value.problem.links.kpiContexts.length, 3, "B06");
  const sameKpiOtherObject = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: workforce.canonicalObjectId, kpiId: CAPACITY, period: "2026-03", now: LATER });
  assert.equal(sameKpiOtherObject.ok, true, "B07");
  const duplicate = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  assert.equal(duplicate.ok && duplicate.value.replayed && duplicate.value.problem.links.kpiContexts.filter((entry) => entry.kpiId === COST).length, 1, "B08");
  const unapproved = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: workforce.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  assert.equal(unapproved.ok, false, "B03 B05");
  if (unapproved.ok) return;
  assert.equal(unapproved.reason, "kpi-not-approved", "B03");
  const unknown = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: "kpi.not.real", period: null, now: LATER });
  assert.equal(unknown.ok, false, "B04");
  if (unknown.ok) return;
  assert.equal(unknown.reason, "unknown-kpi", "B04");
  const badPeriod = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: "last quarter", now: LATER });
  assert.equal(badPeriod.ok, false, "B14");
  if (badPeriod.ok) return;
  assert.equal(badPeriod.reason, "invalid-period", "B14");
  const context = resolveProblemContext(workspace.workspaceId, production, created.problemId);
  assert.equal(context.ok, true, "B13");
  if (!context.ok) return;
  const relevance = context.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST);
  const measured = context.value.kpiContexts.find((entry) => entry.relationship.kpiId === CAPACITY && entry.relationship.period === "2026-03");
  assert.equal(relevance?.relationship.period, null, "B13");
  assert.equal(measured?.relationship.period, "2026-03", "B13");
  assert.equal(JSON.stringify(context.value).includes("\"value\""), false, "B09");
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: other.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  const reverse = listProblemsForKpiContext(workspace.workspaceId, production, machine.canonicalObjectId, COST, null);
  assert.equal(reverse.ok && reverse.value.length, 2, "E06");
  const removed = unlinkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: CAPACITY, period: "2026-04", now: LATER });
  assert.equal(removed.ok && removed.value.problem.links.kpiContexts.some((entry) => entry.kpiId === COST), true, "B10");
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, machine.canonicalObjectId)?.kpiIds.join(","), before, "B10 G02");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: machine.canonicalObjectId, kpiIds: [CAPACITY] });
  const afterRemoval = resolveProblemContext(workspace.workspaceId, production, created.problemId);
  assert.equal(afterRemoval.ok, true, "B11");
  if (!afterRemoval.ok) return;
  const inactive = afterRemoval.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST);
  assert.equal(inactive?.validity, "archived", "B11");
  assert.equal(inactive?.validityReason, "KPI_APPROVAL_WITHDRAWN", "B11");
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, machine.canonicalObjectId)?.kpiIds.includes(COST), false, "B12");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: machine.canonicalObjectId, kpiIds: [COST, CAPACITY] });
  const restored = resolveProblemContext(workspace.workspaceId, production, created.problemId);
  assert.equal(restored.ok && restored.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST)?.validity, "archived", "B12 reapproval does not restore");
  const relationshipId = restored.ok ? restored.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST)?.relationship.relationshipId : undefined;
  const explicitRestore = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, relationshipId: relationshipId ?? "", now: LATER });
  assert.equal(explicitRestore.ok && explicitRestore.value.problem.status, "PROPOSED", "B12");
  const afterRestore = resolveProblemContext(workspace.workspaceId, production, created.problemId);
  assert.equal(afterRestore.ok && afterRestore.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST)?.validity, "active", "B12");
  assert.equal(afterRestore.ok && afterRestore.value.kpiContexts.find((entry) => entry.relationship.kpiId === COST)?.relationship.history.some((entry) => entry.kind === "ARCHIVED"), true, "B12");
  assert.equal(restored.ok && restored.value.explicitObjects.length, 0, "E04");
  assert.equal(restored.ok && restored.value.derivedObjects.some((entry) => entry.relationship.canonicalObjectId === machine.canonicalObjectId && entry.provenance === "DERIVED"), true, "E04");
});

test("C01-C12 goals and key results stay explicit, derived, and outside OKR storage", () => {
  isolate();
  const workspace = company("Construction Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const schedule = object(workspace.workspaceId, project1, "Schedule");
  const delivery = goal(workspace.workspaceId, project1, "Complete deliveries on time");
  const quality = goal(workspace.workspaceId, project1, "Maintain production quality");
  const materials = goal(workspace.workspaceId, project2, "Keep materials costs within budget");
  approveKpi(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const approved = approveDeckGoalKpiRelationship({
    workspaceId: workspace.workspaceId,
    deckId: project1,
    goalId: delivery.goalId,
    canonicalObjectId: schedule.canonicalObjectId,
    kpiId: DELIVERY,
    reason: "On-time delivery is the approved indicator for this goal.",
    now: NOW,
  });
  assert.equal(approved.ok, true, "C11");
  const measurable = saveDecisionGoalKeyResult({
    workspaceId: workspace.workspaceId,
    deckId: project1,
    goalId: delivery.goalId,
    canonicalObjectId: schedule.canonicalObjectId,
    kpiId: DELIVERY,
    baseline: 70,
    target: 90,
    dueDate: "2026-06-30",
    now: NOW,
  });
  assert.equal(measurable.ok, true, "C08");
  if (!measurable.ok) return;
  const okrBefore = getWorkspaceKeyResults(workspace.workspaceId).length;
  const first = problem(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const second = problem(workspace.workspaceId, project1, "A second delivery concern.", "delivery-2");
  const linked = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: delivery.goalId, now: LATER });
  assert.equal(linked.ok, true, "C01");
  const multi = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: quality.goalId, now: LATER });
  assert.equal(multi.ok && multi.value.problem.links.goals.length, 2, "C02");
  linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: second.problemId, goalId: delivery.goalId, now: LATER });
  const reverse = listProblemsForGoal(workspace.workspaceId, project1, delivery.goalId);
  assert.equal(reverse.ok && reverse.value.length, 2, "C03 E07");
  const otherDeck = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: materials.goalId, now: LATER });
  assert.equal(otherDeck.ok, false, "C04");
  if (otherDeck.ok) return;
  assert.equal(otherDeck.reason, "out-of-scope", "C04");
  const missing = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: " ", now: LATER });
  assert.equal(missing.ok, false, "C05");
  if (missing.ok) return;
  assert.equal(missing.reason, "missing-target", "C05");
  const duplicate = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: delivery.goalId, now: LATER });
  assert.equal(duplicate.ok && duplicate.value.replayed, true, "C06");
  const keyResult = linkProblemKeyResult({ workspaceId: workspace.workspaceId, deckId: project1, problemId: second.problemId, resultId: measurable.value.resultId, now: LATER });
  assert.equal(keyResult.ok, true, "C08");
  if (!keyResult.ok) return;
  assert.equal(keyResult.value.problem.links.goals.length, 1, "C10 explicit stays explicit");
  const third = problem(workspace.workspaceId, project1, "A concern with only a key result.", "delivery-3");
  const derivedLink = linkProblemKeyResult({ workspaceId: workspace.workspaceId, deckId: project1, problemId: third.problemId, resultId: measurable.value.resultId, now: LATER });
  assert.equal(derivedLink.ok && derivedLink.value.problem.links.goals.length, 0, "C10");
  const derived = resolveProblemContext(workspace.workspaceId, project1, third.problemId);
  assert.equal(derived.ok && derived.value.explicitGoals.length, 0, "C10");
  assert.equal(derived.ok && derived.value.derivedGoals.some((entry) => entry.relationship.goalId === delivery.goalId && entry.provenance === "DERIVED"), true, "C10");
  const keyResultReverse = listProblemsForKeyResult(workspace.workspaceId, project1, measurable.value.resultId);
  assert.equal(keyResultReverse.ok && keyResultReverse.value.length, 2, "C08 reverse");
  const invalid = linkProblemKeyResult({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, resultId: "kr-missing", now: LATER });
  assert.equal(invalid.ok, false, "C09");
  unlinkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: first.problemId, goalId: quality.goalId, now: LATER });
  assert.equal(listDecisionGoals(workspace.workspaceId, project1).some((entry) => entry.goalId === quality.goalId), true, "C07");
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: workspace.workspaceId, deckId: project1 }).length, 1, "C11");
  assert.equal(getWorkspaceKeyResults(workspace.workspaceId).length, okrBefore, "C12");
  const source = readFileSync(new URL("./problemManagement.ts", import.meta.url), "utf8");
  assert.equal(source.includes("createWorkspaceKeyResult"), false, "C12");
  assert.equal(source.includes("createWorkspaceObjective"), false, "C12");
  const project2Goals = listProblemsForGoal(workspace.workspaceId, project2, delivery.goalId);
  assert.equal(project2Goals.ok && project2Goals.value.length, 0, "E10");
});

test("D01-D12 evidence references keep revision and do not copy rows", () => {
  isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  const imported = commitCsv(workspace.workspaceId, "deliveries.csv", "deliveries");
  const unassigned = commitCsv(workspace.workspaceId, "spare.csv", "spare");
  const other = company("Other Company");
  const elsewhere = deck(other.workspaceId, "Project 1");
  const foreign = commitCsv(other.workspaceId, "foreign.csv", "foreign");
  const assigned = assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project, datasetId: imported.sourceContextId });
  assert.equal(assigned.ok, true, "D01");
  approveKpi(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY]);
  const preview = previewSourceAssociation({
    workspaceId: workspace.workspaceId,
    deckId: project,
    canonicalObjectId: schedule.canonicalObjectId,
    sourceContextId: imported.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Schedule",
  });
  assert.equal(preview.ok, true, "D01 association");
  if (!preview.ok) return;
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: workspace.workspaceId, deckId: project }).ok, true, "D01 association");
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  const linked = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: imported.sourceContextId, now: LATER });
  assert.equal(linked.ok, true, "D01");
  if (!linked.ok) return;
  assert.equal(linked.value.problem.links.evidence[0]?.revisionId, imported.importId, "D01");
  assert.equal(JSON.stringify(linked.value.problem).includes("On-Time Deliveries"), false, "D11");
  assert.equal(linked.value.problem.evidenceStatus, "MISSING", "D12");
  const evidenceReverse = listProblemsForEvidence(workspace.workspaceId, project, imported.sourceContextId, imported.importId);
  assert.equal(evidenceReverse.ok, true, "D01 reverse");
  if (!evidenceReverse.ok) return;
  assert.equal(evidenceReverse.value.length, 1, "D01 reverse");
  const foreignEvidence = listProblemsForEvidence(other.workspaceId, elsewhere, imported.sourceContextId);
  assert.equal(foreignEvidence.ok, true, "D03 reverse");
  if (!foreignEvidence.ok) return;
  assert.equal(foreignEvidence.value.length, 0, "D03 reverse");
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: schedule.canonicalObjectId,
    kpiId: DELIVERY,
    evidence: readWorkspaceProductionMetricEvidence(workspace.workspaceId),
  });
  assert.equal(assessed?.value, 80, "D12 existing calculation");
  assert.equal(JSON.stringify(linked.value.problem).includes("80"), false, "D11 D12");
  const filename = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: "deliveries.csv", now: LATER });
  assert.equal(filename.ok, false, "D05");
  if (filename.ok) return;
  assert.equal(filename.reason, "filename-only", "D05");
  const unknown = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: "dataset-missing", now: LATER });
  assert.equal(unknown.ok, false, "D02");
  if (unknown.ok) return;
  assert.equal(unknown.reason, "unknown-source", "D02");
  const cross = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: foreign.sourceContextId, now: LATER });
  assert.equal(cross.ok, false, "D03");
  const outOfScope = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: unassigned.sourceContextId, now: LATER });
  assert.equal(outOfScope.ok, false, "D04");
  if (outOfScope.ok) return;
  assert.equal(outOfScope.reason, "evidence-unassigned", "D04");
  const duplicate = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: imported.sourceContextId, now: LATER });
  assert.equal(duplicate.ok && duplicate.value.replayed, true, "D06");
  setActiveWorkspace(workspace.workspaceId);
  const replaced = commitCsv(workspace.workspaceId, "deliveries.csv", "deliveries-replaced", "replace");
  const stale = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(stale.ok && stale.value.evidence[0]?.relationship.revisionId, imported.importId, "D07 D09");
  assert.equal(stale.ok && stale.value.evidence[0]?.validity, "archived", "D09");
  assert.equal(stale.ok && stale.value.evidence[0]?.validityReason, "EVIDENCE_REVISION_REPLACED", "D09");
  assert.equal(stale.ok && stale.value.evidenceAvailability, "STALE", "D09");
  const current = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: replaced.sourceContextId, now: LATER });
  assert.equal(current.ok && current.value.problem.links.evidence.length, 2, "D07");
  assert.equal(getCsvRealDataImport(workspace.workspaceId, imported.sourceContextId)?.importId, replaced.importId, "D09");
  assert.equal(assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project, datasetId: unassigned.sourceContextId }).ok, true, "D08");
  const spareLink = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: unassigned.sourceContextId, now: LATER });
  assert.equal(spareLink.ok, true, "D08");
  const removedDataset = removeCsvRealDataImport({ workspaceId: workspace.workspaceId, sourceContextId: unassigned.sourceContextId, activeSourceContextId: null, confirmedActiveRemoval: true });
  assert.equal(removedDataset.removed, true, "D08");
  const removedEvidence = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(removedEvidence.ok, true, "D08");
  if (!removedEvidence.ok) return;
  assert.equal(removedEvidence.value.evidence.find((entry) => entry.relationship.datasetId === unassigned.sourceContextId)?.validityReason, "EVIDENCE_DELETED", "D08");
  const removedLink = linkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: unassigned.sourceContextId, now: LATER });
  assert.equal(removedLink.ok, false, "D08");
  removeManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: project, datasetId: replaced.sourceContextId });
  const detached = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(detached.ok && detached.value.evidence.find((entry) => entry.relationship.revisionId === replaced.importId)?.validity, "archived", "D08");
  const unlinked = unlinkProblemEvidence({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, datasetId: replaced.sourceContextId, revisionId: replaced.importId, now: LATER });
  assert.equal(unlinked.ok, true, "D10");
  assert.equal(getCsvRealDataImport(workspace.workspaceId, replaced.sourceContextId)?.sourceContextId, replaced.sourceContextId, "D10");
  assert.equal(listCanonicalProblems(other.workspaceId, elsewhere).ok, true, "D03");
  const context = resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(context.ok && context.value.evidenceStatus, "MISSING", "D12");
});

test("E01-E12 context and reverse queries do not mutate storage", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const schedule = object(workspace.workspaceId, project1, "Schedule");
  assignCanonicalObjectToDeck({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, deckId: project2 });
  const delivery = goal(workspace.workspaceId, project1, "Complete deliveries on time");
  const created = problem(workspace.workspaceId, project1, "We are losing customers and I do not yet know why.", "unknown");
  const empty = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(empty.ok && empty.value.explicitObjects.length, 0, "E01 H");
  assert.equal(empty.ok && empty.value.evidenceAvailability, "MISSING", "E01");
  approveKpi(workspace.workspaceId, schedule.canonicalObjectId, [DELIVERY, COST]);
  linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  const finance = object(workspace.workspaceId, project1, "Finance");
  linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: finance.canonicalObjectId, now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: DELIVERY, period: "2026-03", now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, goalId: delivery.goalId, now: LATER });
  const raw = store.getItem(PROBLEM_STORAGE_KEY);
  const resolved = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(resolved.ok && resolved.value.explicitObjects.length, 2, "E02");
  assert.equal(resolved.ok && resolved.value.kpiContexts.length, 2, "E03");
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY), raw, "E12");
  const second = problem(workspace.workspaceId, project1, "Another schedule concern.", "other");
  linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: second.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  const reverse = listProblemsForObject(workspace.workspaceId, project1, schedule.canonicalObjectId);
  assert.equal(reverse.ok, true, "E08");
  if (!reverse.ok) return;
  assert.equal(new Set(reverse.value.map((entry) => entry.problemId)).size, reverse.value.length, "E08");
  const otherWorkspace = company("Elsewhere");
  const otherDeck = deck(otherWorkspace.workspaceId, "Project 1");
  const leaked = listProblemsForObject(otherWorkspace.workspaceId, otherDeck, schedule.canonicalObjectId);
  assert.equal(leaked.ok && leaked.value.length, 0, "E09");
  const otherDeckList = listProblemsForObject(workspace.workspaceId, project2, schedule.canonicalObjectId);
  assert.equal(otherDeckList.ok && otherDeckList.value.length, 0, "E10");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.canonicalObjectId, kpiIds: [] });
  const unavailable = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(unavailable.ok && unavailable.value.kpiContexts.every((entry) => entry.validity === "archived"), true, "E11");
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY) !== raw, true, "E12 writes happened only through link operations");
  const beforeResolve = store.getItem(PROBLEM_STORAGE_KEY);
  resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  listProblemsForGoal(workspace.workspaceId, project1, delivery.goalId);
  listProblemsForKpiContext(workspace.workspaceId, project1, schedule.canonicalObjectId, DELIVERY, "2026-03");
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY), beforeResolve, "E12");
});

test("F01-F15 persistence keeps NEM-02A identity and rejects failed writes", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const schedule = object(workspace.workspaceId, project, "Schedule");
  const created = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "same-op");
  const legacy = JSON.parse(store.getItem(PROBLEM_STORAGE_KEY) ?? "{}") as { workspaces: Record<string, { problems: Array<{ links: { objects: unknown[] } }> }> };
  const bucket = legacy.workspaces[workspace.workspaceId];
  assert.ok(bucket);
  delete (bucket as { nextLink?: number }).nextLink;
  bucket.problems[0]!.links.objects = [schedule.canonicalObjectId];
  store.values.set(PROBLEM_STORAGE_KEY, JSON.stringify(legacy));
  resetProblemProposalsForTests(store);
  const restored = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(restored.ok, true, "F01 F03 F04");
  if (!restored.ok) return;
  assert.equal(restored.value.statement, created.statement, "F04");
  assert.equal(restored.value.createdAt, NOW, "F05");
  assert.equal(restored.value.links.objects[0]?.canonicalObjectId, schedule.canonicalObjectId, "F01");
  const finance = object(workspace.workspaceId, project, "Finance");
  const linked = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: finance.canonicalObjectId, now: LATER });
  assert.equal(linked.ok, true, "F02");
  resetProblemProposalsForTests(store);
  const reloaded = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(reloaded.ok && reloaded.value.links.objects.length, 2, "F02");
  const replay = createProblemProposal(proposal({ workspaceId: workspace.workspaceId, deckId: project, statement: created.statement, operationId: "same-op" }));
  assert.equal(replay.ok && replay.replayed && replay.value.problemId, created.problemId, "F06 F07");
  assert.equal(replay.ok && replay.value.links.objects.length, 2, "F07");
  store.failProblemWrites = 1;
  const quality = object(workspace.workspaceId, project, "Quality");
  const failed = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: quality.canonicalObjectId, now: LATER });
  assert.equal(failed.ok, false, "F08");
  if (failed.ok) return;
  assert.equal(failed.reason, "storage-failed", "F08");
  const kept = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(kept.ok && kept.value[0]?.links.objects.length, 2, "F09");
  const raw = store.getItem(PROBLEM_STORAGE_KEY);
  store.values.set(PROBLEM_STORAGE_KEY, `${raw} `);
  const conflict = linkProblemGoal({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, goalId: "goal", now: LATER });
  assert.equal(conflict.ok, false, "F10");
  if (conflict.ok) return;
  assert.equal(conflict.reason, "revision-conflict", "F10");
  store.values.set(PROBLEM_STORAGE_KEY, JSON.stringify({ identity: "nexora.problem", schemaVersion: 1, workspaces: { [workspace.workspaceId]: { next: 1, problems: [{ bad: true }], operations: {} } } }));
  resetProblemProposalsForTests(store);
  const corrupt = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(corrupt.ok, false, "F11");
  if (corrupt.ok) return;
  assert.equal(corrupt.reason, "corrupt", "F11");
  store.values.set(PROBLEM_STORAGE_KEY, JSON.stringify({ identity: "nexora.problem", schemaVersion: 99, workspaces: {} }));
  resetProblemProposalsForTests(store);
  const unsupported = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(unsupported.ok, false, "F12");
  if (unsupported.ok) return;
  assert.equal(unsupported.reason, "unsupported-version", "F12");
  store.values.delete(PROBLEM_STORAGE_KEY);
  resetProblemProposalsForTests(store);
  const fresh = problem(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "fresh");
  const frozen = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: fresh.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  assert.equal(frozen.ok, true, "F13");
  if (!frozen.ok) return;
  assert.throws(() => { (frozen.value.problem.links.objects as unknown as string[]).push("mutated"); }, "F13");
  const reread = getCanonicalProblem(workspace.workspaceId, project, fresh.problemId);
  assert.equal(reread.ok && reread.value.links.objects.length, 1, "F13");
  const retryRemove = unlinkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: fresh.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  const retryAgain = unlinkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: fresh.problemId, canonicalObjectId: schedule.canonicalObjectId, now: LATER });
  assert.equal(retryRemove.ok && retryAgain.ok && retryAgain.value.replayed, true, "F14");
  const machine = object(workspace.workspaceId, project, "Machinery");
  approveKpi(workspace.workspaceId, machine.canonicalObjectId, [COST]);
  const batchGoal = goal(workspace.workspaceId, project, "Reduce operating cost");
  const beforeBatch = getCanonicalProblem(workspace.workspaceId, project, fresh.problemId);
  const rejected = applyProblemRelationships({
    workspaceId: workspace.workspaceId,
    deckId: project,
    problemId: fresh.problemId,
    now: LATER,
    changes: [
      { op: "link-object", canonicalObjectId: machine.canonicalObjectId },
      { op: "link-kpi", canonicalObjectId: machine.canonicalObjectId, kpiId: "kpi.not.real", period: null },
      { op: "link-goal", goalId: batchGoal.goalId },
    ],
  });
  assert.equal(rejected.ok, false, "F15");
  if (rejected.ok) return;
  assert.equal(rejected.reason, "batch-rejected", "F15");
  assert.equal(rejected.items?.some((item) => !item.ok), true, "F15");
  const afterBatch = getCanonicalProblem(workspace.workspaceId, project, fresh.problemId);
  assert.equal(afterBatch.ok && beforeBatch.ok, true, "F15");
  if (!afterBatch.ok || !beforeBatch.ok) return;
  assert.equal(afterBatch.value.links.objects.length, beforeBatch.value.links.objects.length, "F15");
  const accepted = applyProblemRelationships({
    workspaceId: workspace.workspaceId,
    deckId: project,
    problemId: fresh.problemId,
    now: LATER,
    changes: [
      { op: "link-object", canonicalObjectId: machine.canonicalObjectId },
      { op: "link-kpi", canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: null },
      { op: "link-goal", goalId: batchGoal.goalId },
      { op: "unlink-object", canonicalObjectId: machine.canonicalObjectId },
    ],
  });
  assert.equal(accepted.ok, false, "F15 conflict");
  if (accepted.ok) return;
  assert.equal(accepted.items?.every((item) => !item.ok && item.reason === "invalid-combination"), true, "F15");
});

test("G01-G12 linking does not approve, execute, or enter a protected demo", () => {
  isolate();
  const workspace = company("Manufacturing Test Company");
  const production = deck(workspace.workspaceId, "Production");
  const machine = object(workspace.workspaceId, production, "Production");
  const beforeObjects = getCanonicalObject(workspace.workspaceId, machine.canonicalObjectId)?.updatedAt;
  approveKpi(workspace.workspaceId, machine.canonicalObjectId, [COST]);
  const created = problem(workspace.workspaceId, production, "Production costs have increased.", "cost");
  const linked = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, now: LATER });
  linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, kpiId: COST, period: null, now: LATER });
  assert.equal(linked.ok && linked.value.problem.status, "PROPOSED", "G01");
  assert.equal(linked.ok && linked.value.problem.confirmedAt, null, "G01");
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, machine.canonicalObjectId)?.kpiIds.join(","), COST, "G02");
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: workspace.workspaceId, deckId: production }).length, 0, "G03");
  assert.equal(getCanonicalObject(workspace.workspaceId, machine.canonicalObjectId)?.displayName, "Production", "G04");
  assert.equal(beforeObjects != null, true, "G04");
  assert.equal(listDecisionScenarios(workspace.workspaceId, production).length, 0, "G08");
  assert.equal(listManagerDecisions(workspace.workspaceId, production).length, 0, "G09");
  assert.equal(listExecutionPlans(workspace.workspaceId, production).length, 0, "G10");
  const source = readFileSync(new URL("./problemManagement.ts", import.meta.url), "utf8");
  for (const symbol of ["saveCanonicalObjectKpiSelection", "approveDeckGoalKpiRelationship", "createCausalInvestigation", "approveManagerDecision", "createExecutionPlan", "nexoParetoEngine", "createCanonicalObject", "commitPreparedCsvRealDataImport"]) {
    assert.equal(source.includes(symbol), false, symbol);
  }
  assert.equal(source.includes("decision-theatre"), false, "G11");
  const demo = linkProblemObject({ workspaceId: DEMO_WORKSPACE_ID, deckId: production, problemId: created.problemId, canonicalObjectId: machine.canonicalObjectId, now: LATER });
  assert.equal(demo.ok, false, "G12");
  if (demo.ok) return;
  assert.equal(demo.reason, "protected-workspace", "G12");
  const still = getCanonicalProblem(workspace.workspaceId, production, created.problemId);
  assert.equal(still.ok && still.value.links.objects.length, 1, "G01");
});
