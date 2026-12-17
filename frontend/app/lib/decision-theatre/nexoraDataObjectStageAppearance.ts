/**
 * DATA_OBJECT token appearance.
 * Geometry stays the hexagonal source token. Color is subordinate to
 * executive primary bodies and readable on the night Stage.
 */

export const NEXORA_DATA_OBJECT_STAGE_APPEARANCE = Object.freeze({
  body: Object.freeze({
    color: "#4a6278",
    emissive: "#8fb4c8",
    emissiveIntensity: 0.22,
    selectedEmissiveIntensity: 0.38,
    metalness: 0.16,
    roughness: 0.5,
  }),
  inner: Object.freeze({
    color: "#6d879c",
    metalness: 0.12,
    roughness: 0.46,
  }),
  lattice: Object.freeze({
    vertical: "#d7e1ea",
    horizontal: "#c3d0dc",
    diamond: "#f8fafc",
    metalness: 0.08,
    roughness: 0.38,
  }),
  edge: Object.freeze({
    color: "#e2ebf2",
    opacity: 0.9,
    innerRadius: 0.46,
    outerRadius: 0.53,
  }),
  impact: Object.freeze({
    DIRECT_TARGET: Object.freeze({ color: "#c2410c", emissive: "#fdba74" }),
    CONNECTED_OBJECT: Object.freeze({ color: "#0369a1", emissive: "#7dd3fc" }),
    decision: Object.freeze({ color: "#0f766e", emissive: "#99f6e4" }),
  }),
  stageNightBackground: "#070d16",
});

export type NexoraDataObjectTokenMaterial = Readonly<{
  color: string;
  emissive: string;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
}>;

/**
 * CSV silhouette colors. The Stage background is light in day and near-black at night,
 * so one near-white token disappears on the day Overview.
 */
export function resolveCsvStageShape(theme: "day" | "night"): Readonly<{
  body: string;
  rim: string;
  page: string;
  fold: string;
  rule: string;
}> {
  if (theme === "day") {
    return Object.freeze({
      body: "#1e293b",
      rim: "#0369a1",
      page: "#f8fafc",
      fold: "#64748b",
      rule: "#0f172a",
    });
  }
  return Object.freeze({
    body: "#cbd5e1",
    rim: "#94a3b8",
    page: "#0f172a",
    fold: "#334155",
    rule: "#e2e8f0",
  });
}

export function resolveNexoraDataObjectTokenMaterial(input: {
  readonly impactRole?: "SELECTED_DECISION" | "DIRECT_TARGET" | "CONNECTED_OBJECT";
  readonly decisionDomain?: boolean;
  readonly selected: boolean;
}): NexoraDataObjectTokenMaterial {
  const appearance = NEXORA_DATA_OBJECT_STAGE_APPEARANCE;
  const impact =
    input.impactRole === "DIRECT_TARGET"
      ? appearance.impact.DIRECT_TARGET
      : input.impactRole === "CONNECTED_OBJECT"
        ? appearance.impact.CONNECTED_OBJECT
        : input.decisionDomain
          ? appearance.impact.decision
          : null;
  return Object.freeze({
    color: impact?.color ?? appearance.body.color,
    emissive: impact?.emissive ?? appearance.body.emissive,
    emissiveIntensity: input.selected
      ? appearance.body.selectedEmissiveIntensity
      : appearance.body.emissiveIntensity,
    metalness: appearance.body.metalness,
    roughness: appearance.body.roughness,
  });
}
