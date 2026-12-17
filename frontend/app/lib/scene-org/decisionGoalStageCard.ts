/**
 * Read-only Stage summary for one Deck's selected Decision Goal.
 * Active relationships come from listActiveDeckGoalKpiRelationships.
 * KPI values come only from assessCanonicalObjectKpi.
 */
import type { ResponsibilityKpiSuggestion } from "../data-reality/canonicalObjectKpiGuidance.ts";

export type DecisionGoalStageCardGoal = Readonly<{
  goalId: string;
  name: string;
}>;

export type DecisionGoalStageCardRelationship = Readonly<{
  goalId: string;
  kpiId: string;
  canonicalObjectId: string;
  reason: string;
}>;

export type DecisionGoalStageCardObject = Readonly<{
  canonicalObjectId: string;
  displayName: string;
  sourceLinks: readonly Readonly<{ datasetId: string }>[];
}>;

export type DecisionGoalStageCardAssessment = Readonly<{
  kpiId: string;
  canonicalObjectId: string;
  name: string;
  readiness: ResponsibilityKpiSuggestion["readiness"];
  missing: readonly string[];
  gaps: readonly string[];
  value: number | null;
  unit: string | null;
  reportingMonth: string | null;
  contributingDatasetId?: string | null;
}>;

/** `identified` is the only state with a dataset the calculation named. A linked dataset is not that source. */
export type DecisionGoalStageEvidenceSource = "identified" | "linked" | "many" | "none";

export type DecisionGoalStageCardRow = Readonly<{
  kpiId: string;
  kpiName: string;
  canonicalObjectId: string;
  objectName: string;
  reason: string;
  evidenceStatus: string;
  missingInputs: readonly string[];
  value: number | null;
  unit: string | null;
  reportingMonth: string | null;
  evidenceSource: DecisionGoalStageEvidenceSource;
  evidenceSourceId: string | null;
}>;

export type DecisionGoalStageCardModel = Readonly<{
  goalId: string;
  goalName: string;
  rows: readonly DecisionGoalStageCardRow[];
}>;

export function decisionGoalEvidenceStatus(readiness: ResponsibilityKpiSuggestion["readiness"]): string {
  if (readiness === "ready") return "Ready to calculate";
  if (readiness === "missing") return "Evidence missing";
  if (readiness === "awaiting-confirmation") return "Awaiting confirmation";
  if (readiness === "broader-scope") return "Evidence is broader than this Object";
  return "Inputs linked, not calculated";
}

function linkedDatasetIds(object: DecisionGoalStageCardObject): readonly string[] {
  return [...new Set(object.sourceLinks.map((link) => link.datasetId).filter((id) => id.length > 0))];
}

function evidenceSource(
  object: DecisionGoalStageCardObject,
  contributingDatasetId: string | null | undefined,
): Readonly<{ source: DecisionGoalStageEvidenceSource; datasetId: string | null }> {
  const identified = contributingDatasetId?.trim() ?? "";
  if (identified.length > 0) return { source: "identified", datasetId: identified };
  const ids = linkedDatasetIds(object);
  if (ids.length === 1) return { source: "linked", datasetId: null };
  if (ids.length === 0) return { source: "none", datasetId: null };
  return { source: "many", datasetId: null };
}

/** Rows belong only to the supplied goal. A goal with no active link has an empty row list. */
export function projectDecisionGoalStageCard(input: {
  readonly goal: DecisionGoalStageCardGoal | null;
  readonly relationships: readonly DecisionGoalStageCardRelationship[];
  readonly objects: readonly DecisionGoalStageCardObject[];
  readonly assessments: readonly DecisionGoalStageCardAssessment[];
}): DecisionGoalStageCardModel | null {
  if (!input.goal) return null;
  const rows: DecisionGoalStageCardRow[] = [];
  for (const relationship of input.relationships) {
    if (relationship.goalId !== input.goal.goalId) continue;
    const object = input.objects.find((entry) => entry.canonicalObjectId === relationship.canonicalObjectId);
    const assessment = input.assessments.find((entry) =>
      entry.kpiId === relationship.kpiId && entry.canonicalObjectId === relationship.canonicalObjectId);
    if (!object || !assessment) continue;
    const source = evidenceSource(object, assessment.contributingDatasetId);
    const missingInputs = assessment.readiness === "missing" || assessment.readiness === "not-calculated"
      ? [...assessment.missing, ...assessment.gaps]
      : [];
    rows.push(Object.freeze({
      kpiId: relationship.kpiId,
      kpiName: assessment.name,
      canonicalObjectId: object.canonicalObjectId,
      objectName: object.displayName,
      reason: relationship.reason,
      evidenceStatus: decisionGoalEvidenceStatus(assessment.readiness),
      missingInputs: Object.freeze(missingInputs),
      value: assessment.value,
      unit: assessment.unit,
      reportingMonth: assessment.reportingMonth,
      evidenceSource: source.source,
      evidenceSourceId: source.datasetId,
    }));
  }
  return Object.freeze({
    goalId: input.goal.goalId,
    goalName: input.goal.name,
    rows: Object.freeze(rows),
  });
}
