/**
 * NEM-MGT-02 — management relationships projected from authoritative records.
 * Does not persist a second relationship database.
 */

import { getCanonicalObject, listCanonicalObjects } from "./canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection, getCanonicalObjectIndicatorAssignment } from "./canonicalObjectKpiSelection.ts";
import {
  listCausalHypotheses,
  listCausalInvestigations,
  listCausalObservations,
} from "./canonicalCausalInvestigationDomain.ts";
import {
  listDecisionGoals,
  listDecisionRelationships,
  listDecisionScenarios,
  listExecutionPlans,
  listManagerDecisions,
} from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships, listStoredDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import {
  indicatorAssignmentId,
  type ManagementEntityReference,
} from "./managementEntityReference.ts";
import { listCanonicalProblems } from "./problemManagement.ts";
import { listManagementActions } from "./canonicalManagementAction.ts";
import { listManagementResults } from "./canonicalManagementResult.ts";
import { listManagementAnalyses } from "./canonicalManagementAnalysis.ts";

export const MANAGEMENT_RELATIONSHIP_TYPES = Object.freeze([
  "OBJECT_RESPONSIBLE_FOR_INDICATOR",
  "GOAL_MEASURED_BY_INDICATOR",
  "INDICATOR_ASSIGNMENT_REFERENCES_DEFINITION",
  "OBJECT_CONTRIBUTES_TO_GOAL",
  "PROBLEM_AFFECTS_OBJECT",
  "PROBLEM_THREATENS_GOAL",
  "PROBLEM_EVIDENCED_BY_INDICATOR",
  "INVESTIGATION_INVESTIGATES_PROBLEM",
  "ANALYSIS_SUPPORTS_INVESTIGATION",
  "SCENARIO_SUPPORTS_GOAL",
  "SCENARIO_ORIGINATES_FROM_INVESTIGATION",
  "DECISION_SELECTS_SCENARIO",
  "EXECUTION_AUTHORIZED_BY_DECISION",
  "EXECUTION_TARGETS_OBJECT",
  "EXECUTION_CONTAINS_ACTION",
  "ACTION_ASSIGNED_TO_OBJECT",
  "ACTION_IMPLEMENTS_DECISION",
  "RESULT_EVALUATES_EXECUTION",
  "RESULT_MEASURES_INDICATOR",
  "RESULT_EVALUATES_GOAL",
  "EVIDENCE_SUPPORTS_RECORD",
] as const);

export type ManagementRelationshipType = (typeof MANAGEMENT_RELATIONSHIP_TYPES)[number];

export type ManagementRelationshipProvenance =
  | "AUTHORITATIVE"
  | "MANAGER_APPROVED"
  | "DERIVED"
  | "SUGGESTED"
  | "HYPOTHETICAL"
  | "UNVERIFIED";

export type ManagementRelationship = Readonly<{
  relationshipId: string;
  relationshipType: ManagementRelationshipType;
  source: ManagementEntityReference;
  target: ManagementEntityReference;
  workspaceId: string;
  deckId: string | null;
  approvalState: string;
  provenance: ManagementRelationshipProvenance;
  evidenceRefs: readonly string[];
  createdAt: string | null;
  unresolved: boolean;
  unresolvedReason: string | null;
}>;

function ref(
  entityType: ManagementEntityReference["entityType"],
  canonicalId: string,
  authorityDomain: ManagementEntityReference["authorityDomain"],
  workspaceId: string,
  deckId: string | null,
): ManagementEntityReference {
  return Object.freeze({ entityType, canonicalId, authorityDomain, workspaceId, deckId });
}

function relationship(input: Omit<ManagementRelationship, "unresolved" | "unresolvedReason"> & {
  unresolved?: boolean;
  unresolvedReason?: string | null;
}): ManagementRelationship {
  return Object.freeze({
    ...input,
    unresolved: input.unresolved === true,
    unresolvedReason: input.unresolvedReason ?? null,
  });
}

export function listManagementRelationships(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly includeArchived?: boolean;
}): readonly ManagementRelationship[] {
  const workspaceId = input.workspaceId.trim();
  const deckId = input.deckId.trim();
  const rows: ManagementRelationship[] = [];
  const goals = listDecisionGoals(workspaceId, deckId);
  const goalLinks = input.includeArchived
    ? listStoredDeckGoalKpiRelationships(workspaceId).filter((entry) => entry.deckId === deckId)
    : listActiveDeckGoalKpiRelationships({ workspaceId, deckId });
  const objects = listCanonicalObjects(workspaceId).filter((object) => object.deckIds.includes(deckId));

  for (const object of objects) {
    const selection = getCanonicalObjectKpiSelection(workspaceId, object.canonicalObjectId);
    for (const kpiId of selection?.kpiIds ?? []) {
      const assignmentId = indicatorAssignmentId({ workspaceId, canonicalObjectId: object.canonicalObjectId, kpiId });
      const assignment = getCanonicalObjectIndicatorAssignment(workspaceId, object.canonicalObjectId, kpiId);
      rows.push(relationship({
        relationshipId: `rel:object-indicator:${assignmentId}`,
        relationshipType: "OBJECT_RESPONSIBLE_FOR_INDICATOR",
        source: ref("OBJECT", object.canonicalObjectId, "canonical-object", workspaceId, deckId),
        target: ref("INDICATOR_ASSIGNMENT", assignmentId, "object-kpi-selection", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: "APPROVED",
        provenance: "MANAGER_APPROVED",
        evidenceRefs: Object.freeze([]),
        createdAt: null,
      }));
      rows.push(relationship({
        relationshipId: `rel:assignment-definition:${assignmentId}`,
        relationshipType: "INDICATOR_ASSIGNMENT_REFERENCES_DEFINITION",
        source: ref("INDICATOR_ASSIGNMENT", assignmentId, "object-kpi-selection", workspaceId, deckId),
        target: ref("INDICATOR_DEFINITION", kpiId, "kpi-catalog", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: assignment?.classification ? "APPROVED" : "UNCLASSIFIED",
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([]),
        createdAt: null,
      }));
    }
  }

  for (const link of goalLinks) {
    const object = getCanonicalObject(workspaceId, link.canonicalObjectId);
    rows.push(relationship({
      relationshipId: `rel:goal-indicator:${link.relationshipId}`,
      relationshipType: "GOAL_MEASURED_BY_INDICATOR",
      source: ref("GOAL", link.goalId, "decision-goal", workspaceId, deckId),
      target: ref("INDICATOR_ASSIGNMENT", link.relationshipId, "goal-kpi-relationship", workspaceId, deckId),
      workspaceId,
      deckId,
      approvalState: "APPROVED",
      provenance: "MANAGER_APPROVED",
      evidenceRefs: Object.freeze([]),
      createdAt: link.createdAt,
      unresolved: object == null || object.lifecycleStatus === "DELETED",
      unresolvedReason: object == null
        ? "Canonical Object is missing."
        : object.lifecycleStatus === "DELETED"
          ? "Canonical Object is deleted."
          : object.lifecycleStatus === "ARCHIVED"
            ? "Canonical Object is archived. Historical identity is preserved."
            : null,
    }));
    rows.push(relationship({
      relationshipId: `rel:assignment-definition:${link.relationshipId}`,
      relationshipType: "INDICATOR_ASSIGNMENT_REFERENCES_DEFINITION",
      source: ref("INDICATOR_ASSIGNMENT", link.relationshipId, "goal-kpi-relationship", workspaceId, deckId),
      target: ref("INDICATOR_DEFINITION", link.kpiId, "kpi-catalog", workspaceId, deckId),
      workspaceId,
      deckId,
      approvalState: link.assignment.classification ? "APPROVED" : "UNCLASSIFIED",
      provenance: "AUTHORITATIVE",
      evidenceRefs: Object.freeze([]),
      createdAt: link.createdAt,
    }));
    rows.push(relationship({
      relationshipId: `rel:object-goal:${link.canonicalObjectId}:${link.goalId}`,
      relationshipType: "OBJECT_CONTRIBUTES_TO_GOAL",
      source: ref("OBJECT", link.canonicalObjectId, "canonical-object", workspaceId, deckId),
      target: ref("GOAL", link.goalId, "decision-goal", workspaceId, deckId),
      workspaceId,
      deckId,
      approvalState: "APPROVED",
      provenance: "DERIVED",
      evidenceRefs: Object.freeze([]),
      createdAt: link.createdAt,
    }));
  }

  const problems = listCanonicalProblems(workspaceId, deckId);
  if (problems.ok) {
    for (const problem of problems.value) {
      for (const objectLink of problem.links.objects.filter((entry) => entry.lifecycle === "ACTIVE")) {
        const object = getCanonicalObject(workspaceId, objectLink.canonicalObjectId);
        rows.push(relationship({
          relationshipId: objectLink.relationshipId,
          relationshipType: "PROBLEM_AFFECTS_OBJECT",
          source: ref("PROBLEM", problem.problemId, "problem", workspaceId, deckId),
          target: ref("OBJECT", objectLink.canonicalObjectId, "canonical-object", workspaceId, deckId),
          workspaceId,
          deckId,
          approvalState: problem.status,
          provenance: "MANAGER_APPROVED",
          evidenceRefs: Object.freeze([]),
          createdAt: objectLink.createdAt,
          unresolved: object == null || object.lifecycleStatus === "DELETED",
          unresolvedReason: object == null ? "Linked Object is missing." : object.lifecycleStatus === "DELETED" ? "Linked Object is deleted." : null,
        }));
      }
      for (const goalLink of problem.links.goals.filter((entry) => entry.lifecycle === "ACTIVE")) {
        const goal = goals.find((entry) => entry.goalId === goalLink.goalId);
        rows.push(relationship({
          relationshipId: goalLink.relationshipId,
          relationshipType: "PROBLEM_THREATENS_GOAL",
          source: ref("PROBLEM", problem.problemId, "problem", workspaceId, deckId),
          target: ref("GOAL", goalLink.goalId, "decision-goal", workspaceId, deckId),
          workspaceId,
          deckId,
          approvalState: problem.status,
          provenance: "MANAGER_APPROVED",
          evidenceRefs: Object.freeze([]),
          createdAt: goalLink.createdAt,
          unresolved: goal == null,
          unresolvedReason: goal == null ? "Linked Goal is missing." : null,
        }));
      }
      for (const kpiLink of problem.links.kpiContexts.filter((entry) => entry.lifecycle === "ACTIVE")) {
        rows.push(relationship({
          relationshipId: kpiLink.relationshipId,
          relationshipType: "PROBLEM_EVIDENCED_BY_INDICATOR",
          source: ref("PROBLEM", problem.problemId, "problem", workspaceId, deckId),
          target: ref("INDICATOR_DEFINITION", kpiLink.kpiId, "kpi-catalog", workspaceId, deckId),
          workspaceId,
          deckId,
          approvalState: problem.status,
          provenance: "MANAGER_APPROVED",
          evidenceRefs: Object.freeze([]),
          createdAt: kpiLink.createdAt,
        }));
      }
      for (const evidenceLink of problem.links.evidence.filter((entry) => entry.lifecycle === "ACTIVE")) {
        rows.push(relationship({
          relationshipId: evidenceLink.relationshipId,
          relationshipType: "EVIDENCE_SUPPORTS_RECORD",
          source: ref("EVIDENCE", `${evidenceLink.datasetId}:${evidenceLink.revisionId}`, "unavailable", workspaceId, deckId),
          target: ref("PROBLEM", problem.problemId, "problem", workspaceId, deckId),
          workspaceId,
          deckId,
          approvalState: problem.status,
          provenance: "MANAGER_APPROVED",
          evidenceRefs: Object.freeze([evidenceLink.datasetId]),
          createdAt: evidenceLink.createdAt,
        }));
      }
      for (const investigationId of problem.links.investigations) {
        const investigation = listCausalInvestigations(workspaceId, deckId).find((entry) => entry.investigationId === investigationId);
        rows.push(relationship({
          relationshipId: `rel:investigation-problem:${investigationId}:${problem.problemId}`,
          relationshipType: "INVESTIGATION_INVESTIGATES_PROBLEM",
          source: ref("INVESTIGATION", investigationId, "causal-investigation", workspaceId, deckId),
          target: ref("PROBLEM", problem.problemId, "problem", workspaceId, deckId),
          workspaceId,
          deckId,
          approvalState: problem.status,
          provenance: "MANAGER_APPROVED",
          evidenceRefs: Object.freeze([]),
          createdAt: investigation?.updatedAt ?? null,
          unresolved: investigation == null || investigation.problemId !== problem.problemId,
          unresolvedReason: investigation == null
            ? "Investigation record is missing."
            : investigation.problemId !== problem.problemId
              ? "Investigation problemId does not match the Problem link."
              : null,
        }));
      }
    }
  }

  for (const analysis of listManagementAnalyses(workspaceId, deckId)) {
    if (analysis.investigationId) {
      rows.push(relationship({
        relationshipId: `rel:saved-analysis-investigation:${analysis.analysisId}`,
        relationshipType: "ANALYSIS_SUPPORTS_INVESTIGATION",
        source: ref("ANALYSIS", analysis.analysisId, "management-analysis", workspaceId, deckId),
        target: ref("INVESTIGATION", analysis.investigationId, "causal-investigation", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: "SAVED",
        provenance: "AUTHORITATIVE",
        evidenceRefs: analysis.evidenceRefs,
        createdAt: analysis.savedAt,
      }));
    }
    if (analysis.datasetId) {
      rows.push(relationship({
        relationshipId: `rel:saved-analysis-evidence:${analysis.analysisId}`,
        relationshipType: "EVIDENCE_SUPPORTS_RECORD",
        source: ref("EVIDENCE", analysis.datasetId, "unavailable", workspaceId, deckId),
        target: ref("ANALYSIS", analysis.analysisId, "management-analysis", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: "SAVED",
        provenance: "AUTHORITATIVE",
        evidenceRefs: analysis.evidenceRefs,
        createdAt: analysis.savedAt,
      }));
    }
  }

  for (const investigation of listCausalInvestigations(workspaceId, deckId)) {
    if (investigation.problemId && !(problems.ok && problems.value.some((problem) =>
      problem.problemId === investigation.problemId && problem.links.investigations.includes(investigation.investigationId)))) {
      rows.push(relationship({
        relationshipId: `rel:investigation-problem:${investigation.investigationId}:${investigation.problemId}`,
        relationshipType: "INVESTIGATION_INVESTIGATES_PROBLEM",
        source: ref("INVESTIGATION", investigation.investigationId, "causal-investigation", workspaceId, deckId),
        target: ref("PROBLEM", investigation.problemId, "problem", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: investigation.lifecycleStatus,
        provenance: "UNVERIFIED",
        evidenceRefs: Object.freeze([]),
        createdAt: investigation.updatedAt,
        unresolved: true,
        unresolvedReason: "Investigation problemId is not confirmed on the Problem record.",
      }));
    }
    for (const hypothesis of listCausalHypotheses(workspaceId, investigation.investigationId)) {
      rows.push(relationship({
        relationshipId: `rel:analysis-investigation:${hypothesis.hypothesisId}`,
        relationshipType: "ANALYSIS_SUPPORTS_INVESTIGATION",
        source: ref("ANALYSIS", hypothesis.hypothesisId, "causal-investigation", workspaceId, deckId),
        target: ref("INVESTIGATION", investigation.investigationId, "causal-investigation", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: hypothesis.status,
        provenance: hypothesis.status === "ACCEPTED_FOR_SCENARIO" ? "MANAGER_APPROVED" : "HYPOTHETICAL",
        evidenceRefs: Object.freeze(hypothesis.observationIds),
        createdAt: hypothesis.createdAt,
      }));
    }
    for (const observation of listCausalObservations(workspaceId, investigation.investigationId)) {
      if (!observation.datasetReference) continue;
      rows.push(relationship({
        relationshipId: `rel:observation-evidence:${observation.observationId}`,
        relationshipType: "EVIDENCE_SUPPORTS_RECORD",
        source: ref("EVIDENCE", observation.datasetReference.datasetId, "unavailable", workspaceId, deckId),
        target: ref("INVESTIGATION", investigation.investigationId, "causal-investigation", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: observation.lifecycleStatus,
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([observation.datasetReference.datasetId]),
        createdAt: observation.createdAt,
      }));
    }
  }

  const decisionRels = listDecisionRelationships(workspaceId);
  for (const scenario of listDecisionScenarios(workspaceId, deckId)) {
    const goalRel = decisionRels.find((entry) =>
      entry.status === "ACTIVE" && entry.relationshipType === "EVALUATED_BY" && entry.targetId === scenario.scenarioId);
    if (goalRel) {
      rows.push(relationship({
        relationshipId: goalRel.relationshipId,
        relationshipType: "SCENARIO_SUPPORTS_GOAL",
        source: ref("SCENARIO", scenario.scenarioId, "decision-scenario", workspaceId, deckId),
        target: ref("GOAL", goalRel.sourceId, "decision-goal", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: scenario.lifecycleStatus,
        provenance: "MANAGER_APPROVED",
        evidenceRefs: Object.freeze([]),
        createdAt: goalRel.createdAt,
      }));
    }
    if (scenario.causalOrigin) {
      rows.push(relationship({
        relationshipId: `rel:scenario-investigation:${scenario.scenarioId}`,
        relationshipType: "SCENARIO_ORIGINATES_FROM_INVESTIGATION",
        source: ref("SCENARIO", scenario.scenarioId, "decision-scenario", workspaceId, deckId),
        target: ref("INVESTIGATION", scenario.causalOrigin.investigationId, "causal-investigation", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: scenario.lifecycleStatus,
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([...scenario.causalOrigin.observationIds]),
        createdAt: scenario.causalOrigin.handedOffAt,
      }));
    }
  }

  for (const decision of listManagerDecisions(workspaceId, deckId)) {
    const support = decisionRels.find((entry) =>
      entry.status === "ACTIVE" && entry.relationshipType === "SUPPORTS" && entry.targetId === decision.decisionId);
    if (support) {
      rows.push(relationship({
        relationshipId: support.relationshipId,
        relationshipType: "DECISION_SELECTS_SCENARIO",
        source: ref("DECISION", decision.decisionId, "manager-decision", workspaceId, deckId),
        target: ref("SCENARIO", support.sourceId, "decision-scenario", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: decision.lifecycleStatus,
        provenance: decision.lifecycleStatus === "APPROVED" ? "MANAGER_APPROVED" : "AUTHORITATIVE",
        evidenceRefs: Object.freeze([]),
        createdAt: support.createdAt,
      }));
    }
  }

  for (const plan of listExecutionPlans(workspaceId, deckId)) {
    const authorizes = decisionRels.find((entry) =>
      entry.status === "ACTIVE" && entry.relationshipType === "AUTHORIZES" && entry.targetId === plan.planId);
    if (authorizes) {
      rows.push(relationship({
        relationshipId: authorizes.relationshipId,
        relationshipType: "EXECUTION_AUTHORIZED_BY_DECISION",
        source: ref("EXECUTION_PLAN", plan.planId, "execution-plan", workspaceId, deckId),
        target: ref("DECISION", authorizes.sourceId, "manager-decision", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: plan.lifecycleStatus,
        provenance: "MANAGER_APPROVED",
        evidenceRefs: Object.freeze([]),
        createdAt: authorizes.createdAt,
      }));
    }
    const targets = decisionRels.find((entry) =>
      entry.status === "ACTIVE" && entry.relationshipType === "TARGETS" && entry.sourceId === plan.planId);
    if (targets) {
      rows.push(relationship({
        relationshipId: targets.relationshipId,
        relationshipType: "EXECUTION_TARGETS_OBJECT",
        source: ref("EXECUTION_PLAN", plan.planId, "execution-plan", workspaceId, deckId),
        target: ref("OBJECT", targets.targetId, "canonical-object", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: plan.lifecycleStatus,
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([]),
        createdAt: targets.createdAt,
      }));
    }
  }

  for (const action of listManagementActions(workspaceId, deckId)) {
    rows.push(relationship({
      relationshipId: `rel:plan-action:${action.planId}:${action.actionId}`,
      relationshipType: "EXECUTION_CONTAINS_ACTION",
      source: ref("EXECUTION_PLAN", action.planId, "execution-plan", workspaceId, deckId),
      target: ref("ACTION", action.actionId, "management-action", workspaceId, deckId),
      workspaceId,
      deckId,
      approvalState: action.lifecycleStatus,
      provenance: action.lifecycleStatus === "PROPOSED" ? "SUGGESTED" : "MANAGER_APPROVED",
      evidenceRefs: action.evidenceRefs,
      createdAt: action.createdAt,
    }));
    if (action.canonicalObjectId) {
      rows.push(relationship({
        relationshipId: `rel:action-object:${action.actionId}:${action.canonicalObjectId}`,
        relationshipType: "ACTION_ASSIGNED_TO_OBJECT",
        source: ref("ACTION", action.actionId, "management-action", workspaceId, deckId),
        target: ref("OBJECT", action.canonicalObjectId, "canonical-object", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: action.lifecycleStatus,
        provenance: "MANAGER_APPROVED",
        evidenceRefs: Object.freeze([]),
        createdAt: action.createdAt,
      }));
    }
    if (action.decisionId) {
      rows.push(relationship({
        relationshipId: `rel:action-decision:${action.actionId}:${action.decisionId}`,
        relationshipType: "ACTION_IMPLEMENTS_DECISION",
        source: ref("ACTION", action.actionId, "management-action", workspaceId, deckId),
        target: ref("DECISION", action.decisionId, "manager-decision", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: action.lifecycleStatus,
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([]),
        createdAt: action.createdAt,
      }));
    }
  }

  for (const result of listManagementResults(workspaceId, deckId)) {
    rows.push(relationship({
      relationshipId: `rel:result-plan:${result.resultId}:${result.planId}`,
      relationshipType: "RESULT_EVALUATES_EXECUTION",
      source: ref("RESULT", result.resultId, "management-result", workspaceId, deckId),
      target: ref("EXECUTION_PLAN", result.planId, "execution-plan", workspaceId, deckId),
      workspaceId,
      deckId,
      approvalState: result.status,
      provenance: result.evaluationMethod === "MANAGER_REPORTED" ? "MANAGER_APPROVED" : "AUTHORITATIVE",
      evidenceRefs: result.evidenceRefs,
      createdAt: result.recordedAt,
    }));
    if (result.assignmentId) {
      rows.push(relationship({
        relationshipId: `rel:result-indicator:${result.resultId}:${result.assignmentId}`,
        relationshipType: "RESULT_MEASURES_INDICATOR",
        source: ref("RESULT", result.resultId, "management-result", workspaceId, deckId),
        target: ref("INDICATOR_ASSIGNMENT", result.assignmentId, "goal-kpi-relationship", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: result.status,
        provenance: "AUTHORITATIVE",
        evidenceRefs: result.evidenceRefs,
        createdAt: result.recordedAt,
      }));
    }
    if (result.goalId) {
      rows.push(relationship({
        relationshipId: `rel:result-goal:${result.resultId}:${result.goalId}`,
        relationshipType: "RESULT_EVALUATES_GOAL",
        source: ref("RESULT", result.resultId, "management-result", workspaceId, deckId),
        target: ref("GOAL", result.goalId, "decision-goal", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: result.status,
        provenance: "AUTHORITATIVE",
        evidenceRefs: result.evidenceRefs,
        createdAt: result.recordedAt,
      }));
    }
    for (const evidenceRef of result.evidenceRefs) {
      rows.push(relationship({
        relationshipId: `rel:result-evidence:${result.resultId}:${evidenceRef}`,
        relationshipType: "EVIDENCE_SUPPORTS_RECORD",
        source: ref("EVIDENCE", evidenceRef, "unavailable", workspaceId, deckId),
        target: ref("RESULT", result.resultId, "management-result", workspaceId, deckId),
        workspaceId,
        deckId,
        approvalState: result.status,
        provenance: "AUTHORITATIVE",
        evidenceRefs: Object.freeze([evidenceRef]),
        createdAt: result.recordedAt,
      }));
    }
  }

  const unique = new Map<string, ManagementRelationship>();
  for (const row of rows) unique.set(row.relationshipId, row);
  return Object.freeze([...unique.values()].sort((left, right) => left.relationshipId.localeCompare(right.relationshipId)));
}
