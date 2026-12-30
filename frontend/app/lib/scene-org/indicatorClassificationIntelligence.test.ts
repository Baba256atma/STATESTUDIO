import assert from "node:assert/strict";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { adviseCanonicalObjectResponsibility, assessCanonicalObjectKpi, relateDecisionGoalToResponsibilityKpis } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { suggestIndicatorClassification } from "../data-reality/indicatorClassificationGuidance.ts";
import { computeNexoraKPI } from "../data-reality/kpiComputation.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { createDecisionGoal, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import {
  CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY,
  getCanonicalObjectIndicatorAssignment,
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectIndicatorAssignment,
  saveCanonicalObjectKpiSelection,
} from "./canonicalObjectKpiSelection.ts";
import {
  approveDeckGoalKpiRelationship,
  listActiveDeckGoalKpiRelationships,
  resetDeckGoalKpiRelationshipsForTests,
  updateDeckGoalKpiAssignment,
} from "./deckGoalKpiRelationship.ts";
import {
  EMPTY_INDICATOR_ASSIGNMENT,
  parseIndicatorAssignment,
  parseIndicatorClassification,
} from "./indicatorAssignmentContract.ts";
import {
  evaluateIndicatorPerformance,
  resolveIndicatorAssignment,
} from "./indicatorAssignmentResolution.ts";
import { explainAdvisorIndicatorClassification, readAdvisorGoalBrief } from "../nex-mvp/nexoraAdvisorManagementContext.ts";
import { listCanonicalProblems, resetProblemProposalsForTests } from "./problemManagement.ts";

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
  const selection = new MemoryStorage();
  const relationships = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(selection);
  resetDeckGoalKpiRelationshipsForTests(relationships);
  resetProblemProposalsForTests(new MemoryStorage());
  return { selection, relationships };
}

function setup() {
  const { selection, relationships } = isolate();
  const company = createManagerWorkspaceFromEntry({ name: "IND-01 Certification", kind: "BUSINESS" });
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
  return { selection, relationships, company, deckId: deck.deckId, objectId: object.value.canonicalObjectId };
}

test("classification values are validated and missing classification stays unclassified", () => {
  assert.equal(parseIndicatorClassification("KPI"), "KPI");
  assert.equal(parseIndicatorClassification("UNCLASSIFIED"), null);
  assert.equal(parseIndicatorClassification("KRI"), "KRI");
  assert.equal(parseIndicatorClassification("RISK"), undefined);
  assert.equal(parseIndicatorAssignment({ classification: "NOPE" }), null);
  assert.equal(parseIndicatorAssignment({ classification: "KPI", target: Number.NaN }), null);
  assert.deepEqual(parseIndicatorAssignment(null), EMPTY_INDICATOR_ASSIGNMENT);
});

test("Scenario A: classification does not change On-Time Delivery Rate calculation", () => {
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === DELIVERY);
  assert.ok(definition);
  const computed = computeNexoraKPI(definition, [
    { nexoraObjectId: "shipping", objectKey: "shipping", metricKey: "onTimeDeliveries", value: 8, unit: "deliveries", sourceDatasetId: "test" },
    { nexoraObjectId: "shipping", objectKey: "shipping", metricKey: "totalDeliveries", value: 10, unit: "deliveries", sourceDatasetId: "test" },
  ], { calculatedAt: "2026-03-31T00:00:00.000Z" });
  assert.equal(computed.status, "computed");
  assert.equal(computed.kpis[0]?.value, 80);
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: "org:demo:o1",
    kpiId: DELIVERY,
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 8 },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 10 },
    ],
  });
  assert.equal(assessed?.value, 80);
});

test("Scenario B: Production responsibility recommends available catalog indicators and classification guidance", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: "org:demo:o1",
    displayName: "Production",
    objectType: "ORGANIZATION_UNIT",
    responsibility: "Maintain reliable production operations and meet customer delivery commitments.",
  });
  assert.ok(guidance.suggestions.some((entry) => entry.kpiId === DELIVERY));
  assert.ok(relateDecisionGoalToResponsibilityKpis({
    goalName: "Report Monthly Delivery Results.",
    suggestions: guidance.suggestions,
  }).some((entry) => entry.kpiId === DELIVERY));
  const suggestion = suggestIndicatorClassification({
    kpiId: DELIVERY,
    kpiName: "On-Time Delivery Rate",
    objectResponsibility: "Maintain reliable production operations and meet customer delivery commitments.",
    goalName: "Improve On-Time Delivery Performance.",
    goalRelated: true,
  });
  assert.equal(suggestion.suggestedClassification, "KPI");
  assert.match(suggestion.rationale, /not approved/);
});

test("Scenarios C D E F: Goal assignments stay independent, drafts do not overwrite, legacy stays unclassified", () => {
  const { selection, company, deckId, objectId } = setup();
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: objectId, kpiIds: [DELIVERY] }).ok, true);
  const goalA = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  const goalB = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Report Monthly Delivery Results." });
  assert.equal(goalA.ok && goalB.ok, true);
  if (!goalA.ok || !goalB.ok) return;

  const suggested = suggestIndicatorClassification({
    kpiId: DELIVERY,
    kpiName: "On-Time Delivery Rate",
    goalName: goalA.value.name,
    goalRelated: true,
  });
  assert.equal(suggested.suggestedClassification, "KPI");
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId }).length, 0);

  const approvedA = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId,
    goalId: goalA.value.goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    reason: "Measures on-time delivery performance.",
    assignment: {
      ...EMPTY_INDICATOR_ASSIGNMENT,
      classification: "KPI",
      criticality: "HIGH",
      target: 95,
      desiredDirection: "HIGHER",
      evaluationFrequency: "WEEKLY",
      classificationRationale: "Directly measures the delivery Goal.",
    },
  });
  assert.equal(approvedA.ok, true);
  const approvedB = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId,
    goalId: goalB.value.goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    reason: "Reports monthly delivery results.",
    assignment: {
      ...EMPTY_INDICATOR_ASSIGNMENT,
      classification: "RI",
      evaluationFrequency: "MONTHLY",
    },
  });
  assert.equal(approvedB.ok, true);

  const resolvedA = resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalA.value.goalId,
  });
  const resolvedB = resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalB.value.goalId,
  });
  assert.equal(resolvedA.assignment.classification, "KPI");
  assert.equal(resolvedB.assignment.classification, "RI");
  assert.equal(resolvedA.kpiId, resolvedB.kpiId);
  assert.equal(getExecutiveOperationsKpiDefinitions().filter((entry) => entry.id === DELIVERY).length, 1);

  const pending = evaluateIndicatorPerformance({
    value: 80,
    unit: "%",
    readiness: "ready",
    assignment: resolvedA.assignment,
    approved: true,
  });
  assert.equal(pending.status, "OUTSIDE_TARGET");
  assert.equal(pending.reviewRecommended, true);
  const problems = listCanonicalProblems(company.workspaceId, deckId);
  assert.equal(problems.ok, true);
  if (problems.ok) assert.equal(problems.value.length, 0);

  const before = resolvedA.assignment.classification;
  const draft = { ...resolvedA.assignment, classification: "PI" as const };
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalA.value.goalId,
  }).assignment.classification, before);
  assert.equal(draft.classification, "PI");
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalA.value.goalId,
  }).assignment.classification, "KPI");
  const updated = updateDeckGoalKpiAssignment({
    workspaceId: company.workspaceId,
    deckId,
    goalId: goalA.value.goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    assignment: draft,
  });
  assert.equal(updated.ok, true);
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalA.value.goalId,
  }).assignment.classification, "PI");
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goalB.value.goalId,
  }).assignment.classification, "RI");

  const raw = selection.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY);
  assert.ok(raw);
  resetCanonicalObjectKpiSelectionsForTests(selection);
  assert.deepEqual(getCanonicalObjectKpiSelection(company.workspaceId, objectId)?.kpiIds, [DELIVERY]);
  assert.equal(getCanonicalObjectIndicatorAssignment(company.workspaceId, objectId, DELIVERY)?.classification, null);
});

test("legacy selection without assignment metadata remains approved and unclassified", () => {
  const { selection, company, objectId } = setup();
  selection.setItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY, JSON.stringify({
    identity: "nexora.canonical-object-kpi-selection",
    schemaVersion: 1,
    workspaces: {
      [company.workspaceId]: {
        [objectId]: { kpiIds: [DELIVERY], continuity: { [DELIVERY]: { generation: 1, withdrawals: 0 } } },
      },
    },
  }));
  resetCanonicalObjectKpiSelectionsForTests(selection);
  assert.deepEqual(getCanonicalObjectKpiSelection(company.workspaceId, objectId)?.kpiIds, [DELIVERY]);
  assert.equal(getCanonicalObjectIndicatorAssignment(company.workspaceId, objectId, DELIVERY)?.classification, null);
});

test("Scenario G: zero remains a value, missing and zero denominator stay unknown", () => {
  const zero = assessCanonicalObjectKpi({
    canonicalObjectId: "org:demo:o1",
    kpiId: DELIVERY,
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 0 },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 10 },
    ],
  });
  assert.equal(zero?.value, 0);
  const missing = assessCanonicalObjectKpi({
    canonicalObjectId: "org:demo:o1",
    kpiId: DELIVERY,
    evidence: [],
  });
  assert.equal(missing?.value, null);
  const zeroDenom = assessCanonicalObjectKpi({
    canonicalObjectId: "org:demo:o1",
    kpiId: DELIVERY,
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 0 },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "org:demo:o1", value: 0 },
    ],
  });
  assert.equal(zeroDenom?.value, null);
  const unknownAlert = evaluateIndicatorPerformance({
    value: null,
    unit: "%",
    readiness: "missing",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", target: 95, desiredDirection: "HIGHER" },
    approved: true,
  });
  assert.equal(unknownAlert.reviewRecommended, false);
  assert.equal(unknownAlert.status, "INSUFFICIENT_EVIDENCE");
});

test("object assignment save is explicit and does not copy onto another Goal", () => {
  const { company, deckId, objectId } = setup();
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiIds: [DELIVERY],
    assignments: {
      [DELIVERY]: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "PI", criticality: "MEDIUM" },
    },
  }).ok, true);
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  assert.equal(approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId,
    goalId: goal.value.goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    reason: "Goal link without copied classification.",
  }).ok, true);
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
  }).assignment.classification, "PI");
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goal.value.goalId,
  }).assignment.classification, null);
});

test("cross-workspace assignment writes are rejected", () => {
  const first = setup();
  const other = createManagerWorkspaceFromEntry({ name: "Other Company", kind: "BUSINESS" });
  assert.ok(other);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: other.workspaceId,
    canonicalObjectId: first.objectId,
    kpiIds: [DELIVERY],
  }).ok, false);
});

test("Scenario I: Advisor explanation uses the selected Goal assignment", () => {
  const { company, deckId, objectId } = setup();
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: objectId, kpiIds: [DELIVERY] }).ok, true);
  const goalA = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  const goalB = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Report Monthly Delivery Results." });
  assert.equal(goalA.ok && goalB.ok, true);
  if (!goalA.ok || !goalB.ok) return;
  approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId, deckId, goalId: goalA.value.goalId, canonicalObjectId: objectId, kpiId: DELIVERY,
    reason: "KPI for delivery.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", classificationRationale: "Goal A rationale." },
  });
  approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId, deckId, goalId: goalB.value.goalId, canonicalObjectId: objectId, kpiId: DELIVERY,
    reason: "RI for reporting.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "RI", classificationRationale: "Goal B rationale." },
  });
  const briefA = readAdvisorGoalBrief({ workspaceId: company.workspaceId, deckId, goalId: goalA.value.goalId, sources: [] });
  const briefB = readAdvisorGoalBrief({ workspaceId: company.workspaceId, deckId, goalId: goalB.value.goalId, sources: [] });
  const indicatorA = briefA.indicators[0];
  const indicatorB = briefB.indicators[0];
  assert.equal(indicatorA?.kpiId, DELIVERY);
  assert.equal(indicatorA?.approvedClassification, "KPI");
  assert.equal(indicatorB?.approvedClassification, "RI");
  const explanation = explainAdvisorIndicatorClassification({ indicator: indicatorA!, goalName: goalA.value.name });
  assert.match(explanation, /kpi.shipping.on-time-rate/);
  assert.match(explanation, /KPI/);
  assert.match(explanation, /Goal A rationale/);
  assert.doesNotMatch(explanation, /Goal B rationale/);
  assert.match(explainAdvisorIndicatorClassification({ indicator: indicatorB!, goalName: goalB.value.name }), /RI/);
});

test("Goal assignment classification survives local reload and stays Goal-scoped", () => {
  const { relationships, company, deckId, objectId } = setup();
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: objectId, kpiIds: [DELIVERY] }).ok, true);
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  assert.equal(approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId,
    goalId: goal.value.goalId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    reason: "Measures delivery performance.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", target: 95, desiredDirection: "HIGHER" },
  }).ok, true);
  resetDeckGoalKpiRelationshipsForTests(relationships);
  assert.equal(resolveIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    deckId,
    goalId: goal.value.goalId,
  }).assignment.classification, "KPI");
});

test("invalid assignment save is rejected and suggestion does not write storage", () => {
  const { selection, company, objectId } = setup();
  const before = selection.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY);
  suggestIndicatorClassification({
    kpiId: DELIVERY,
    kpiName: "On-Time Delivery Rate",
    objectResponsibility: "Meet customer delivery commitments.",
  });
  assert.equal(selection.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY), before);
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: objectId, kpiIds: [DELIVERY] }).ok, true);
  const rejected = saveCanonicalObjectIndicatorAssignment({
    workspaceId: company.workspaceId,
    canonicalObjectId: objectId,
    kpiId: DELIVERY,
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "NOPE" as never },
  });
  assert.equal(rejected.ok, false);
});

