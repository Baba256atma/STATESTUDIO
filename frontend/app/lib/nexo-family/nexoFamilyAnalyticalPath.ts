/**
 * NEM-NF-01 — manager question to NexoFamily calculation.
 * Uses existing evidence readiness, KPI formulas, and NexoPareto.
 * Does not approve KPIs, invent missing values, or call an LLM.
 */

import { getCsvRealDataImport, listCsvRealDataImports } from "../data-reality/csvRealDataImportStore.ts";
import { listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { listActiveDeckGoalKpiRelationships } from "../scene-org/deckGoalKpiRelationship.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { getCanonicalObject } from "../scene-org/canonicalObjectRegistry.ts";
import { getProblemRelationships, listCanonicalProblems } from "../scene-org/problemManagement.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import {
  abcClassification,
  budgetVariance,
  capacityUtilization,
  defectRate,
  descriptiveSummary,
  formatManagerNumber,
  holdoutForecastError,
  interquartileOutliers,
  inventoryCoverage,
  lastKnown,
  onTimeDelivery,
  operatingCostPerUnit,
  parseAnalyticalNumber,
  pearsonCorrelation,
  productionAttainment,
  revenueGrowth,
  standardDeviation,
  trendForecast,
  type AnalyticalQuantity,
} from "./nexoFamilyCalculations.ts";
import { resolveNexoFamilyEvidence } from "./nexoFamilyEvidenceReadiness.ts";
import { calculateNexoPareto, formatAnalyticalPercent, type NexoParetoObservation, type NexoParetoResult } from "./nexoParetoEngine.ts";

export const NEXO_FAMILY_ANALYTICAL_PATH_IDENTITY = "NEM-NF-03/NexoFamilyAnalyticalPath" as const;

export type NexoFamilyAnalyticalStatus =
  | "SUCCESS"
  | "INSUFFICIENT_DATA"
  | "AMBIGUOUS_REQUEST"
  | "MISSING_MEANING"
  | "INCOMPATIBLE_UNITS"
  | "INVALID_DATA"
  | "STALE_EVIDENCE"
  | "UNAUTHORIZED"
  | "UNSUPPORTED_ANALYSIS"
  | "CALCULATION_ERROR";

export type NexoFamilyMethodId =
  | "descriptive"
  | "production-attainment"
  | "defect-pareto"
  | "late-delivery-pareto"
  | "cost-trend"
  | "revenue-growth"
  | "budget-variance"
  | "capacity-utilization"
  | "defect-rate"
  | "cost-per-unit"
  | "schedule-variance"
  | "on-time-delivery"
  | "inventory-performance"
  | "department-performance"
  | "department-cost"
  | "cost-by-date"
  | "product-shortfall"
  | "production-variance"
  | "production-trend"
  | "relationship"
  | "anomaly"
  | "forecast"
  | "prioritize"
  | "control-chart"
  | "object-analysis"
  | "problem-analysis"
  | "goal-analysis"
  | "kpi-trend"
  | "scenario";

export type NexoFamilyAnalyticalResultContract = Readonly<{
  analysisId: string;
  capabilityId: string;
  methodId: NexoFamilyMethodId;
  status: NexoFamilyAnalyticalStatus;
  workspaceId: string;
  deckId: string | null;
  objectId: string | null;
  datasetId: string | null;
  importId: string | null;
  method: string;
  formula: string | null;
  observationCount: number;
  result: AnalyticalQuantity | null;
  interpretation: string;
  nextInvestigation: string;
  visualization: "kpi-card" | "bar" | "line" | "pareto" | "scatter" | "table" | "none";
  limitations: readonly string[];
  calculatedAt: string;
  paretoResult: NexoParetoResult | null;
  businessQuestion: string;
  selectionReason: string;
  kpiIds: readonly string[];
  chart: NexoFamilyChartPayload | null;
}>;

export type NexoFamilyChartPayload = Readonly<{
  kind: "pareto" | "bar" | "grouped-bar" | "line" | "scatter" | "variance" | "control" | "forecast" | "summary";
  title: string;
  measureLabel: string;
  unit: string | null;
  period: string | null;
  points: readonly Readonly<{ label: string; value: number; secondary?: number; series?: "actual" | "planned" | "forecast" | "history" }>[];
  scatter: readonly Readonly<{ x: number; y: number; label: string }>[];
  limits: Readonly<{ center: number; upper: number; lower: number }> | null;
  summary: readonly Readonly<{ label: string; value: string }>[];
}>;

export type NexoFamilyAnalyticalCapability = Readonly<{
  capabilityId: string;
  nexoFamilyIdentity: string;
  managerName: string;
  supportedQuestions: readonly string[];
  domains: readonly string[];
  requiredSemanticFields: readonly string[];
  optionalSemanticFields: readonly string[];
  supportedDataTypes: readonly string[];
  requiredUnits: readonly string[];
  minimumEvidence: string;
  requiredTimeStructure: string;
  mathematicalMethod: string;
  validationRequirements: readonly string[];
  visualizations: readonly string[];
  limitations: readonly string[];
  implementationReference: string;
  testCoverage: readonly string[];
}>;

function prepared(utterance: string): string {
  return utterance.trim().toLowerCase().replace(/[.?!]+$/g, "").replace(/\s+/g, " ");
}

export function selectNexoFamilyAnalyticalMethod(utterance: string): NexoFamilyMethodId | "ambiguous" | null {
  const query = prepared(utterance);
  if (!query) return null;
  const hits: NexoFamilyMethodId[] = [];
  if (/\bpareto\b/.test(query) && /\bdefect/.test(query)) hits.push("defect-pareto");
  if (/\b(?:which|what) products?\b/.test(query) && /\bdefect/.test(query)) hits.push("defect-pareto");
  if (/\b(?:responsible for|largest contributors?|most)\b/.test(query) && /\bdefect/.test(query)) hits.push("defect-pareto");
  if (/\b(?:which|what) products?\b/.test(query) && /\b(?:shortfall|shortage)\b/.test(query)) hits.push("product-shortfall");
  if (/\b(?:which|what) (?:products?|operational categor(?:y|ies))\b/.test(query) && /\blate deliver/.test(query)) hits.push("late-delivery-pareto");
  if (/\bcontribut\w*(?:\s+most)?\b/.test(query) && /\blate deliver/.test(query)) hits.push("late-delivery-pareto");
  if (/\b(?:meeting|meet|attain|attainment|achiev)/.test(query) && /\b(?:production )?plan\b/.test(query)) hits.push("production-attainment");
  if (/\bproduction performance\b|\bhow (?:is|are) (?:we|production) (?:doing|performing)\b/.test(query)) hits.push("production-attainment");
  if (/\bcompare\b/.test(query) && /\bactual\b/.test(query) && /\bplanned\b/.test(query) && /\bproduction\b/.test(query)) hits.push("production-attainment");
  if (/\bvariance\b/.test(query) && /\bplanned\b/.test(query) && /\bactual\b/.test(query) && /\bproduction\b/.test(query)) hits.push("production-variance");
  if (/\bproduction trend\b|\bshow the production trend\b|\btrend (?:for|of) production\b/.test(query)) hits.push("production-trend");
  if (/\bsummarize\b|\bsummary of\b/.test(query) && /\b(?:production|data|cost|defect)/.test(query)) hits.push("descriptive");
  if (/\brevenue growth\b|\brevenue (?:increas|chang)/.test(query)) hits.push("revenue-growth");
  if (/\bbudget variance\b|\bover budget\b|\bunder budget\b/.test(query)) hits.push("budget-variance");
  if (/\bcapacity utilization\b/.test(query)) hits.push("capacity-utilization");
  if (/\bdefect rate\b/.test(query)) hits.push("defect-rate");
  if (/\bcost per unit\b|\boperating cost per\b/.test(query)) hits.push("cost-per-unit");
  if (/\boperating costs?\b/.test(query) && /\b(?:by date|over time|by day)\b/.test(query)) hits.push("cost-by-date");
  if (/\b(?:why|increasing|trend).*\boperating costs?\b|\boperating costs?\b.*\b(?:increas|trend|why)\b/.test(query)) hits.push("cost-trend");
  if (/\bschedule variance\b|\bplanned and actual progress\b|\bplanned versus actual progress\b/.test(query)) hits.push("schedule-variance");
  if (/\bon[- ]time delivery\b|\bdelivery performance\b/.test(query)) hits.push("on-time-delivery");
  if (/\binventory performance\b|\breorder\b/.test(query)) hits.push("inventory-performance");
  if (/\bwhich department\b/.test(query) && /\b(?:operating costs?|highest cost)\b/.test(query)) hits.push("department-cost");
  if (/\bwhich department\b/.test(query) && /\b(?:poor|perform)/.test(query)) hits.push("department-performance");
  if (/\brelationship between\b|\bcorrelat|\bfactors may be related\b|\brelated to production delays\b/.test(query)) hits.push("relationship");
  if (/\bunusual\b|\banomal|\boutlier|\bexception/.test(query)) hits.push("anomaly");
  if (/\bcontrol chart\b|\bprocess stability\b|\bin control\b|\bprocess stable\b|\bproduction process stable\b|\bis the production process stable\b/.test(query)) hits.push("control-chart");
  if (/\bwhat will happen next\b|\bforecast\b|\bpredict\b/.test(query)) hits.push("forecast");
  if (/\bscenario analysis\b|\brun a scenario\b/.test(query)) hits.push("scenario");
  if (/\bwhat should i investigate first\b|\binvestigate first\b/.test(query)) hits.push("prioritize");
  if (/\banalyze (?:this |the selected )?problem\b|\bwhich kpis are affected by this problem\b/.test(query)) hits.push("problem-analysis");
  if (/\banalyze (?:the selected |this )?object\b|\banalyze performance\b/.test(query)) hits.push("object-analysis");
  if (/\b(?:analyze|show).*(?:selected )?kpi\b|\bshow the trend for the selected kpi\b|\bcompare this month/.test(query)) hits.push("kpi-trend");
  if (/\bgoal analysis\b|\banalyze (?:this |the )?goal\b/.test(query)) hits.push("goal-analysis");
  if (/\b(?:average|median|total|sum|minimum|maximum)\b/.test(query) && /\b(?:production|revenue|cost|inventory|defect)/.test(query)) hits.push("descriptive");
  const unique = hits.filter((item, index) => hits.indexOf(item) === index);
  if (unique.length > 1) return "ambiguous";
  return unique[0] ?? null;
}

export function nexoFamilyMethodSelectionReason(methodId: NexoFamilyMethodId): string {
  if (methodId === "defect-pareto" || methodId === "late-delivery-pareto" || methodId === "product-shortfall" || methodId === "department-cost") {
    return "A contribution ranking is appropriate because the question asks where the largest share sits.";
  }
  if (methodId === "production-attainment" || methodId === "production-variance" || methodId === "schedule-variance" || methodId === "budget-variance") {
    return "A planned-versus-actual comparison is appropriate because the question asks about a gap.";
  }
  if (methodId === "cost-trend" || methodId === "production-trend" || methodId === "cost-by-date" || methodId === "kpi-trend" || methodId === "on-time-delivery") {
    return "A time or period comparison is appropriate because the question asks how performance is changing.";
  }
  if (methodId === "relationship") {
    return "Aligned relationship analysis is appropriate because the question asks whether two measures move together. This is not a cause.";
  }
  if (methodId === "forecast") {
    return "A labeled forecast is appropriate only when enough historical observations exist.";
  }
  if (methodId === "control-chart") {
    return "A simple stability check is appropriate because the question asks whether the process is varying unusually.";
  }
  if (methodId === "problem-analysis" || methodId === "object-analysis" || methodId === "goal-analysis") {
    return "The selected business context identifies the evidence to analyze. No relationship is approved by this analysis.";
  }
  if (methodId === "scenario") {
    return "Scenario analysis is deferred from this manager workflow. No what-if result is calculated.";
  }
  return "The question can be answered from confirmed measures on the authorized Dataset.";
}

export function recognizesNexoFamilyManagementQuestion(utterance: string): boolean {
  return selectNexoFamilyAnalyticalMethod(utterance) != null;
}

function quantityText(quantity: AnalyticalQuantity | null, suffix = ""): string {
  if (!quantity || quantity.status === "unknown") return "Unknown";
  if (quantity.status === "undefined") return quantity.reason === "zero-denominator" ? "Undefined because the denominator is zero" : "Undefined";
  if (quantity.status === "insufficient") return "Insufficient evidence";
  return `${formatManagerNumber(quantity.value)}${suffix}`;
}

function confirmedColumn(imported: NonNullable<ReturnType<typeof getCsvRealDataImport>>, targetId: string): number | null {
  const mapping = imported.prepared.mapping.mappings.find((entry) => entry.confirmed && !entry.ignored && entry.targetId === targetId);
  return mapping ? mapping.columnIndex : null;
}

function columnValues(imported: NonNullable<ReturnType<typeof getCsvRealDataImport>>, targetId: string): { values: number[]; missing: number; invalid: number } | null {
  const index = confirmedColumn(imported, targetId);
  if (index == null) return null;
  const values: number[] = [];
  let missing = 0;
  let invalid = 0;
  for (const record of imported.prepared.parse.records) {
    const parsed = parseAnalyticalNumber(record.values[index]);
    if (parsed.status === "unknown") {
      missing += 1;
      continue;
    }
    if (parsed.status !== "known") {
      invalid += 1;
      continue;
    }
    values.push(parsed.value);
  }
  return { values, missing, invalid };
}

function completeSum(series: { values: number[]; missing: number; invalid: number } | null): number | null | "missing" | "invalid" {
  if (!series) return null;
  if (series.invalid > 0) return "invalid";
  if (series.missing > 0) return "missing";
  if (series.values.length === 0) return "missing";
  return series.values.reduce((total, value) => total + value, 0);
}

function namedFileDataset(workspaceId: string, utterance: string): { datasetId: string | null; limitation: string | null } | null {
  const fileName = utterance.match(/([^\s\\/]+\.csv)/i)?.[1] ?? null;
  if (!fileName) return null;
  const matches = listCsvRealDataImports(workspaceId).filter((source) => source.prepared.fileName.toLowerCase() === fileName.toLowerCase());
  if (matches.length === 1) return { datasetId: matches[0]!.sourceContextId, limitation: null };
  if (matches.length === 0) return { datasetId: null, limitation: "missing-named-source" };
  return { datasetId: null, limitation: "ambiguous-named-source" };
}

function resolveDataset(input: Readonly<{
  workspaceId: string;
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  utterance: string;
}>): { datasetId: string | null; limitation: string | null } {
  const named = namedFileDataset(input.workspaceId, input.utterance);
  if (named) {
    if (!named.datasetId) return named;
    const authorized = input.deckId ? new Set(listManagerDeckDatasetIds(input.workspaceId, input.deckId)) : null;
    if (authorized && !authorized.has(named.datasetId)) return { datasetId: null, limitation: "unauthorized-dataset" };
    return named;
  }
  const object = input.canonicalObjectId ? getCanonicalObject(input.workspaceId, input.canonicalObjectId) : null;
  const linked = object?.lifecycleStatus === "ACTIVE"
    ? [...new Set([...(object.datasetIds ?? []), ...object.sourceLinks.map((link) => link.datasetId)])]
    : [];
  const selected = input.dataObjectId?.startsWith("csv:") ? input.dataObjectId : null;
  const authorized = input.deckId ? new Set(listManagerDeckDatasetIds(input.workspaceId, input.deckId)) : null;
  const candidates = selected ? [selected] : linked.length > 0 ? linked : authorized ? [...authorized] : [];
  if (candidates.length === 0) return { datasetId: null, limitation: "missing-dataset" };
  if (candidates.length > 1) return { datasetId: null, limitation: "ambiguous-dataset" };
  const datasetId = candidates[0]!;
  if (authorized && !authorized.has(datasetId)) return { datasetId: null, limitation: "unauthorized-dataset" };
  return { datasetId, limitation: null };
}

function finish(
  partial: Omit<NexoFamilyAnalyticalResultContract, "calculatedAt" | "paretoResult" | "businessQuestion" | "selectionReason" | "kpiIds" | "chart"> & {
    paretoResult?: NexoParetoResult | null;
    businessQuestion?: string;
    selectionReason?: string;
    kpiIds?: readonly string[];
    chart?: NexoFamilyChartPayload | null;
  },
): NexoFamilyAnalyticalResultContract {
  return Object.freeze({
    ...partial,
    paretoResult: partial.paretoResult ?? null,
    businessQuestion: partial.businessQuestion ?? "",
    selectionReason: partial.selectionReason ?? nexoFamilyMethodSelectionReason(partial.methodId),
    kpiIds: Object.freeze([...(partial.kpiIds ?? [])]),
    chart: partial.chart ?? null,
    calculatedAt: new Date().toISOString(),
  });
}

function chartPayload(
  kind: NexoFamilyChartPayload["kind"],
  title: string,
  measureLabel: string,
  extras: Partial<NexoFamilyChartPayload> = {},
): NexoFamilyChartPayload {
  return Object.freeze({
    kind,
    title,
    measureLabel,
    unit: extras.unit ?? null,
    period: extras.period ?? null,
    points: Object.freeze([...(extras.points ?? [])]),
    scatter: Object.freeze([...(extras.scatter ?? [])]),
    limits: extras.limits ?? null,
    summary: Object.freeze([...(extras.summary ?? [])]),
  });
}

function orderedSeries(
  imported: NonNullable<ReturnType<typeof getCsvRealDataImport>>,
  measureTargetId: string,
): { labels: string[]; values: number[]; missing: number; invalid: number; period: string | null } | null {
  const measureIndex = confirmedColumn(imported, measureTargetId);
  if (measureIndex == null) return null;
  const dateIndex = confirmedColumn(imported, "date");
  const rows = imported.prepared.parse.records.map((record, index) => {
    const parsed = parseAnalyticalNumber(record.values[measureIndex]);
    const date = dateIndex == null ? String(index + 1) : String(record.values[dateIndex] ?? "").trim();
    return { date, parsed, index };
  });
  const missing = rows.filter((row) => row.parsed.status === "unknown").length;
  const invalid = rows.filter((row) => row.parsed.status !== "known" && row.parsed.status !== "unknown").length;
  const usable = rows.filter((row) => row.parsed.status === "known" && row.date.length > 0);
  const ordered = dateIndex == null ? usable : [...usable].sort((left, right) => left.date.localeCompare(right.date) || left.index - right.index);
  const labels: string[] = [];
  const values: number[] = [];
  if (dateIndex == null) {
    for (const row of ordered) {
      labels.push(row.date);
      values.push(row.parsed.status === "known" ? row.parsed.value : 0);
    }
  } else {
    const totals = new Map<string, number>();
    for (const row of ordered) {
      totals.set(row.date, (totals.get(row.date) ?? 0) + (row.parsed.status === "known" ? row.parsed.value : 0));
    }
    for (const [date, total] of [...totals.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
      labels.push(date);
      values.push(total);
    }
  }
  const period = labels.length === 0 ? null : labels[0] === labels[labels.length - 1] ? labels[0]! : `${labels[0]} through ${labels[labels.length - 1]}`;
  return { labels, values, missing, invalid, period };
}

export function nexoFamilyAnalyticalResultIsCurrent(result: NexoFamilyAnalyticalResultContract): boolean {
  if (!result.datasetId || !result.importId) return result.status !== "SUCCESS";
  return getCsvRealDataImport(result.workspaceId, result.datasetId)?.importId === result.importId;
}

function groupedObservations(
  imported: NonNullable<ReturnType<typeof getCsvRealDataImport>>,
  dimensionTargetId: string,
  measureTargetId: string,
): NexoParetoObservation[] | null {
  const dimensionIndex = confirmedColumn(imported, dimensionTargetId);
  const measureIndex = confirmedColumn(imported, measureTargetId);
  if (dimensionIndex == null || measureIndex == null) return null;
  const totals = new Map<string, number>();
  for (const record of imported.prepared.parse.records) {
    const group = String(record.values[dimensionIndex] ?? "").trim();
    const parsed = parseAnalyticalNumber(record.values[measureIndex]);
    if (!group || parsed.status !== "known") continue;
    totals.set(group, (totals.get(group) ?? 0) + parsed.value);
  }
  return [...totals.entries()].map(([group, value], index) => ({ group, value, recordId: String(index + 1) }));
}

function inferMethodFromEvidence(imported: NonNullable<ReturnType<typeof getCsvRealDataImport>>): NexoFamilyMethodId | null {
  if (confirmedColumn(imported, "production.planned") != null && confirmedColumn(imported, "production.actual") != null) return "production-attainment";
  if (confirmedColumn(imported, "production.product") != null && confirmedColumn(imported, "production.defective") != null) return "defect-pareto";
  if (confirmedColumn(imported, "cost.operating") != null && confirmedColumn(imported, "date") != null) return "cost-by-date";
  if (confirmedColumn(imported, "revenue.current") != null && confirmedColumn(imported, "revenue.previous") != null) return "revenue-growth";
  if (confirmedColumn(imported, "project.planned-progress") != null && confirmedColumn(imported, "project.actual-progress") != null) return "schedule-variance";
  return confirmedColumn(imported, "production.actual") != null || confirmedColumn(imported, "cost.operating") != null ? "descriptive" : null;
}

function capabilityFor(methodId: NexoFamilyMethodId): string {
  if (methodId === "defect-pareto" || methodId === "late-delivery-pareto" || methodId === "product-shortfall" || methodId === "department-cost") return "NexoPareto";
  if (methodId === "cost-trend" || methodId === "production-trend" || methodId === "cost-by-date" || methodId === "forecast" || methodId === "anomaly" || methodId === "kpi-trend" || methodId === "control-chart") return "NexoTime";
  if (methodId === "relationship") return "NexoBubble";
  return "NexoBars";
}

export function executeNexoFamilyAnalyticalPath(input: Readonly<{
  workspaceId: string;
  utterance: string;
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  problemId?: string | null;
  goalId?: string | null;
}>): NexoFamilyAnalyticalResultContract | null {
  let methodId = selectNexoFamilyAnalyticalMethod(input.utterance);
  if (methodId == null) return null;
  if (isProtectedDemoWorkspaceId(input.workspaceId)) {
    return finish({
      analysisId: `nf02-${input.workspaceId}-demo`,
      capabilityId: "NexoBars",
      methodId: methodId === "ambiguous" ? "descriptive" : methodId,
      status: "UNAUTHORIZED",
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      objectId: input.canonicalObjectId,
      datasetId: null,
      importId: null,
      method: "none",
      formula: null,
      observationCount: 0,
      result: null,
      interpretation: "Demo evidence is not used for a real Workspace analysis.",
      nextInvestigation: "Open a manager Workspace with confirmed business evidence.",
      visualization: "none",
      limitations: Object.freeze(["demo-separation"]),
      businessQuestion: input.utterance,
    });
  }
  const analysisId = `nf02-${input.workspaceId}-${methodId}`;
  const base = {
    analysisId,
    capabilityId: capabilityFor(methodId === "ambiguous" ? "descriptive" : methodId),
    methodId: methodId === "ambiguous" ? "descriptive" as const : methodId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    objectId: input.canonicalObjectId,
    datasetId: null as string | null,
    importId: null as string | null,
    observationCount: 0,
    result: null as AnalyticalQuantity | null,
    businessQuestion: input.utterance,
  };
  if (methodId === "ambiguous") {
    return finish({
      ...base,
      status: "AMBIGUOUS_REQUEST",
      method: "none",
      formula: null,
      interpretation: "That question matches more than one analysis. Which result do you want first?",
      nextInvestigation: "Ask one of the matching questions separately.",
      visualization: "none",
      limitations: Object.freeze(["ambiguous-request"]),
    });
  }
  const resolved = resolveDataset(input);
  if (!resolved.datasetId) {
    return finish({
      ...base,
      status: resolved.limitation === "unauthorized-dataset" ? "UNAUTHORIZED" : resolved.limitation === "ambiguous-dataset" ? "AMBIGUOUS_REQUEST" : "INSUFFICIENT_DATA",
      method: methodId,
      formula: null,
      interpretation: resolved.limitation === "ambiguous-dataset" || resolved.limitation === "ambiguous-named-source"
        ? "More than one Dataset could apply. Select the Dataset you want to analyze."
        : resolved.limitation === "unauthorized-dataset"
          ? "That Dataset is not authorized for this Deck."
          : resolved.limitation === "missing-named-source"
            ? "That named Dataset is not in this Workspace. I did not use another file."
            : "I do not have an authorized Dataset for this question.",
      nextInvestigation: "Select the Dataset or Object that owns this question.",
      visualization: "none",
      limitations: Object.freeze([resolved.limitation ?? "missing-dataset"]),
    });
  }
  const imported = getCsvRealDataImport(input.workspaceId, resolved.datasetId);
  if (!imported) {
    return finish({
      ...base,
      datasetId: resolved.datasetId,
      status: "STALE_EVIDENCE",
      method: methodId,
      formula: null,
      interpretation: "The selected Dataset is no longer available.",
      nextInvestigation: "Reopen the current Dataset revision.",
      visualization: "none",
      limitations: Object.freeze(["stale-evidence"]),
    });
  }
  const withData = { ...base, datasetId: imported.sourceContextId, importId: imported.importId, observationCount: imported.prepared.parse.records.length };
  const approvedKpis = input.canonicalObjectId
    ? getCanonicalObjectKpiSelection(input.workspaceId, input.canonicalObjectId)?.kpiIds ?? []
    : [];
  if ((methodId === "kpi-trend" || methodId === "object-analysis") && approvedKpis.length > 1 && !/\bkpi\.[a-z0-9.-]+\b/i.test(input.utterance)) {
    return finish({
      ...withData,
      status: "AMBIGUOUS_REQUEST",
      method: "none",
      formula: null,
      interpretation: "More than one approved KPI applies. Which KPI should I analyze?",
      nextInvestigation: "Name the KPI to use.",
      visualization: "none",
      limitations: Object.freeze(["ambiguous-kpi"]),
      kpiIds: approvedKpis,
    });
  }
  if (methodId === "problem-analysis") {
    if (!input.deckId) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "problem-analysis",
        formula: null,
        interpretation: "A Deck is required before a Problem can be analyzed.",
        nextInvestigation: "Select the Deck that owns this Problem.",
        visualization: "none",
        limitations: Object.freeze(["deck-context-required"]),
      });
    }
    const listed = listCanonicalProblems(input.workspaceId, input.deckId);
    const problems = listed.ok ? listed.value.filter((problem) => problem.status === "CONFIRMED" || problem.status === "REOPENED") : [];
    const problemId = input.problemId ?? (problems.length === 1 ? problems[0]!.problemId : null);
    if (!problemId) {
      return finish({
        ...withData,
        status: problems.length > 1 ? "AMBIGUOUS_REQUEST" : "INSUFFICIENT_DATA",
        method: "problem-analysis",
        formula: null,
        interpretation: problems.length > 1
          ? "More than one confirmed Problem could apply. Which Problem should I analyze?"
          : "No confirmed Problem is available for analysis.",
        nextInvestigation: "Select the Problem to analyze.",
        visualization: "none",
        limitations: Object.freeze([problems.length > 1 ? "ambiguous-problem" : "missing-problem"]),
      });
    }
    const context = getProblemRelationships(input.workspaceId, input.deckId, problemId);
    const objectId = context.ok
      ? context.value.explicitObjects.find((entry) => entry.validity === "active")?.relationship.canonicalObjectId ?? input.canonicalObjectId
      : input.canonicalObjectId;
    const inferred = inferMethodFromEvidence(imported);
    if (!inferred) {
      return finish({
        ...withData,
        objectId,
        status: "MISSING_MEANING",
        method: "problem-analysis",
        formula: null,
        interpretation: "The Problem is identified, but the linked evidence does not yet have confirmed measures for analysis.",
        nextInvestigation: "Confirm the Dataset meanings related to this Problem.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    methodId = inferred;
  }
  if (methodId === "goal-analysis") {
    if (!input.deckId) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "goal-analysis",
        formula: null,
        interpretation: "A Deck is required before a Goal can be analyzed.",
        nextInvestigation: "Select the Deck that owns this Goal.",
        visualization: "none",
        limitations: Object.freeze(["deck-context-required"]),
      });
    }
    const relationships = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId });
    const kpiIds = [...new Set(relationships.map((entry) => entry.kpiId))];
    if (kpiIds.length > 1 && !/\bkpi\.[a-z0-9.-]+\b/i.test(input.utterance)) {
      return finish({
        ...withData,
        status: "AMBIGUOUS_REQUEST",
        method: "goal-analysis",
        formula: null,
        interpretation: "This Goal has more than one approved KPI. Which KPI should I analyze?",
        nextInvestigation: "Name the KPI to use.",
        visualization: "none",
        limitations: Object.freeze(["ambiguous-kpi"]),
        kpiIds,
      });
    }
    const inferred = inferMethodFromEvidence(imported);
    if (!inferred) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "goal-analysis",
        formula: null,
        interpretation: "The Goal is identified, but confirmed evidence is not yet available for its KPI.",
        nextInvestigation: "Confirm the Dataset meanings for the approved Goal KPI.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
        kpiIds,
      });
    }
    methodId = inferred;
  }
  if (methodId === "object-analysis" || methodId === "kpi-trend") {
    const inferred = methodId === "kpi-trend" && confirmedColumn(imported, "date") != null
      ? (confirmedColumn(imported, "cost.operating") != null ? "cost-by-date" : confirmedColumn(imported, "production.actual") != null ? "production-trend" : inferMethodFromEvidence(imported))
      : inferMethodFromEvidence(imported);
    if (!inferred) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: methodId,
        formula: null,
        interpretation: "The selected context does not yet have confirmed measures for analysis.",
        nextInvestigation: "Confirm the Dataset meanings for this Object or KPI.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
        kpiIds: approvedKpis,
      });
    }
    methodId = inferred;
  }
  if (methodId === "scenario") {
    return finish({
      ...withData,
      status: "UNSUPPORTED_ANALYSIS",
      method: "scenario",
      formula: null,
      interpretation: "Scenario analysis is deferred from this manager workflow. I did not invent a what-if result.",
      nextInvestigation: "Ask a supported comparison, ranking, or trend question. Scenario Studio remains a later Decision workflow.",
      visualization: "none",
      limitations: Object.freeze(["unsupported-scenario"]),
    });
  }

  if (methodId === "late-delivery-pareto") {
    const productIndex = confirmedColumn(imported, "production.product");
    const onTimeIndex = confirmedColumn(imported, "shipping.on-time");
    const totalIndex = confirmedColumn(imported, "shipping.total");
    if (productIndex == null || onTimeIndex == null || totalIndex == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "grouped-pareto",
        formula: "late deliveries = Total Deliveries − On-Time Deliveries",
        interpretation: "Late-delivery contribution needs confirmed Product, On-Time Deliveries, and Total Deliveries.",
        nextInvestigation: "Confirm those Dataset meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const totals = new Map<string, number>();
    for (const record of imported.prepared.parse.records) {
      const group = String(record.values[productIndex] ?? "").trim();
      const onTime = parseAnalyticalNumber(record.values[onTimeIndex]);
      const total = parseAnalyticalNumber(record.values[totalIndex]);
      if (!group || onTime.status !== "known" || total.status !== "known") continue;
      const late = total.value - onTime.value;
      if (late < 0) continue;
      totals.set(group, (totals.get(group) ?? 0) + late);
    }
    const observations = [...totals.entries()].map(([group, value], index) => ({ group, value, recordId: String(index + 1) }));
    const pareto = calculateNexoPareto({
      dimensionTargetId: "production.product",
      dimensionLabel: "Product",
      measureTargetId: "shipping.late",
      measureLabel: "Late Deliveries",
      unit: "deliveries",
      observations,
    });
    const top = pareto.groups[0];
    return finish({
      ...withData,
      status: pareto.status === "calculated" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "grouped-pareto",
      formula: "late deliveries by product / total late deliveries",
      observationCount: observations.length,
      result: top ? { status: "known", value: top.contributionPercent ?? 0 } : null,
      interpretation: top
        ? `${top.displayValue} contributes ${formatAnalyticalPercent(top.contributionPercent ?? 0)} of late deliveries (${top.contribution} of ${pareto.total ?? 0}). The ranking is descriptive contribution evidence, not a confirmed cause.`
        : "No late-delivery contribution was found.",
      nextInvestigation: top ? `Review ${top.displayValue} first.` : "Confirm the delivery evidence.",
      visualization: "pareto",
      limitations: pareto.limitations,
      paretoResult: pareto,
      chart: chartPayload("pareto", "Late delivery contribution", "Late Deliveries", {
        unit: "deliveries",
        points: pareto.groups.map((group) => ({ label: group.displayValue, value: group.contribution })),
      }),
    });
  }

  if (methodId === "defect-pareto") {
    const evidence = resolveNexoFamilyEvidence({
      capabilityId: "NexoPareto",
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      canonicalObjectId: input.canonicalObjectId,
      dataObjectId: resolved.datasetId,
      explicitDatasetIds: [resolved.datasetId],
      explicitKpiIds: [],
      utterance: input.utterance.includes("product") ? `${input.utterance} products defective units` : input.utterance,
    });
    if (evidence.evidenceStatus !== "sufficient" || !evidence.analyticalObservations || !evidence.analyticalDimension || !evidence.analyticalMeasure) {
      return finish({
        ...withData,
        status: evidence.limitations.includes("missing-confirmed-measure") || evidence.limitations.includes("missing-confirmed-dimension") ? "MISSING_MEANING" : "INSUFFICIENT_DATA",
        method: "grouped-pareto",
        formula: "contribution / total",
        interpretation: confirmedColumn(imported, "production.defective") != null
          ? "Defective Units is available, but a product category is required to identify the largest contributors."
          : confirmedColumn(imported, "production.product") != null
            ? "The selected dataset does not contain confirmed defective-unit evidence."
            : "Select a confirmed measure to identify the largest contributors.",
        nextInvestigation: "Confirm the Product and Defective Units meanings.",
        visualization: "none",
        limitations: evidence.limitations,
      });
    }
    const pareto = calculateNexoPareto({
      dimensionTargetId: evidence.analyticalDimension.targetId,
      dimensionLabel: evidence.analyticalDimension.label,
      measureTargetId: evidence.analyticalMeasure.targetId,
      measureLabel: evidence.analyticalMeasure.label,
      unit: evidence.analyticalMeasure.unit,
      observations: evidence.analyticalObservations,
    });
    const top = pareto.groups[0];
    const abc = abcClassification(pareto);
    return finish({
      ...withData,
      status: pareto.status === "calculated" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "grouped-pareto",
      formula: "group contribution / total contribution",
      observationCount: evidence.analyticalObservations.length,
      result: top ? { status: "known", value: top.contributionPercent ?? 0 } : null,
      interpretation: top
        ? `${top.displayValue} contributes ${formatAnalyticalPercent(top.contributionPercent ?? 0)} of ${pareto.measureLabel}. ${pareto.groups.map((group) => `${group.displayValue} ${formatAnalyticalPercent(group.cumulativePercent ?? 0)} cumulative`).join("; ")}. The ranking is descriptive contribution evidence, not a confirmed cause.${abc ? ` ABC classes: ${abc.map((entry) => `${entry.label} ${entry.classId}`).join(", ")}.` : ""}`
        : "No positive defect contribution was found.",
      nextInvestigation: top ? `Review ${top.displayValue} first.` : "Confirm the defect evidence.",
      visualization: "pareto",
      limitations: pareto.limitations,
      paretoResult: pareto,
      chart: chartPayload("pareto", "Defect contribution", pareto.measureLabel, {
        unit: pareto.unit,
        points: pareto.groups.map((group) => ({ label: group.displayValue, value: group.contribution })),
      }),
    });
  }

  if (methodId === "production-attainment") {
    if (confirmedColumn(imported, "production.planned") == null || confirmedColumn(imported, "production.actual") == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "production-attainment",
        formula: "(Actual Production / Planned Production) × 100",
        interpretation: "Planned Production and Actual Production meanings are not both confirmed.",
        nextInvestigation: "Confirm those two meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const planned = completeSum(columnValues(imported, "production.planned"));
    const actual = completeSum(columnValues(imported, "production.actual"));
    if (planned === "invalid" || actual === "invalid") {
      return finish({
        ...withData,
        status: "INVALID_DATA",
        method: "production-attainment",
        formula: "(Actual Production / Planned Production) × 100",
        interpretation: "At least one production value is not a valid number.",
        nextInvestigation: "Correct the invalid measurements.",
        visualization: "none",
        limitations: Object.freeze(["invalid-number"]),
      });
    }
    if (planned === "missing" || actual === "missing") {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "production-attainment",
        formula: "(Actual Production / Planned Production) × 100",
        interpretation: "Production plan attainment is Unknown because a required measurement is missing.",
        nextInvestigation: "Provide the missing Planned or Actual Production values.",
        visualization: "none",
        limitations: Object.freeze(["missing-measurement"]),
      });
    }
    const calculated = productionAttainment(typeof planned === "number" ? planned : null, typeof actual === "number" ? actual : null);
    const ok = calculated.attainment.status === "known";
    return finish({
      ...withData,
      status: ok ? "SUCCESS" : calculated.attainment.status === "undefined" ? "INSUFFICIENT_DATA" : "CALCULATION_ERROR",
      method: "production-attainment",
      formula: "(Actual Production / Planned Production) × 100",
      result: calculated.attainment,
      interpretation: ok
        ? `Production achieved ${formatManagerNumber(calculated.attainment.status === "known" ? calculated.attainment.value : 0)}% of its plan. The shortfall was ${quantityText(calculated.shortfall)} units.`
        : `Production plan attainment is ${quantityText(calculated.attainment)}.`,
      nextInvestigation: ok && calculated.attainment.status === "known" && calculated.attainment.value < 100
        ? "Ask which products contributed most to the shortfall."
        : "Review the confirmed production evidence.",
      visualization: "bar",
      limitations: Object.freeze(calculated.attainment.status === "undefined" ? ["zero-denominator"] : []),
      chart: ok && typeof planned === "number" && typeof actual === "number"
        ? chartPayload("grouped-bar", "Planned versus actual production", "Production", {
          unit: "units",
          points: [
            { label: "Planned", value: planned, series: "planned" },
            { label: "Actual", value: actual, series: "actual" },
          ],
          summary: [
            { label: "Attainment", value: `${formatManagerNumber(calculated.attainment.status === "known" ? calculated.attainment.value : 0)}%` },
            { label: "Shortfall", value: `${quantityText(calculated.shortfall)} units` },
          ],
        })
        : null,
    });
  }

  if (methodId === "production-variance") {
    if (confirmedColumn(imported, "production.planned") == null || confirmedColumn(imported, "production.actual") == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "production-variance",
        formula: "Actual Production − Planned Production",
        interpretation: "Planned Production and Actual Production meanings are not both confirmed.",
        nextInvestigation: "Confirm those two meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const planned = completeSum(columnValues(imported, "production.planned"));
    const actual = completeSum(columnValues(imported, "production.actual"));
    if (planned === "invalid" || actual === "invalid" || planned === "missing" || actual === "missing" || typeof planned !== "number" || typeof actual !== "number") {
      return finish({
        ...withData,
        status: planned === "invalid" || actual === "invalid" ? "INVALID_DATA" : "INSUFFICIENT_DATA",
        method: "production-variance",
        formula: "Actual Production − Planned Production",
        interpretation: "Production variance is Unknown because a required measurement is missing or invalid.",
        nextInvestigation: "Provide the missing Planned or Actual Production values.",
        visualization: "none",
        limitations: Object.freeze(["missing-measurement"]),
      });
    }
    const gap = actual - planned;
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "production-variance",
      formula: "Actual Production − Planned Production",
      result: { status: "known", value: gap },
      interpretation: `Actual production is ${formatManagerNumber(actual)} and planned production is ${formatManagerNumber(planned)}. The variance is ${formatManagerNumber(gap)} units.`,
      nextInvestigation: "Ask which products contributed most to the shortfall.",
      visualization: "bar",
      limitations: Object.freeze([]),
      chart: chartPayload("variance", "Production variance", "Variance", {
        unit: "units",
        points: [
          { label: "Planned", value: planned, series: "planned" },
          { label: "Actual", value: actual, series: "actual" },
          { label: "Variance", value: gap },
        ],
      }),
    });
  }

  if (methodId === "revenue-growth") {
    const previous = completeSum(columnValues(imported, "revenue.previous"));
    const current = completeSum(columnValues(imported, "revenue.current"));
    if (previous == null || current == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "revenue-growth",
        formula: "((Current Revenue − Previous Revenue) / Previous Revenue) × 100",
        interpretation: "Current Revenue and Previous Revenue meanings are not both confirmed.",
        nextInvestigation: "Confirm those two meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const growth = revenueGrowth(typeof previous === "number" ? previous : null, typeof current === "number" ? current : null);
    return finish({
      ...withData,
      status: growth.status === "known" ? "SUCCESS" : growth.status === "unknown" || previous === "missing" || current === "missing" ? "INSUFFICIENT_DATA" : "CALCULATION_ERROR",
      method: "revenue-growth",
      formula: "((Current Revenue − Previous Revenue) / Previous Revenue) × 100",
      result: growth.status === "known" ? growth : previous === "missing" || current === "missing" ? { status: "unknown" } : growth,
      interpretation: growth.status === "known"
        ? `Revenue growth is ${formatManagerNumber(growth.value)}%.`
        : `Revenue growth is ${quantityText(previous === "missing" || current === "missing" ? { status: "unknown" } : growth)}.`,
      nextInvestigation: "Compare the same period definition before acting on the change.",
      visualization: "kpi-card",
      limitations: Object.freeze([]),
    });
  }

  if (methodId === "budget-variance") {
    const budget = completeSum(columnValues(imported, "finance.budget")) ?? completeSum(columnValues(imported, "project.budget"));
    const actual = completeSum(columnValues(imported, "finance.actual-expenditure")) ?? completeSum(columnValues(imported, "project.actual-cost"));
    const variance = budgetVariance(typeof budget === "number" ? budget : null, typeof actual === "number" ? actual : null);
    return finish({
      ...withData,
      status: variance.absolute.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "budget-variance",
      formula: "Actual − Budget",
      result: variance.absolute,
      interpretation: variance.absolute.status === "known"
        ? `The result is ${formatManagerNumber(Math.abs(variance.absolute.value))} ${variance.direction === "over" ? "over" : variance.direction === "under" ? "under" : "on"} budget (${quantityText(variance.percent, "%")}).`
        : "Budget variance needs confirmed Budget and Actual Expenditure.",
      nextInvestigation: "Inspect the largest expenditure contributors.",
      visualization: "kpi-card",
      limitations: Object.freeze([]),
    });
  }

  if (methodId === "capacity-utilization") {
    const used = lastKnown(columnValues(imported, "production.used")?.values ?? null);
    const available = lastKnown(columnValues(imported, "production.total")?.values ?? null);
    const utilization = capacityUtilization(used, available);
    return finish({
      ...withData,
      status: utilization.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "capacity-utilization",
      formula: "(Used Capacity / Available Capacity) × 100",
      result: utilization,
      interpretation: `Capacity utilization is ${quantityText(utilization, "%")}. Planned Production is not treated as maximum capacity.`,
      nextInvestigation: "Confirm that Total Capacity is the authorized capacity measure.",
      visualization: "kpi-card",
      limitations: Object.freeze(["capacity-uses-last-confirmed-observation"]),
    });
  }

  if (methodId === "defect-rate") {
    const produced = completeSum(columnValues(imported, "production.actual"));
    const defective = completeSum(columnValues(imported, "production.defective"));
    const rate = defectRate(typeof produced === "number" ? produced : null, typeof defective === "number" ? defective : null);
    return finish({
      ...withData,
      status: rate.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "defect-rate",
      formula: "(Defective Units / Actual Production) × 100",
      result: rate,
      interpretation: `The defect rate is ${quantityText(rate, "%")}.`,
      nextInvestigation: "Ask which products contribute most defects.",
      visualization: "kpi-card",
      limitations: Object.freeze([]),
    });
  }

  if (methodId === "cost-per-unit") {
    const cost = completeSum(columnValues(imported, "cost.operating"));
    const produced = completeSum(columnValues(imported, "production.actual"));
    const unitCost = operatingCostPerUnit(typeof cost === "number" ? cost : null, typeof produced === "number" ? produced : null);
    return finish({
      ...withData,
      status: unitCost.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "operating-cost-per-unit",
      formula: "Operating Cost / Actual Production",
      result: unitCost,
      interpretation: `Operating cost per unit is ${quantityText(unitCost)}.`,
      nextInvestigation: "Compare this with the previous period if dated rows exist.",
      visualization: "kpi-card",
      limitations: Object.freeze([]),
    });
  }

  if (methodId === "schedule-variance") {
    const planned = columnValues(imported, "project.planned-progress")?.values ?? null;
    const actual = columnValues(imported, "project.actual-progress")?.values ?? null;
    const plannedLast = lastKnown(planned);
    const actualLast = lastKnown(actual);
    if (plannedLast == null || actualLast == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "schedule-variance",
        formula: "Actual Progress − Planned Progress",
        interpretation: "Planned Progress and Actual Progress are not both confirmed.",
        nextInvestigation: "Confirm those meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const gap = actualLast - plannedLast;
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "schedule-variance",
      formula: "Actual Progress − Planned Progress",
      result: { status: "known", value: gap },
      interpretation: `Actual progress is ${formatManagerNumber(actualLast)} and planned progress is ${formatManagerNumber(plannedLast)}. The gap is ${formatManagerNumber(gap)}.`,
      nextInvestigation: "Review the milestones that are behind plan.",
      visualization: "kpi-card",
      limitations: Object.freeze(["progress-values-are-not-summed"]),
    });
  }

  if (methodId === "on-time-delivery") {
    const onTime = completeSum(columnValues(imported, "shipping.on-time"));
    const total = completeSum(columnValues(imported, "shipping.total"));
    const rate = onTimeDelivery(typeof onTime === "number" ? onTime : null, typeof total === "number" ? total : null);
    return finish({
      ...withData,
      status: rate.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "on-time-delivery",
      formula: "(On-Time Deliveries / Total Deliveries) × 100",
      result: rate,
      interpretation: `On-time delivery is ${quantityText(rate, "%")}.`,
      nextInvestigation: "Review the late deliveries if the rate is below the service goal.",
      visualization: "kpi-card",
      limitations: Object.freeze([]),
    });
  }

  if (methodId === "inventory-performance") {
    const onHand = lastKnown(columnValues(imported, "inventory.on-hand")?.values ?? null);
    const requested = lastKnown(columnValues(imported, "operations.requested-quantity")?.values ?? null);
    const reorder = lastKnown(columnValues(imported, "inventory.reorder-threshold")?.values ?? null);
    const coverage = inventoryCoverage(onHand, requested);
    const below = onHand != null && reorder != null ? onHand < reorder : null;
    return finish({
      ...withData,
      status: onHand != null ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "inventory-performance",
      formula: "On Hand versus Requested Quantity and Reorder Threshold",
      result: coverage.status === "known" ? coverage : onHand != null ? { status: "known", value: onHand } : null,
      interpretation: onHand == null
        ? "Inventory performance needs confirmed Inventory On Hand."
        : `Inventory on hand is ${formatManagerNumber(onHand)}. Coverage of requested quantity is ${quantityText(coverage, "%")}. ${below == null ? "Reorder threshold is not confirmed." : below ? "On-hand inventory is below the reorder threshold." : "On-hand inventory is at or above the reorder threshold."}`,
      nextInvestigation: "Review products below the reorder threshold first.",
      visualization: "kpi-card",
      limitations: Object.freeze(["inventory-uses-last-confirmed-observation"]),
    });
  }

  if (methodId === "department-performance") {
    return finish({
      ...withData,
      status: confirmedColumn(imported, "organization.department") == null ? "MISSING_MEANING" : "UNSUPPORTED_ANALYSIS",
      method: "department-performance",
      formula: "comparable approved KPI by department",
      interpretation: confirmedColumn(imported, "organization.department") == null
        ? "Department meaning is not confirmed, so I will not compare departments."
        : "A comparable approved KPI across departments is required. I will not treat unrelated numeric columns as the same measurement.",
      nextInvestigation: "Approve one comparable KPI and confirm Department.",
      visualization: "none",
      limitations: Object.freeze(["comparable-kpi-required"]),
    });
  }

  if (methodId === "relationship") {
    const query = prepared(input.utterance);
    const wantsCost = /\bcost\b/.test(query);
    const wantsVolume = /\bproduction volume\b|\bactual production\b|\bproduction\b/.test(query);
    const leftTarget = wantsVolume && wantsCost ? "production.actual" : "production.overtime";
    const rightTarget = wantsVolume && wantsCost ? "cost.operating" : "production.defective";
    const left = columnValues(imported, leftTarget) ?? columnValues(imported, "production.used");
    const right = columnValues(imported, rightTarget);
    if (!left || !right || left.missing > 0 || right.missing > 0 || left.invalid > 0 || right.invalid > 0) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "pearson",
        formula: "Pearson correlation on aligned rows",
        interpretation: "Both measurements must be confirmed and aligned on the same rows.",
        nextInvestigation: "Confirm the two measures and keep them on one Dataset.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const n = Math.min(left.values.length, right.values.length);
    const correlation = pearsonCorrelation(left.values.slice(0, n), right.values.slice(0, n));
    return finish({
      ...withData,
      status: correlation.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: "pearson",
      formula: "Pearson correlation on aligned rows",
      observationCount: n,
      result: correlation,
      interpretation: correlation.status === "known"
        ? `The aligned relationship measure is ${formatManagerNumber(correlation.value, 3)}. This is not proof of causation.${n < 8 ? " The sample is small." : ""}`
        : `The relationship is ${quantityText(correlation)}.`,
      nextInvestigation: "Review the aligned observations before treating this as an explanation.",
      visualization: "scatter",
      limitations: Object.freeze(n < 8 ? ["small-sample", "not-causation"] : ["not-causation"]),
      chart: correlation.status === "known"
        ? chartPayload("scatter", "Aligned relationship", `${leftTarget} and ${rightTarget}`, {
          scatter: left.values.slice(0, n).map((value, index) => ({ x: value, y: right.values[index]!, label: String(index + 1) })),
          summary: [{ label: "Relationship measure", value: formatManagerNumber(correlation.value, 3) }],
        })
        : null,
    });
  }

  if (methodId === "anomaly") {
    const series = columnValues(imported, "production.defective") ?? columnValues(imported, "cost.operating") ?? columnValues(imported, "production.actual");
    if (!series || series.values.length === 0) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "iqr-outlier",
        formula: "IQR fences",
        interpretation: "I need a confirmed numeric measure before I can look for unusual values.",
        nextInvestigation: "Confirm the measure that matters for this question.",
        visualization: "none",
        limitations: Object.freeze(["missing-measure"]),
      });
    }
    const found = interquartileOutliers(series.values);
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "iqr-outlier",
      formula: "Q1 − 1.5×IQR and Q3 + 1.5×IQR",
      result: { status: "known", value: found.outliers.length },
      interpretation: found.outliers.length === 0
        ? "No unusual values were flagged by the interquartile check. This is not a confirmed business problem."
        : `${found.outliers.length} unusual value${found.outliers.length === 1 ? "" : "s"} were flagged for manager review. This is not a confirmed business problem.${found.limitations.includes("small-sample") ? " The sample is small." : ""}`,
      nextInvestigation: "Review the flagged observations before opening a Problem.",
      visualization: "table",
      limitations: found.limitations,
    });
  }

  if (methodId === "forecast" || methodId === "cost-trend" || methodId === "production-trend") {
    const measure = methodId === "cost-trend" ? "cost.operating" : "production.actual";
    const series = orderedSeries(imported, measure)
      ?? (methodId === "forecast" ? orderedSeries(imported, "revenue.current") : null);
    if (confirmedColumn(imported, "date") == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: methodId === "forecast" ? "trend-forecast" : "period-trend",
        formula: methodId === "forecast" ? "last value + slope × horizon" : "ordered period values",
        interpretation: "Production trend analysis requires a confirmed date column.",
        nextInvestigation: "Confirm the Date meaning.",
        visualization: "none",
        limitations: Object.freeze(["missing-date"]),
      });
    }
    if (!series || series.values.length < 3 || series.missing > 0 || series.invalid > 0) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: methodId === "forecast" ? "trend-forecast" : "period-trend",
        formula: methodId === "forecast" ? "last value + slope × horizon" : "ordered period values",
        interpretation: series?.missing
          ? "A required historical observation is missing, so I did not treat it as zero."
          : "There is not enough historical evidence for a trend or forecast.",
        nextInvestigation: "Provide a longer confirmed dated series.",
        visualization: "none",
        limitations: Object.freeze(["insufficient-history"]),
      });
    }
    if (methodId === "forecast") {
      const forecast = trendForecast(series.values, 1);
      const holdout = holdoutForecastError(series.values, 1);
      return finish({
        ...withData,
        status: forecast.status === "known" ? "SUCCESS" : "INSUFFICIENT_DATA",
        method: "trend-forecast",
        formula: "last value + slope × 1",
        observationCount: series.values.length,
        result: forecast,
        interpretation: forecast.status === "known"
          ? `A simple trend projection for the next period is ${formatManagerNumber(forecast.value)}. This is a labeled forecast, not a confirmed outcome. No confidence interval is claimed.${holdout.status === "known" ? ` Historical holdout absolute error is ${formatManagerNumber(holdout.value)}.` : ""}`
          : `A forecast is ${quantityText(forecast)}.`,
        nextInvestigation: "Compare the projection with the naive last-value baseline.",
        visualization: "line",
        limitations: Object.freeze(["forecast", "no-confidence-interval", "limited-projection"]),
        chart: forecast.status === "known"
          ? chartPayload("forecast", "Historical production and labeled projection", "Actual Production", {
            period: series.period,
            points: [
              ...series.labels.map((label, index) => ({ label, value: series.values[index]!, series: "history" as const })),
              { label: "Next", value: forecast.value, series: "forecast" as const },
            ],
          })
          : null,
      });
    }
    const summary = descriptiveSummary(series.values);
    const first = series.values[0]!;
    const last = series.values[series.values.length - 1]!;
    const label = methodId === "cost-trend" ? "Operating cost" : "Actual production";
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "period-trend",
      formula: "ordered period comparison",
      observationCount: series.values.length,
      result: { status: "known", value: last - first },
      interpretation: `${label} moved from ${formatManagerNumber(first)} to ${formatManagerNumber(last)}. The series average is ${summary ? formatManagerNumber(summary.average) : "Unknown"}.`,
      nextInvestigation: "Ask which periods or products contributed most to the change.",
      visualization: "line",
      limitations: Object.freeze([]),
      chart: chartPayload("line", `${label} trend`, label, {
        period: series.period,
        points: series.labels.map((pointLabel, index) => ({ label: pointLabel, value: series.values[index]!, series: "history" as const })),
      }),
    });
  }

  if (methodId === "prioritize" || methodId === "descriptive") {
    const measure = columnValues(imported, "production.defective")
      ?? columnValues(imported, "cost.operating")
      ?? columnValues(imported, "production.actual");
    const summary = measure ? descriptiveSummary(measure.values) : null;
    if (!summary) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "descriptive",
        formula: "count, sum, average, median",
        interpretation: "I need a confirmed numeric measure before I can summarize or prioritize.",
        nextInvestigation: "Confirm the measure that matters for this question.",
        visualization: "none",
        limitations: Object.freeze(["missing-measure"]),
      });
    }
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "descriptive",
      formula: "count, sum, average, median",
      result: { status: "known", value: summary.average },
      interpretation: methodId === "prioritize"
        ? `The largest observed value is ${formatManagerNumber(summary.maximum)}. Review that exception first. This is a prioritization of evidence, not a confirmed business problem.`
        : `Across ${summary.count} observations, the total is ${formatManagerNumber(summary.sum)}, the average is ${formatManagerNumber(summary.average)}, and the median is ${formatManagerNumber(summary.median)}.`,
      nextInvestigation: "Ask for a contribution ranking if you want the main groups.",
      visualization: "table",
      limitations: Object.freeze([]),
      chart: chartPayload("summary", "Production summary", "Confirmed measure", {
        points: [
          { label: "Minimum", value: summary.minimum },
          { label: "Median", value: summary.median },
          { label: "Average", value: summary.average },
          { label: "Maximum", value: summary.maximum },
        ],
        summary: [
          { label: "Count", value: String(summary.count) },
          { label: "Total", value: formatManagerNumber(summary.sum) },
          { label: "Average", value: formatManagerNumber(summary.average) },
          { label: "Median", value: formatManagerNumber(summary.median) },
        ],
      }),
    });
  }

  if (methodId === "product-shortfall" || methodId === "department-cost" || methodId === "cost-by-date") {
    const dimension = methodId === "department-cost" ? "organization.department" : methodId === "cost-by-date" ? "date" : "production.product";
    const measure = methodId === "product-shortfall" ? "production.actual" : methodId === "department-cost" || methodId === "cost-by-date" ? "cost.operating" : "production.defective";
    if (methodId === "cost-by-date" && confirmedColumn(imported, "date") == null) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: "cost-by-date",
        formula: "operating cost by confirmed date",
        interpretation: "Production trend analysis requires a confirmed date column.",
        nextInvestigation: "Confirm the Date meaning.",
        visualization: "none",
        limitations: Object.freeze(["missing-date"]),
      });
    }
    let observations = groupedObservations(imported, dimension, measure);
    if (methodId === "product-shortfall") {
      const productIndex = confirmedColumn(imported, "production.product");
      const plannedIndex = confirmedColumn(imported, "production.planned");
      const actualIndex = confirmedColumn(imported, "production.actual");
      if (productIndex == null || plannedIndex == null || actualIndex == null) observations = null;
      else {
        const totals = new Map<string, number>();
        for (const record of imported.prepared.parse.records) {
          const group = String(record.values[productIndex] ?? "").trim();
          const planned = parseAnalyticalNumber(record.values[plannedIndex]);
          const actual = parseAnalyticalNumber(record.values[actualIndex]);
          if (!group || planned.status !== "known" || actual.status !== "known") continue;
          totals.set(group, (totals.get(group) ?? 0) + (planned.value - actual.value));
        }
        observations = [...totals.entries()].map(([group, value], index) => ({ group, value, recordId: String(index + 1) }));
      }
    }
    if (!observations || observations.length === 0) {
      return finish({
        ...withData,
        status: "MISSING_MEANING",
        method: methodId,
        formula: "grouped contribution",
        interpretation: methodId === "cost-by-date"
          ? "Operating cost by date requires confirmed Date and Operating Cost meanings."
          : methodId === "department-cost"
            ? "Department operating cost requires confirmed Department and Operating Cost meanings."
            : "Product shortfall requires confirmed Product, Planned Production, and Actual Production meanings.",
        nextInvestigation: "Confirm the required meanings.",
        visualization: "none",
        limitations: Object.freeze(["missing-meaning"]),
      });
    }
    const pareto = calculateNexoPareto({
      dimensionTargetId: dimension,
      dimensionLabel: dimension,
      measureTargetId: measure,
      measureLabel: methodId === "product-shortfall" ? "Production Shortfall" : "Operating Cost",
      unit: null,
      observations,
    });
    const top = pareto.groups[0];
    return finish({
      ...withData,
      status: pareto.status === "calculated" ? "SUCCESS" : "INSUFFICIENT_DATA",
      method: methodId,
      formula: "group contribution / total contribution",
      observationCount: observations.length,
      result: top ? { status: "known", value: top.contributionPercent ?? 0 } : null,
      interpretation: top
        ? `${top.displayValue} accounts for ${formatAnalyticalPercent(top.contributionPercent ?? 0)} of the recorded ${methodId === "product-shortfall" ? "production shortfall" : "operating cost"}.`
        : "No positive contribution was found.",
      nextInvestigation: top ? `Review ${top.displayValue} first.` : "Confirm the grouped evidence.",
      visualization: methodId === "cost-by-date" ? "line" : "bar",
      limitations: pareto.limitations,
      paretoResult: methodId === "cost-by-date" ? null : pareto,
      chart: chartPayload(methodId === "cost-by-date" ? "line" : "bar", methodId === "product-shortfall" ? "Product shortfall" : methodId === "department-cost" ? "Department operating cost" : "Operating cost by date", methodId === "product-shortfall" ? "Production Shortfall" : "Operating Cost", {
        points: (methodId === "cost-by-date"
          ? [...pareto.groups].sort((left, right) => left.displayValue.localeCompare(right.displayValue))
          : pareto.groups
        ).map((group) => ({ label: group.displayValue, value: group.contribution })),
      }),
    });
  }

  if (methodId === "control-chart") {
    const series = orderedSeries(imported, "production.actual")
      ?? orderedSeries(imported, "production.defective")
      ?? orderedSeries(imported, "cost.operating");
    if (!series || series.missing > 0 || series.invalid > 0) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "control-chart",
        formula: "mean ± 3 sample standard deviations",
        interpretation: series?.missing
          ? "A stability check cannot treat a missing observation as zero."
          : "A stability check needs a confirmed numeric series.",
        nextInvestigation: "Provide a longer confirmed series.",
        visualization: "none",
        limitations: Object.freeze(["insufficient-statistical-evidence"]),
      });
    }
    if (series.values.length < 8) {
      return finish({
        ...withData,
        status: "INSUFFICIENT_DATA",
        method: "control-chart",
        formula: "mean ± 3 sample standard deviations",
        interpretation: "A stability check needs at least eight confirmed observations.",
        nextInvestigation: "Provide a longer confirmed series.",
        visualization: "none",
        limitations: Object.freeze(["insufficient-statistical-evidence"]),
      });
    }
    const summary = descriptiveSummary(series.values);
    const sigma = standardDeviation(series.values);
    if (!summary || sigma.status !== "known") {
      return finish({
        ...withData,
        status: "CALCULATION_ERROR",
        method: "control-chart",
        formula: "mean ± 3 sample standard deviations",
        interpretation: "The stability check could not be calculated from the confirmed series.",
        nextInvestigation: "Review the confirmed measurements.",
        visualization: "none",
        limitations: Object.freeze(["calculation-error"]),
      });
    }
    const upper = summary.average + 3 * sigma.value;
    const lower = summary.average - 3 * sigma.value;
    const outside = series.values.filter((value) => value > upper || value < lower).length;
    return finish({
      ...withData,
      status: "SUCCESS",
      method: "control-chart",
      formula: "mean ± 3 sample standard deviations",
      observationCount: series.values.length,
      result: { status: "known", value: outside },
      interpretation: outside === 0
        ? `All ${series.values.length} observations sit inside a simple three-sigma band around the average ${formatManagerNumber(summary.average)}. This is a preliminary review aid, not a confirmed process-capability result.`
        : `${outside} observation${outside === 1 ? "" : "s"} sit outside a simple three-sigma band. This is a preliminary review aid, not a confirmed business problem.`,
      nextInvestigation: "Review any flagged observations before opening a Problem.",
      visualization: "line",
      limitations: Object.freeze(["review-aid", "not-a-capability-study", "preliminary"]),
      chart: chartPayload("control", "Preliminary stability check", "Confirmed series", {
        period: series.period,
        points: series.labels.map((label, index) => ({ label, value: series.values[index]!, series: "history" as const })),
        limits: { center: summary.average, upper, lower },
      }),
    });
  }

  return finish({
    ...withData,
    status: "UNSUPPORTED_ANALYSIS",
    method: methodId,
    formula: null,
    interpretation: "That analysis is not supported by the current evidence.",
    nextInvestigation: "Ask a supported management question.",
    visualization: "none",
    limitations: Object.freeze(["unsupported"]),
  });
}

export function presentNexoFamilyAnalyticalResult(result: NexoFamilyAnalyticalResultContract): string {
  const current = nexoFamilyAnalyticalResultIsCurrent(result);
  return [
    result.status === "SUCCESS" ? `Finding: ${result.interpretation}` : result.interpretation,
    result.selectionReason,
    result.status === "SUCCESS" ? `Method: ${result.method}.` : "",
    result.datasetId ? `Evidence: authorized Dataset revision ${result.importId}.` : "",
    current ? "" : "This result is outdated because the Dataset revision changed.",
    result.nextInvestigation ? `Recommended next step: ${result.nextInvestigation}` : "",
    "This is a recommendation for review. It does not approve a KPI or a decision.",
  ].filter((line) => line.length > 0).join(" ");
}

export function listNexoFamilyAnalyticalCapabilities(): readonly NexoFamilyAnalyticalCapability[] {
  return Object.freeze([
    {
      capabilityId: "NexoPareto",
      nexoFamilyIdentity: "NexoPareto",
      managerName: "Contribution ranking",
      supportedQuestions: Object.freeze(["Which products cause most of our defects?"]),
      domains: Object.freeze(["manufacturing", "finance", "operations"]),
      requiredSemanticFields: Object.freeze(["production.product", "production.defective"]),
      optionalSemanticFields: Object.freeze(["date"]),
      supportedDataTypes: Object.freeze(["category", "number"]),
      requiredUnits: Object.freeze([]),
      minimumEvidence: "At least one confirmed additive measure and grouping dimension",
      requiredTimeStructure: "none",
      mathematicalMethod: "grouped contribution and cumulative percentage",
      validationRequirements: Object.freeze(["confirmed meanings", "authorized dataset", "non-negative additive measure"]),
      visualizations: Object.freeze(["pareto", "table"]),
      limitations: Object.freeze(["not a cause", "does not assume 80/20"]),
      implementationReference: "nexo-family/nexoParetoEngine",
      testCoverage: Object.freeze(["TEST 06", "TEST 15"]),
    },
    {
      capabilityId: "NexoBars",
      nexoFamilyIdentity: "NexoBars",
      managerName: "Performance comparison",
      supportedQuestions: Object.freeze(["Are we meeting our production plan?", "What is the defect rate?"]),
      domains: Object.freeze(["manufacturing", "finance", "inventory", "project", "service"]),
      requiredSemanticFields: Object.freeze(["production.planned", "production.actual"]),
      optionalSemanticFields: Object.freeze(["production.product", "date"]),
      supportedDataTypes: Object.freeze(["number"]),
      requiredUnits: Object.freeze([]),
      minimumEvidence: "Confirmed numerator and denominator",
      requiredTimeStructure: "optional period",
      mathematicalMethod: "weighted ratio of summed period facts",
      validationRequirements: Object.freeze(["zero denominator undefined", "missing is unknown"]),
      visualizations: Object.freeze(["kpi-card", "bar", "table"]),
      limitations: Object.freeze(["does not approve KPIs", "does not treat planned production as capacity"]),
      implementationReference: "nexo-family/nexoFamilyCalculations",
      testCoverage: Object.freeze(["TEST 01", "TEST 02", "TEST 07", "TEST 08", "TEST 09", "TEST 10"]),
    },
    {
      capabilityId: "NexoTime",
      nexoFamilyIdentity: "NexoTime",
      managerName: "Trend and forecast",
      supportedQuestions: Object.freeze(["Why are operating costs increasing?", "What will happen next month?"]),
      domains: Object.freeze(["manufacturing", "finance"]),
      requiredSemanticFields: Object.freeze(["cost.operating"]),
      optionalSemanticFields: Object.freeze(["date"]),
      supportedDataTypes: Object.freeze(["number", "date"]),
      requiredUnits: Object.freeze([]),
      minimumEvidence: "At least three ordered observations for a trend",
      requiredTimeStructure: "ordered periods",
      mathematicalMethod: "period comparison, slope, naive and moving-average baselines",
      validationRequirements: Object.freeze(["explicit horizon", "no fabricated confidence interval"]),
      visualizations: Object.freeze(["line"]),
      limitations: Object.freeze(["forecast is labeled", "insufficient history is refused"]),
      implementationReference: "nexo-family/nexoFamilyCalculations",
      testCoverage: Object.freeze(["trend", "forecast-readiness"]),
    },
    {
      capabilityId: "NexoBubble",
      nexoFamilyIdentity: "NexoBubble",
      managerName: "Relationship exploration",
      supportedQuestions: Object.freeze(["Is there a relationship between overtime and defects?"]),
      domains: Object.freeze(["manufacturing", "operations"]),
      requiredSemanticFields: Object.freeze(["production.overtime", "production.defective"]),
      optionalSemanticFields: Object.freeze(["date"]),
      supportedDataTypes: Object.freeze(["number"]),
      requiredUnits: Object.freeze([]),
      minimumEvidence: "Aligned observations on the same rows",
      requiredTimeStructure: "aligned rows",
      mathematicalMethod: "Pearson and Spearman correlation",
      validationRequirements: Object.freeze(["constant series undefined", "not causation"]),
      visualizations: Object.freeze(["scatter"]),
      limitations: Object.freeze(["small sample", "not causation"]),
      implementationReference: "nexo-family/nexoFamilyCalculations",
      testCoverage: Object.freeze(["TEST 11", "TEST 12"]),
    },
  ]);
}
