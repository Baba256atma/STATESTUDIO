/**
 * NEM-MGT-FINAL-R — capture Decision-time historical evidence at approval.
 * Stores references and historical values. Does not copy source datasets.
 */

import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { listManagementAnalyses } from "./canonicalManagementAnalysis.ts";
import {
  getDecisionScenario,
  listDecisionGoals,
  listDecisionRelationships,
  type DecisionApprovalEvidence,
} from "./canonicalDecisionDomain.ts";

function expectedFromScenario(description: string): string | null {
  const match = description.match(/(\d+(?:\.\d+)?)\s*%/);
  return match ? `${match[1]}%` : description.trim() || null;
}

export function captureDecisionApprovalEvidence(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly decisionId: string;
  readonly capturedAt: string;
}): DecisionApprovalEvidence {
  const relationships = listDecisionRelationships(input.workspaceId);
  const support = relationships.find((entry) =>
    entry.status === "ACTIVE" && entry.relationshipType === "SUPPORTS" && entry.targetId === input.decisionId);
  const scenario = support ? getDecisionScenario(input.workspaceId, support.sourceId) : null;
  const goalLink = scenario
    ? relationships.find((entry) => entry.status === "ACTIVE" && entry.relationshipType === "EVALUATED_BY" && entry.targetId === scenario.scenarioId)
    : null;
  const goal = goalLink
    ? listDecisionGoals(input.workspaceId, input.deckId).find((entry) => entry.goalId === goalLink.sourceId) ?? null
    : listDecisionGoals(input.workspaceId, input.deckId)[0] ?? null;
  const assignment = goal
    ? listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId }).find((entry) => entry.goalId === goal.goalId) ?? null
    : null;
  const assessed = assignment
    ? assessCanonicalObjectKpi({
      canonicalObjectId: assignment.canonicalObjectId,
      kpiId: assignment.kpiId,
      evidence: readWorkspaceProductionMetricEvidence(input.workspaceId),
    })
    : null;
  const analysis = listManagementAnalyses(input.workspaceId, input.deckId).at(-1) ?? null;
  const limitations: string[] = [];
  if (!assignment) limitations.push("Indicator Assignment was unavailable at Decision time.");
  if (assessed?.value == null) limitations.push("Decision-time Indicator value was unavailable.");
  if (assignment?.assignment.target == null) limitations.push("Approved target was unavailable at Decision time.");
  if (!scenario) limitations.push("Selected Scenario was unavailable at Decision time.");
  if (!analysis) limitations.push("No saved Analysis was linked at Decision time.");
  return Object.freeze({
    capturedAt: input.capturedAt,
    datasetId: assessed?.contributingDatasetId ?? analysis?.datasetId ?? null,
    datasetRevision: analysis?.datasetRevision ?? assessed?.contributingDatasetId ?? null,
    reportingPeriod: assessed?.reportingMonth ?? analysis?.reportingPeriod ?? null,
    analysisId: analysis?.analysisId ?? null,
    indicatorAssignmentId: assignment?.relationshipId ?? null,
    indicatorValue: assessed?.value ?? null,
    indicatorUnit: assessed?.unit ?? (assignment ? "%" : null),
    approvedTarget: assignment?.assignment.target ?? null,
    scenarioAssumptions: Object.freeze(scenario?.causalOrigin?.assumptions ?? []),
    expectedOutcome: scenario ? expectedFromScenario(scenario.description) : null,
    evidenceRefs: Object.freeze([
      assessed?.contributingDatasetId,
      analysis?.analysisId,
      assignment?.relationshipId,
    ].filter((entry): entry is string => typeof entry === "string")),
    limitations: Object.freeze(limitations),
  });
}

export function presentDecisionTimeEvidence(evidence: DecisionApprovalEvidence | null | undefined): string {
  if (!evidence) return "Decision-time evidence not retained.";
  const value = evidence.indicatorValue == null
    ? "Decision-time Indicator value unavailable."
    : `Decision-time Indicator value: ${evidence.indicatorValue}${evidence.indicatorUnit ?? ""}.`;
  const target = evidence.approvedTarget == null
    ? "Approved target not retained."
    : `Approved target at Decision time: ${evidence.approvedTarget}${evidence.indicatorUnit ?? ""}.`;
  const expected = evidence.expectedOutcome
    ? `Expected Scenario outcome: ${evidence.expectedOutcome}.`
    : "Expected Scenario outcome not retained.";
  const analysis = evidence.analysisId
    ? `Saved Analysis: ${evidence.analysisId}.`
    : "No saved Analysis was retained at Decision time.";
  return [value, target, expected, analysis, "Current performance is not substituted for Decision-time evidence."].join(" ");
}
