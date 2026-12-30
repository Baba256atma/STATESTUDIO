/**
 * NEM-MGT-02 — canonical management entity references.
 * Uses existing store identities. Does not mint a second global id space.
 * Unsupported entities are unavailable. Name matching never resolves identity.
 */

import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import {
  getCausalInvestigation,
  listCausalHypotheses,
  listCausalInvestigations,
} from "./canonicalCausalInvestigationDomain.ts";
import {
  getDecisionScenario,
  getManagerDecision,
  listDecisionGoals,
  listExecutionPlans,
} from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { getCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { getCanonicalProblem } from "./problemManagement.ts";
import { getManagementAction } from "./canonicalManagementAction.ts";
import { getManagementResult } from "./canonicalManagementResult.ts";
import { getManagementAnalysis } from "./canonicalManagementAnalysis.ts";

export const MANAGEMENT_ENTITY_TYPES = Object.freeze([
  "WORKSPACE",
  "COMPANY",
  "DECK",
  "STRATEGY",
  "GOAL",
  "OBJECT",
  "INDICATOR_DEFINITION",
  "INDICATOR_ASSIGNMENT",
  "PROBLEM",
  "INVESTIGATION",
  "ANALYSIS",
  "SCENARIO",
  "DECISION",
  "EXECUTION_PLAN",
  "ACTION",
  "RESULT",
  "EVIDENCE",
  "DATA_SOURCE",
] as const);

export type ManagementEntityType = (typeof MANAGEMENT_ENTITY_TYPES)[number];

export const MANAGEMENT_AUTHORITY_DOMAINS = Object.freeze([
  "workspace-registry",
  "deck-registry",
  "canonical-object",
  "decision-goal",
  "kpi-catalog",
  "object-kpi-selection",
  "goal-kpi-relationship",
  "problem",
  "causal-investigation",
  "decision-scenario",
  "manager-decision",
  "execution-plan",
  "management-action",
  "management-result",
  "management-analysis",
  "unavailable",
] as const);

export type ManagementAuthorityDomain = (typeof MANAGEMENT_AUTHORITY_DOMAINS)[number];

export type ManagementEntityReference = Readonly<{
  entityType: ManagementEntityType;
  canonicalId: string;
  authorityDomain: ManagementAuthorityDomain;
  workspaceId: string;
  deckId: string | null;
}>;

export type ManagementEntityResolution =
  | Readonly<{
    status: "resolved";
    reference: ManagementEntityReference;
    label: string;
    lifecycleStatus: string | null;
    archived: boolean;
  }>
  | Readonly<{
    status: "unresolved" | "unavailable" | "ambiguous";
    reference: ManagementEntityReference;
    reason: string;
  }>;

export function managementEntityKey(reference: ManagementEntityReference): string {
  return `${reference.entityType}:${reference.canonicalId}`;
}

export function indicatorAssignmentId(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly goalId?: string | null;
  readonly relationshipId?: string | null;
}): string {
  if (input.relationshipId) return input.relationshipId;
  if (input.goalId) return `goal-assignment:${input.goalId}:${input.canonicalObjectId}:${input.kpiId}`;
  return `object-assignment:${input.workspaceId}:${input.canonicalObjectId}:${input.kpiId}`;
}

export function parseIndicatorAssignmentId(canonicalId: string): Readonly<{
  relationshipId: string | null;
  goalId: string | null;
  canonicalObjectId: string | null;
  kpiId: string | null;
  workspaceId: string | null;
}> | null {
  if (canonicalId.startsWith("dgkr:")) {
    return Object.freeze({ relationshipId: canonicalId, goalId: null, canonicalObjectId: null, kpiId: null, workspaceId: null });
  }
  if (canonicalId.startsWith("goal-assignment:")) {
    const [, goalId, canonicalObjectId, kpiId] = canonicalId.split(":");
    if (!goalId || !canonicalObjectId || !kpiId) return null;
    return Object.freeze({ relationshipId: null, goalId, canonicalObjectId, kpiId, workspaceId: null });
  }
  if (canonicalId.startsWith("object-assignment:")) {
    const parts = canonicalId.split(":");
    const workspaceId = parts[1] ?? null;
    const canonicalObjectId = parts.slice(2, -1).join(":") || null;
    const kpiId = parts.at(-1) ?? null;
    if (!workspaceId || !canonicalObjectId || !kpiId) return null;
    return Object.freeze({ relationshipId: null, goalId: null, canonicalObjectId, kpiId, workspaceId });
  }
  return null;
}

function reference(
  entityType: ManagementEntityType,
  canonicalId: string,
  authorityDomain: ManagementAuthorityDomain,
  workspaceId: string,
  deckId: string | null,
): ManagementEntityReference {
  return Object.freeze({ entityType, canonicalId, authorityDomain, workspaceId, deckId });
}

export function resolveManagementEntity(input: {
  readonly entityType: ManagementEntityType;
  readonly canonicalId: string;
  readonly workspaceId: string;
  readonly deckId?: string | null;
}): ManagementEntityResolution {
  const workspaceId = input.workspaceId.trim();
  const canonicalId = input.canonicalId.trim();
  const deckId = input.deckId?.trim() || null;
  const unresolved = (
    authorityDomain: ManagementAuthorityDomain,
    reason: string,
    status: "unresolved" | "unavailable" | "ambiguous" = "unresolved",
  ): ManagementEntityResolution => Object.freeze({
    status,
    reference: reference(input.entityType, canonicalId, authorityDomain, workspaceId, deckId),
    reason,
  });

  if (workspaceId.length === 0 || canonicalId.length === 0) {
    return unresolved("unavailable", "Workspace and canonical identity are required.");
  }

  if (input.entityType === "STRATEGY") {
    return unresolved("unavailable", "STRATEGY is not implemented as an authoritative Executive record.", "unavailable");
  }

  if (input.entityType === "WORKSPACE" || input.entityType === "COMPANY") {
    if (canonicalId !== workspaceId) return unresolved("workspace-registry", "Workspace identity does not match the requested scope.");
    return Object.freeze({
      status: "resolved",
      reference: reference(input.entityType, canonicalId, "workspace-registry", workspaceId, null),
      label: canonicalId,
      lifecycleStatus: "ACTIVE",
      archived: false,
    });
  }

  if (input.entityType === "DECK") {
    return Object.freeze({
      status: "resolved",
      reference: reference("DECK", canonicalId, "deck-registry", workspaceId, canonicalId),
      label: canonicalId,
      lifecycleStatus: "ACTIVE",
      archived: false,
    });
  }

  if (input.entityType === "OBJECT") {
    const object = getCanonicalObject(workspaceId, canonicalId);
    if (!object) return unresolved("canonical-object", "Canonical Object was not found in this Workspace.");
    if (object.workspaceId !== workspaceId) return unresolved("canonical-object", "Canonical Object belongs to another Workspace.");
    return Object.freeze({
      status: "resolved",
      reference: reference("OBJECT", object.canonicalObjectId, "canonical-object", workspaceId, deckId),
      label: object.displayName,
      lifecycleStatus: object.lifecycleStatus,
      archived: object.lifecycleStatus !== "ACTIVE",
    });
  }

  if (input.entityType === "GOAL") {
    if (!deckId) return unresolved("decision-goal", "Goal resolution requires Deck context.");
    const matches = listDecisionGoals(workspaceId, deckId).filter((goal) => goal.goalId === canonicalId);
    if (matches.length === 0) return unresolved("decision-goal", "Decision Goal was not found in this Deck.");
    if (matches.length > 1) return unresolved("decision-goal", "Goal identity is ambiguous.", "ambiguous");
    const goal = matches[0]!;
    return Object.freeze({
      status: "resolved",
      reference: reference("GOAL", goal.goalId, "decision-goal", workspaceId, goal.deckId),
      label: goal.name,
      lifecycleStatus: goal.lifecycleStatus,
      archived: goal.lifecycleStatus !== "ACTIVE",
    });
  }

  if (input.entityType === "INDICATOR_DEFINITION") {
    const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === canonicalId);
    if (!definition) return unresolved("kpi-catalog", "Indicator definition is not in the canonical catalog.");
    return Object.freeze({
      status: "resolved",
      reference: reference("INDICATOR_DEFINITION", definition.id, "kpi-catalog", workspaceId, deckId),
      label: definition.name,
      lifecycleStatus: "ACTIVE",
      archived: false,
    });
  }

  if (input.entityType === "INDICATOR_ASSIGNMENT") {
    if (!deckId) return unresolved("goal-kpi-relationship", "Indicator assignment resolution requires Deck context.");
    const goalLinks = listActiveDeckGoalKpiRelationships({ workspaceId, deckId });
    const byRelationship = goalLinks.find((entry) => entry.relationshipId === canonicalId);
    if (byRelationship) {
      return Object.freeze({
        status: "resolved",
        reference: reference("INDICATOR_ASSIGNMENT", byRelationship.relationshipId, "goal-kpi-relationship", workspaceId, deckId),
        label: `${getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === byRelationship.kpiId)?.name ?? byRelationship.kpiId} · ${byRelationship.assignment.classification ?? "Unclassified"}`,
        lifecycleStatus: "APPROVED",
        archived: false,
      });
    }
    const parsed = parseIndicatorAssignmentId(canonicalId);
    if (parsed?.goalId && parsed.canonicalObjectId && parsed.kpiId) {
      const link = goalLinks.find((entry) =>
        entry.goalId === parsed.goalId && entry.canonicalObjectId === parsed.canonicalObjectId && entry.kpiId === parsed.kpiId);
      if (!link) return unresolved("goal-kpi-relationship", "Goal indicator assignment was not found.");
      return Object.freeze({
        status: "resolved",
        reference: reference("INDICATOR_ASSIGNMENT", link.relationshipId, "goal-kpi-relationship", workspaceId, deckId),
        label: `${getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === link.kpiId)?.name ?? link.kpiId} · ${link.assignment.classification ?? "Unclassified"}`,
        lifecycleStatus: "APPROVED",
        archived: false,
      });
    }
    if (parsed?.canonicalObjectId && parsed.kpiId) {
      const selection = getCanonicalObjectKpiSelection(workspaceId, parsed.canonicalObjectId);
      if (!selection?.kpiIds.includes(parsed.kpiId)) return unresolved("object-kpi-selection", "Object indicator assignment was not found.");
      return Object.freeze({
        status: "resolved",
        reference: reference("INDICATOR_ASSIGNMENT", canonicalId, "object-kpi-selection", workspaceId, deckId),
        label: `${getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === parsed.kpiId)?.name ?? parsed.kpiId} · Unclassified`,
        lifecycleStatus: "APPROVED",
        archived: false,
      });
    }
    return unresolved("goal-kpi-relationship", "Indicator assignment identity could not be resolved.");
  }

  if (input.entityType === "PROBLEM") {
    if (!deckId) return unresolved("problem", "Problem resolution requires Deck context.");
    const problem = getCanonicalProblem(workspaceId, deckId, canonicalId);
    if (!problem.ok) return unresolved("problem", "Problem was not found in this Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("PROBLEM", problem.value.problemId, "problem", workspaceId, deckId),
      label: problem.value.title ?? problem.value.statement,
      lifecycleStatus: problem.value.status,
      archived: problem.value.status === "DISMISSED" || problem.value.status === "CLOSED",
    });
  }

  if (input.entityType === "INVESTIGATION") {
    const investigation = getCausalInvestigation(workspaceId, canonicalId);
    if (!investigation) return unresolved("causal-investigation", "Investigation was not found in this Workspace.");
    if (deckId && investigation.deckId !== deckId) return unresolved("causal-investigation", "Investigation belongs to another Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("INVESTIGATION", investigation.investigationId, "causal-investigation", workspaceId, investigation.deckId),
      label: investigation.title,
      lifecycleStatus: investigation.lifecycleStatus,
      archived: investigation.lifecycleStatus === "ARCHIVED" || investigation.lifecycleStatus === "DELETED",
    });
  }

  if (input.entityType === "ANALYSIS") {
    if (!deckId) return unresolved("causal-investigation", "Analysis resolution requires Deck context.");
    const saved = getManagementAnalysis(workspaceId, canonicalId);
    if (saved) {
      if (saved.deckId !== deckId) return unresolved("management-analysis", "Analysis belongs to another Deck.");
      return Object.freeze({
        status: "resolved",
        reference: reference("ANALYSIS", saved.analysisId, "management-analysis", workspaceId, saved.deckId),
        label: saved.title,
        lifecycleStatus: "SAVED",
        archived: false,
      });
    }
    const matches = listCausalInvestigations(workspaceId, deckId).flatMap((investigation) =>
      listCausalHypotheses(workspaceId, investigation.investigationId).filter((entry) => entry.hypothesisId === canonicalId));
    if (matches.length === 0) return unresolved("causal-investigation", "Analysis hypothesis was not found in this Deck.");
    if (matches.length > 1) return unresolved("causal-investigation", "Analysis identity is ambiguous.", "ambiguous");
    const analysis = matches[0]!;
    return Object.freeze({
      status: "resolved",
      reference: reference("ANALYSIS", analysis.hypothesisId, "causal-investigation", workspaceId, analysis.deckId),
      label: analysis.statement,
      lifecycleStatus: analysis.status,
      archived: analysis.status === "ARCHIVED" || analysis.status === "REJECTED",
    });
  }

  if (input.entityType === "SCENARIO") {
    const scenario = getDecisionScenario(workspaceId, canonicalId);
    if (!scenario) return unresolved("decision-scenario", "Scenario was not found in this Workspace.");
    if (deckId && scenario.deckId !== deckId) return unresolved("decision-scenario", "Scenario belongs to another Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("SCENARIO", scenario.scenarioId, "decision-scenario", workspaceId, scenario.deckId),
      label: scenario.name,
      lifecycleStatus: scenario.lifecycleStatus,
      archived: scenario.lifecycleStatus === "ARCHIVED" || scenario.lifecycleStatus === "DELETED",
    });
  }

  if (input.entityType === "DECISION") {
    const decision = getManagerDecision(workspaceId, canonicalId);
    if (!decision) return unresolved("manager-decision", "Manager Decision was not found in this Workspace.");
    if (deckId && decision.deckId !== deckId) return unresolved("manager-decision", "Decision belongs to another Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("DECISION", decision.decisionId, "manager-decision", workspaceId, decision.deckId),
      label: decision.name,
      lifecycleStatus: decision.lifecycleStatus,
      archived: decision.lifecycleStatus === "ARCHIVED" || decision.lifecycleStatus === "DELETED" || decision.lifecycleStatus === "REJECTED",
    });
  }

  if (input.entityType === "EXECUTION_PLAN") {
    if (!deckId) return unresolved("execution-plan", "Execution Plan resolution requires Deck context.");
    const plan = listExecutionPlans(workspaceId, deckId).find((entry) => entry.planId === canonicalId);
    if (!plan) return unresolved("execution-plan", "Execution Plan was not found in this Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("EXECUTION_PLAN", plan.planId, "execution-plan", workspaceId, plan.deckId),
      label: plan.name,
      lifecycleStatus: plan.lifecycleStatus,
      archived: plan.lifecycleStatus === "ARCHIVED" || plan.lifecycleStatus === "DELETED" || plan.lifecycleStatus === "CANCELLED",
    });
  }

  if (input.entityType === "ACTION") {
    if (!deckId) return unresolved("management-action", "Action resolution requires Deck context.");
    const action = getManagementAction(workspaceId, canonicalId);
    if (!action) return unresolved("management-action", "Action was not found in this Workspace.");
    if (action.deckId !== deckId) return unresolved("management-action", "Action belongs to another Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("ACTION", action.actionId, "management-action", workspaceId, action.deckId),
      label: action.title,
      lifecycleStatus: action.lifecycleStatus,
      archived: action.lifecycleStatus === "CANCELLED",
    });
  }

  if (input.entityType === "RESULT") {
    if (!deckId) return unresolved("management-result", "Result resolution requires Deck context.");
    const result = getManagementResult(workspaceId, canonicalId);
    if (!result) return unresolved("management-result", "Result was not found in this Workspace.");
    if (result.deckId !== deckId) return unresolved("management-result", "Result belongs to another Deck.");
    return Object.freeze({
      status: "resolved",
      reference: reference("RESULT", result.resultId, "management-result", workspaceId, result.deckId),
      label: result.actualValue == null ? "Result pending" : `Result ${result.actualValue}${result.unit ?? ""}`,
      lifecycleStatus: result.status,
      archived: false,
    });
  }

  if (input.entityType === "EVIDENCE" || input.entityType === "DATA_SOURCE") {
    return Object.freeze({
      status: "resolved",
      reference: reference(input.entityType, canonicalId, "unavailable", workspaceId, deckId),
      label: canonicalId,
      lifecycleStatus: null,
      archived: false,
    });
  }

  return unresolved("unavailable", "Entity type is not supported.", "unavailable");
}

export const MANAGEMENT_AUTHORITY_MATRIX = Object.freeze([
  Object.freeze({ entity: "Goal", authority: "DecisionGoal", identity: "goalId", alternative: "Workspace OKR / Key Result bridge", persistence: "nexora.decision-domain.v1; Hosted decision domain" }),
  Object.freeze({ entity: "Decision", authority: "ManagerDecision", identity: "decisionId", alternative: "CC:10 NexoraExecutiveDecision; Hosted hosted_decision", persistence: "nexora.decision-domain.v1; Hosted decision domain" }),
  Object.freeze({ entity: "Scenario", authority: "DecisionScenario", identity: "scenarioId", alternative: "CC:9 NexoraExecutiveScenario", persistence: "nexora.decision-domain.v1; Hosted decision domain" }),
  Object.freeze({ entity: "Execution Plan", authority: "ExecutionPlan", identity: "planId", alternative: "CC:11 NexoraCanonicalExecution", persistence: "nexora.decision-domain.v1; Hosted decision domain" }),
  Object.freeze({ entity: "Problem", authority: "CanonicalProblem", identity: "problemId", alternative: "none for Executive workflow", persistence: "nexora.problem.v1; Hosted hosted_problem" }),
  Object.freeze({ entity: "Investigation", authority: "CausalInvestigation", identity: "investigationId", alternative: "none", persistence: "nexora.causal-investigation.v1; Hosted business snapshot investigations" }),
  Object.freeze({ entity: "Indicator", authority: "KPI catalog + assignment stores", identity: "kpiId / relationshipId", alternative: "none", persistence: "selection and Goal-KPI keys; Hosted snapshot" }),
  Object.freeze({ entity: "Object", authority: "Canonical Object registry", identity: "canonicalObjectId", alternative: "none", persistence: "canonical object registry; Hosted objects" }),
  Object.freeze({ entity: "Action", authority: "ManagementAction", identity: "actionId", alternative: "none", persistence: "nexora.management-action.v1; Hosted business snapshot actions" }),
  Object.freeze({ entity: "Result", authority: "ManagementResult", identity: "resultId", alternative: "none", persistence: "nexora.management-result.v1; Hosted business snapshot results" }),
  Object.freeze({ entity: "Strategy", authority: "unavailable", identity: "none", alternative: "not implemented", persistence: "none" }),
]);
