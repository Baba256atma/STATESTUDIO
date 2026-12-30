/**
 * NEM-MGT-03 — shared Executive management subject.
 * Projects existing selection into NEM-MGT-02 canonical references.
 * Does not own Goal, Problem, Indicator, or Decision records.
 */

import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import {
  getDecisionScenario,
  getManagerDecision,
  listDecisionGoals,
  listExecutionPlans,
} from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { classificationLabel, type IndicatorClassificationDisplay } from "./indicatorAssignmentContract.ts";
import {
  assessResolvedIndicatorPerformance,
  type IndicatorPerformanceStatus,
} from "./indicatorAssignmentResolution.ts";
import { readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { resolveManagementContext } from "./managementContextResolution.ts";
import {
  indicatorAssignmentId,
  parseIndicatorAssignmentId,
  resolveManagementEntity,
  type ManagementEntityType,
} from "./managementEntityReference.ts";
import { getCanonicalProblem } from "./problemManagement.ts";

export const EXECUTIVE_MANAGEMENT_SUBJECT_TYPES = Object.freeze([
  "OBJECT",
  "GOAL",
  "INDICATOR_ASSIGNMENT",
  "PROBLEM",
  "INVESTIGATION",
  "ANALYSIS",
  "SCENARIO",
  "DECISION",
  "EXECUTION_PLAN",
  "ACTION",
  "RESULT",
] as const);

export type ExecutiveManagementSubjectType = (typeof EXECUTIVE_MANAGEMENT_SUBJECT_TYPES)[number];

export type ExecutiveManagementSubject = Readonly<{
  entityType: ExecutiveManagementSubjectType;
  canonicalId: string;
  workspaceId: string;
  deckId: string;
  label: string;
  lifecycleStatus: string | null;
}>;

export type RelatedRecordAvailability =
  | Readonly<{ status: "available"; count: number }>
  | Readonly<{ status: "empty" }>
  | Readonly<{ status: "unavailable"; reason: string }>
  | Readonly<{ status: "unimplemented"; reason: string }>
  | Readonly<{ status: "unverified"; reason: string }>;

export type ContextualWorkflowProjection = Readonly<{
  subject: ExecutiveManagementSubject | null;
  problems: RelatedRecordAvailability;
  analysis: RelatedRecordAvailability;
  scenarios: RelatedRecordAvailability;
  decisions: RelatedRecordAvailability;
  executionPlans: RelatedRecordAvailability;
  relatedProblemIds: readonly string[];
  relatedInvestigationIds: readonly string[];
  relatedScenarioIds: readonly string[];
  relatedDecisionIds: readonly string[];
  relatedExecutionPlanIds: readonly string[];
}>;

export type ContextualIndicatorCard = Readonly<{
  assignmentId: string;
  kpiId: string;
  canonicalObjectId: string;
  goalId: string | null;
  name: string;
  classification: string;
  classificationDisplay: IndicatorClassificationDisplay;
  approved: boolean;
  suggested: boolean;
  value: number | null;
  target: number | null;
  threshold: number | null;
  criticality: string | null;
  performanceStatus: IndicatorPerformanceStatus;
  evaluationFrequency: string | null;
  responsibleObjectName: string;
  relatedGoalName: string | null;
  evidenceReadiness: string;
  rationale: string | null;
  assignmentScope: "OBJECT" | "GOAL";
  assignmentScopeLabel: string;
}>;

export type IndicatorClassificationSummary = Readonly<{
  KRI: number;
  RI: number;
  PI: number;
  KPI: number;
  UNCLASSIFIED: number;
  cards: readonly ContextualIndicatorCard[];
}>;

const SUBJECT_TYPE_LABELS: Readonly<Record<ExecutiveManagementSubjectType, string>> = Object.freeze({
  OBJECT: "Object",
  GOAL: "Goal",
  INDICATOR_ASSIGNMENT: "Indicator",
  PROBLEM: "Problem",
  INVESTIGATION: "Investigation",
  ANALYSIS: "Analysis",
  SCENARIO: "Scenario",
  DECISION: "Decision",
  EXECUTION_PLAN: "Execution Plan",
  ACTION: "Action",
  RESULT: "Result",
});

export function executiveManagementSubjectTypeLabel(entityType: ExecutiveManagementSubjectType): string {
  return SUBJECT_TYPE_LABELS[entityType];
}

export function isExecutiveManagementSubjectType(value: string): value is ExecutiveManagementSubjectType {
  return (EXECUTIVE_MANAGEMENT_SUBJECT_TYPES as readonly string[]).includes(value);
}

export function resolveExecutiveManagementSubject(input: {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly entityType: ManagementEntityType;
  readonly canonicalId: string;
}): ExecutiveManagementSubject | null {
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId?.trim() || null;
  if (!workspaceId || !deckId || !isExecutiveManagementSubjectType(input.entityType)) return null;
  const resolved = resolveManagementEntity({
    entityType: input.entityType,
    canonicalId: input.canonicalId,
    workspaceId,
    deckId,
  });
  if (resolved.status !== "resolved") return null;
  return Object.freeze({
    entityType: input.entityType,
    canonicalId: input.canonicalId,
    workspaceId,
    deckId,
    label: resolved.label,
    lifecycleStatus: resolved.lifecycleStatus,
  });
}

export function deriveExecutiveManagementSubject(input: {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly explicit?: Readonly<{ entityType: ManagementEntityType; canonicalId: string }> | null;
  readonly selectedProblemId?: string | null;
  readonly selectedGoalId?: string | null;
  readonly selectedScenarioId?: string | null;
  readonly selectedDecisionId?: string | null;
  readonly selectedExecutionPlanId?: string | null;
  readonly selectedObjectId?: string | null;
  readonly selectedKpi?: Readonly<{ kpiId: string; canonicalObjectId: string }> | null;
}): ExecutiveManagementSubject | null {
  const deckId = input.deckId?.trim() || null;
  if (!input.workspaceId.trim() || !deckId) return null;
  if (input.explicit) {
    const explicit = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: input.explicit.entityType,
      canonicalId: input.explicit.canonicalId,
    });
    if (explicit) return explicit;
  }
  if (input.selectedProblemId) {
    const problem = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "PROBLEM",
      canonicalId: input.selectedProblemId,
    });
    if (problem) return problem;
  }
  if (input.selectedDecisionId) {
    const decision = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "DECISION",
      canonicalId: input.selectedDecisionId,
    });
    if (decision) return decision;
  }
  if (input.selectedScenarioId) {
    const scenario = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "SCENARIO",
      canonicalId: input.selectedScenarioId,
    });
    if (scenario) return scenario;
  }
  if (input.selectedExecutionPlanId) {
    const plan = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "EXECUTION_PLAN",
      canonicalId: input.selectedExecutionPlanId,
    });
    if (plan) return plan;
  }
  if (input.selectedGoalId) {
    const goal = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "GOAL",
      canonicalId: input.selectedGoalId,
    });
    if (goal) return goal;
  }
  if (input.selectedKpi) {
    const links = listActiveDeckGoalKpiRelationships({
      workspaceId: input.workspaceId,
      deckId,
      canonicalObjectId: input.selectedKpi.canonicalObjectId,
    }).filter((entry) => entry.kpiId === input.selectedKpi?.kpiId);
    const preferred = input.selectedGoalId
      ? links.find((entry) => entry.goalId === input.selectedGoalId) ?? links[0]
      : links[0];
    const assignmentId = preferred?.relationshipId
      ?? indicatorAssignmentId({
        workspaceId: input.workspaceId,
        canonicalObjectId: input.selectedKpi.canonicalObjectId,
        kpiId: input.selectedKpi.kpiId,
        goalId: input.selectedGoalId,
      });
    const assignment = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "INDICATOR_ASSIGNMENT",
      canonicalId: assignmentId,
    });
    if (assignment) return assignment;
  }
  if (input.selectedObjectId) {
    return resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId,
      entityType: "OBJECT",
      canonicalId: input.selectedObjectId,
    });
  }
  return null;
}

function availability(count: number, deckReady: boolean): RelatedRecordAvailability {
  if (!deckReady) return Object.freeze({ status: "unavailable", reason: "A Deck is required to resolve related records." });
  if (count === 0) return Object.freeze({ status: "empty" });
  return Object.freeze({ status: "available", count });
}

export function formatRelatedRecordAvailability(value: RelatedRecordAvailability): string {
  if (value.status === "available") return String(value.count);
  if (value.status === "empty") return "None related";
  if (value.status === "unavailable") return "Not available";
  if (value.status === "unimplemented") return "Not yet implemented";
  return "Not verified";
}

export function projectContextualWorkflow(input: {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
}): ContextualWorkflowProjection {
  const deckReady = Boolean(input.deckId);
  if (!input.subject || !input.deckId) {
    return Object.freeze({
      subject: input.subject,
      problems: availability(0, deckReady),
      analysis: availability(0, deckReady),
      scenarios: availability(0, deckReady),
      decisions: availability(0, deckReady),
      executionPlans: availability(0, deckReady),
      relatedProblemIds: Object.freeze([]),
      relatedInvestigationIds: Object.freeze([]),
      relatedScenarioIds: Object.freeze([]),
      relatedDecisionIds: Object.freeze([]),
      relatedExecutionPlanIds: Object.freeze([]),
    });
  }
  const context = resolveManagementContext({
    entityType: input.subject.entityType,
    canonicalId: input.subject.canonicalId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  const analysisCount = context.investigations.length + context.analysis.length;
  return Object.freeze({
    subject: input.subject,
    problems: availability(context.problems.length, true),
    analysis: availability(analysisCount, true),
    scenarios: availability(context.scenarios.length, true),
    decisions: availability(context.decisions.length, true),
    executionPlans: availability(context.executionPlans.length, true),
    relatedProblemIds: Object.freeze(context.problems.map((entry) => entry.canonicalId)),
    relatedInvestigationIds: Object.freeze(context.investigations.map((entry) => entry.canonicalId)),
    relatedScenarioIds: Object.freeze(context.scenarios.map((entry) => entry.canonicalId)),
    relatedDecisionIds: Object.freeze(context.decisions.map((entry) => entry.canonicalId)),
    relatedExecutionPlanIds: Object.freeze(context.executionPlans.map((entry) => entry.canonicalId)),
  });
}

function kpiName(kpiId: string): string {
  return getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId)?.name ?? kpiId;
}

function cardFromAssignment(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly goalId: string | null;
  readonly assignmentId: string;
}): ContextualIndicatorCard {
  const evidence = readWorkspaceProductionMetricEvidence(input.workspaceId);
  const assessed = assessResolvedIndicatorPerformance({
    workspaceId: input.workspaceId,
    canonicalObjectId: input.canonicalObjectId,
    kpiId: input.kpiId,
    deckId: input.deckId,
    goalId: input.goalId,
    evidence,
  });
  const object = getCanonicalObject(input.workspaceId, input.canonicalObjectId);
  const goal = input.goalId
    ? listDecisionGoals(input.workspaceId, input.deckId).find((entry) => entry.goalId === input.goalId) ?? null
    : null;
  const assignmentScope = input.goalId ? "GOAL" as const : "OBJECT" as const;
  const classification = classificationLabel(assessed.resolved.assignment.classification);
  const assignmentScopeLabel = assignmentScope === "GOAL"
    ? `Goal assignment · ${goal?.name ?? "Goal"} · ${classification}${assessed.resolved.approved ? " · Approved" : " · Not approved"}`
    : `Object assignment · ${assessed.resolved.approved ? classification : "Unclassified legacy assignment"}${assessed.resolved.approved ? " · Approved" : ""}`;
  return Object.freeze({
    assignmentId: input.assignmentId,
    kpiId: input.kpiId,
    canonicalObjectId: input.canonicalObjectId,
    goalId: input.goalId,
    name: assessed.name ?? kpiName(input.kpiId),
    classification,
    classificationDisplay: assessed.resolved.classificationDisplay,
    approved: assessed.resolved.approved,
    suggested: !assessed.resolved.approved,
    value: assessed.evaluation.value,
    target: assessed.resolved.assignment.target,
    threshold: assessed.resolved.assignment.threshold,
    criticality: assessed.resolved.assignment.criticality,
    performanceStatus: assessed.evaluation.status,
    evaluationFrequency: assessed.resolved.assignment.evaluationFrequency,
    responsibleObjectName: object?.displayName ?? input.canonicalObjectId,
    relatedGoalName: goal?.name ?? null,
    evidenceReadiness: assessed.readiness,
    rationale: assessed.resolved.assignment.classificationRationale,
    assignmentScope,
    assignmentScopeLabel,
  });
}

export function listContextualIndicatorCards(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly subject: ExecutiveManagementSubject | null;
}): readonly ContextualIndicatorCard[] {
  if (!input.subject) return Object.freeze([]);
  const context = resolveManagementContext({
    entityType: input.subject.entityType,
    canonicalId: input.subject.canonicalId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  const cards: ContextualIndicatorCard[] = [];
  const seen = new Set<string>();
  const push = (card: ContextualIndicatorCard) => {
    if (seen.has(card.assignmentId)) return;
    seen.add(card.assignmentId);
    cards.push(card);
  };

  if (input.subject.entityType === "GOAL") {
    for (const link of listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })) {
      if (link.goalId !== input.subject.canonicalId) continue;
      push(cardFromAssignment({
        workspaceId: input.workspaceId,
        deckId: input.deckId,
        canonicalObjectId: link.canonicalObjectId,
        kpiId: link.kpiId,
        goalId: link.goalId,
        assignmentId: link.relationshipId,
      }));
    }
    return Object.freeze(cards);
  }

  if (input.subject.entityType === "INDICATOR_ASSIGNMENT") {
    const parsed = parseIndicatorAssignmentId(input.subject.canonicalId);
    const link = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })
      .find((entry) => entry.relationshipId === input.subject?.canonicalId);
    const canonicalObjectId = link?.canonicalObjectId ?? parsed?.canonicalObjectId;
    const kpiId = link?.kpiId ?? parsed?.kpiId;
    if (canonicalObjectId && kpiId) {
      push(cardFromAssignment({
        workspaceId: input.workspaceId,
        deckId: input.deckId,
        canonicalObjectId,
        kpiId,
        goalId: link?.goalId ?? parsed?.goalId ?? null,
        assignmentId: input.subject.canonicalId,
      }));
    }
    return Object.freeze(cards);
  }

  for (const assignment of context.indicatorAssignments) {
    const link = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })
      .find((entry) => entry.relationshipId === assignment.canonicalId);
    const parsed = parseIndicatorAssignmentId(assignment.canonicalId);
    const canonicalObjectId = link?.canonicalObjectId ?? parsed?.canonicalObjectId;
    const kpiId = link?.kpiId ?? parsed?.kpiId;
    if (!canonicalObjectId || !kpiId) continue;
    if (input.subject.entityType === "OBJECT" && canonicalObjectId !== input.subject.canonicalId) continue;
    push(cardFromAssignment({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      canonicalObjectId,
      kpiId,
      goalId: link?.goalId ?? parsed?.goalId ?? null,
      assignmentId: assignment.canonicalId,
    }));
  }

  if (input.subject.entityType === "OBJECT") {
    const selection = getCanonicalObjectKpiSelection(input.workspaceId, input.subject.canonicalId);
    for (const kpiId of selection?.kpiIds ?? []) {
      const assignmentId = indicatorAssignmentId({
        workspaceId: input.workspaceId,
        canonicalObjectId: input.subject.canonicalId,
        kpiId,
      });
      push(cardFromAssignment({
        workspaceId: input.workspaceId,
        deckId: input.deckId,
        canonicalObjectId: input.subject.canonicalId,
        kpiId,
        goalId: null,
        assignmentId,
      }));
    }
  }

  return Object.freeze(cards);
}

export function summarizeContextualIndicators(cards: readonly ContextualIndicatorCard[]): IndicatorClassificationSummary {
  const summary = { KRI: 0, RI: 0, PI: 0, KPI: 0, UNCLASSIFIED: 0 };
  for (const card of cards) {
    summary[card.classificationDisplay] += 1;
  }
  return Object.freeze({ ...summary, cards });
}

export function inspectManagementSubjectDetails(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly subject: ExecutiveManagementSubject;
}): Readonly<{
  title: string;
  typeLabel: string;
  status: string | null;
  facts: readonly string[];
}> {
  const facts: string[] = [];
  if (input.subject.entityType === "PROBLEM") {
    const problem = getCanonicalProblem(input.workspaceId, input.deckId, input.subject.canonicalId);
    if (problem.ok) facts.push(problem.value.statement);
  }
  if (input.subject.entityType === "SCENARIO") {
    const scenario = getDecisionScenario(input.workspaceId, input.subject.canonicalId);
    if (scenario?.description) facts.push(scenario.description);
    else facts.push("Scenario rationale is not stored.");
  }
  if (input.subject.entityType === "DECISION") {
    const decision = getManagerDecision(input.workspaceId, input.subject.canonicalId);
    if (decision?.description) facts.push(decision.description);
    else facts.push("Decision rationale is not stored.");
  }
  if (input.subject.entityType === "EXECUTION_PLAN") {
    const plan = listExecutionPlans(input.workspaceId, input.deckId).find((entry) => entry.planId === input.subject.canonicalId);
    if (plan) facts.push(`Execution Plan status is ${plan.lifecycleStatus}.`);
  }
  if (input.subject.entityType === "ACTION") {
    facts.push("Action lifecycle and due dates are managed from the Execution destination.");
  }
  if (input.subject.entityType === "RESULT") {
    facts.push("Result evaluation uses the existing Indicator engine. Missing data is not treated as zero.");
  }
  if (input.subject.entityType === "INDICATOR_ASSIGNMENT") {
    const cards = listContextualIndicatorCards(input);
    const card = cards[0];
    if (card) {
      facts.push(`Classification: ${card.classification}`);
      facts.push(card.value == null ? "Current value is unknown." : `Current value: ${card.value}`);
      facts.push(card.rationale ? `Rationale: ${card.rationale}` : "Classification rationale is not stored.");
    }
  }
  return Object.freeze({
    title: input.subject.label,
    typeLabel: executiveManagementSubjectTypeLabel(input.subject.entityType),
    status: input.subject.lifecycleStatus,
    facts: Object.freeze(facts),
  });
}
