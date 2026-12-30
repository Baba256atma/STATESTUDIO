/**
 * NEM-IND-01 — contextual indicator assignment metadata.
 * Classification belongs to the management assignment, not the KPI definition.
 * This module validates values. It does not own selections or Goal links.
 */

export const INDICATOR_CLASSIFICATIONS = Object.freeze(["KRI", "RI", "PI", "KPI"] as const);
export type IndicatorClassification = (typeof INDICATOR_CLASSIFICATIONS)[number];
export type IndicatorClassificationDisplay = IndicatorClassification | "UNCLASSIFIED";

export const INDICATOR_CRITICALITIES = Object.freeze(["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const);
export type IndicatorCriticality = (typeof INDICATOR_CRITICALITIES)[number];

export const INDICATOR_DIRECTIONS = Object.freeze(["HIGHER", "LOWER", "RANGE"] as const);
export type IndicatorDesiredDirection = (typeof INDICATOR_DIRECTIONS)[number];

export const INDICATOR_FREQUENCIES = Object.freeze(["DAILY", "WEEKLY", "MONTHLY", "QUARTERLY", "CUSTOM"] as const);
export type IndicatorEvaluationFrequency = (typeof INDICATOR_FREQUENCIES)[number];

export const INDICATOR_CLASSIFICATION_LABELS: Readonly<Record<IndicatorClassificationDisplay, string>> = Object.freeze({
  KRI: "Key Result Indicator",
  RI: "Result Indicator",
  PI: "Performance Indicator",
  KPI: "Key Performance Indicator",
  UNCLASSIFIED: "Unclassified",
});

export type IndicatorManagementAssignment = Readonly<{
  classification: IndicatorClassification | null;
  criticality: IndicatorCriticality | null;
  ownerLabel: string | null;
  target: number | null;
  threshold: number | null;
  rangeMin: number | null;
  rangeMax: number | null;
  desiredDirection: IndicatorDesiredDirection | null;
  evaluationFrequency: IndicatorEvaluationFrequency | null;
  customFrequency: string | null;
  classificationRationale: string | null;
}>;

export const EMPTY_INDICATOR_ASSIGNMENT: IndicatorManagementAssignment = Object.freeze({
  classification: null,
  criticality: null,
  ownerLabel: null,
  target: null,
  threshold: null,
  rangeMin: null,
  rangeMax: null,
  desiredDirection: null,
  evaluationFrequency: null,
  customFrequency: null,
  classificationRationale: null,
});

const TEXT_LIMIT = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function finiteOrNull(value: unknown): number | null | undefined {
  if (value == null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return value;
}

function textOrNull(value: unknown): string | null | undefined {
  if (value == null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > TEXT_LIMIT) return undefined;
  return trimmed;
}

export function classificationDisplay(classification: IndicatorClassification | null | undefined): IndicatorClassificationDisplay {
  return classification ?? "UNCLASSIFIED";
}

export function classificationLabel(classification: IndicatorClassification | null | undefined): string {
  const display = classificationDisplay(classification);
  return display === "UNCLASSIFIED" ? "Unclassified" : display;
}

export function parseIndicatorClassification(value: unknown): IndicatorClassification | null | undefined {
  if (value == null || value === "" || value === "UNCLASSIFIED") return null;
  if (typeof value !== "string") return undefined;
  return (INDICATOR_CLASSIFICATIONS as readonly string[]).includes(value) ? value as IndicatorClassification : undefined;
}

export function parseIndicatorAssignment(value: unknown): IndicatorManagementAssignment | null {
  if (value == null) return EMPTY_INDICATOR_ASSIGNMENT;
  if (!isRecord(value)) return null;
  const classification = parseIndicatorClassification(value.classification);
  if (classification === undefined) return null;
  const criticality = value.criticality == null || value.criticality === ""
    ? null
    : (INDICATOR_CRITICALITIES as readonly string[]).includes(String(value.criticality))
      ? value.criticality as IndicatorCriticality
      : undefined;
  if (criticality === undefined) return null;
  const desiredDirection = value.desiredDirection == null || value.desiredDirection === ""
    ? null
    : (INDICATOR_DIRECTIONS as readonly string[]).includes(String(value.desiredDirection))
      ? value.desiredDirection as IndicatorDesiredDirection
      : undefined;
  if (desiredDirection === undefined) return null;
  const evaluationFrequency = value.evaluationFrequency == null || value.evaluationFrequency === ""
    ? null
    : (INDICATOR_FREQUENCIES as readonly string[]).includes(String(value.evaluationFrequency))
      ? value.evaluationFrequency as IndicatorEvaluationFrequency
      : undefined;
  if (evaluationFrequency === undefined) return null;
  const ownerLabel = textOrNull(value.ownerLabel);
  const classificationRationale = textOrNull(value.classificationRationale);
  const customFrequency = textOrNull(value.customFrequency);
  const target = finiteOrNull(value.target);
  const threshold = finiteOrNull(value.threshold);
  const rangeMin = finiteOrNull(value.rangeMin);
  const rangeMax = finiteOrNull(value.rangeMax);
  if (
    ownerLabel === undefined || classificationRationale === undefined || customFrequency === undefined
    || target === undefined || threshold === undefined || rangeMin === undefined || rangeMax === undefined
  ) {
    return null;
  }
  if (evaluationFrequency === "CUSTOM" && customFrequency == null) return null;
  if (desiredDirection === "RANGE") {
    if (rangeMin == null || rangeMax == null || rangeMin > rangeMax) return null;
  }
  return Object.freeze({
    classification,
    criticality,
    ownerLabel,
    target,
    threshold,
    rangeMin,
    rangeMax,
    desiredDirection,
    evaluationFrequency,
    customFrequency: evaluationFrequency === "CUSTOM" ? customFrequency : null,
    classificationRationale,
  });
}

export function parseIndicatorAssignmentMap(
  value: unknown,
  allowedKpiIds: ReadonlySet<string>,
): Readonly<Record<string, IndicatorManagementAssignment>> | null {
  if (value == null) return Object.freeze({});
  if (!isRecord(value)) return null;
  const assignments: Record<string, IndicatorManagementAssignment> = {};
  for (const [kpiId, entry] of Object.entries(value)) {
    if (!allowedKpiIds.has(kpiId)) return null;
    const parsed = parseIndicatorAssignment(entry);
    if (!parsed) return null;
    assignments[kpiId] = parsed;
  }
  return Object.freeze(assignments);
}

export function assignmentIsConfigured(assignment: IndicatorManagementAssignment | null | undefined): boolean {
  if (!assignment) return false;
  return assignment.classification != null
    || assignment.criticality != null
    || assignment.ownerLabel != null
    || assignment.target != null
    || assignment.threshold != null
    || assignment.desiredDirection != null
    || assignment.evaluationFrequency != null
    || assignment.classificationRationale != null;
}
