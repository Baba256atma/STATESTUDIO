/**
 * NF-04R — Director selection for an existing NexoPareto presentation.
 * Selects the Pareto renderer. It does not calculate or persist a result.
 */

import type { NexoParetoPresentation } from "../nexo-family/nexoParetoPresentation.ts";

export const NEXO_PARETO_RENDERER_ID = "nexora-pareto-visual" as const;

export type NexoParetoDirectorPresentation = NexoParetoPresentation & Readonly<{
  directorIdentity: "nexora.director.semantic-presentation";
  rendererId: typeof NEXO_PARETO_RENDERER_ID;
}>;

export function directNexoParetoPresentation(
  presentation: NexoParetoPresentation | null,
): NexoParetoDirectorPresentation | null {
  if (!presentation || presentation.status === "refused" || presentation.recalculates !== false) return null;
  return Object.freeze({
    ...presentation,
    directorIdentity: "nexora.director.semantic-presentation" as const,
    rendererId: NEXO_PARETO_RENDERER_ID,
    rendered: false as const,
    recalculates: false as const,
  });
}
