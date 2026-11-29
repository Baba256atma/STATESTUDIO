/**
 * Read-only guidance from a canonical object's responsibility to the
 * executive production KPI catalog. This module does not write KPI links.
 */
import { CSV_MAPPING_TARGETS, productionQuantityAggregate } from "./csvRealDataVerticalSlice.ts";
import { listCsvRealDataImports } from "./csvRealDataImportStore.ts";
import { accountsPayableMetricEvidence } from "./accountsPayableKpiFormula.ts";
import { getExecutiveOperationsKpiDefinitions } from "./demo/executiveOperationsKPIDefinitions.ts";
import type { NexoraKPIDefinition } from "./dataRealityContracts.ts";
import { getExecutiveOperationsResolvedObjectBindings } from "./demo/executiveOperationsObjectBindings.ts";
import { computeNexoraKPI } from "./kpiComputation.ts";
import type { NexoraBoundBusinessFact } from "./dataRealityContracts.ts";
import { listCanonicalObjects } from "../scene-org/canonicalObjectRegistry.ts";

export type ResponsibilityMetricEvidence = Readonly<{
  metricKey: string;
  confirmation: "confirmed" | "awaiting-confirmation";
  scopeId: string;
  value: number | null;
  inputGap?: "ambiguous" | "incomplete" | null;
}>;

export type ResponsibilityKpiSuggestion = Readonly<{
  kpiId: string;
  name: string;
  /** Why the responsibility matches this KPI. This does not say whether evidence is ready. */
  reason: string;
  explanation: string;
  readiness: "ready" | "missing" | "awaiting-confirmation" | "broader-scope" | "not-calculated";
}>;

export type ResponsibilityGuidance = Readonly<{
  question: string | null;
  suggestions: readonly ResponsibilityKpiSuggestion[];
  uncovered: readonly Readonly<{ label: string; explanation: string }>[];
}>;

type OutcomeRule = Readonly<{
  kpiId: string;
  fitLead: string;
  patterns: readonly RegExp[];
}>;

const OUTCOME_RULES: readonly OutcomeRule[] = Object.freeze([
  Object.freeze({
    kpiId: "kpi.production.plan-attainment",
    fitLead: "Plan attainment",
    patterns: Object.freeze([
      /\b(meet|meets|meeting|hit|hits|achieve|achieves|attain|attained)\b[^.]*\bplan\b/i,
      /\b(daily|packaging|production|scheduled)\b[^.]*\bplan\b/i,
      /\b(scheduled|planned)\s+output\b/i,
      /\bplanned production\b/i,
      /\boutput target\b/i,
      /\bplan attainment\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.production.variance",
    fitLead: "Production variance",
    patterns: Object.freeze([
      /\bproduction variance\b/i,
      /\bvariance from (the )?plan\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.production.capacity-utilization",
    fitLead: "Capacity utilization",
    patterns: Object.freeze([
      /\bproduction capacity utilization\b/i,
      /\bcapacity utilization\b/i,
      /\bused capacity\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.warehouse.capacity-utilization",
    fitLead: "Warehouse capacity utilization",
    patterns: Object.freeze([
      /\bwarehouse capacity\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.shipping.on-time-rate",
    fitLead: "On-time delivery",
    patterns: Object.freeze([
      /\bon-time delivery\b/i,
      /\bdelivery rate\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.customer.satisfaction-index",
    fitLead: "Customer satisfaction",
    patterns: Object.freeze([
      /\bcustomer satisfaction\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.revenue.growth",
    fitLead: "Revenue growth",
    patterns: Object.freeze([
      /\brevenue growth\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.cost.monthly-operating-cost",
    fitLead: "Monthly operating cost",
    patterns: Object.freeze([
      /\bmonthly operating cost\b/i,
      /\boperating cost\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.finance.on-time-invoice-payment-rate",
    fitLead: "On-time invoice payment",
    patterns: Object.freeze([
      /\bon-time invoice payment\b/i,
      /\binvoice payment rate\b/i,
      /\bpay(?:s|ing)? invoices on time\b/i,
      /\binvoices on time\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.finance.outstanding-payables",
    fitLead: "Outstanding payables",
    patterns: Object.freeze([
      /\boutstanding payables\b/i,
      /\boutstanding balances\b/i,
      /\bunpaid (?:balances|invoices)\b/i,
    ]),
  }),
  Object.freeze({
    kpiId: "kpi.finance.overdue-payables",
    fitLead: "Overdue payables",
    patterns: Object.freeze([
      /\boverdue payables\b/i,
      /\boverdue invoices\b/i,
    ]),
  }),
]);

function clauses(responsibility: string): string[] {
  return responsibility
    .split(/\s*(?:,|;|\.|\band\b)\s*/i)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function accountable(displayName: string, objectType: string): string {
  if (/\bline\b/i.test(displayName)) return "this line";
  if (objectType === "MACHINE") return "this machine";
  return displayName;
}

function metricLabel(definition: NexoraKPIDefinition, metricKey: string): string {
  const target = CSV_MAPPING_TARGETS.find((entry) => entry.metricKey === metricKey && entry.objectKey === definition.objectKey);
  return (target?.label ?? metricKey).toLowerCase();
}

function joinLabels(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? "";
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

function uncoveredLabel(clause: string): string | null {
  if (/\bmaterial waste\b|\bwaste\b|\bmaterial loss\b/i.test(clause)) return "material-waste";
  if (/\bscrap\b/i.test(clause)) return "scrap";
  return null;
}

const OBJECT_QUANTITY_TARGETS = new Set(["production.planned", "production.actual", "production.defective"]);

function linkedObjectMetricEvidence(workspaceId: string): readonly ResponsibilityMetricEvidence[] {
  const objects = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE");
  const evidence: ResponsibilityMetricEvidence[] = [];
  for (const imported of listCsvRealDataImports(workspaceId)) {
    if (!imported.prepared.ready) continue;
    const datasetIds = new Set([imported.sourceContextId, imported.prepared.handoff?.dataset.id].filter((id): id is string => Boolean(id)));
    const productColumn = imported.prepared.parse.columns.find((column) => column.normalizedName === "product") ?? null;
    for (const object of objects) {
      const keys = new Set(object.sourceLinks.filter((link) => datasetIds.has(link.datasetId)).map((link) => link.sourceKey));
      if (keys.size === 0 || !productColumn) continue;
      const records = imported.prepared.parse.records.filter((record) => {
        const raw = record.values[productColumn.index];
        const product = typeof raw === "string" ? raw.trim() : "";
        return keys.has(product);
      });
      for (const mapping of imported.prepared.mapping.mappings) {
        if (!mapping.confirmed || mapping.ignored || !OBJECT_QUANTITY_TARGETS.has(mapping.targetId ?? "")) continue;
        const target = CSV_MAPPING_TARGETS.find((entry) => entry.targetId === mapping.targetId);
        if (!target?.metricKey) continue;
        if (records.length === 0) {
          evidence.push(Object.freeze({
            metricKey: target.metricKey,
            confirmation: "confirmed" as const,
            scopeId: object.canonicalObjectId,
            value: null,
            inputGap: "incomplete" as const,
          }));
          continue;
        }
        const aggregated = productionQuantityAggregate(
          { ...imported.prepared.parse, records },
          imported.prepared.mapping,
          mapping.columnIndex,
          mapping.sourceColumn,
          mapping.quantitySemantics,
        );
        evidence.push(Object.freeze({
          metricKey: target.metricKey,
          confirmation: "confirmed" as const,
          scopeId: object.canonicalObjectId,
          value: aggregated.ok ? aggregated.value : null,
          inputGap: aggregated.ok ? null : "ambiguous" as const,
        }));
      }
    }
  }
  return Object.freeze(evidence);
}

export function readWorkspaceProductionMetricEvidence(workspaceId: string): readonly ResponsibilityMetricEvidence[] {
  const bindings = getExecutiveOperationsResolvedObjectBindings();
  const evidence: ResponsibilityMetricEvidence[] = [];
  for (const imported of listCsvRealDataImports(workspaceId)) {
    for (const mapping of imported.prepared.mapping.mappings) {
      const target = CSV_MAPPING_TARGETS.find((entry) => entry.targetId === mapping.targetId);
      if (!target?.metricKey || !target.objectKey) continue;
      const scopeId = bindings.find((entry) => entry.objectKey === target.objectKey)?.nexoraObjectId ?? "";
      const awaiting = mapping.semantic?.confirmationSource === "none";
      const confirmed = mapping.confirmed && !awaiting;
      if (!confirmed && !awaiting) continue;
      evidence.push(Object.freeze({
        metricKey: target.metricKey,
        confirmation: confirmed ? "confirmed" as const : "awaiting-confirmation" as const,
        scopeId,
        value: null,
      }));
    }
  }
  evidence.push(...linkedObjectMetricEvidence(workspaceId));
  evidence.push(...accountsPayableMetricEvidence(workspaceId));
  return Object.freeze(evidence);
}

function evidenceFor(
  definition: NexoraKPIDefinition,
  evidence: readonly ResponsibilityMetricEvidence[],
  canonicalObjectId: string,
): Readonly<{
  readiness: ResponsibilityKpiSuggestion["readiness"];
  missing: string[];
  awaiting: string[];
  broader: string[];
  gaps: string[];
  broaderScope: "company" | "other-object";
}> {
  const missing: string[] = [];
  const awaiting: string[] = [];
  const broader: string[] = [];
  const gaps: string[] = [];
  const objectFacts: NexoraBoundBusinessFact[] = [];
  let broaderScope: "company" | "other-object" = "company";
  for (const metricKey of definition.requiredMetrics) {
    const matches = evidence.filter((entry) => entry.metricKey === metricKey);
    const label = metricLabel(definition, metricKey);
    const forObject = matches.find((entry) => entry.confirmation === "confirmed" && entry.scopeId === canonicalObjectId && entry.value != null);
    const linkedGap = matches.find((entry) => entry.scopeId === canonicalObjectId && (entry.inputGap === "ambiguous" || entry.inputGap === "incomplete"));
    if (!forObject && linkedGap) {
      gaps.push(label);
      continue;
    }
    if (forObject) {
      objectFacts.push({
        objectKey: definition.objectKey,
        metricKey,
        value: forObject.value ?? Number.NaN,
        sourceDatasetId: "responsibility-evidence",
        nexoraObjectId: canonicalObjectId,
      });
      continue;
    }
    const company = matches.find((entry) => entry.confirmation === "confirmed" && entry.scopeId !== canonicalObjectId);
    if (company) {
      broader.push(label);
      if (!company.scopeId.includes("executive-operations")) broaderScope = "other-object";
      continue;
    }
    if (matches.some((entry) => entry.confirmation === "awaiting-confirmation")) {
      awaiting.push(label);
      continue;
    }
    missing.push(label);
  }
  if (missing.length === 0 && awaiting.length === 0 && broader.length === 0 && gaps.length === 0 && objectFacts.length === definition.requiredMetrics.length) {
    if (definition.computationKind === "period-total" && definition.id !== "kpi.cost.monthly-operating-cost") {
      return { readiness: "ready", missing, awaiting, broader, gaps, broaderScope };
    }
    const computed = computeNexoraKPI(definition, objectFacts, { calculatedAt: "1970-01-01T00:00:00.000Z" });
    if (computed.status === "computed" && computed.kpis.some((entry) => entry.kpiId === definition.id && entry.value != null)) {
      return { readiness: "ready", missing, awaiting, broader, gaps, broaderScope };
    }
    return { readiness: "not-calculated", missing, awaiting, broader, gaps, broaderScope };
  }
  if (gaps.length > 0 && missing.length === 0 && awaiting.length === 0 && broader.length === 0) {
    return { readiness: "not-calculated", missing, awaiting, broader, gaps, broaderScope };
  }
  if (missing.length > 0) return { readiness: "missing", missing, awaiting, broader, gaps, broaderScope };
  if (awaiting.length > 0) return { readiness: "awaiting-confirmation", missing, awaiting, broader, gaps, broaderScope };
  return { readiness: "broader-scope", missing, awaiting, broader, gaps, broaderScope };
}

function explanationFor(
  rule: OutcomeRule,
  definition: NexoraKPIDefinition,
  clause: string,
  displayName: string,
  objectType: string,
  evidence: readonly ResponsibilityMetricEvidence[],
  canonicalObjectId: string,
): ResponsibilityKpiSuggestion {
  const assessed = evidenceFor(definition, evidence, canonicalObjectId);
  const possessive = `${accountable(displayName, objectType)}’s`;
  let explanation = `${rule.fitLead} fits “${clause}”.`;
  if (assessed.readiness === "ready") {
    explanation = `${rule.fitLead} fits this responsibility. Ready to calculate for ${displayName}.`;
  } else if (assessed.readiness === "not-calculated") {
    const gap = assessed.gaps.length > 0 ? ` ${joinLabels(assessed.gaps)} ${assessed.gaps.length === 1 ? "is" : "are"} linked, but the rows are incomplete or ambiguous.` : "";
    explanation = `${rule.fitLead} fits this responsibility. The inputs are linked to ${displayName}, and the existing calculation did not produce a result.${gap}`;
  } else if (assessed.readiness === "broader-scope") {
    const where = assessed.broaderScope === "company" ? "the company" : "another object";
    const verb = assessed.broader.length === 1 ? "is" : "are";
    explanation = `${rule.fitLead} fits this responsibility. ${joinLabels(assessed.broader)} ${verb} mapped for ${where}. To calculate ${possessive} result, Nexora needs data linked to ${displayName}.`;
  } else if (assessed.readiness === "awaiting-confirmation") {
    explanation = `${rule.fitLead} fits this responsibility. ${joinLabels(assessed.awaiting)} ${assessed.awaiting.length === 1 ? "is" : "are"} awaiting confirmation for ${displayName}.`;
  } else {
    explanation = `${rule.fitLead} fits “${clause}”. ${joinLabels(assessed.missing)} ${assessed.missing.length === 1 ? "is" : "are"} not mapped for ${displayName}.`;
  }
  return Object.freeze({
    kpiId: definition.id,
    name: definition.name,
    reason: `${rule.fitLead} fits “${clause}”.`,
    explanation,
    readiness: assessed.readiness,
  });
}

export function preselectResponsibilityKpis(input: {
  readonly reviewed: boolean;
  readonly ambiguous: boolean;
  readonly suggestionIds: readonly string[];
  readonly draft: readonly string[] | null;
  readonly dismissedKpiIds: readonly string[];
}): readonly string[] | null {
  const dismissed = new Set(input.dismissedKpiIds);
  if (input.reviewed) {
    if (input.draft == null) return null;
    return Object.freeze(input.draft.filter((kpiId) => !dismissed.has(kpiId)));
  }
  const base = (input.draft ?? []).filter((kpiId) => !dismissed.has(kpiId));
  if (input.ambiguous || input.suggestionIds.length === 0) return Object.freeze(base);
  const additions = input.suggestionIds.filter((kpiId) => !dismissed.has(kpiId) && !base.includes(kpiId));
  return Object.freeze([...base, ...additions]);
}

export function assessCanonicalObjectKpi(input: {
  readonly canonicalObjectId: string;
  readonly kpiId: string;
  readonly evidence?: readonly ResponsibilityMetricEvidence[];
}): Readonly<{
  kpiId: string;
  name: string;
  readiness: ResponsibilityKpiSuggestion["readiness"];
  missing: readonly string[];
  awaiting: readonly string[];
  broader: readonly string[];
  gaps: readonly string[];
}> | null {
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === input.kpiId);
  if (!definition) return null;
  const assessed = evidenceFor(definition, input.evidence ?? [], input.canonicalObjectId);
  return Object.freeze({
    kpiId: definition.id,
    name: definition.name,
    readiness: assessed.readiness,
    missing: Object.freeze(assessed.missing),
    awaiting: Object.freeze(assessed.awaiting),
    broader: Object.freeze(assessed.broader),
    gaps: Object.freeze(assessed.gaps),
  });
}

export function adviseCanonicalObjectResponsibility(input: {
  readonly canonicalObjectId: string;
  readonly displayName: string;
  readonly objectType: string;
  readonly responsibility: string | null;
  readonly evidence?: readonly ResponsibilityMetricEvidence[];
}): ResponsibilityGuidance {
  const responsibility = input.responsibility?.trim() ?? "";
  const evidence = input.evidence ?? [];
  if (responsibility.length === 0) {
    return Object.freeze({ question: null, suggestions: Object.freeze([]), uncovered: Object.freeze([]) });
  }
  const catalog = getExecutiveOperationsKpiDefinitions();
  const suggestions: ResponsibilityKpiSuggestion[] = [];
  const uncovered: { label: string; explanation: string }[] = [];
  const seen = new Set<string>();
  for (const clause of clauses(responsibility)) {
    const gap = uncoveredLabel(clause);
    if (gap && !uncovered.some((entry) => entry.label === gap)) {
      uncovered.push({
        label: gap,
        explanation: `The current catalog has no ${gap} KPI.`,
      });
    }
    for (const rule of OUTCOME_RULES) {
      if (rule.kpiId === "kpi.production.capacity-utilization" && /\bwarehouse\b/i.test(clause)) continue;
      if (!rule.patterns.some((pattern) => pattern.test(clause))) continue;
      if (seen.has(rule.kpiId)) continue;
      const definition = catalog.find((entry) => entry.id === rule.kpiId);
      if (!definition) continue;
      seen.add(rule.kpiId);
      suggestions.push(explanationFor(rule, definition, clause, input.displayName, input.objectType, evidence, input.canonicalObjectId));
    }
  }
  const question = suggestions.length === 0 && uncovered.length === 0
    ? `Which result should ${accountable(input.displayName, input.objectType)} be accountable for?`
    : null;
  return Object.freeze({
    question,
    suggestions: Object.freeze(suggestions),
    uncovered: Object.freeze(uncovered.map((entry) => Object.freeze(entry))),
  });
}
