/**
 * One manager-approved numeric bound.
 * The decision record is the store. Comparison stays in compareOutcomes.
 */

import { EXECUTIVE_OPERATIONS_KPI_DEFINITIONS } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import type { OutcomeNumericComparator } from "../executive-intelligence/nexoraLiveOutcomeIntelligence.ts";

export const NEXT_ELIGIBLE_POST_START_OBSERVATION = "next-eligible-post-start" as const;
export const REPORTING_MONTH_OBSERVATION = "reporting-month" as const;

export type ProposedKpiNumericTarget = {
  readonly kpiId: string;
  readonly comparator: OutcomeNumericComparator;
  readonly numericTarget: number;
  readonly unit: string;
  readonly observationCondition:
    | typeof NEXT_ELIGIBLE_POST_START_OBSERVATION
    | typeof REPORTING_MONTH_OBSERVATION;
  /** Calendar month YYYY-MM. Present only for a reporting-month bound. */
  readonly reportingMonth?: string;
};

export type ApprovedKpiNumericTarget = ProposedKpiNumericTarget & {
  readonly scenarioId: string;
  readonly scenarioRevision: number | null;
};

const OPERATORS: readonly { readonly phrase: string; readonly comparator: OutcomeNumericComparator }[] = [
  { phrase: "at most", comparator: "lte" },
  { phrase: "at least", comparator: "gte" },
  { phrase: "less than", comparator: "lt" },
  { phrase: "greater than", comparator: "gt" },
  { phrase: "exactly", comparator: "eq" },
];

export function operatorPhrase(comparator: OutcomeNumericComparator): string {
  return OPERATORS.find((item) => item.comparator === comparator)?.phrase ?? comparator;
}

function kpiNameKey(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
}

const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export function reportingMonthLabel(reportingMonth: string): string {
  const [year, monthText] = reportingMonth.split("-");
  const label = MONTH_LABELS[Number(monthText) - 1];
  return label && year ? `${label} ${year}` : reportingMonth;
}

export function describeApprovedKpiTargetTerms(target: ProposedKpiNumericTarget): string {
  const kpi = EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.find((item) => item.id === target.kpiId);
  const name = kpi?.name ?? target.kpiId;
  if (target.observationCondition === REPORTING_MONTH_OBSERVATION && target.reportingMonth) {
    return `${name} must be ${operatorPhrase(target.comparator)} ${target.numericTarget} ${target.unit} for ${reportingMonthLabel(target.reportingMonth)}. We’ll evaluate the published actual for that reporting month and currency.`;
  }
  return `${name} must be ${operatorPhrase(target.comparator)} ${target.numericTarget}${target.unit}. We’ll evaluate the first valid reading we receive that was measured after this execution starts.`;
}

export function presentManagerKpiTargetConfirmation(target: ProposedKpiNumericTarget): string {
  return `${describeApprovedKpiTargetTerms(target)} Confirm?`;
}

export type ParsedKpiTargetUtterance =
  | {
      readonly kind: "proposal";
      readonly scenarioHint: string;
      readonly proposal: ProposedKpiNumericTarget;
    }
  | {
      readonly kind: "incompatible-unit";
      readonly scenarioHint: string;
      readonly kpiId: string;
      readonly statedUnit: string;
    };

/**
 * A numeric bound is a proposal only when the manager names a scenario, a
 * canonical KPI, an operator, and a value together. The KPI unit is the
 * unit that will be confirmed. A conflicting stated unit is refused.
 */
const MONTH_NAMES = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
] as const;

function statedCurrency(token: string | null): "%" | "USD" | null {
  if (token === "percent" || token === "percentage") return "%";
  if (token === "usd" || token === "dollars") return "USD";
  return null;
}

function groupedNumber(token: string): number {
  return Number(token.replace(/ /g, ""));
}

function proposalForDefinition(
  definition: (typeof EXECUTIVE_OPERATIONS_KPI_DEFINITIONS)[number],
  scenarioHint: string,
  comparator: OutcomeNumericComparator,
  value: number,
  statedUnit: "%" | "USD" | null,
  reportingMonth: string | null,
): ParsedKpiTargetUtterance | null {
  if (!scenarioHint || !definition.unit) return null;
  if (statedUnit != null && statedUnit !== definition.unit) {
    return Object.freeze({
      kind: "incompatible-unit" as const,
      scenarioHint,
      kpiId: definition.id,
      statedUnit,
    });
  }
  if (definition.computationKind === "period-total") {
    if (!reportingMonth) return null;
    return Object.freeze({
      kind: "proposal" as const,
      scenarioHint,
      proposal: Object.freeze({
        kpiId: definition.id,
        comparator,
        numericTarget: value,
        unit: definition.unit,
        observationCondition: REPORTING_MONTH_OBSERVATION,
        reportingMonth,
      }),
    });
  }
  if (reportingMonth) return null;
  return Object.freeze({
    kind: "proposal" as const,
    scenarioHint,
    proposal: Object.freeze({
      kpiId: definition.id,
      comparator,
      numericTarget: value,
      unit: definition.unit,
      observationCondition: NEXT_ELIGIBLE_POST_START_OBSERVATION,
    }),
  });
}

function matchNamedKpi(
  head: string,
  comparator: OutcomeNumericComparator,
  value: number,
  statedUnit: "%" | "USD" | null,
  reportingMonth: string | null,
): ParsedKpiTargetUtterance | null {
  const definitions = [...EXECUTIVE_OPERATIONS_KPI_DEFINITIONS].sort(
    (left, right) => kpiNameKey(right.name).length - kpiNameKey(left.name).length,
  );
  for (const definition of definitions) {
    const name = kpiNameKey(definition.name);
    if (!name || !head.endsWith(name)) continue;
    const scenarioHint = head.slice(0, head.length - name.length).replace(/^go with\s+/, "").trim();
    return proposalForDefinition(definition, scenarioHint, comparator, value, statedUnit, reportingMonth);
  }
  return null;
}

export function parseManagerKpiTargetUtterance(normalized: string): ParsedKpiTargetUtterance | null {
  const monthly = normalized.match(
    /^(.*?) (at most|at least|less than|greater than|exactly) (?:(percent|percentage|usd|dollars) )?(\d{1,3}(?: \d{3})+|\d+(?:\.\d+)?)(?: (percent|percentage|usd|dollars))? for (january|february|march|april|may|june|july|august|september|october|november|december) (\d{4})$/,
  );
  if (monthly) {
    const head = monthly[1]?.trim() ?? "";
    const operator = monthly[2] ?? "";
    const value = groupedNumber(monthly[4] ?? "");
    const stated = statedCurrency(monthly[3] ?? monthly[5] ?? null);
    const monthIndex = MONTH_NAMES.indexOf((monthly[6] ?? "") as (typeof MONTH_NAMES)[number]);
    const year = Number(monthly[7]);
    const comparator = OPERATORS.find((item) => item.phrase === operator)?.comparator;
    if (!head || !comparator || !Number.isFinite(value) || monthIndex < 0 || !Number.isInteger(year)) return null;
    const reportingMonth = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
    return matchNamedKpi(head, comparator, value, stated, reportingMonth);
  }
  const match = normalized.match(
    /^go with (.+) (at most|at least|less than|greater than|exactly) (\d+(?:\.\d+)?)(?: (percent|percentage|usd|dollars))?$/,
  );
  if (!match) return null;
  const head = match[1]?.trim() ?? "";
  const operator = match[2] ?? "";
  const value = Number(match[3]);
  const stated = match[4] ?? null;
  if (!head || !Number.isFinite(value)) return null;
  const comparator = OPERATORS.find((item) => item.phrase === operator)?.comparator;
  if (!comparator) return null;
  return matchNamedKpi(`go with ${head}`, comparator, value, statedCurrency(stated), null);
}
