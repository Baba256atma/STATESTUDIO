import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import {
  approveManagerDecision,
  createDecisionGoal,
  createDecisionScenario,
  createExecutionPlan,
  createManagerDecision,
  resetDecisionDomainForTests,
} from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, listActiveDeckGoalKpiRelationships, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { EMPTY_INDICATOR_ASSIGNMENT } from "./indicatorAssignmentContract.ts";
import { resetCausalInvestigationDomainForTests } from "./canonicalCausalInvestigationDomain.ts";
import {
  confirmProblem,
  createProblemProposal,
  linkProblemGoal,
  linkProblemKpiContext,
  linkProblemObject,
  resetProblemProposalsForTests,
} from "./problemManagement.ts";
import {
  deriveExecutiveManagementSubject,
  formatRelatedRecordAvailability,
  listContextualIndicatorCards,
  projectContextualWorkflow,
  resolveExecutiveManagementSubject,
  summarizeContextualIndicators,
} from "./executiveManagementSubject.ts";
import { projectManagementMap } from "./managementMapProjection.ts";
import { projectPerformanceSolar } from "./performanceSolarProjection.ts";
import { parseStagePresentationView, MANAGEMENT_MAP_VIEW, PERFORMANCE_SOLAR_VIEW } from "./organizationalSolarView.ts";
import { answerAdvisorManagementQuestion } from "../nex-mvp/nexoraAdvisorManagementContext.ts";
import { NexoraManagementWorkflowBar } from "../../executive/nex-mvp/problem/NexoraManagementWorkflowBar.tsx";
import { NexoraManagementContextBar } from "../../executive/nex-mvp/NexoraManagementContextBar.tsx";
import { NexoraManagementMapView } from "../../executive/nex-mvp/NexoraManagementMapView.tsx";
import { NexoraPerformanceSolarView } from "../../executive/nex-mvp/NexoraPerformanceSolarView.tsx";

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

function setup(name = "MGT-03 Certification") {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Production", goal: "Improve operations." });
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

function approveDelivery(workspaceId: string, deckId: string, objectId: string, goalId: string, classification: "KPI" | "RI", rationale: string) {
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
      classificationRationale: rationale,
    },
  });
  assert.equal(approved.ok, true);
  if (!approved.ok) throw new Error("assignment");
  return approved.value;
}

function seedLifecycle() {
  const env = setup();
  const goalA = createDecisionGoal({ workspaceId: env.company.workspaceId, deckId: env.deckId, name: "Improve On-Time Delivery Performance." });
  const goalB = createDecisionGoal({ workspaceId: env.company.workspaceId, deckId: env.deckId, name: "Report Monthly Delivery Results." });
  assert.equal(goalA.ok && goalB.ok, true);
  if (!goalA.ok || !goalB.ok) throw new Error("goals");
  const linkA = approveDelivery(env.company.workspaceId, env.deckId, env.objectId, goalA.value.goalId, "KPI", "Directly measures the delivery Goal.");
  const linkB = approveDelivery(env.company.workspaceId, env.deckId, env.objectId, goalB.value.goalId, "RI", "Reports monthly delivery results.");
  const problem = createProblemProposal({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    statement: "Delivery performance below the approved target.",
    operationId: "mgt03-problem",
  });
  assert.equal(problem.ok, true);
  if (!problem.ok) throw new Error("problem");
  assert.equal(confirmProblem({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    problemId: problem.value.problemId,
    operationId: "mgt03-confirm",
    expectedRevision: problem.value.revision,
    intent: "CONFIRM",
  }).ok, true);
  assert.equal(linkProblemObject({ workspaceId: env.company.workspaceId, deckId: env.deckId, problemId: problem.value.problemId, canonicalObjectId: env.objectId }).ok, true);
  assert.equal(linkProblemGoal({ workspaceId: env.company.workspaceId, deckId: env.deckId, problemId: problem.value.problemId, goalId: goalA.value.goalId }).ok, true);
  assert.equal(linkProblemKpiContext({ workspaceId: env.company.workspaceId, deckId: env.deckId, problemId: problem.value.problemId, canonicalObjectId: env.objectId, kpiId: DELIVERY }).ok, true);
  const scenario = createDecisionScenario({ workspaceId: env.company.workspaceId, deckId: env.deckId, name: "Add weekend capacity", goalId: goalA.value.goalId });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) throw new Error("scenario");
  const decision = createManagerDecision({ workspaceId: env.company.workspaceId, deckId: env.deckId, name: "Approve weekend capacity", scenarioId: scenario.value.scenarioId });
  assert.equal(decision.ok, true);
  if (!decision.ok) throw new Error("decision");
  assert.equal(approveManagerDecision({ workspaceId: env.company.workspaceId, deckId: env.deckId, decisionId: decision.value.decisionId }).ok, true);
  const plan = createExecutionPlan({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Weekend capacity plan",
    decisionId: decision.value.decisionId,
    organizationalObjectId: env.objectId,
  });
  assert.equal(plan.ok, true);
  if (!plan.ok) throw new Error("plan");
  return { ...env, goalA: goalA.value, goalB: goalB.value, linkA, linkB, problem: problem.value, scenario: scenario.value, decision: decision.value, plan: plan.value };
}

test("canonical selected-subject resolution rejects names and isolates Goal context", () => {
  const env = seedLifecycle();
  assert.equal(resolveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: "Improve On-Time Delivery Performance.",
  }), null);
  const goal = resolveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: env.goalA.goalId,
  });
  assert.equal(goal?.label, "Improve On-Time Delivery Performance.");
  const derived = deriveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    selectedGoalId: env.goalA.goalId,
    selectedObjectId: env.objectId,
  });
  assert.equal(derived?.entityType, "GOAL");
  const otherDeck = deriveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: "missing-deck",
    selectedGoalId: env.goalA.goalId,
  });
  assert.equal(otherDeck, null);
});

test("contextual workflow counts follow the selected Goal and do not leak Goal B", () => {
  const env = seedLifecycle();
  const subject = resolveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: env.goalA.goalId,
  });
  const workflow = projectContextualWorkflow({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject,
  });
  assert.equal(workflow.problems.status, "available");
  assert.equal(workflow.relatedProblemIds.includes(env.problem.problemId), true);
  assert.equal(workflow.relatedScenarioIds.includes(env.scenario.scenarioId), true);
  assert.equal(workflow.relatedDecisionIds.includes(env.decision.decisionId), true);
  assert.equal(workflow.relatedExecutionPlanIds.includes(env.plan.planId), true);
  const goalB = projectContextualWorkflow({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      entityType: "GOAL",
      canonicalId: env.goalB.goalId,
    }),
  });
  assert.equal(goalB.relatedProblemIds.includes(env.problem.problemId), false);
  assert.equal(formatRelatedRecordAvailability({ status: "empty" }), "None related");
  assert.equal(formatRelatedRecordAvailability({ status: "unavailable", reason: "Deck required" }), "Not available");
  const unavailable = projectContextualWorkflow({
    workspaceId: env.company.workspaceId,
    deckId: null,
    subject: null,
  });
  assert.equal(unavailable.problems.status, "unavailable");
});

test("Management Map projects canonical nodes, direction, and cycle-safe uniqueness", () => {
  const env = seedLifecycle();
  const forward = projectManagementMap({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: { entityType: "GOAL", canonicalId: env.goalA.goalId, authorityDomain: "decision-goal", workspaceId: env.company.workspaceId, deckId: env.deckId },
    direction: "FORWARD",
  });
  assert.equal(forward.nodes.some((node) => node.canonicalId === env.goalA.goalId && node.depth === 0), true);
  assert.equal(forward.nodes.some((node) => node.canonicalId === env.problem.problemId), true);
  assert.equal(forward.nodes.some((node) => node.entityType === "INDICATOR_ASSIGNMENT" && node.label.startsWith("On-Time Delivery Rate")), true);
  assert.equal(new Set(forward.nodes.map((node) => node.id)).size, forward.nodes.length);
  assert.equal(forward.edges.every((edge) => edge.label.length > 0), true);
  const related = projectManagementMap({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: { entityType: "GOAL", canonicalId: env.goalA.goalId, authorityDomain: "decision-goal", workspaceId: env.company.workspaceId, deckId: env.deckId },
    direction: "BIDIRECTIONAL",
  });
  assert.equal(related.nodes.some((node) => node.canonicalId === env.objectId && node.label === "Production"), true);
  const reverse = projectManagementMap({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: { entityType: "DECISION", canonicalId: env.decision.decisionId, authorityDomain: "manager-decision", workspaceId: env.company.workspaceId, deckId: env.deckId },
    direction: "REVERSE",
  });
  assert.equal(reverse.nodes.some((node) => node.canonicalId === env.scenario.scenarioId), true);
  assert.equal(reverse.nodes.some((node) => node.canonicalId === env.goalA.goalId), true);
  const filtered = projectManagementMap({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: { entityType: "GOAL", canonicalId: env.goalA.goalId, authorityDomain: "decision-goal", workspaceId: env.company.workspaceId, deckId: env.deckId },
    entityTypes: ["GOAL", "PROBLEM"],
    maxDepth: 2,
  });
  assert.equal(filtered.nodes.every((node) => node.entityType === "GOAL" || node.entityType === "PROBLEM"), true);
});

test("Decision and Scenario traceability keep missing rationale explicit", () => {
  const env = seedLifecycle();
  const decision = resolveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "DECISION",
    canonicalId: env.decision.decisionId,
  });
  const workflow = projectContextualWorkflow({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: decision,
  });
  assert.equal(workflow.relatedScenarioIds.includes(env.scenario.scenarioId), true);
  const answer = answerAdvisorManagementQuestion({
    utterance: "Which Problem and Goal are related to this Decision?",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "DECISION",
    canonicalId: env.decision.decisionId,
  });
  assert.match(answer ?? "", /Related Goals/);
  assert.match(answer ?? "", /authoritative management foundation/);
});

test("contextual indicator classification stays Goal-specific and unknown is not zero", () => {
  const env = seedLifecycle();
  const cardsA = listContextualIndicatorCards({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      entityType: "GOAL",
      canonicalId: env.goalA.goalId,
    }),
  });
  const cardsB = listContextualIndicatorCards({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      entityType: "GOAL",
      canonicalId: env.goalB.goalId,
    }),
  });
  assert.equal(cardsA[0]?.classification, "KPI");
  assert.equal(cardsB[0]?.classification, "RI");
  assert.equal(cardsA[0]?.kpiId, cardsB[0]?.kpiId);
  assert.equal(cardsA[0]?.value, null);
  assert.equal(cardsA[0]?.performanceStatus === "UNKNOWN" || cardsA[0]?.performanceStatus === "INSUFFICIENT_EVIDENCE", true);
  const summary = summarizeContextualIndicators(cardsA);
  assert.equal(summary.KPI, 1);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: env.company.workspaceId, deckId: env.deckId }).length, 2);
  const classified = answerAdvisorManagementQuestion({
    utterance: "Why is On-Time Delivery Rate classified as KPI?",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: env.goalA.goalId,
  });
  assert.match(classified ?? "", /classified as KPI/);
  assert.match(classified ?? "", /Directly measures the delivery Goal/);
  const switched = answerAdvisorManagementQuestion({
    utterance: "Why is On-Time Delivery Rate classified as KPI?",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: env.goalB.goalId,
  });
  assert.match(switched ?? "", /classified as RI/);
  assert.doesNotMatch(switched ?? "", /classified as KPI for Report Monthly/);
});

test("Performance Solar groups approved classifications and keeps empty rings empty", () => {
  const env = seedLifecycle();
  const solar = projectPerformanceSolar({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      entityType: "GOAL",
      canonicalId: env.goalA.goalId,
    }),
  });
  assert.equal(solar.supported, true);
  assert.equal(solar.center?.canonicalId, env.goalA.goalId);
  assert.equal(solar.rings.find((ring) => ring.ringId === "KPI")?.assignmentIds.length, 1);
  assert.equal(solar.rings.find((ring) => ring.ringId === "PI")?.assignmentIds.length, 0);
  assert.equal(solar.rings.find((ring) => ring.ringId === "KRI")?.assignmentIds.length, 0);
  assert.equal(solar.nodes.some((node) => node.classification === "KPI"), true);
  const unsupported = projectPerformanceSolar({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject: resolveExecutiveManagementSubject({
      workspaceId: env.company.workspaceId,
      deckId: env.deckId,
      entityType: "DECISION",
      canonicalId: env.decision.decisionId,
    }),
  });
  assert.equal(unsupported.supported, false);
});

test("stage views parse Map and Performance without replacing Stage or Solar", () => {
  assert.equal(parseStagePresentationView("management-map"), MANAGEMENT_MAP_VIEW);
  assert.equal(parseStagePresentationView("performance-solar"), PERFORMANCE_SOLAR_VIEW);
  assert.equal(parseStagePresentationView("organizational-solar"), "organizational-solar");
  assert.equal(parseStagePresentationView("stage"), null);
});

test("manager-facing workflow, context, map, and solar render selected-subject state", () => {
  const env = seedLifecycle();
  const subject = resolveExecutiveManagementSubject({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "GOAL",
    canonicalId: env.goalA.goalId,
  });
  const workflow = renderToStaticMarkup(React.createElement(NexoraManagementWorkflowBar, {
    active: "overview",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    onSelect: () => undefined,
    masterDestination: "overview",
    counts: { problems: "1", analysis: "None related", scenarios: "1", decisions: "1", execution: "1" },
  }));
  assert.match(workflow, /nexora-workflow-analyze/);
  assert.match(workflow, /nexora-workflow-scenario/);
  assert.match(workflow, /nexora-workflow-problem-count/);
  const context = renderToStaticMarkup(React.createElement(NexoraManagementContextBar, {
    companyName: env.company.name,
    deckName: "Production",
    subject,
    canGoBack: false,
    onBack: () => undefined,
    onClear: () => undefined,
  }));
  assert.match(context, /Improve On-Time Delivery Performance/);
  assert.match(context, /Subject type: Goal/);
  const map = renderToStaticMarkup(React.createElement(NexoraManagementMapView, {
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject,
    onInspect: () => undefined,
    onFocus: () => undefined,
  }));
  assert.match(map, /nexora-management-map-canvas/);
  assert.match(map, /Forward/);
  assert.match(map, /On-Time Delivery Rate · KPI/);
  assert.match(map, />On-Time Delivery Rate/);
  const solar = renderToStaticMarkup(React.createElement(NexoraPerformanceSolarView, {
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    subject,
    onSelectIndicator: () => undefined,
  }));
  assert.match(solar, /nexora-performance-solar-center/);
  assert.match(solar, /nexora-performance-solar-ring-KPI/);
  assert.match(solar, /Unclassified/);
});
