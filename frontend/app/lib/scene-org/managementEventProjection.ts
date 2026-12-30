/**
 * NEM-MGT-02 — management events reconstructed from authoritative records.
 * Uses Historical Truth timestamp rules. Does not persist a second event store.
 * Missing times and actors stay unknown. Repeated queries do not mint new ids.
 */

import { listCanonicalObjects } from "./canonicalObjectRegistry.ts";
import { listCausalInvestigations } from "./canonicalCausalInvestigationDomain.ts";
import {
  listDecisionGoals,
  listDecisionScenarios,
  listExecutionPlans,
  listManagerDecisions,
} from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { admitCanonicalManagementHistory } from "../historical-truth/historicalTruthContract.ts";
import { listCanonicalProblems } from "./problemManagement.ts";
import { listManagementActions } from "./canonicalManagementAction.ts";
import { listManagementResults } from "./canonicalManagementResult.ts";
import { listManagementAnalyses } from "./canonicalManagementAnalysis.ts";

export type ManagementEventProvenance = "RECORDED" | "RECONSTRUCTED";

export type ManagementEvent = Readonly<{
  eventId: string;
  eventType: string;
  timestamp: string | null;
  timestampProvenance: "RECORDED_TIME" | "UNKNOWN";
  actor: string | null;
  actorType: "MANAGER" | "UNKNOWN";
  entityType: string;
  entityId: string;
  workspaceId: string;
  deckId: string;
  previousState: string | null;
  newState: string | null;
  provenance: ManagementEventProvenance;
  evidenceRefs: readonly string[];
  source: string;
}>;

function event(input: Omit<ManagementEvent, "timestampProvenance" | "actor" | "actorType"> & {
  timestamp: string | null;
  actor?: string | null;
}): ManagementEvent | null {
  const admitted = admitCanonicalManagementHistory({
    sourceKind: input.source === "problem" ? "canonical-problem" : input.source,
    sourceId: input.entityId,
    timestamp: input.timestamp,
  });
  if (!admitted.admitted) return null;
  const actor = input.actor ?? admitted.actor;
  return Object.freeze({
    ...input,
    timestamp: admitted.timestamp,
    timestampProvenance: admitted.timestampProvenance,
    actor,
    actorType: actor ? "MANAGER" : "UNKNOWN",
  });
}

function pushEvent(events: ManagementEvent[], next: ManagementEvent | null): void {
  if (next) events.push(next);
}

export function listManagementEvents(input: {
  readonly workspaceId: string;
  readonly deckId: string;
}): readonly ManagementEvent[] {
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const events: ManagementEvent[] = [];

  for (const goal of listDecisionGoals(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:goal-created:${goal.goalId}:${goal.createdAt}`,
      eventType: "GOAL_CREATED",
      timestamp: goal.createdAt,
      entityType: "GOAL",
      entityId: goal.goalId,
      workspaceId,
      deckId,
      previousState: null,
      newState: "ACTIVE",
      provenance: "RECONSTRUCTED",
      evidenceRefs: Object.freeze([]),
      source: "decision-goal",
    }));
    if (goal.updatedAt !== goal.createdAt) {
      pushEvent(events, event({
        eventId: `evt:goal-updated:${goal.goalId}:${goal.updatedAt}`,
        eventType: "GOAL_UPDATED",
        timestamp: goal.updatedAt,
        entityType: "GOAL",
        entityId: goal.goalId,
        workspaceId,
        deckId,
        previousState: null,
        newState: goal.lifecycleStatus,
        provenance: "RECONSTRUCTED",
        evidenceRefs: Object.freeze([]),
        source: "decision-goal",
      }));
    }
  }

  for (const link of listActiveDeckGoalKpiRelationships({ workspaceId, deckId })) {
    pushEvent(events, event({
      eventId: `evt:assignment-approved:${link.relationshipId}:${link.createdAt}`,
      eventType: "INDICATOR_ASSIGNMENT_APPROVED",
      timestamp: link.createdAt,
      entityType: "INDICATOR_ASSIGNMENT",
      entityId: link.relationshipId,
      workspaceId,
      deckId,
      previousState: null,
      newState: link.assignment.classification ?? "UNCLASSIFIED",
      provenance: "RECONSTRUCTED",
      evidenceRefs: Object.freeze([]),
      source: "goal-kpi-relationship",
    }));
    if (link.updatedAt !== link.createdAt) {
      pushEvent(events, event({
        eventId: `evt:assignment-changed:${link.relationshipId}:${link.updatedAt}`,
        eventType: "INDICATOR_CLASSIFICATION_CHANGED",
        timestamp: link.updatedAt,
        entityType: "INDICATOR_ASSIGNMENT",
        entityId: link.relationshipId,
        workspaceId,
        deckId,
        previousState: null,
        newState: link.assignment.classification ?? "UNCLASSIFIED",
        provenance: "RECONSTRUCTED",
        evidenceRefs: Object.freeze([]),
        source: "goal-kpi-relationship",
      }));
    }
  }

  const problems = listCanonicalProblems(workspaceId, deckId);
  if (problems.ok) {
    for (const problem of problems.value) {
      for (const lifecycle of problem.lifecycle) {
        pushEvent(events, event({
          eventId: lifecycle.eventId,
          eventType: lifecycle.kind,
          timestamp: lifecycle.at,
          entityType: "PROBLEM",
          entityId: problem.problemId,
          workspaceId,
          deckId,
          previousState: lifecycle.fromStatus,
          newState: lifecycle.toStatus,
          provenance: "RECORDED",
          evidenceRefs: Object.freeze([]),
          source: "problem",
        }));
      }
    }
  }

  for (const investigation of listCausalInvestigations(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:investigation-initiated:${investigation.investigationId}:${investigation.createdAt}`,
      eventType: "INVESTIGATION_INITIATED",
      timestamp: investigation.createdAt,
      entityType: "INVESTIGATION",
      entityId: investigation.investigationId,
      workspaceId,
      deckId,
      previousState: null,
      newState: investigation.lifecycleStatus,
      provenance: "RECONSTRUCTED",
      evidenceRefs: Object.freeze([]),
      source: "causal-investigation",
    }));
  }

  for (const scenario of listDecisionScenarios(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:scenario-proposed:${scenario.scenarioId}:${scenario.createdAt}`,
      eventType: scenario.lifecycleStatus === "APPROVED" ? "SCENARIO_ACCEPTED" : "SCENARIO_PROPOSED",
      timestamp: scenario.createdAt,
      entityType: "SCENARIO",
      entityId: scenario.scenarioId,
      workspaceId,
      deckId,
      previousState: null,
      newState: scenario.lifecycleStatus,
      provenance: "RECONSTRUCTED",
      evidenceRefs: Object.freeze([]),
      source: "decision-scenario",
    }));
  }

  for (const decision of listManagerDecisions(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:decision-created:${decision.decisionId}:${decision.createdAt}`,
      eventType: decision.lifecycleStatus === "APPROVED" ? "DECISION_APPROVED" : "DECISION_PROPOSED",
      timestamp: decision.approvedAt ?? decision.createdAt,
      entityType: "DECISION",
      entityId: decision.decisionId,
      workspaceId,
      deckId,
      previousState: null,
      newState: decision.lifecycleStatus,
      provenance: decision.approvedAt ? "RECORDED" : "RECONSTRUCTED",
      evidenceRefs: Object.freeze(decision.approvalEvidence?.evidenceRefs ?? []),
      source: "manager-decision",
      actor: decision.approvedBy,
    }));
  }

  for (const analysis of listManagementAnalyses(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:analysis-saved:${analysis.analysisId}:${analysis.savedAt}`,
      eventType: "ANALYSIS_SAVED",
      timestamp: analysis.savedAt,
      entityType: "ANALYSIS",
      entityId: analysis.analysisId,
      workspaceId,
      deckId,
      previousState: null,
      newState: "SAVED",
      provenance: "RECORDED",
      evidenceRefs: analysis.evidenceRefs,
      source: "management-analysis",
      actor: analysis.actorId,
    }));
  }

  for (const plan of listExecutionPlans(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:plan-created:${plan.planId}:${plan.createdAt}`,
      eventType: "EXECUTION_PLAN_CREATED",
      timestamp: plan.createdAt,
      entityType: "EXECUTION_PLAN",
      entityId: plan.planId,
      workspaceId,
      deckId,
      previousState: null,
      newState: plan.lifecycleStatus,
      provenance: "RECONSTRUCTED",
      evidenceRefs: Object.freeze([]),
      source: "execution-plan",
    }));
    if (plan.updatedAt !== plan.createdAt) {
      pushEvent(events, event({
        eventId: `evt:plan-updated:${plan.planId}:${plan.updatedAt}`,
        eventType: plan.lifecycleStatus === "AUTHORIZED" ? "EXECUTION_PLAN_AUTHORIZED" : "EXECUTION_PLAN_UPDATED",
        timestamp: plan.updatedAt,
        entityType: "EXECUTION_PLAN",
        entityId: plan.planId,
        workspaceId,
        deckId,
        previousState: "PLANNED",
        newState: plan.lifecycleStatus,
        provenance: "RECONSTRUCTED",
        evidenceRefs: Object.freeze([]),
        source: "execution-plan",
      }));
    }
  }

  for (const action of listManagementActions(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:action-created:${action.actionId}:${action.createdAt}`,
      eventType: action.lifecycleStatus === "ASSIGNED" ? "ACTION_ASSIGNED" : "ACTION_PROPOSED",
      timestamp: action.createdAt,
      entityType: "ACTION",
      entityId: action.actionId,
      workspaceId,
      deckId,
      previousState: null,
      newState: action.lifecycleStatus,
      provenance: "RECONSTRUCTED",
      evidenceRefs: action.evidenceRefs,
      source: "management-action",
    }));
    if (action.updatedAt !== action.createdAt) {
      const eventType = action.lifecycleStatus === "IN_PROGRESS"
        ? "ACTION_STARTED"
        : action.lifecycleStatus === "BLOCKED"
          ? "ACTION_BLOCKED"
          : action.lifecycleStatus === "COMPLETED"
            ? "ACTION_COMPLETED"
            : "ACTION_UPDATED";
      pushEvent(events, event({
        eventId: `evt:action-updated:${action.actionId}:${action.updatedAt}`,
        eventType,
        timestamp: action.updatedAt,
        entityType: "ACTION",
        entityId: action.actionId,
        workspaceId,
        deckId,
        previousState: null,
        newState: action.lifecycleStatus,
        provenance: "RECONSTRUCTED",
        evidenceRefs: action.evidenceRefs,
        source: "management-action",
      }));
    }
  }

  for (const result of listManagementResults(workspaceId, deckId)) {
    pushEvent(events, event({
      eventId: `evt:result-recorded:${result.resultId}:${result.recordedAt}`,
      eventType: "RESULT_RECORDED",
      timestamp: result.recordedAt,
      entityType: "RESULT",
      entityId: result.resultId,
      workspaceId,
      deckId,
      previousState: null,
      newState: result.status,
      provenance: "RECONSTRUCTED",
      evidenceRefs: result.evidenceRefs,
      source: "management-result",
    }));
    if (result.reviewedAt) {
      pushEvent(events, event({
        eventId: `evt:result-reviewed:${result.resultId}:${result.reviewedAt}`,
        eventType: "RESULT_REVIEWED",
        timestamp: result.reviewedAt,
        entityType: "RESULT",
        entityId: result.resultId,
        workspaceId,
        deckId,
        previousState: result.status,
        newState: "REVIEWED",
        provenance: "RECONSTRUCTED",
        evidenceRefs: result.evidenceRefs,
        source: "management-result",
      }));
    }
  }

  for (const object of listCanonicalObjects(workspaceId).filter((entry) => entry.deckIds.includes(deckId) || entry.lifecycleStatus !== "ACTIVE")) {
    if (object.lifecycleStatus === "ARCHIVED") {
      pushEvent(events, event({
        eventId: `evt:object-archived:${object.canonicalObjectId}:${object.updatedAt}`,
        eventType: "MANAGEMENT_RECORD_ARCHIVED",
        timestamp: object.updatedAt,
        entityType: "OBJECT",
        entityId: object.canonicalObjectId,
        workspaceId,
        deckId,
        previousState: "ACTIVE",
        newState: "ARCHIVED",
        provenance: "RECONSTRUCTED",
        evidenceRefs: Object.freeze([]),
        source: "canonical-object",
      }));
    }
  }

  const unique = new Map<string, ManagementEvent>();
  for (const entry of events) unique.set(entry.eventId, entry);
  return Object.freeze([...unique.values()].sort((left, right) => {
    if (left.timestamp == null && right.timestamp == null) return left.eventId.localeCompare(right.eventId);
    if (left.timestamp == null) return 1;
    if (right.timestamp == null) return -1;
    return left.timestamp.localeCompare(right.timestamp) || left.eventId.localeCompare(right.eventId);
  }));
}
