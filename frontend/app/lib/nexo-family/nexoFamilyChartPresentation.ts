/**
 * NEM-NF-03 — presentation copy of an analytical result.
 * Values are copied from the calculated result. This module does not
 * recalculate, rank, or invent missing observations.
 */

import type { NexoFamilyAnalyticalResultContract } from "./nexoFamilyAnalyticalPath.ts";

export const NEXO_FAMILY_CHART_RENDERER_ID = "nexora-analytical-visual" as const;

export type NexoFamilyChartKind =
  | "pareto"
  | "bar"
  | "grouped-bar"
  | "line"
  | "scatter"
  | "variance"
  | "control"
  | "forecast"
  | "summary";

export type NexoFamilyChartPoint = Readonly<{
  label: string;
  value: number;
  secondary?: number;
  series?: "actual" | "planned" | "forecast" | "history";
}>;

export type NexoFamilyChartPresentation = Readonly<{
  source: "nexo-family-analytical-result";
  recalculates: false;
  rendered: false;
  rendererId: typeof NEXO_FAMILY_CHART_RENDERER_ID;
  kind: NexoFamilyChartKind;
  title: string;
  measureLabel: string;
  unit: string | null;
  period: string | null;
  workspaceId: string;
  deckId: string | null;
  datasetId: string | null;
  importId: string | null;
  finding: string;
  limitation: string | null;
  points: readonly NexoFamilyChartPoint[];
  scatter: readonly Readonly<{ x: number; y: number; label: string }>[];
  limits: Readonly<{ center: number; upper: number; lower: number }> | null;
  summary: readonly Readonly<{ label: string; value: string }>[];
}>;

export function presentNexoFamilyChart(
  result: NexoFamilyAnalyticalResultContract,
): NexoFamilyChartPresentation | null {
  if (result.status !== "SUCCESS" || result.visualization === "none" || result.visualization === "pareto") return null;
  const chart = result.chart;
  if (!chart || chart.points.length === 0 && chart.scatter.length === 0 && chart.summary.length === 0) return null;
  return Object.freeze({
    source: "nexo-family-analytical-result" as const,
    recalculates: false as const,
    rendered: false as const,
    rendererId: NEXO_FAMILY_CHART_RENDERER_ID,
    kind: chart.kind,
    title: chart.title,
    measureLabel: chart.measureLabel,
    unit: chart.unit,
    period: chart.period,
    workspaceId: result.workspaceId,
    deckId: result.deckId,
    datasetId: result.datasetId,
    importId: result.importId,
    finding: result.interpretation,
    limitation: result.limitations[0] ?? null,
    points: chart.points,
    scatter: chart.scatter,
    limits: chart.limits,
    summary: chart.summary,
  });
}
