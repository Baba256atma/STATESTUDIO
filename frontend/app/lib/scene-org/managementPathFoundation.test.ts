import assert from "node:assert/strict";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { computeNexoraKPI } from "../data-reality/kpiComputation.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import {
  approveManagerDecision,
  archiveDecisionNode,
  createDecisionGoal,
  createDecisionScenario,
  createExecutionPlan,
  createManagerDecision,
  listDecisionScenarios,
  renameDecisionGoal,
  resetDecisionDomainForTests,
} from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { archiveCanonicalObject, createCanonicalObject, getCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import {
  createCausalInvestigation,
  getCausalInvestigation,
  resetCausalInvestigationDomainForTests,
} from "./canonicalCausalInvestigationDomain.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, listActiveDeckGoalKpiRelationships, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { EMPTY_INDICATOR_ASSIGNMENT } from "./indicatorAssignmentContract.ts";
import { associateInvestigationWithProblem } from "./investigationProblemLink.ts";
import { resolveManagementContext } from "./managementContextResolution.ts";
import { resolveManagementEntity } from "./managementEntityReference.ts";
import { listManagementEvents } from "./managementEventProjection.ts";
import { queryManagementPath } from "./managementPathQuery.ts";
import { listManagementRelationships } from "./managementRelationshipProjection.ts";
import { traceManagementRecord } from "./managementTraceability.ts";
import {
  confirmProblem,
  createProblemProposal,
  getCanonicalProblem,
  linkProblemGoal,
  linkProblemKpiContext,
  linkProblemObject,
  listCanonicalProblems,
  resetProblemProposalsForTests,
} from "./problemManagement.ts";
import { explainAdvisorManagementContext } from "../nex-mvp/nexoraAdvisorManagementContext.ts";
import { admitCanonicalManagementHistory, describeHistoricalFact } from "../historical-truth/historicalTruthContract.ts";
import { screenHistoricalProjectionInput } from "../historical-truth/historicalTruthProjection.ts";

const DELIVERY = "kpi.shipping.on-time-rate";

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
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalMutationJournalForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetProblemProposalsForTests(new MemoryStorage());
  resetCausalInvestigationDomainForTests(new MemoryStorage());
}

function setup(name = "MGT-02 Certification") {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Production Deck", goal: "Improve operations." });
  assert.equal(deck.ok, true);
  if (!deck.ok) throw new Error("deck");
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Production",
    responsibility: "Maintain reliable production operations and meet customer delivery commitments.",
    deckId: deck.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) throw new Error("object");
  return { company, deckId: deck.deckId, objectId: object.value.canonicalObjectId };
}

function approveDelivery(workspaceId: string, deckId: string, objectId: string, goalId: string, classification: "KPI" | "RI") {
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId: objectId, kpiIds: [DELIVERY] }).ok, true);
  const approved = approveDeckGoalKpiRelationship({
    workspaceId,
    deckId,
    goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    reason: "Measures on-time delivery.",
    assignment: {
      ...EMPTY_INDICATOR_ASSIGNMENT,
      classification,
      criticality: classification === "KPI" ? "HIGH" : "MEDIUM",
      target: classification === "KPI" ? 95 : null,
      desiredDirection: classification === "KPI" ? "HIGHER" : null,
      evaluationFrequency: classification === "KPI" ? "WEEKLY" : "MONTHLY",
    },
  });
  assert.equal(approved.ok, true);
  if (!approved.ok) throw new Error("assignment");
  return approved.value;
}

test("canonical entity resolution respects authority and rejects name matching", () => {
  const { company, deckId, objectId } = setup();
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  assert.equal(resolveManagementEntity({ entityType: "OBJECT", canonicalId: objectId, workspaceId: company.workspaceId, deckId }).status, "resolved");
  assert.equal(resolveManagementEntity({ entityType: "GOAL", canonicalId: goal.value.goalId, workspaceId: company.workspaceId, deckId }).status, "resolved");
  assert.equal(resolveManagementEntity({ entityType: "GOAL", canonicalId: "Improve On-Time Delivery Performance.", workspaceId: company.workspaceId, deckId }).status, "unresolved");
  assert.equal(resolveManagementEntity({ entityType: "STRATEGY", canonicalId: "strategy-1", workspaceId: company.workspaceId, deckId }).status, "unavailable");
  assert.equal(resolveManagementEntity({ entityType: "ACTION", canonicalId: "action-1", workspaceId: company.workspaceId, deckId }).status, "unresolved");
  assert.equal(resolveManagementEntity({ entityType: "STRATEGY", canonicalId: "strategy-1", workspaceId: company.workspaceId, deckId }).status, "unavailable");
});

test("Scenario A E: connected path keeps Goal KPI and RI assignments independent", () => {
  const { company, deckId, objectId } = setup();
  const goalA = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  const goalB = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Report Monthly Delivery Results." });
  assert.equal(goalA.ok && goalB.ok, true);
  if (!goalA.ok || !goalB.ok) return;
  const linkA = approveDelivery(company.workspaceId, deckId, objectId, goalA.value.goalId, "KPI");
  const linkB = approveDelivery(company.workspaceId, deckId, objectId, goalB.value.goalId, "RI");
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === DELIVERY);
  assert.ok(definition);
  const computed = computeNexoraKPI(definition, [
    { nexoraObjectId: "shipping", objectKey: "shipping", metricKey: "onTimeDeliveries", value: 8, unit: "deliveries", sourceDatasetId: "test" },
    { nexoraObjectId: "shipping", objectKey: "shipping", metricKey: "totalDeliveries", value: 10, unit: "deliveries", sourceDatasetId: "test" },
  ], { calculatedAt: "2026-03-31T00:00:00.000Z" });
  assert.equal(computed.kpis[0]?.value, 80);

  const problem = createProblemProposal({
    workspaceId: company.workspaceId,
    deckId,
    statement: "Delivery performance below the approved target.",
    operationId: "mgt02-problem-a",
  });
  assert.equal(problem.ok, true);
  if (!problem.ok) return;
  const confirmed = confirmProblem({
    workspaceId: company.workspaceId,
    deckId,
    problemId: problem.value.problemId,
    operationId: "mgt02-confirm-a",
    expectedRevision: problem.value.revision,
    intent: "CONFIRM",
  });
  assert.equal(confirmed.ok, true);
  assert.equal(linkProblemObject({ workspaceId: company.workspaceId, deckId, problemId: problem.value.problemId, canonicalObjectId: objectId }).ok, true);
  assert.equal(linkProblemGoal({ workspaceId: company.workspaceId, deckId, problemId: problem.value.problemId, goalId: goalA.value.goalId }).ok, true);
  assert.equal(linkProblemKpiContext({ workspaceId: company.workspaceId, deckId, problemId: problem.value.problemId, canonicalObjectId: objectId, kpiId: DELIVERY }).ok, true);

  const pathA = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goalA.value.goalId, authorityDomain: "decision-goal", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
    direction: "FORWARD",
  });
  assert.equal(pathA.nodes.some((node) => node.reference.canonicalId === linkA.relationshipId), true);
  assert.equal(pathA.nodes.some((node) => node.reference.canonicalId === problem.value.problemId), true);
  const connectedA = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goalA.value.goalId, authorityDomain: "decision-goal", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
    direction: "BIDIRECTIONAL",
  });
  assert.equal(connectedA.nodes.some((node) => node.reference.canonicalId === objectId), true);
  assert.equal(connectedA.relationships.some((entry) => entry.relationshipType === "PROBLEM_THREATENS_GOAL"), true);

  const pathB = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goalB.value.goalId, authorityDomain: "decision-goal", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
  });
  assert.equal(pathB.nodes.some((node) => node.reference.canonicalId === linkB.relationshipId), true);
  assert.equal(pathB.nodes.some((node) => node.reference.canonicalId === problem.value.problemId), false);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId }).find((entry) => entry.goalId === goalA.value.goalId)?.assignment.classification, "KPI");
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId }).find((entry) => entry.goalId === goalB.value.goalId)?.assignment.classification, "RI");
  assert.equal(listCanonicalProblems(company.workspaceId, deckId).ok && listCanonicalProblems(company.workspaceId, deckId).ok, true);
});

test("Scenario B: Investigation links to approved Problem and legacy Investigations stay unlinked", () => {
  const { company, deckId, objectId } = setup();
  const problem = createProblemProposal({ workspaceId: company.workspaceId, deckId, statement: "Delivery performance below the approved target.", operationId: "mgt02-b" });
  assert.equal(problem.ok, true);
  if (!problem.ok) return;
  assert.equal(confirmProblem({ workspaceId: company.workspaceId, deckId, problemId: problem.value.problemId, operationId: "confirm-b", expectedRevision: problem.value.revision, intent: "CONFIRM" }).ok, true);
  const investigation = createCausalInvestigation({
    workspaceId: company.workspaceId,
    deckId,
    title: "Delivery investigation",
    problemStatement: "Delivery performance below the approved target.",
  });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) return;
  assert.equal(investigation.value.problemId, null);
  const linked = associateInvestigationWithProblem({
    workspaceId: company.workspaceId,
    deckId,
    investigationId: investigation.value.investigationId,
    problemId: problem.value.problemId,
  });
  assert.equal(linked.ok, true);
  assert.equal(getCausalInvestigation(company.workspaceId, investigation.value.investigationId)?.problemId, problem.value.problemId);
  assert.equal(getCanonicalProblem(company.workspaceId, deckId, problem.value.problemId).ok && getCanonicalProblem(company.workspaceId, deckId, problem.value.problemId).ok, true);
  const stored = getCanonicalProblem(company.workspaceId, deckId, problem.value.problemId);
  assert.equal(stored.ok && stored.value.links.investigations.includes(investigation.value.investigationId), true);
  const path = queryManagementPath({
    subject: { entityType: "INVESTIGATION", canonicalId: investigation.value.investigationId, authorityDomain: "causal-investigation", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
    direction: "REVERSE",
  });
  assert.equal(path.nodes.some((node) => node.reference.canonicalId === problem.value.problemId), true);
  void objectId;
});

test("Scenarios C D F: Decision reverse trace includes Scenario, alternatives, and missing rationale stays missing", () => {
  const { company, deckId, objectId } = setup();
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  approveDelivery(company.workspaceId, deckId, objectId, goal.value.goalId, "KPI");
  const scenarioA = createDecisionScenario({ workspaceId: company.workspaceId, deckId, name: "Add weekend capacity", goalId: goal.value.goalId });
  const scenarioB = createDecisionScenario({ workspaceId: company.workspaceId, deckId, name: "Renegotiate delivery windows", goalId: goal.value.goalId });
  assert.equal(scenarioA.ok && scenarioB.ok, true);
  if (!scenarioA.ok || !scenarioB.ok) return;
  assert.equal(archiveDecisionNode({ workspaceId: company.workspaceId, deckId, nodeId: scenarioB.value.scenarioId }).ok, true);
  const decision = createManagerDecision({ workspaceId: company.workspaceId, deckId, name: "Approve weekend capacity", scenarioId: scenarioA.value.scenarioId });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  assert.equal(approveManagerDecision({ workspaceId: company.workspaceId, deckId, decisionId: decision.value.decisionId }).ok, true);
  const plan = createExecutionPlan({
    workspaceId: company.workspaceId,
    deckId,
    name: "Weekend capacity plan",
    decisionId: decision.value.decisionId,
    organizationalObjectId: objectId,
  });
  assert.equal(plan.ok, true);
  const reverse = queryManagementPath({
    subject: { entityType: "DECISION", canonicalId: decision.value.decisionId, authorityDomain: "manager-decision", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
    direction: "REVERSE",
  });
  assert.equal(reverse.nodes.some((node) => node.reference.canonicalId === scenarioA.value.scenarioId), true);
  assert.equal(reverse.nodes.some((node) => node.reference.canonicalId === goal.value.goalId), true);
  const forward = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goal.value.goalId, authorityDomain: "decision-goal", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
    direction: "FORWARD",
  });
  assert.equal(forward.nodes.some((node) => node.reference.entityType === "DECISION"), true);
  assert.equal(forward.nodes.some((node) => node.reference.entityType === "EXECUTION_PLAN"), true);
  const archived = listDecisionScenarios(company.workspaceId, deckId).find((entry) => entry.scenarioId === scenarioB.value.scenarioId);
  assert.equal(archived?.lifecycleStatus, "ARCHIVED");
  const trace = traceManagementRecord({
    subject: { entityType: "DECISION", canonicalId: decision.value.decisionId, authorityDomain: "manager-decision", workspaceId: company.workspaceId, deckId },
    workspaceId: company.workspaceId,
    deckId,
  });
  assert.equal(trace.establishesCausation, false);
  assert.equal(trace.missing.some((entry) => /rationale is not stored|Approver not recorded|Approver identity/.test(entry)), true);
});

test("Scenario G H I: events stay stable, rename preserves identity, workspaces stay isolated", () => {
  const first = setup("MGT-02 First");
  const goal = createDecisionGoal({ workspaceId: first.company.workspaceId, deckId: first.deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  approveDelivery(first.company.workspaceId, first.deckId, first.objectId, goal.value.goalId, "KPI");
  const events = listManagementEvents({ workspaceId: first.company.workspaceId, deckId: first.deckId });
  const again = listManagementEvents({ workspaceId: first.company.workspaceId, deckId: first.deckId });
  assert.deepEqual(events.map((entry) => entry.eventId), again.map((entry) => entry.eventId));
  assert.equal(events.every((entry) => entry.actor == null), true);
  assert.equal(renameDecisionGoal({ workspaceId: first.company.workspaceId, deckId: first.deckId, goalId: goal.value.goalId, name: "Restore On-Time Delivery" }).ok, true);
  assert.equal(resolveManagementEntity({ entityType: "GOAL", canonicalId: goal.value.goalId, workspaceId: first.company.workspaceId, deckId: first.deckId }).status, "resolved");
  assert.equal(archiveCanonicalObject({ workspaceId: first.company.workspaceId, canonicalObjectId: first.objectId }).ok, true);
  assert.equal(getCanonicalObject(first.company.workspaceId, first.objectId)?.lifecycleStatus, "ARCHIVED");
  const archivedPath = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goal.value.goalId, authorityDomain: "decision-goal", workspaceId: first.company.workspaceId, deckId: first.deckId },
    workspaceId: first.company.workspaceId,
    deckId: first.deckId,
    includeArchived: true,
  });
  assert.equal(archivedPath.nodes.some((node) => node.reference.canonicalId === first.objectId), true);

  const second = createManagerWorkspaceFromEntry({ name: "MGT-02 Second", kind: "BUSINESS" });
  assert.ok(second);
  const otherDeck = createDeckWithOptionalGoal({ workspaceId: second.workspaceId, name: "Other Deck", goal: "Other goal." });
  assert.equal(otherDeck.ok, true);
  if (!otherDeck.ok) return;
  const isolated = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goal.value.goalId, authorityDomain: "decision-goal", workspaceId: second.workspaceId, deckId: otherDeck.deckId },
    workspaceId: second.workspaceId,
    deckId: otherDeck.deckId,
  });
  assert.equal(isolated.nodes.some((node) => node.reference.canonicalId === first.objectId), false);
  assert.equal(listManagementEvents({ workspaceId: second.workspaceId, deckId: otherDeck.deckId }).some((entry) => entry.entityId === goal.value.goalId), false);
  assert.equal(listManagementRelationships({ workspaceId: DEMO_WORKSPACE_ID, deckId: first.deckId }).length, 0);
  const cycle = queryManagementPath({
    subject: { entityType: "GOAL", canonicalId: goal.value.goalId, authorityDomain: "decision-goal", workspaceId: first.company.workspaceId, deckId: first.deckId },
    workspaceId: first.company.workspaceId,
    deckId: first.deckId,
    direction: "BIDIRECTIONAL",
    maxDepth: 8,
  });
  const keys = cycle.nodes.map((node) => `${node.reference.entityType}:${node.reference.canonicalId}`);
  assert.equal(keys.length, new Set(keys).size);
});

test("Scenario K: Advisor context uses authoritative relationships and does not invent approval", () => {
  const { company, deckId, objectId } = setup();
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  approveDelivery(company.workspaceId, deckId, objectId, goal.value.goalId, "KPI");
  const scenario = createDecisionScenario({ workspaceId: company.workspaceId, deckId, name: "Add weekend capacity", goalId: goal.value.goalId });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) return;
  const decision = createManagerDecision({ workspaceId: company.workspaceId, deckId, name: "Approve weekend capacity", scenarioId: scenario.value.scenarioId });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  const explanation = explainAdvisorManagementContext({
    workspaceId: company.workspaceId,
    deckId,
    entityType: "DECISION",
    canonicalId: decision.value.decisionId,
  });
  assert.match(explanation, /Related Goals/);
  assert.match(explanation, /not treated as proof of cause/);
  const context = resolveManagementContext({
    entityType: "DECISION",
    canonicalId: decision.value.decisionId,
    workspaceId: company.workspaceId,
    deckId,
  });
  assert.equal(context.goals.some((entry) => entry.canonicalId === goal.value.goalId), true);
  assert.equal(context.problems.length, 0);
});

test("presentation Problem claims stay refused and suggestions do not create Problems", () => {
  const { company, deckId } = setup();
  assert.equal(screenHistoricalProjectionInput({
    factType: "problem-identified",
    sourceKind: "cc11-execution",
    sourceId: "tl-capacity-gap",
    fields: { occurredAt: "2026-08-15T09:18:00.000Z" },
  }).admitted, false);
  assert.equal(describeHistoricalFact({
    factType: "problem-identified",
    sourceKind: "canonical-problem",
    sourceId: "prb_demo_1",
  }).admitted, false);
  assert.equal(admitCanonicalManagementHistory({
    sourceKind: "nexo-cause",
    sourceId: "cause:demo:1",
    timestamp: "2026-12-29T00:00:00.000Z",
  }).admitted, false);
  assert.equal(admitCanonicalManagementHistory({
    sourceKind: "canonical-problem",
    sourceId: "prb_demo_1",
    timestamp: null,
  }).admitted, true);
  const before = listCanonicalProblems(company.workspaceId, deckId);
  assert.equal(before.ok && before.value.length, 0);
});

test("Local persistence restores Investigation problemId and Goal assignment context", () => {
  const investigationStore = new MemoryStorage();
  const problemStore = new MemoryStorage();
  const relationshipStore = new MemoryStorage();
  isolate();
  resetCausalInvestigationDomainForTests(investigationStore);
  resetProblemProposalsForTests(problemStore);
  resetDeckGoalKpiRelationshipsForTests(relationshipStore);
  const company = createManagerWorkspaceFromEntry({ name: "MGT-02 Local Persist", kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Production Deck", goal: "Improve operations." });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Production",
    responsibility: "Maintain reliable production operations and meet customer delivery commitments.",
    deckId: deck.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  approveDelivery(company.workspaceId, deck.deckId, object.value.canonicalObjectId, goal.value.goalId, "KPI");
  const problem = createProblemProposal({ workspaceId: company.workspaceId, deckId: deck.deckId, statement: "Delivery performance below the approved target.", operationId: "persist-p" });
  assert.equal(problem.ok, true);
  if (!problem.ok) return;
  assert.equal(confirmProblem({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, operationId: "persist-c", expectedRevision: problem.value.revision, intent: "CONFIRM" }).ok, true);
  const investigation = createCausalInvestigation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    title: "Delivery investigation",
    problemStatement: "Delivery performance below the approved target.",
  });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) return;
  assert.equal(associateInvestigationWithProblem({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    investigationId: investigation.value.investigationId,
    problemId: problem.value.problemId,
  }).ok, true);
  resetCausalInvestigationDomainForTests(investigationStore);
  resetProblemProposalsForTests(problemStore);
  resetDeckGoalKpiRelationshipsForTests(relationshipStore);
  assert.equal(getCausalInvestigation(company.workspaceId, investigation.value.investigationId)?.problemId, problem.value.problemId);
  const restoredProblem = getCanonicalProblem(company.workspaceId, deck.deckId, problem.value.problemId);
  assert.equal(restoredProblem.ok && restoredProblem.value.links.investigations.includes(investigation.value.investigationId), true);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: deck.deckId })[0]?.assignment.classification, "KPI");
});

test("legacy Investigation without problemId remains unlinked", () => {
  const store = new MemoryStorage();
  isolate();
  resetCausalInvestigationDomainForTests(store);
  const company = createManagerWorkspaceFromEntry({ name: "Legacy Investigation", kind: "BUSINESS" });
  assert.ok(company);
  store.setItem("nexora.causal-investigation.v1", JSON.stringify({
    identity: "NPA-T NEXOCAUSE-DOMAIN-FOUNDATION:1/CanonicalCausalInvestigationDomain",
    schemaVersion: 1,
    workspaces: {
      [company.workspaceId]: {
        nextInvestigation: 2,
        nextObservation: 1,
        nextHypothesis: 1,
        nextReview: 1,
        investigations: [{
          investigationId: `cause:${encodeURIComponent(company.workspaceId)}:1`,
          workspaceId: company.workspaceId,
          deckId: "deck-1",
          title: "Legacy",
          problemStatement: "Legacy statement",
          lifecycleStatus: "DRAFT",
          provenance: "MANAGER_DECLARED",
          createdAt: "2026-12-29T00:00:00.000Z",
          updatedAt: "2026-12-29T00:00:00.000Z",
        }],
        observations: [],
        hypotheses: [],
        reviews: [],
      },
    },
  }));
  resetCausalInvestigationDomainForTests(store);
  assert.equal(getCausalInvestigation(company.workspaceId, `cause:${encodeURIComponent(company.workspaceId)}:1`)?.problemId, null);
});
