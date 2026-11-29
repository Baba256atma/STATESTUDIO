/**
 * NF-04 — request-scoped NexoPareto calculation.
 * Groups validated observations and returns contribution figures.
 * It does not read datasets, publish KPIs, or render a chart.
 */

export const NEXO_PARETO_ENGINE_IMPLEMENTED = true as const;
export const NEXO_PARETO_THRESHOLD_PERCENT = 80;

export type NexoParetoObservation = Readonly<{
  group: string;
  value: number;
  recordId: string;
}>;

export type NexoParetoGroup = Readonly<{
  group: string;
  displayValue: string;
  rank: number;
  contribution: number;
  contributionPercent: number | null;
  cumulativePercent: number | null;
  reachesThreshold: boolean;
  recordIds: readonly string[];
}>;

export type NexoParetoResult = Readonly<{
  capabilityId: "NexoPareto";
  status: "calculated" | "no-contribution" | "refused";
  dimensionTargetId: string;
  dimensionLabel: string;
  measureTargetId: string;
  measureLabel: string;
  unit: string | null;
  total: number | null;
  thresholdPercent: number;
  groups: readonly NexoParetoGroup[];
  limitations: readonly string[];
  calculatesKpi: false;
  publishesOrganizationalQuantity: false;
}>;

export function formatAnalyticalPercent(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function calculateNexoPareto(input: Readonly<{
  dimensionTargetId: string;
  dimensionLabel: string;
  measureTargetId: string;
  measureLabel: string;
  unit: string | null;
  observations: readonly NexoParetoObservation[];
  thresholdPercent?: number;
}>): NexoParetoResult {
  const threshold = input.thresholdPercent ?? NEXO_PARETO_THRESHOLD_PERCENT;
  const refused = (limitations: readonly string[]): NexoParetoResult => Object.freeze({
    capabilityId: "NexoPareto" as const,
    status: "refused" as const,
    dimensionTargetId: input.dimensionTargetId,
    dimensionLabel: input.dimensionLabel,
    measureTargetId: input.measureTargetId,
    measureLabel: input.measureLabel,
    unit: input.unit,
    total: null,
    thresholdPercent: threshold,
    groups: Object.freeze([]),
    limitations: Object.freeze(limitations),
    calculatesKpi: false as const,
    publishesOrganizationalQuantity: false as const,
  });
  if (!(threshold > 0 && threshold <= 100)) return refused(["invalid-threshold"]);
  if (input.observations.length === 0) return refused(["empty-evidence"]);
  if (input.observations.some((entry) => entry.group.trim().length === 0)) return refused(["missing-dimension-value"]);
  if (input.observations.some((entry) => !Number.isFinite(entry.value))) return refused(["invalid-number"]);
  if (input.observations.some((entry) => entry.value < 0)) return refused(["negative-measure"]);

  const buckets = new Map<string, { contribution: number; recordIds: string[] }>();
  for (const entry of input.observations) {
    const key = entry.group.trim();
    const current = buckets.get(key) ?? { contribution: 0, recordIds: [] };
    current.contribution += entry.value;
    current.recordIds.push(entry.recordId);
    buckets.set(key, current);
  }
  const ordered = [...buckets.entries()].sort((left, right) =>
    right[1].contribution - left[1].contribution || left[0].localeCompare(right[0]));
  const total = ordered.reduce((sum, entry) => sum + entry[1].contribution, 0);
  const tied = ordered.some((entry, index) => index > 0 && entry[1].contribution === ordered[index - 1]![1].contribution);
  if (total === 0) {
    return Object.freeze({
      capabilityId: "NexoPareto" as const,
      status: "no-contribution" as const,
      dimensionTargetId: input.dimensionTargetId,
      dimensionLabel: input.dimensionLabel,
      measureTargetId: input.measureTargetId,
      measureLabel: input.measureLabel,
      unit: input.unit,
      total: 0,
      thresholdPercent: threshold,
      groups: Object.freeze(ordered.map(([group, bucket], index) => Object.freeze({
        group,
        displayValue: group,
        rank: index + 1,
        contribution: 0,
        contributionPercent: null,
        cumulativePercent: null,
        reachesThreshold: false,
        recordIds: Object.freeze([...bucket.recordIds]),
      }))),
      limitations: Object.freeze(["no-contribution"]),
      calculatesKpi: false as const,
      publishesOrganizationalQuantity: false as const,
    });
  }
  let running = 0;
  let open = true;
  const groups = ordered.map(([group, bucket], index) => {
    running += bucket.contribution;
    const cumulativePercent = running / total * 100;
    const reachesThreshold = open;
    if (cumulativePercent >= threshold) open = false;
    return Object.freeze({
      group,
      displayValue: group,
      rank: index + 1,
      contribution: bucket.contribution,
      contributionPercent: bucket.contribution / total * 100,
      cumulativePercent,
      reachesThreshold,
      recordIds: Object.freeze([...bucket.recordIds]),
    });
  });
  const limitations = [
    ...(tied ? ["tied-contribution"] : []),
    ...(groups.length === 1 ? ["single-group"] : []),
  ];
  return Object.freeze({
    capabilityId: "NexoPareto" as const,
    status: "calculated" as const,
    dimensionTargetId: input.dimensionTargetId,
    dimensionLabel: input.dimensionLabel,
    measureTargetId: input.measureTargetId,
    measureLabel: input.measureLabel,
    unit: input.unit,
    total,
    thresholdPercent: threshold,
    groups: Object.freeze(groups),
    limitations: Object.freeze(limitations),
    calculatesKpi: false as const,
    publishesOrganizationalQuantity: false as const,
  });
}
