/**
 * NEM-IND-01 — deterministic classification suggestions.
 * Suggestions are never saved here. Insufficient context stays unclassified.
 */

import {
  INDICATOR_CLASSIFICATION_LABELS,
  type IndicatorClassification,
  type IndicatorCriticality,
} from "../scene-org/indicatorAssignmentContract.ts";

export type IndicatorClassificationSuggestion = Readonly<{
  kpiId: string;
  suggestedClassification: IndicatorClassification | null;
  suggestedCriticality: IndicatorCriticality | null;
  rationale: string;
  reviewRequired: boolean;
}>;

const REPORTING = /\b(report|reporting|routine|monthly results|weekly results)\b/i;
const STRATEGIC = /\b(strategic|organization|organisational|organizational|company[- ]wide|executive outcome)\b/i;
const OPERATIONAL = /\b(activity|activities|process|operational|capacity|utilization|utilisation|throughput)\b/i;

export function suggestIndicatorClassification(input: {
  readonly kpiId: string;
  readonly kpiName: string;
  readonly objectResponsibility?: string | null;
  readonly objectDescription?: string | null;
  readonly goalName?: string | null;
  readonly goalRelated?: boolean;
}): IndicatorClassificationSuggestion {
  const responsibility = input.objectResponsibility?.trim() ?? "";
  const description = input.objectDescription?.trim() ?? "";
  const goalName = input.goalName?.trim() ?? "";
  const context = `${responsibility} ${description} ${goalName}`.trim();
  if (context.length === 0) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: null,
      suggestedCriticality: null,
      rationale: "Classification needs Object responsibility or Goal context before a suggestion can be made.",
      reviewRequired: true,
    });
  }
  if (goalName && REPORTING.test(goalName) && !/\b(improve|critical|commitment)\b/i.test(goalName)) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: "RI",
      suggestedCriticality: "MEDIUM",
      rationale: `${input.kpiName} can report the result of completed activity for “${goalName}”. This suggestion is not approved.`,
      reviewRequired: false,
    });
  }
  if (input.goalRelated && goalName) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: "KPI",
      suggestedCriticality: "HIGH",
      rationale: `${input.kpiName} directly measures “${goalName}” and may require management attention when the Goal is not achieved. This suggestion is not approved.`,
      reviewRequired: false,
    });
  }
  if (STRATEGIC.test(context) && !goalName) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: "KRI",
      suggestedCriticality: "HIGH",
      rationale: `${input.kpiName} is being considered for a significant organizational outcome. This suggestion is not approved.`,
      reviewRequired: false,
    });
  }
  if (OPERATIONAL.test(context) && !input.goalRelated) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: "PI",
      suggestedCriticality: "MEDIUM",
      rationale: `${input.kpiName} monitors an operational activity for this Object. This suggestion is not approved.`,
      reviewRequired: false,
    });
  }
  if (responsibility && !goalName) {
    return Object.freeze({
      kpiId: input.kpiId,
      suggestedClassification: "PI",
      suggestedCriticality: "MEDIUM",
      rationale: `${input.kpiName} is relevant to the Object responsibility. Classification still requires manager review.`,
      reviewRequired: true,
    });
  }
  return Object.freeze({
    kpiId: input.kpiId,
    suggestedClassification: null,
    suggestedCriticality: null,
    rationale: `There is not enough management context to classify ${input.kpiName}. Review is required.`,
    reviewRequired: true,
  });
}

export function classificationExplanation(classification: IndicatorClassification | null): string {
  if (classification == null) return INDICATOR_CLASSIFICATION_LABELS.UNCLASSIFIED;
  return `${classification}: ${INDICATOR_CLASSIFICATION_LABELS[classification]}`;
}

export function optionalDistributionGuidance(counts: {
  readonly kri: number;
  readonly ri: number;
  readonly pi: number;
  readonly kpi: number;
}): string {
  const total = counts.kri + counts.ri + counts.pi + counts.kpi;
  if (total === 0) return "No classified indicators are approved yet. The 10/80/10 guideline is optional.";
  return `Approved classified indicators: ${counts.kri} KRI, ${counts.ri + counts.pi} RI/PI, ${counts.kpi} KPI. The 10/80/10 guideline is optional and does not restrict assignments.`;
}
