/**
 * NEM-MGT-04/05 focused lifecycle, timeline, memory, result, and governance tests.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  resetDeckDatasetReferencesForTests,
  setDeckDatasetReferenceStorageForTests,
} from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { approveSourceAssociation, previewSourceAssociation } from "./canonicalDatasetEntityPipeline.ts";
import {
  approveManagerDecision,
  createDecisionGoal,
  createDecisionScenario,
  createExecutionPlan,
  createManagerDecision,
  listDecisionGoals,
  renameDecisionGoal,
  resetDecisionDomainForTests,
  transitionExecutionPlan,
} from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { EMPTY_INDICATOR_ASSIGNMENT } from "./indicatorAssignmentContract.ts";
import { resetCausalInvestigationDomainForTests, createCausalInvestigation } from "./canonicalCausalInvestigationDomain.ts";
import { associateInvestigationWithProblem } from "./investigationProblemLink.ts";
import {
  confirmProblem,
  createProblemProposal,
  linkProblemGoal,
  linkProblemKpiContext,
  linkProblemObject,
  resetProblemProposalsForTests,
} from "./problemManagement.ts";
import {
  createManagementAction,
  evaluateActionSchedule,
  executionProgress,
  listManagementActions,
  resetManagementActionsForTests,
  transitionManagementAction,
} from "./canonicalManagementAction.ts";
import {
  compareResultOutcome,
  recordManagementResult,
  resetManagementResultsForTests,
  reviewManagementResult,
} from "./canonicalManagementResult.ts";
import { resetManagementAnalysesForTests } from "./canonicalManagementAnalysis.ts";
import { projectManagementTimeline } from "./managementTimelineProjection.ts";
import { projectDecisionMemory } from "./decisionMemoryProjection.ts";
import { evaluateNexoLoop, listFollowUpItems } from "./nexoLoopProjection.ts";
import { listContextualIndicatorCards, resolveExecutiveManagementSubject } from "./executiveManagementSubject.ts";
import { queryManagementPath } from "./managementPathQuery.ts";
import { answerAdvisorManagementQuestion } from "../nex-mvp/nexoraAdvisorManagementContext.ts";
import { executeNexoFamilyAnalyticalPath, selectNexoFamilyAnalyticalMethod } from "../nexo-family/nexoFamilyAnalyticalPath.ts";
import { applyHostedManagementSchema, resetHostedManagementCacheForTests } from "../workspace-auth/hostedManagementPersistence.ts";

import { createHostedWorkspace } from "../workspace-auth/hostedWorkspaceCommands.ts";
import {
  emptyHostedBusinessSnapshot,
  readHostedBusinessSnapshot,
  replaceHostedBusinessSnapshot,
  resetHostedBusinessCacheForTests,
} from "../workspace-auth/hostedBusinessPersistence.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  openHostedWorkspaceDatabaseForTests,
} from "../workspace-auth/hostedWorkspaceStore.ts";

const DELIVERY = "kpi.shipping.on-time-rate";
const userA = Object.freeze({ userId: "dev:mgt04_a" });

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function isolate() {
  const store = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(store);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(store);
  resetCanonicalMutationJournalForTests(store);
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  resetDeckGoalKpiRelationshipsForTests(store);
  resetProblemProposalsForTests(store);
  resetCausalInvestigationDomainForTests(store);
  resetManagementActionsForTests(store);
  resetManagementResultsForTests(store);
  resetManagementAnalysesForTests(store);
  setDeckDatasetReferenceStorageForTests(store);
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
}

function commitCsv(workspaceId: string, fileName: string, csvText: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  let mapping = draft.mapping;
  for (const [column, target] of [["Product", "production.product"], ["On-Time Deliveries", "shipping.on-time"], ["Total Deliveries", "shipping.total"]] as const) {
    const found = mapping.mappings.find((entry) => entry.sourceColumn === column);
    assert.ok(found, column);
    mapping = updateCsvColumnMapping(mapping, found.columnIndex, target);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  assert.equal(result.committed, true);
  assert.ok(result.current);
  return result.current;
}

function seed() {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "Manufacturing Company", kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Production Deck", goal: "Improve operations." });
  assert.equal(deck.ok, true);
  if (!deck.ok) throw new Error("deck");
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Production",
    responsibility: "Maintain reliable production operations.",
    deckId: deck.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) throw new Error("object");
  const source = commitCsv(
    company.workspaceId,
    "deliveries-baseline.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Production,80,100\n2026-03-01,Line A,40,70\n2026-03-01,Line B,28,30\n",
    "baseline",
  );
  assert.equal(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: deck.deckId, datasetId: source.sourceContextId }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
    sourceContextId: source.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Production",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) throw new Error("preview");
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: deck.deckId }).ok, true);
  const goalA = createDecisionGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Improve On-Time Delivery Performance." });
  const goalB = createDecisionGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Report Monthly Delivery Results." });
  assert.equal(goalA.ok && goalB.ok, true);
  if (!goalA.ok || !goalB.ok) throw new Error("goals");
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: object.value.canonicalObjectId, kpiIds: [DELIVERY] }).ok, true);
  const linkA = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    goalId: goalA.value.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY,
    reason: "Measures delivery Goal.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", criticality: "HIGH", target: 95, desiredDirection: "HIGHER", evaluationFrequency: "WEEKLY", classificationRationale: "Directly measures the delivery Goal." },
  });
  const linkB = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    goalId: goalB.value.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY,
    reason: "Reports monthly delivery.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "RI", criticality: "MEDIUM", evaluationFrequency: "MONTHLY", classificationRationale: "Reports monthly delivery results." },
  });
  assert.equal(linkA.ok && linkB.ok, true);
  if (!linkA.ok || !linkB.ok) throw new Error("links");
  const problem = createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    title: "Delivery performance below the approved target.",
    statement: "Delivery performance below the approved target.",
    operationId: "mgt04-problem",
  });
  assert.equal(problem.ok, true);
  if (!problem.ok) throw new Error("problem");
  assert.equal(confirmProblem({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, operationId: "mgt04-confirm", expectedRevision: problem.value.revision, intent: "CONFIRM" }).ok, true);
  assert.equal(linkProblemObject({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId }).ok, true);
  assert.equal(linkProblemGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, goalId: goalA.value.goalId }).ok, true);
  assert.equal(linkProblemKpiContext({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId, kpiId: DELIVERY }).ok, true);
  const investigation = createCausalInvestigation({ workspaceId: company.workspaceId, deckId: deck.deckId, title: "Delivery investigation", problemStatement: "Why is delivery below target?" });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) throw new Error("investigation");
  assert.equal(associateInvestigationWithProblem({ workspaceId: company.workspaceId, deckId: deck.deckId, investigationId: investigation.value.investigationId, problemId: problem.value.problemId }).ok, true);
  const scenarioA = createDecisionScenario({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Improve machine availability", description: "Expected On-Time Delivery Rate 96%.", goalId: goalA.value.goalId });
  const scenarioB = createDecisionScenario({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Improve production scheduling", description: "Alternative scheduling Scenario.", goalId: goalA.value.goalId });
  assert.equal(scenarioA.ok && scenarioB.ok, true);
  if (!scenarioA.ok || !scenarioB.ok) throw new Error("scenarios");
  const decision = createManagerDecision({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Select machine availability", description: "Machine availability is the selected intervention.", scenarioId: scenarioA.value.scenarioId });
  assert.equal(decision.ok, true);
  if (!decision.ok) throw new Error("decision");
  assert.equal(approveManagerDecision({ workspaceId: company.workspaceId, deckId: deck.deckId, decisionId: decision.value.decisionId }).ok, true);
  const plan = createExecutionPlan({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Availability recovery plan", decisionId: decision.value.decisionId, organizationalObjectId: object.value.canonicalObjectId });
  assert.equal(plan.ok, true);
  if (!plan.ok) throw new Error("plan");
  return {
    company,
    deckId: deck.deckId,
    objectId: object.value.canonicalObjectId,
    goalA: goalA.value,
    goalB: goalB.value,
    linkA: linkA.value,
    problem: problem.value,
    scenarioA: scenarioA.value,
    scenarioB: scenarioB.value,
    decision: decision.value,
    plan: plan.value,
    sourceId: source.sourceContextId,
  };
}

test("baseline On-Time Delivery Rate is 80 percent from confirmed evidence", () => {
  const env = seed();
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: env.objectId,
    kpiId: DELIVERY,
    evidence: readWorkspaceProductionMetricEvidence(env.company.workspaceId),
  });
  assert.equal(assessed?.value, 80);
  const cards = listContextualIndicatorCards({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({ workspaceId: env.company.workspaceId, deckId: env.deckId, entityType: "OBJECT", canonicalId: env.objectId }),
  });
  assert.equal(cards.some((card) => card.assignmentScope === "OBJECT" && card.classificationDisplay === "UNCLASSIFIED"), true);
  assert.equal(cards.some((card) => card.assignmentScope === "GOAL" && card.classification === "KPI"), true);
  assert.equal(cards.filter((card) => card.kpiId === DELIVERY).length >= 2, true);
});

test("Goal A KPI and Goal B RI remain independent contextual assignments", () => {
  const env = seed();
  const cardsA = listContextualIndicatorCards({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({ workspaceId: env.company.workspaceId, deckId: env.deckId, entityType: "GOAL", canonicalId: env.goalA.goalId }),
  });
  const cardsB = listContextualIndicatorCards({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({ workspaceId: env.company.workspaceId, deckId: env.deckId, entityType: "GOAL", canonicalId: env.goalB.goalId }),
  });
  assert.equal(cardsA[0]?.classification, "KPI");
  assert.equal(cardsB[0]?.classification, "RI");
  assert.equal(cardsA[0]?.kpiId, cardsB[0]?.kpiId);
  assert.match(cardsA[0]?.assignmentScopeLabel ?? "", /Goal assignment/);
});

test("execution lifecycle, action progress, due dates, and completion stay distinct from Goal achievement", () => {
  const env = seed();
  assert.equal(transitionExecutionPlan({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId, lifecycleStatus: "IN_PROGRESS" }).ok, false);
  assert.equal(transitionExecutionPlan({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId, lifecycleStatus: "AUTHORIZED" }).ok, true);
  assert.equal(transitionExecutionPlan({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId, lifecycleStatus: "IN_PROGRESS" }).ok, true);
  const titles = ["Inspect machines", "Replace worn parts", "Retrain operators", "Review schedule"];
  const dues = ["2026-04-01", "2026-03-30", "2026-03-20", "2026-04-10"];
  const actions = titles.map((title, index) => {
    const created = createManagementAction({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      planId: env.plan.planId,
      title,
      dueDate: dues[index],
      canonicalObjectId: env.objectId,
      required: true,
    });
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error("action");
    return created.value;
  });
  assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: actions[0]!.actionId, lifecycleStatus: "COMPLETED" }).ok, false);
  for (const action of actions.slice(0, 3)) {
    assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: action.actionId, lifecycleStatus: "IN_PROGRESS" }).ok, true);
    assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: action.actionId, lifecycleStatus: "COMPLETED" }).ok, true);
  }
  assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: actions[3]!.actionId, lifecycleStatus: "IN_PROGRESS" }).ok, true);
  assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: actions[3]!.actionId, lifecycleStatus: "BLOCKED", blockingReason: "Waiting for parts" }).ok, true);
  const progress = executionProgress({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId });
  assert.equal(progress.percent, 75);
  assert.equal(transitionExecutionPlan({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId, lifecycleStatus: "COMPLETED" }).ok, false);
  const today = "2026-03-30";
  const completed = listManagementActions(env.company.workspaceId, env.deckId).find((entry) => entry.actionId === actions[0]!.actionId);
  assert.equal(completed?.lifecycleStatus, "COMPLETED");
  assert.equal(evaluateActionSchedule(completed!, today), "COMPLETED");
  assert.equal(evaluateActionSchedule({ ...actions[3]!, lifecycleStatus: "IN_PROGRESS", dueDate: "2026-04-10" }, today), "UPCOMING");
  const follow = listFollowUpItems({ workspaceId: env.company.workspaceId, deckId: env.deckId, today });
  assert.equal(follow.blocked.includes("Review schedule"), true);
  assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: actions[3]!.actionId, lifecycleStatus: "IN_PROGRESS" }).ok, true);
  assert.equal(transitionManagementAction({ workspaceId: env.company.workspaceId, deckId: env.deckId, actionId: actions[3]!.actionId, lifecycleStatus: "COMPLETED" }).ok, true);
  assert.equal(executionProgress({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId }).percent, 100);
  assert.equal(transitionExecutionPlan({ workspaceId: env.company.workspaceId, deckId: env.deckId, planId: env.plan.planId, lifecycleStatus: "COMPLETED" }).ok, true);
  assert.equal(listDecisionGoals(env.company.workspaceId, env.deckId).find((goal) => goal.goalId === env.goalA.goalId)?.lifecycleStatus, "ACTIVE");
});

test("results compare percentage points and do not treat missing data as zero", () => {
  const env = seed();
  const pending = recordManagementResult({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    planId: env.plan.planId,
    goalId: env.goalA.goalId,
    assignmentId: env.linkA.relationshipId,
    baselineValue: 80,
    expectedValue: 96,
    evaluationMethod: "MANAGER_REPORTED",
    actualValue: null,
  });
  assert.equal(pending.ok, true);
  if (!pending.ok) return;
  assert.equal(pending.value.status, "INSUFFICIENT_EVIDENCE");
  const recorded = recordManagementResult({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    planId: env.plan.planId,
    goalId: env.goalA.goalId,
    assignmentId: env.linkA.relationshipId,
    baselineValue: 80,
    expectedValue: 96,
    evaluationMethod: "INDICATOR_ENGINE",
  });
  assert.equal(recorded.ok, true);
  if (!recorded.ok) return;
  assert.equal(recorded.value.actualValue, 80);
  assert.equal(recorded.value.status, "TARGET_NOT_ACHIEVED");
  const comparison = compareResultOutcome({ ...recorded.value, actualValue: 92, baselineValue: 80, expectedValue: 96, targetValue: 95 });
  assert.equal(comparison.improvementPoints, 12);
  assert.equal(comparison.remainingTargetGapPoints, 3);
  assert.equal(comparison.expectedGapPoints, -4);
  assert.match(comparison.explanation, /12 percentage points/);
  assert.match(comparison.explanation, /3 percentage points/);
  assert.match(comparison.explanation, /4 percentage points below expectation/);
  assert.equal(reviewManagementResult({ workspaceId: env.company.workspaceId, deckId: env.deckId, resultId: recorded.value.resultId, reviewNote: "Reviewed" }).ok, true);
});

test("evaluation-period Result uses the later delivery dataset without rewriting the baseline period", () => {
  const env = seed();
  const evaluation = commitCsv(
    env.company.workspaceId,
    "deliveries-evaluation.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-04-01,Production,92,100\n2026-04-01,Line A,60,70\n2026-04-01,Line B,29,30\n",
    "evaluation",
  );
  assert.equal(assignManagerDatasetReference({ workspaceId: env.company.workspaceId, deckId: env.deckId, datasetId: evaluation.sourceContextId }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    canonicalObjectId: env.objectId,
    sourceContextId: evaluation.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Production",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) throw new Error("preview");
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: env.company.workspaceId, deckId: env.deckId }).ok, true);
  const baseline = assessCanonicalObjectKpi({
    canonicalObjectId: env.objectId,
    kpiId: DELIVERY,
    evidence: readWorkspaceProductionMetricEvidence(env.company.workspaceId),
    reportingMonth: "2026-03",
  });
  const current = assessCanonicalObjectKpi({
    canonicalObjectId: env.objectId,
    kpiId: DELIVERY,
    evidence: readWorkspaceProductionMetricEvidence(env.company.workspaceId),
  });
  assert.equal(baseline?.value, 80);
  assert.equal(current?.value, 92);
  const recorded = recordManagementResult({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    planId: env.plan.planId,
    goalId: env.goalA.goalId,
    assignmentId: env.linkA.relationshipId,
    baselineValue: 80,
    expectedValue: 96,
    evaluationPeriod: "2026-04",
  });
  assert.equal(recorded.ok, true);
  if (!recorded.ok) return;
  assert.equal(recorded.value.actualValue, 92);
  const comparison = compareResultOutcome(recorded.value);
  assert.equal(comparison.improvementPoints, 12);
  assert.equal(comparison.remainingTargetGapPoints, 3);
  assert.equal(comparison.expectedGapPoints, -4);
});

test("timeline, decision memory, path, advisor labels, and NexoLoop use authoritative records", () => {
  const env = seed();
  const created = createManagementAction({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    planId: env.plan.planId,
    title: "Inspect machines",
    dueDate: "2026-04-10",
    canonicalObjectId: env.objectId,
  });
  assert.equal(created.ok, true);
  const timeline = projectManagementTimeline({ workspaceId: env.company.workspaceId, deckId: env.deckId, entityType: "GOAL", canonicalId: env.goalA.goalId, now: "2026-03-30T00:00:00.000Z" });
  assert.equal(timeline.some((item) => item.eventType === "GOAL_CREATED"), true);
  assert.equal(timeline.some((item) => item.entityId === env.goalB.goalId), false);
  const ids = timeline.map((item) => item.id);
  assert.equal(ids.length, new Set(ids).size);
  const goalPath = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: env.goalA.goalId, authorityDomain: "decision-goal", workspaceId: env.company.workspaceId, deckId: env.deckId },
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    direction: "BIDIRECTIONAL",
  });
  assert.equal(goalPath.nodes.some((node) => node.reference.canonicalId === env.goalB.goalId), false);
  const goalBPath = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: env.goalB.goalId, authorityDomain: "decision-goal", workspaceId: env.company.workspaceId, deckId: env.deckId },
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    direction: "BIDIRECTIONAL",
  });
  assert.equal(goalBPath.nodes.some((node) => node.reference.canonicalId === env.goalA.goalId), false);
  assert.equal(goalBPath.nodes.some((node) => node.reference.canonicalId === env.problem.problemId), false);
  const memory = projectDecisionMemory({ workspaceId: env.company.workspaceId, deckId: env.deckId, goalId: env.goalA.goalId });
  assert.equal(memory[0]?.title, "Select machine availability");
  assert.equal(memory[0]?.rationale, "Machine availability is the selected intervention.");
  assert.equal(memory[0]?.selectedScenario, "Improve machine availability");
  const path = queryManagementPath({
    subject: { entityType: "DECISION", canonicalId: env.decision.decisionId, authorityDomain: "manager-decision", workspaceId: env.company.workspaceId, deckId: env.deckId },
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    direction: "BIDIRECTIONAL",
    includeArchived: true,
  });
  assert.equal(path.nodes.some((node) => node.reference.canonicalId === env.goalA.goalId), true);
  assert.equal(path.nodes.some((node) => node.reference.canonicalId === env.goalB.goalId), false);
  assert.equal(path.nodes.some((node) => node.reference.entityType === "ACTION"), true);
  assert.equal(path.nodes.some((node) => node.reference.entityType === "INVESTIGATION"), true);
  const answer = answerAdvisorManagementQuestion({
    utterance: "Which Problem and Goal are related to this Decision?",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "DECISION",
    canonicalId: env.decision.decisionId,
  });
  assert.match(answer ?? "", /Improve On-Time Delivery Performance/);
  assert.match(answer ?? "", /Delivery performance below the approved target/);
  assert.doesNotMatch(answer ?? "", /goal:/);
  const loop = evaluateNexoLoop({ workspaceId: env.company.workspaceId, deckId: env.deckId, entityType: "DECISION", canonicalId: env.decision.decisionId });
  assert.match(loop.explanation, /proposal|approves|unavailable|Actual outcome/i);
  assert.equal(renameDecisionGoal({ workspaceId: env.company.workspaceId, deckId: env.deckId, goalId: env.goalA.goalId, name: "Improve On-Time Delivery Performance Renamed" }).ok, true);
  const after = projectDecisionMemory({ workspaceId: env.company.workspaceId, deckId: env.deckId });
  assert.equal(after[0]?.decisionId, env.decision.decisionId);
});

test("late delivery contribution uses existing Pareto ranking", () => {
  const env = seed();
  assert.equal(selectNexoFamilyAnalyticalMethod("Which product contributes most to late deliveries?"), "late-delivery-pareto");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: env.company.workspaceId,
    utterance: "Which product contributes most to late deliveries?",
    deckId: env.deckId,
    canonicalObjectId: env.objectId,
    dataObjectId: env.sourceId,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.match(result?.interpretation ?? "", /Line A/);
  assert.match(result?.interpretation ?? "", /late deliveries/);
});

test("hosted actions and results persist, omitted writes preserve them, and stale revisions conflict", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nexora-mgt04-"));
  resetHostedManagementCacheForTests();
  resetHostedBusinessCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: userA, name: "MGT-04 Hosted", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const workspaceId = company.value.workspaceId;
    const empty = emptyHostedBusinessSnapshot(workspaceId);
    const first = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [],
      decisionDomain: empty.decisionDomain,
      goalRelationships: [],
      problems: empty.problems,
      investigations: empty.investigations,
      actions: { nextAction: 2, actions: [{ actionId: `act:${encodeURIComponent(workspaceId)}:1`, workspaceId, deckId: "deck", planId: "plan", title: "Inspect machines", description: "", lifecycleStatus: "ASSIGNED", priority: "MEDIUM", required: true, createdAt: "2026-03-01T00:00:00.000Z", updatedAt: "2026-03-01T00:00:00.000Z" }] },
      results: { nextResult: 2, results: [{ resultId: `res:${encodeURIComponent(workspaceId)}:1`, workspaceId, deckId: "deck", planId: "plan", status: "TARGET_NOT_ACHIEVED", evaluationMethod: "INDICATOR_ENGINE", recordedAt: "2026-04-01T00:00:00.000Z", historicalTimestamp: "2026-04-01T00:00:00.000Z" }] },
    });
    assert.equal(first.actions.actions.length, 1);
    const omitted = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 1,
      kpiSelections: [],
      decisionDomain: first.decisionDomain,
      goalRelationships: [],
      problems: first.problems,
      investigations: first.investigations,
    });
    assert.equal(omitted.actions.actions.length, 1);
    assert.equal(omitted.results.results.length, 1);
    await assert.rejects(() => replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [],
      decisionDomain: omitted.decisionDomain,
      goalRelationships: [],
      problems: omitted.problems,
    }), /stale_revision/);
    const restored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(restored.actions.actions.length, 1);
    assert.equal(restored.revision, omitted.revision);
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    resetHostedBusinessCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
});
