/**
 * NEM-MGT-05 — Management Feedback Loop projection.
 * Reads authoritative Goal, Problem, Decision, Execution, Action, and Result records.
 * Recommendations remain proposals. This is not a second workflow engine.
 */

import { evaluateActionSchedule, listManagementActions } from "./canonicalManagementAction.ts";
import { listDecisionGoals, listExecutionPlans, listManagerDecisions } from "./canonicalDecisionDomain.ts";
import { compareResultOutcome, listManagementResults } from "./canonicalManagementResult.ts";
import { resolveManagementContext } from "./managementContextResolution.ts";
import type { ManagementEntityType } from "./managementEntityReference.ts";
import { listCanonicalProblems } from "./problemManagement.ts";

export type NexoLoopRecommendation = Readonly<{
  kind: "CONTINUE_EXECUTION" | "REVIEW_ACTIONS" | "INVESTIGATE_GAP" | "EVALUATE_SCENARIO" | "PROPOSE_PROBLEM" | "PROPOSE_DECISION" | "REVIEW_GOAL";
  statement: string;
  approvalRequired: true;
}>;

export type NexoLoopProjection = Readonly<{
  goalName: string | null;
  problemTitle: string | null;
  decisionTitle: string | null;
  expectedOutcome: string | null;
  actualOutcome: string | null;
  remainingGap: string | null;
  completedActions: readonly string[];
  incompleteActions: readonly string[];
  evidenceNote: string;
  recommendations: readonly NexoLoopRecommendation[];
  explanation: string;
}>;

export function evaluateNexoLoop(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly entityType: ManagementEntityType;
  readonly canonicalId: string;
}): NexoLoopProjection {
  const context = resolveManagementContext({
    entityType: input.entityType,
    canonicalId: input.canonicalId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  const goals = listDecisionGoals(input.workspaceId, input.deckId);
  const problems = listCanonicalProblems(input.workspaceId, input.deckId);
  const decisions = listManagerDecisions(input.workspaceId, input.deckId);
  const results = listManagementResults(input.workspaceId, input.deckId);
  const result = results.find((entry) =>
    input.entityType === "RESULT" ? entry.resultId === input.canonicalId
      : input.entityType === "DECISION" ? entry.decisionId === input.canonicalId
        : input.entityType === "EXECUTION_PLAN" ? entry.planId === input.canonicalId
          : context.results.some((related) => related.canonicalId === entry.resultId)) ?? results[0] ?? null;
  const goal = result?.goalId ? goals.find((entry) => entry.goalId === result.goalId) ?? null : goals.find((entry) => context.goals.some((related) => related.canonicalId === entry.goalId)) ?? null;
  const problem = problems.ok
    ? problems.value.find((entry) => context.problems.some((related) => related.canonicalId === entry.problemId)) ?? null
    : null;
  const decision = result?.decisionId
    ? decisions.find((entry) => entry.decisionId === result.decisionId) ?? null
    : decisions.find((entry) => context.decisions.some((related) => related.canonicalId === entry.decisionId)) ?? null;
  const actions = listManagementActions(input.workspaceId, input.deckId).filter((entry) =>
    result ? entry.planId === result.planId : context.executionPlans.some((plan) => plan.canonicalId === entry.planId));
  const completedActions = actions.filter((entry) => entry.lifecycleStatus === "COMPLETED").map((entry) => entry.title);
  const incompleteActions = actions.filter((entry) => entry.lifecycleStatus !== "COMPLETED" && entry.lifecycleStatus !== "CANCELLED").map((entry) => entry.title);
  const comparison = result ? compareResultOutcome(result) : null;
  const today = new Date().toISOString().slice(0, 10);
  const overdue = actions.filter((entry) => evaluateActionSchedule(entry, today) === "OVERDUE");
  const recommendations: NexoLoopRecommendation[] = [];
  if (incompleteActions.length > 0) {
    recommendations.push({ kind: "REVIEW_ACTIONS", statement: "Review incomplete Actions before treating execution as finished.", approvalRequired: true });
  }
  if (result?.status === "TARGET_NOT_ACHIEVED") {
    recommendations.push({ kind: "INVESTIGATE_GAP", statement: "Investigate the remaining performance gap against the approved target.", approvalRequired: true });
    recommendations.push({ kind: "EVALUATE_SCENARIO", statement: "Evaluate another Scenario if the remaining gap is material.", approvalRequired: true });
    recommendations.push({ kind: "REVIEW_GOAL", statement: "Review the Goal and approved target. Nexora will not change them automatically.", approvalRequired: true });
  }
  if (result?.status === "TARGET_ACHIEVED" && incompleteActions.length === 0) {
    recommendations.push({ kind: "CONTINUE_EXECUTION", statement: "The measured Result meets the approved target. Closing the Problem still requires manager approval.", approvalRequired: true });
  }
  if (overdue.length > 0) {
    recommendations.push({ kind: "REVIEW_ACTIONS", statement: `Follow up on overdue Actions: ${overdue.map((entry) => entry.title).join(", ")}.`, approvalRequired: true });
  }
  const explanation = [
    goal ? `Original Goal: ${goal.name}.` : "Original Goal is unavailable.",
    problem ? `Original Problem: ${problem.title ?? problem.statement}.` : "Original Problem is unavailable.",
    decision ? `Implemented Decision: ${decision.name}.` : "Implemented Decision is unavailable.",
    result?.expectedValue != null ? `Expected outcome: ${result.expectedValue}${result.unit ?? ""}.` : "Expected Scenario outcome is not recorded.",
    result?.actualValue != null ? `Actual outcome: ${result.actualValue}${result.unit ?? ""}.` : "Actual outcome is unavailable.",
    comparison?.explanation ?? "Outcome comparison is unavailable until a Result is recorded.",
    completedActions.length > 0 ? `Completed Actions: ${completedActions.join(", ")}.` : "No completed Action is recorded.",
    incompleteActions.length > 0 ? `Incomplete Actions: ${incompleteActions.join(", ")}.` : "No incomplete Action remains.",
    result?.evidenceRefs.length ? `Evidence: ${result.evidenceRefs.join(", ")}.` : "Supporting evidence is missing or not linked.",
    recommendations.length > 0 ? `Proposed follow-up: ${recommendations.map((entry) => entry.statement).join(" ")}` : "No follow-up recommendation is proposed.",
    "Recommendations remain proposals until the manager approves them. Observed facts are distinct from suggested lessons.",
  ].join(" ");
  return Object.freeze({
    goalName: goal?.name ?? null,
    problemTitle: problem ? (problem.title ?? problem.statement) : null,
    decisionTitle: decision?.name ?? null,
    expectedOutcome: result?.expectedValue != null ? `${result.expectedValue}${result.unit ?? ""}` : null,
    actualOutcome: result?.actualValue != null ? `${result.actualValue}${result.unit ?? ""}` : null,
    remainingGap: comparison?.remainingTargetGapPoints != null ? `${comparison.remainingTargetGapPoints} percentage points` : null,
    completedActions: Object.freeze(completedActions),
    incompleteActions: Object.freeze(incompleteActions),
    evidenceNote: result?.evidenceRefs.length ? result.evidenceRefs.join(", ") : "Supporting evidence is missing or not linked.",
    recommendations: Object.freeze(recommendations),
    explanation,
  });
}

export function listFollowUpItems(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly today?: string;
}): Readonly<{
  dueToday: readonly string[];
  upcoming: readonly string[];
  overdue: readonly string[];
  blocked: readonly string[];
  plansRequiringReview: readonly string[];
}> {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const actions = listManagementActions(input.workspaceId, input.deckId);
  const dueToday: string[] = [];
  const upcoming: string[] = [];
  const overdue: string[] = [];
  const blocked: string[] = [];
  for (const action of actions) {
    const schedule = evaluateActionSchedule(action, today);
    if (schedule === "DUE") dueToday.push(action.title);
    if (schedule === "UPCOMING") upcoming.push(action.title);
    if (schedule === "OVERDUE") overdue.push(action.title);
    if (schedule === "BLOCKED") blocked.push(action.title);
  }
  const plansRequiringReview = listExecutionPlans(input.workspaceId, input.deckId)
    .filter((plan) => plan.targetCompletionDate != null && plan.lifecycleStatus !== "COMPLETED" && plan.lifecycleStatus !== "CANCELLED" && plan.lifecycleStatus !== "ARCHIVED" && plan.lifecycleStatus !== "DELETED")
    .map((plan) => plan.name);
  return Object.freeze({
    dueToday: Object.freeze(dueToday),
    upcoming: Object.freeze(upcoming),
    overdue: Object.freeze(overdue),
    blocked: Object.freeze(blocked),
    plansRequiringReview: Object.freeze(plansRequiringReview),
  });
}
