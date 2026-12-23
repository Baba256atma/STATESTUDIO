/**
 * NEM-NF-01 — deterministic NexoFamily calculations.
 * Reuses NexoPareto for contribution ranking. Does not approve KPIs or invent missing values.
 */

import { calculateNexoPareto, type NexoParetoObservation, type NexoParetoResult } from "./nexoParetoEngine.ts";

export type AnalyticalQuantity =
  | Readonly<{ status: "known"; value: number }>
  | Readonly<{ status: "unknown" }>
  | Readonly<{ status: "undefined"; reason: string }>
  | Readonly<{ status: "insufficient"; reason: string }>;

export type DescriptiveSummary = Readonly<{
  count: number;
  sum: number;
  average: number;
  minimum: number;
  maximum: number;
  median: number;
  range: number;
}>;

const CURRENCY = /[$€£¥]/g;
const THOUSANDS = /,(?=\d{3}(?:\D|$))/g;

export function parseAnalyticalNumber(raw: unknown): AnalyticalQuantity {
  if (raw == null || raw === "") return Object.freeze({ status: "unknown" as const });
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Object.freeze({ status: "known" as const, value: raw }) : Object.freeze({ status: "undefined" as const, reason: "non-finite" });
  }
  if (typeof raw !== "string") return Object.freeze({ status: "undefined" as const, reason: "invalid-number" });
  const trimmed = raw.trim();
  if (!trimmed) return Object.freeze({ status: "unknown" as const });
  const percent = trimmed.endsWith("%");
  const cleaned = trimmed.replace(CURRENCY, "").replace(THOUSANDS, "").replace(/%$/, "").trim();
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(cleaned)) return Object.freeze({ status: "undefined" as const, reason: "invalid-number" });
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return Object.freeze({ status: "undefined" as const, reason: "non-finite" });
  return Object.freeze({ status: "known" as const, value: percent ? value : value });
}

export function known(value: number): AnalyticalQuantity {
  return Number.isFinite(value)
    ? Object.freeze({ status: "known" as const, value })
    : Object.freeze({ status: "undefined" as const, reason: "non-finite" });
}

export function ratioPercent(numerator: number | null | undefined, denominator: number | null | undefined): AnalyticalQuantity {
  if (numerator == null || denominator == null) return Object.freeze({ status: "unknown" as const });
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return Object.freeze({ status: "undefined" as const, reason: "non-finite" });
  if (denominator === 0) return Object.freeze({ status: "undefined" as const, reason: "zero-denominator" });
  return known((numerator / denominator) * 100);
}

export function productionAttainment(planned: number | null | undefined, actual: number | null | undefined): Readonly<{
  attainment: AnalyticalQuantity;
  shortfall: AnalyticalQuantity;
}> {
  if (planned == null || actual == null) {
    return Object.freeze({ attainment: Object.freeze({ status: "unknown" as const }), shortfall: Object.freeze({ status: "unknown" as const }) });
  }
  return Object.freeze({
    attainment: ratioPercent(actual, planned),
    shortfall: known(planned - actual),
  });
}

export function defectRate(produced: number | null | undefined, defective: number | null | undefined): AnalyticalQuantity {
  return ratioPercent(defective, produced);
}

export function capacityUtilization(used: number | null | undefined, available: number | null | undefined): AnalyticalQuantity {
  return ratioPercent(used, available);
}

export function revenueGrowth(previous: number | null | undefined, current: number | null | undefined): AnalyticalQuantity {
  if (previous == null || current == null) return Object.freeze({ status: "unknown" as const });
  if (previous === 0) return Object.freeze({ status: "undefined" as const, reason: "zero-denominator" });
  return known(((current - previous) / previous) * 100);
}

export function budgetVariance(budget: number | null | undefined, actual: number | null | undefined): Readonly<{
  absolute: AnalyticalQuantity;
  percent: AnalyticalQuantity;
  direction: "over" | "under" | "on-budget" | "unknown";
}> {
  if (budget == null || actual == null) {
    return Object.freeze({
      absolute: Object.freeze({ status: "unknown" as const }),
      percent: Object.freeze({ status: "unknown" as const }),
      direction: "unknown" as const,
    });
  }
  const absolute = actual - budget;
  return Object.freeze({
    absolute: known(absolute),
    percent: ratioPercent(absolute, budget),
    direction: absolute > 0 ? "over" as const : absolute < 0 ? "under" as const : "on-budget" as const,
  });
}

export function operatingCostPerUnit(cost: number | null | undefined, produced: number | null | undefined): AnalyticalQuantity {
  if (cost == null || produced == null) return Object.freeze({ status: "unknown" as const });
  if (produced === 0) return Object.freeze({ status: "undefined" as const, reason: "zero-denominator" });
  return known(cost / produced);
}

export function weightedAttainment(periods: readonly Readonly<{ planned: number; actual: number }>[]): AnalyticalQuantity {
  if (periods.length === 0) return Object.freeze({ status: "insufficient" as const, reason: "empty" });
  const planned = periods.reduce((sum, period) => sum + period.planned, 0);
  const actual = periods.reduce((sum, period) => sum + period.actual, 0);
  return ratioPercent(actual, planned);
}

export function descriptiveSummary(values: readonly number[]): DescriptiveSummary | null {
  if (values.length === 0 || values.some((value) => !Number.isFinite(value))) return null;
  const ordered = [...values].sort((left, right) => left - right);
  const sum = values.reduce((total, value) => total + value, 0);
  const mid = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 === 0 ? (ordered[mid - 1]! + ordered[mid]!) / 2 : ordered[mid]!;
  return Object.freeze({
    count: values.length,
    sum,
    average: sum / values.length,
    minimum: ordered[0]!,
    maximum: ordered[ordered.length - 1]!,
    median,
    range: ordered[ordered.length - 1]! - ordered[0]!,
  });
}

export function contributionPareto(observations: readonly NexoParetoObservation[], thresholdPercent = 80): NexoParetoResult {
  return calculateNexoPareto({
    dimensionTargetId: "group",
    dimensionLabel: "Group",
    measureTargetId: "value",
    measureLabel: "Value",
    unit: null,
    observations,
    thresholdPercent,
  });
}

export function pearsonCorrelation(xs: readonly number[], ys: readonly number[]): AnalyticalQuantity {
  if (xs.length !== ys.length) return Object.freeze({ status: "undefined" as const, reason: "unaligned" });
  if (xs.length < 2) return Object.freeze({ status: "insufficient" as const, reason: "small-sample" });
  if (xs.some((value) => !Number.isFinite(value)) || ys.some((value) => !Number.isFinite(value))) {
    return Object.freeze({ status: "undefined" as const, reason: "non-finite" });
  }
  const n = xs.length;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let index = 0; index < n; index += 1) {
    const dx = xs[index]! - meanX;
    const dy = ys[index]! - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return Object.freeze({ status: "undefined" as const, reason: "constant-series" });
  return known(num / Math.sqrt(denX * denY));
}

function rank(values: readonly number[]): number[] {
  const ordered = values.map((value, index) => ({ value, index })).sort((left, right) => left.value - right.value || left.index - right.index);
  const ranks = Array(values.length).fill(0);
  let cursor = 0;
  while (cursor < ordered.length) {
    let end = cursor;
    while (end + 1 < ordered.length && ordered[end + 1]!.value === ordered[cursor]!.value) end += 1;
    const average = (cursor + end + 2) / 2;
    for (let index = cursor; index <= end; index += 1) ranks[ordered[index]!.index] = average;
    cursor = end + 1;
  }
  return ranks;
}

export function spearmanCorrelation(xs: readonly number[], ys: readonly number[]): AnalyticalQuantity {
  if (xs.length !== ys.length) return Object.freeze({ status: "undefined" as const, reason: "unaligned" });
  return pearsonCorrelation(rank(xs), rank(ys));
}

export function movingAverage(values: readonly number[], window: number): readonly number[] | null {
  if (!(window >= 1) || values.length < window) return null;
  const result: number[] = [];
  for (let index = window - 1; index < values.length; index += 1) {
    const slice = values.slice(index - window + 1, index + 1);
    result.push(slice.reduce((sum, value) => sum + value, 0) / window);
  }
  return Object.freeze(result);
}

export function trendSlope(values: readonly number[]): AnalyticalQuantity {
  if (values.length < 2) return Object.freeze({ status: "insufficient" as const, reason: "small-sample" });
  const xs = values.map((_, index) => index + 1);
  const correlation = pearsonCorrelation(xs, values);
  if (correlation.status !== "known") return correlation;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / xs.length;
  const meanY = values.reduce((sum, value) => sum + value, 0) / values.length;
  let num = 0;
  let den = 0;
  for (let index = 0; index < values.length; index += 1) {
    num += (xs[index]! - meanX) * (values[index]! - meanY);
    den += (xs[index]! - meanX) ** 2;
  }
  if (den === 0) return Object.freeze({ status: "undefined" as const, reason: "constant-series" });
  return known(num / den);
}

export function interquartileOutliers(values: readonly number[]): Readonly<{ outliers: readonly number[]; limitations: readonly string[] }> {
  if (values.length < 4) return Object.freeze({ outliers: Object.freeze([]), limitations: Object.freeze(["small-sample"]) });
  const ordered = [...values].sort((left, right) => left - right);
  const q = (p: number) => {
    const index = (ordered.length - 1) * p;
    const low = Math.floor(index);
    const high = Math.ceil(index);
    return ordered[low]! + (ordered[high]! - ordered[low]!) * (index - low);
  };
  const q1 = q(0.25);
  const q3 = q(0.75);
  const iqr = q3 - q1;
  const low = q1 - 1.5 * iqr;
  const high = q3 + 1.5 * iqr;
  return Object.freeze({
    outliers: Object.freeze(values.filter((value) => value < low || value > high)),
    limitations: Object.freeze(values.length < 8 ? ["small-sample"] : []),
  });
}

export function naiveForecast(values: readonly number[], horizon: number): AnalyticalQuantity {
  if (!(horizon >= 1)) return Object.freeze({ status: "undefined" as const, reason: "horizon-required" });
  if (values.length < 1) return Object.freeze({ status: "insufficient" as const, reason: "insufficient-history" });
  return known(values[values.length - 1]!);
}

export function movingAverageForecast(values: readonly number[], window: number, horizon: number): AnalyticalQuantity {
  if (!(horizon >= 1)) return Object.freeze({ status: "undefined" as const, reason: "horizon-required" });
  const averages = movingAverage(values, window);
  if (!averages || averages.length === 0) return Object.freeze({ status: "insufficient" as const, reason: "insufficient-history" });
  return known(averages[averages.length - 1]!);
}

export function trendForecast(values: readonly number[], horizon: number): AnalyticalQuantity {
  if (!(horizon >= 1)) return Object.freeze({ status: "undefined" as const, reason: "horizon-required" });
  const slope = trendSlope(values);
  if (slope.status !== "known") return slope;
  return known(values[values.length - 1]! + slope.value * horizon);
}

export function formatManagerNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "Unknown";
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(digits).replace(/\.?0+$/, "");
}

export function percentageChange(previous: number | null | undefined, current: number | null | undefined): AnalyticalQuantity {
  return revenueGrowth(previous, current);
}

export function contributionPercent(part: number | null | undefined, total: number | null | undefined): AnalyticalQuantity {
  return ratioPercent(part, total);
}

export function rankDescending(values: readonly Readonly<{ label: string; value: number }>[]): readonly Readonly<{ label: string; value: number; rank: number }>[] {
  return Object.freeze(
    [...values]
      .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
      .map((entry, index) => Object.freeze({ ...entry, rank: index + 1 })),
  );
}

export function abcClassification(pareto: NexoParetoResult): readonly Readonly<{ label: string; classId: "A" | "B" | "C" }>[] | null {
  if (pareto.status !== "calculated") return null;
  return Object.freeze(pareto.groups.map((group) => {
    const cumulative = group.cumulativePercent ?? 100;
    const classId = cumulative <= 80 || group.rank === 1 && (group.contributionPercent ?? 0) >= 80
      ? "A" as const
      : cumulative <= 95
        ? "B" as const
        : "C" as const;
    return Object.freeze({ label: group.displayValue, classId });
  }));
}

export function onTimeDelivery(onTime: number | null | undefined, total: number | null | undefined): AnalyticalQuantity {
  return ratioPercent(onTime, total);
}

export function inventoryCoverage(onHand: number | null | undefined, requested: number | null | undefined): AnalyticalQuantity {
  return ratioPercent(onHand, requested);
}

export function standardDeviation(values: readonly number[]): AnalyticalQuantity {
  if (values.length < 2) return Object.freeze({ status: "insufficient" as const, reason: "small-sample" });
  if (values.some((value) => !Number.isFinite(value))) return Object.freeze({ status: "undefined" as const, reason: "non-finite" });
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return known(Math.sqrt(variance));
}

export function missingPeriods(dates: readonly string[], grain: "day" | "week" | "month"): readonly string[] {
  if (dates.length < 2) return Object.freeze([]);
  const ordered = [...new Set(dates)].sort();
  const missing: string[] = [];
  const step = (value: string): string => {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (grain === "day") date.setUTCDate(date.getUTCDate() + 1);
    if (grain === "week") date.setUTCDate(date.getUTCDate() + 7);
    if (grain === "month") date.setUTCMonth(date.getUTCMonth() + 1);
    return date.toISOString().slice(0, grain === "month" ? 7 : 10);
  };
  let cursor = grain === "month" ? ordered[0]!.slice(0, 7) : ordered[0]!;
  const end = grain === "month" ? ordered[ordered.length - 1]!.slice(0, 7) : ordered[ordered.length - 1]!;
  const present = new Set(ordered.map((value) => grain === "month" ? value.slice(0, 7) : value));
  while (cursor < end) {
    cursor = step(grain === "month" ? `${cursor}-01` : cursor);
    if (cursor < end && !present.has(cursor) && cursor !== end) missing.push(cursor);
    if (missing.length > 366) break;
  }
  return Object.freeze(missing);
}

export function holdoutForecastError(values: readonly number[], horizon = 1): AnalyticalQuantity {
  if (values.length < 6 || horizon < 1) return Object.freeze({ status: "insufficient" as const, reason: "insufficient-history" });
  const train = values.slice(0, values.length - horizon);
  const actual = values[values.length - 1]!;
  const forecast = trendForecast(train, horizon);
  if (forecast.status !== "known") return forecast;
  return known(Math.abs(forecast.value - actual));
}

export function lastKnown(values: readonly number[] | null): number | null {
  if (!values || values.length === 0) return null;
  return values[values.length - 1]!;
}
