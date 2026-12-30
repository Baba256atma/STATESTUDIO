/**
 * NEM-IND-01 — resolve the approved contextual assignment and performance status.
 * A Goal-specific assignment wins for that Goal. Object classification is never
 * copied onto a Goal. Values come from the existing KPI assessment.
 */

import { assessCanonicalObjectKpi, type ResponsibilityMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { getCanonicalObjectKpiSelection, getCanonicalObjectIndicatorAssignment } from "./canonicalObjectKpiSelection.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import {
  EMPTY_INDICATOR_ASSIGNMENT,
  classificationDisplay,
  type IndicatorClassificationDisplay,
  type IndicatorManagementAssignment,
} from "./indicatorAssignmentContract.ts";

export type IndicatorAssignmentScope = "GOAL" | "OBJECT" | "NONE";

export type ResolvedIndicatorAssignment = Readonly<{
  kpiId: string;
  canonicalObjectId: string;
  goalId: string | null;
  scope: IndicatorAssignmentScope;
  approved: boolean;
  assignment: IndicatorManagementAssignment;
  classificationDisplay: IndicatorClassificationDisplay;
}>;

export type IndicatorPerformanceStatus =
  | "ON_TARGET"
  | "OUTSIDE_TARGET"
  | "THRESHOLD_EXCEEDED"
  | "TARGET_NOT_CONFIGURED"
  | "UNKNOWN"
  | "INSUFFICIENT_EVIDENCE";

export type IndicatorPerformanceEvaluation = Readonly<{
  status: IndicatorPerformanceStatus;
  value: number | null;
  unit: string | null;
  reviewRecommended: boolean;
  explanation: string;
}>;

export function resolveIndicatorAssignment(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly deckId?: string | null;
  readonly goalId?: string | null;
}): ResolvedIndicatorAssignment {
  const selection = getCanonicalObjectKpiSelection(input.workspaceId, input.canonicalObjectId);
  const objectApproved = selection?.kpiIds.includes(input.kpiId) === true;
  const goalId = input.goalId?.trim() || null;
  const deckId = input.deckId?.trim() || null;
  if (goalId && deckId) {
    const link = listActiveDeckGoalKpiRelationships({
      workspaceId: input.workspaceId,
      deckId,
      canonicalObjectId: input.canonicalObjectId,
    }).find((entry) => entry.goalId === goalId && entry.kpiId === input.kpiId);
    if (link) {
      return Object.freeze({
        kpiId: input.kpiId,
        canonicalObjectId: input.canonicalObjectId,
        goalId,
        scope: "GOAL",
        approved: true,
        assignment: link.assignment,
        classificationDisplay: classificationDisplay(link.assignment.classification),
      });
    }
  }
  if (objectApproved) {
    const assignment = getCanonicalObjectIndicatorAssignment(input.workspaceId, input.canonicalObjectId, input.kpiId)
      ?? EMPTY_INDICATOR_ASSIGNMENT;
    return Object.freeze({
      kpiId: input.kpiId,
      canonicalObjectId: input.canonicalObjectId,
      goalId,
      scope: "OBJECT",
      approved: true,
      assignment,
      classificationDisplay: classificationDisplay(assignment.classification),
    });
  }
  return Object.freeze({
    kpiId: input.kpiId,
    canonicalObjectId: input.canonicalObjectId,
    goalId,
    scope: "NONE",
    approved: false,
    assignment: EMPTY_INDICATOR_ASSIGNMENT,
    classificationDisplay: "UNCLASSIFIED",
  });
}

function configuredTarget(assignment: IndicatorManagementAssignment): boolean {
  if (assignment.desiredDirection === "RANGE") return assignment.rangeMin != null && assignment.rangeMax != null;
  return assignment.target != null;
}

function outsideTarget(value: number, assignment: IndicatorManagementAssignment): boolean {
  const direction = assignment.desiredDirection ?? (assignment.target != null ? "HIGHER" : null);
  if (direction === "RANGE") {
    return assignment.rangeMin != null && assignment.rangeMax != null
      && (value < assignment.rangeMin || value > assignment.rangeMax);
  }
  if (assignment.target == null || direction == null) return false;
  if (direction === "LOWER") return value > assignment.target;
  return value < assignment.target;
}

function thresholdExceeded(value: number, assignment: IndicatorManagementAssignment): boolean {
  if (assignment.threshold == null) return false;
  const direction = assignment.desiredDirection ?? "HIGHER";
  if (direction === "LOWER") return value > assignment.threshold;
  if (direction === "RANGE") {
    if (assignment.rangeMin != null && value < assignment.rangeMin) return value < assignment.threshold || value < assignment.rangeMin;
    if (assignment.rangeMax != null && value > assignment.rangeMax) return value > assignment.threshold || value > assignment.rangeMax;
    return false;
  }
  return value < assignment.threshold;
}

export function evaluateIndicatorPerformance(input: {
  readonly value: number | null;
  readonly unit: string | null;
  readonly readiness: string;
  readonly assignment: IndicatorManagementAssignment;
  readonly approved: boolean;
}): IndicatorPerformanceEvaluation {
  if (input.readiness !== "ready" || input.value == null || !Number.isFinite(input.value)) {
    return Object.freeze({
      status: input.readiness === "missing" || input.readiness === "awaiting-confirmation" ? "INSUFFICIENT_EVIDENCE" : "UNKNOWN",
      value: null,
      unit: input.unit,
      reviewRecommended: false,
      explanation: "Performance is unknown because supporting evidence is not available.",
    });
  }
  if (!configuredTarget(input.assignment) && input.assignment.threshold == null) {
    return Object.freeze({
      status: "TARGET_NOT_CONFIGURED",
      value: input.value,
      unit: input.unit,
      reviewRecommended: false,
      explanation: "A calculated value is available. No approved target or threshold is configured.",
    });
  }
  const exceeded = thresholdExceeded(input.value, input.assignment);
  const outside = outsideTarget(input.value, input.assignment);
  if (exceeded) {
    return Object.freeze({
      status: "THRESHOLD_EXCEEDED",
      value: input.value,
      unit: input.unit,
      reviewRecommended: input.approved,
      explanation: input.approved
        ? "The approved threshold is exceeded. Management review is recommended."
        : "The suggested threshold is exceeded. The assignment is not approved.",
    });
  }
  if (outside) {
    return Object.freeze({
      status: "OUTSIDE_TARGET",
      value: input.value,
      unit: input.unit,
      reviewRecommended: input.approved,
      explanation: input.approved
        ? "The calculated value is outside the approved target. Management review is recommended."
        : "The calculated value is outside the suggested target. The assignment is not approved.",
    });
  }
  return Object.freeze({
    status: "ON_TARGET",
    value: input.value,
    unit: input.unit,
    reviewRecommended: false,
    explanation: "The calculated value meets the configured target.",
  });
}

export function assessResolvedIndicatorPerformance(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly deckId?: string | null;
  readonly goalId?: string | null;
  readonly evidence?: readonly ResponsibilityMetricEvidence[];
}): Readonly<{
  resolved: ResolvedIndicatorAssignment;
  evaluation: IndicatorPerformanceEvaluation;
  readiness: string;
  name: string | null;
}> {
  const resolved = resolveIndicatorAssignment(input);
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: input.canonicalObjectId,
    kpiId: input.kpiId,
    evidence: input.evidence,
  });
  const evaluation = evaluateIndicatorPerformance({
    value: assessed?.value ?? null,
    unit: assessed?.unit ?? null,
    readiness: assessed?.readiness ?? "missing",
    assignment: resolved.assignment,
    approved: resolved.approved,
  });
  return Object.freeze({
    resolved,
    evaluation,
    readiness: assessed?.readiness ?? "missing",
    name: assessed?.name ?? null,
  });
}
