/**
 * NF-04 / NF-04R — presentation copy of a NexoPareto result.
 * Values are copied from the engine result. This module does not add,
 * divide, rank, or decide threshold membership.
 */

import type { NexoParetoResult } from "./nexoParetoEngine.ts";

export type NexoParetoPresentationBar = Readonly<{
  label: string;
  rank: number;
  contribution: number;
  contributionPercent: number | null;
  cumulativePercent: number | null;
  reachesThreshold: boolean;
  recordIds: readonly string[];
}>;

export type NexoParetoPresentation = Readonly<{
  source: "nexo-pareto-result";
  recalculates: false;
  rendered: false;
  status: NexoParetoResult["status"];
  workspaceId: string | null;
  deckId: string | null;
  datasetId: string | null;
  importId: string | null;
  canonicalObjectId: string | null;
  dimensionLabel: string;
  measureLabel: string;
  unit: string | null;
  timeScope: string | null;
  thresholdPercent: number;
  total: number | null;
  limitations: readonly string[];
  bars: readonly NexoParetoPresentationBar[];
}>;

export function presentNexoPareto(
  result: NexoParetoResult,
  context?: Readonly<{
    workspaceId?: string | null;
    deckId?: string | null;
    datasetId?: string | null;
    importId?: string | null;
    canonicalObjectId?: string | null;
    timeScope?: string | null;
  }> | null,
): NexoParetoPresentation {
  return Object.freeze({
    source: "nexo-pareto-result" as const,
    recalculates: false as const,
    rendered: false as const,
    status: result.status,
    workspaceId: context?.workspaceId ?? null,
    deckId: context?.deckId ?? null,
    datasetId: context?.datasetId ?? null,
    importId: context?.importId ?? null,
    canonicalObjectId: context?.canonicalObjectId ?? null,
    dimensionLabel: result.dimensionLabel,
    measureLabel: result.measureLabel,
    unit: result.unit,
    timeScope: context?.timeScope ?? null,
    thresholdPercent: result.thresholdPercent,
    total: result.total,
    limitations: result.limitations,
    bars: Object.freeze(result.groups.map((group) => Object.freeze({
      label: group.displayValue,
      rank: group.rank,
      contribution: group.contribution,
      contributionPercent: group.contributionPercent,
      cumulativePercent: group.cumulativePercent,
      reachesThreshold: group.reachesThreshold,
      recordIds: group.recordIds,
    }))),
  });
}
