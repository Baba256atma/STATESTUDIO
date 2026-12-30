/**
 * NEM-MGT-04 — Persistent Decision Memory projection.
 * Resolves canonical Decisions and related records. Does not duplicate complete management records.
 */

import { listManagementActions } from "./canonicalManagementAction.ts";
import {
  getDecisionScenario,
  listDecisionGoals,
  listDecisionRelationships,
  listDecisionScenarios,
  listExecutionPlans,
  listManagerDecisions,
  type ManagerDecision,
} from "./canonicalDecisionDomain.ts";
import { listManagementResults } from "./canonicalManagementResult.ts";
import { resolveManagementContext } from "./managementContextResolution.ts";
import { listCanonicalProblems } from "./problemManagement.ts";
import { presentDecisionApprover } from "./managementApprovalActor.ts";
import { presentDecisionTimeEvidence } from "./decisionApprovalEvidence.ts";
import { getManagementAnalysis } from "./canonicalManagementAnalysis.ts";

export type DecisionMemoryRecord = Readonly<{
  decisionId: string;
  title: string;
  decisionDate: string | null;
  rationale: string | null;
  approvalState: string;
  authorizingManager: string | null;
  originalProblem: string | null;
  originalProblemId: string | null;
  relatedGoals: readonly string[];
  relatedObjects: readonly string[];
  indicatorAssignments: readonly string[];
  selectedScenario: string | null;
  alternativeScenarios: readonly string[];
  assumptions: readonly string[];
  executionPlans: readonly string[];
  actions: readonly string[];
  results: readonly string[];
  historicalEvidence: "AVAILABLE" | "UNAVAILABLE";
  historicalEvidenceNote: string;
  savedAnalysis: string | null;
  decisionTimeIndicator: string | null;
  approvedTarget: string | null;
  expectedOutcome: string | null;
}>;

export function projectDecisionMemory(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId?: string | null;
  readonly objectId?: string | null;
  readonly problemId?: string | null;
  readonly state?: string | null;
  readonly query?: string | null;
}): readonly DecisionMemoryRecord[] {
  const relationships = listDecisionRelationships(input.workspaceId);
  const problems = listCanonicalProblems(input.workspaceId, input.deckId);
  return Object.freeze(listManagerDecisions(input.workspaceId, input.deckId)
    .filter((decision) => decision.lifecycleStatus !== "DELETED")
    .map((decision) => memoryFromDecision(input.workspaceId, input.deckId, decision, relationships, problems.ok ? problems.value : []))
    .filter((record) => input.state == null || record.approvalState === input.state)
    .filter((record) => input.query == null || `${record.title} ${record.rationale ?? ""}`.toLowerCase().includes(input.query.toLowerCase()))
    .filter((record) => input.goalId == null || record.relatedGoals.includes(input.goalId))
    .filter((record) => input.objectId == null || record.relatedObjects.includes(input.objectId))
    .filter((record) => input.problemId == null || record.originalProblemId === input.problemId));
}

function memoryFromDecision(
  workspaceId: string,
  deckId: string,
  decision: ManagerDecision,
  relationships: ReturnType<typeof listDecisionRelationships>,
  problems: readonly { problemId: string; title: string | null; statement: string }[],
): DecisionMemoryRecord {
  const context = resolveManagementContext({
    entityType: "DECISION",
    canonicalId: decision.decisionId,
    workspaceId,
    deckId,
  });
  const support = relationships.find((entry) =>
    entry.status === "ACTIVE" && entry.relationshipType === "SUPPORTS" && entry.targetId === decision.decisionId);
  const selected = support ? getDecisionScenario(workspaceId, support.sourceId) : null;
  const alternatives = listDecisionScenarios(workspaceId, deckId)
    .filter((entry) => entry.scenarioId !== selected?.scenarioId)
    .map((entry) => entry.name);
  const plans = listExecutionPlans(workspaceId, deckId).filter((plan) =>
    relationships.some((entry) => entry.status === "ACTIVE" && entry.relationshipType === "AUTHORIZES" && entry.sourceId === decision.decisionId && entry.targetId === plan.planId));
  const actions = listManagementActions(workspaceId, deckId).filter((action) => action.decisionId === decision.decisionId);
  const results = listManagementResults(workspaceId, deckId).filter((result) => result.decisionId === decision.decisionId);
  const problem = context.problems[0]
    ? problems.find((entry) => entry.problemId === context.problems[0]?.canonicalId) ?? null
    : null;
  const historicalAvailable = decision.approvalEvidence != null;
  const analysis = decision.approvalEvidence?.analysisId
    ? getManagementAnalysis(workspaceId, decision.approvalEvidence.analysisId)
    : null;
  return Object.freeze({
    decisionId: decision.decisionId,
    title: decision.name,
    decisionDate: decision.approvedAt ?? decision.createdAt,
    rationale: decision.description.trim() ? decision.description : null,
    approvalState: decision.lifecycleStatus,
    authorizingManager: decision.lifecycleStatus === "APPROVED" ? presentDecisionApprover(decision.approvedBy) : null,
    originalProblem: problem ? (problem.title ?? problem.statement) : null,
    originalProblemId: problem?.problemId ?? context.problems[0]?.canonicalId ?? null,
    relatedGoals: Object.freeze(context.goals.map((entry) => entry.canonicalId)),
    relatedObjects: Object.freeze(context.objects.map((entry) => entry.canonicalId)),
    indicatorAssignments: Object.freeze(context.indicatorAssignments.map((entry) => entry.canonicalId)),
    selectedScenario: selected?.name ?? null,
    alternativeScenarios: Object.freeze(alternatives),
    assumptions: Object.freeze(selected?.causalOrigin?.assumptions ?? []),
    executionPlans: Object.freeze(plans.map((entry) => entry.name)),
    actions: Object.freeze(actions.map((entry) => entry.title)),
    results: Object.freeze(results.map((entry) => entry.actualValue == null ? "Result pending" : `Actual ${entry.actualValue}${entry.unit ?? ""}`)),
    historicalEvidence: historicalAvailable ? "AVAILABLE" : "UNAVAILABLE",
    historicalEvidenceNote: presentDecisionTimeEvidence(decision.approvalEvidence),
    savedAnalysis: analysis ? `${analysis.title} · ${analysis.interpretation}` : decision.approvalEvidence?.analysisId ?? null,
    decisionTimeIndicator: decision.approvalEvidence?.indicatorValue == null
      ? null
      : `${decision.approvalEvidence.indicatorValue}${decision.approvalEvidence.indicatorUnit ?? ""}`,
    approvedTarget: decision.approvalEvidence?.approvedTarget == null
      ? null
      : `${decision.approvalEvidence.approvedTarget}${decision.approvalEvidence.indicatorUnit ?? ""}`,
    expectedOutcome: decision.approvalEvidence?.expectedOutcome ?? null,
  });
}

export function explainDecisionMemory(record: DecisionMemoryRecord): string {
  return [
    `${record.title} is ${record.approvalState}.`,
    record.rationale ? `Rationale: ${record.rationale}` : "Decision rationale is not stored.",
    record.selectedScenario ? `Selected Scenario: ${record.selectedScenario}.` : "Selected Scenario is unavailable.",
    record.alternativeScenarios.length > 0 ? `Alternative Scenarios: ${record.alternativeScenarios.join(", ")}.` : "No alternative Scenario is stored.",
    record.originalProblem ? `Original Problem: ${record.originalProblem}.` : "Original Problem is unavailable.",
    record.historicalEvidenceNote,
    record.authorizingManager ? `Approver: ${record.authorizingManager}.` : "Approver not recorded.",
    record.savedAnalysis ? `Saved Analysis: ${record.savedAnalysis}.` : "No saved Analysis is linked to this Decision.",
    "These are historical management facts. They are not an AI-generated causal claim.",
  ].join(" ");
}

export function listDecisionGoalsForMemory(workspaceId: string, deckId: string): readonly string[] {
  return listDecisionGoals(workspaceId, deckId).map((goal) => goal.goalId);
}
