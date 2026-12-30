/**
 * NEM-MGT-02 — Management Traceability.
 * Returns available rationale and evidence. Missing information stays missing.
 */

import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { getCanonicalObject } from "./canonicalObjectRegistry.ts";
import { getCausalInvestigation, listCausalHypotheses } from "./canonicalCausalInvestigationDomain.ts";
import {
  getDecisionScenario,
  getManagerDecision,
  listDecisionRelationships,
  listDecisionScenarios,
  listExecutionPlans,
} from "./canonicalDecisionDomain.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { resolveIndicatorAssignment } from "./indicatorAssignmentResolution.ts";
import { queryManagementPath } from "./managementPathQuery.ts";
import type { ManagementEntityReference } from "./managementEntityReference.ts";
import { getCanonicalProblem } from "./problemManagement.ts";

export type ManagementTraceFact = Readonly<{
  kind: "VERIFIED" | "MANAGER_APPROVED" | "SUGGESTED" | "HYPOTHESIS" | "MISSING";
  statement: string;
  source: string;
}>;

export type ManagementTraceabilityResult = Readonly<{
  subject: ManagementEntityReference;
  facts: readonly ManagementTraceFact[];
  missing: readonly string[];
  establishesCausation: false;
}>;

function fact(kind: ManagementTraceFact["kind"], statement: string, source: string): ManagementTraceFact {
  return Object.freeze({ kind, statement, source });
}

export function traceManagementRecord(input: {
  readonly subject: ManagementEntityReference;
  readonly workspaceId: string;
  readonly deckId: string;
}): ManagementTraceabilityResult {
  const facts: ManagementTraceFact[] = [];
  const missing: string[] = [];
  const path = queryManagementPath({
    subject: input.subject,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    direction: "REVERSE",
    maxDepth: 6,
  });

  if (input.subject.entityType === "INDICATOR_ASSIGNMENT" || input.subject.entityType === "INDICATOR_DEFINITION") {
    const evidence = readWorkspaceProductionMetricEvidence(input.workspaceId);
    const links = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId });
    const link = links.find((entry) => entry.relationshipId === input.subject.canonicalId);
    if (link) {
      const resolved = resolveIndicatorAssignment({
        workspaceId: input.workspaceId,
        canonicalObjectId: link.canonicalObjectId,
        kpiId: link.kpiId,
        deckId: input.deckId,
        goalId: link.goalId,
      });
      facts.push(fact("MANAGER_APPROVED", `Goal assignment classification is ${resolved.assignment.classification ?? "Unclassified"}.`, "goal-kpi-relationship"));
      const assessed = assessCanonicalObjectKpi({ canonicalObjectId: link.canonicalObjectId, kpiId: link.kpiId, evidence });
      if (assessed?.value == null) missing.push("Indicator value is unknown because supporting evidence is not available.");
      else facts.push(fact("VERIFIED", `Calculated value is ${assessed.value}${assessed.unit ?? ""}.`, "computeNexoraKPI"));
      const object = getCanonicalObject(input.workspaceId, link.canonicalObjectId);
      if (object?.responsibility) facts.push(fact("MANAGER_APPROVED", `Object responsibility: ${object.responsibility}`, "canonical-object"));
    } else {
      missing.push("Contextual indicator assignment was not found for this identity.");
    }
  }

  if (input.subject.entityType === "PROBLEM") {
    const problem = getCanonicalProblem(input.workspaceId, input.deckId, input.subject.canonicalId);
    if (!problem.ok) missing.push("Problem record is unavailable.");
    else {
      facts.push(fact("MANAGER_APPROVED", `Problem status is ${problem.value.status}.`, "problem"));
      if (problem.value.links.evidence.length === 0) missing.push("Problem has no linked evidence.");
      if (problem.value.links.investigations.length === 0) missing.push("Problem has no linked Investigation.");
    }
  }

  if (input.subject.entityType === "INVESTIGATION") {
    const investigation = getCausalInvestigation(input.workspaceId, input.subject.canonicalId);
    if (!investigation) missing.push("Investigation record is unavailable.");
    else if (investigation.problemId == null) missing.push("Investigation is unlinked. No Problem identity is stored.");
    else facts.push(fact("MANAGER_APPROVED", `Investigation is linked to Problem ${investigation.problemId}.`, "causal-investigation"));
    const hypotheses = investigation ? listCausalHypotheses(input.workspaceId, investigation.investigationId) : [];
    for (const hypothesis of hypotheses) {
      facts.push(fact("HYPOTHESIS", hypothesis.statement, "causal-investigation"));
    }
  }

  if (input.subject.entityType === "SCENARIO") {
    const scenario = getDecisionScenario(input.workspaceId, input.subject.canonicalId);
    if (!scenario) missing.push("Scenario record is unavailable.");
    else {
      facts.push(fact("MANAGER_APPROVED", `Scenario status is ${scenario.lifecycleStatus}.`, "decision-scenario"));
      if (scenario.description) facts.push(fact("MANAGER_APPROVED", scenario.description, "decision-scenario"));
      else missing.push("Scenario rationale is not stored.");
      if (!scenario.causalOrigin) missing.push("Scenario has no Investigation origin.");
    }
  }

  if (input.subject.entityType === "DECISION") {
    const decision = getManagerDecision(input.workspaceId, input.subject.canonicalId);
    if (!decision) missing.push("Decision record is unavailable.");
    else {
      facts.push(fact(
        decision.lifecycleStatus === "APPROVED" ? "MANAGER_APPROVED" : "VERIFIED",
        `Decision status is ${decision.lifecycleStatus}.`,
        "manager-decision",
      ));
      if (decision.description) facts.push(fact("MANAGER_APPROVED", decision.description, "manager-decision"));
      else missing.push("Decision rationale is not stored.");
      if (decision.approvedAt == null) missing.push("Decision approval time is unavailable.");
      else facts.push(fact("MANAGER_APPROVED", `Decision approved at ${decision.approvedAt}.`, "manager-decision"));
      if (decision.approvedBy) facts.push(fact("MANAGER_APPROVED", `Decision approved by ${decision.approvedBy}.`, "manager-decision"));
      else {
        facts.push(fact("MISSING", "Approver not recorded.", "manager-decision"));
        missing.push("Approver not recorded.");
      }
      if (decision.approvalEvidence) {
        facts.push(fact("MANAGER_APPROVED", `Decision-time Indicator value: ${decision.approvalEvidence.indicatorValue ?? "unavailable"}${decision.approvalEvidence.indicatorUnit ?? ""}.`, "manager-decision"));
        if (decision.approvalEvidence.approvedTarget != null) {
          facts.push(fact("MANAGER_APPROVED", `Approved target at Decision time: ${decision.approvalEvidence.approvedTarget}${decision.approvalEvidence.indicatorUnit ?? ""}.`, "manager-decision"));
        }
        if (decision.approvalEvidence.expectedOutcome) {
          facts.push(fact("MANAGER_APPROVED", `Expected Scenario outcome: ${decision.approvalEvidence.expectedOutcome}.`, "manager-decision"));
        }
        if (decision.approvalEvidence.analysisId) {
          facts.push(fact("VERIFIED", `Saved Analysis ${decision.approvalEvidence.analysisId} was available at Decision time.`, "management-analysis"));
        }
      } else if (decision.lifecycleStatus === "APPROVED") {
        facts.push(fact("MISSING", "Decision-time evidence not retained.", "manager-decision"));
        missing.push("Decision-time evidence not retained.");
      }
      const support = listDecisionRelationships(input.workspaceId).find((entry) =>
        entry.relationshipType === "SUPPORTS" && entry.targetId === decision.decisionId && entry.status === "ACTIVE");
      if (!support) missing.push("Selected Scenario relationship is unavailable.");
      else {
        const scenario = getDecisionScenario(input.workspaceId, support.sourceId);
        if (scenario) facts.push(fact("MANAGER_APPROVED", `Selected Scenario is ${scenario.name}.`, "decision-scenario"));
        const alternatives = listDecisionScenarios(input.workspaceId, input.deckId)
          .filter((entry) => entry.scenarioId !== support.sourceId);
        if (alternatives.length === 0) missing.push("No alternative Scenarios are stored.");
        for (const alternative of alternatives) {
          facts.push(fact("VERIFIED", `Alternative Scenario ${alternative.name} is ${alternative.lifecycleStatus}.`, "decision-scenario"));
        }
      }
      const plan = listExecutionPlans(input.workspaceId, input.deckId).find((entry) =>
        listDecisionRelationships(input.workspaceId).some((rel) =>
          rel.relationshipType === "AUTHORIZES" && rel.sourceId === decision.decisionId && rel.targetId === entry.planId));
      if (!plan) missing.push("No Execution Plan is linked to this Decision.");
      else facts.push(fact("MANAGER_APPROVED", `Execution Plan ${plan.name} is ${plan.lifecycleStatus}.`, "execution-plan"));
    }
  }

  for (const node of path.nodes) {
    if (node.resolution.status !== "resolved") {
      missing.push(`${node.reference.entityType} ${node.reference.canonicalId} is ${node.resolution.status}.`);
    }
  }
  if (path.unresolved.length > 0) missing.push("One or more reverse relationships are unresolved.");

  return Object.freeze({
    subject: input.subject,
    facts: Object.freeze(facts),
    missing: Object.freeze([...new Set(missing)]),
    establishesCausation: false,
  });
}
