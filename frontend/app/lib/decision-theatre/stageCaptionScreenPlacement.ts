/**
 * Screen-space caption placement for manager Stage objects.
 * Persisted object positions stay on stage-plane-xy. This module only
 * decides where the painted caption sits relative to the projected body.
 */

import {
  projectExecutiveStageVisualLayout,
  resolveExecutiveStageObjectScale,
} from "../spatial-presentation/executiveStageObjectExperience.ts";

export const STAGE_CAPTION_GAP_PX = 12 as const;
export const STAGE_CAPTION_MESH_RADIUS = 0.48 as const;

export type StageCaptionRect = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

export type StageCaptionPlacement = Readonly<{
  id: string;
  rect: StageCaptionRect;
  side: "top-right" | "top";
  /** Nearest edge gap to the owner body. Negative when the rectangles overlap. */
  gapToBody: number;
  lifted: boolean;
}>;

export function dataObjectGroupScale(
  sourceType: string,
  presentationScale: number,
  organizational: boolean,
  objectCount = 1,
  selected = false,
): number {
  const family = sourceType === "csv" ? 0.86 : organizational ? 1.08 : 1;
  const adaptive = organizational
    ? resolveExecutiveStageObjectScale({ objectCount, selected })
    : 1;
  return presentationScale * family * adaptive;
}

export function estimateCaptionCssSize(primary: string, secondary: string): Readonly<{ width: number; height: number }> {
  const longest = Math.max(primary.length, secondary.length, 1);
  return Object.freeze({
    width: Math.ceil(longest * 6.7 + 18),
    height: 52,
  });
}

export function stageCaptionEdgeGap(a: StageCaptionRect, b: StageCaptionRect): number {
  const gapX = Math.max(b.left - (a.left + a.width), a.left - (b.left + b.width));
  const gapY = Math.max(b.top - (a.top + a.height), a.top - (b.top + b.height));
  if (gapX < 0 && gapY < 0) return Math.max(gapX, gapY);
  if (gapX < 0) return gapY;
  if (gapY < 0) return gapX;
  return Math.hypot(gapX, gapY);
}

function overlaps(a: StageCaptionRect, b: StageCaptionRect, pad = 0): boolean {
  return stageCaptionEdgeGap(a, {
    left: b.left - pad,
    top: b.top - pad,
    width: b.width + pad * 2,
    height: b.height + pad * 2,
  }) < 0;
}

function inside(rect: StageCaptionRect, viewport: StageCaptionRect, pad = 4): boolean {
  return rect.left >= viewport.left + pad
    && rect.top >= viewport.top + pad
    && rect.left + rect.width <= viewport.left + viewport.width - pad
    && rect.top + rect.height <= viewport.top + viewport.height - pad;
}

function candidate(
  body: StageCaptionRect,
  width: number,
  height: number,
  side: "top-right" | "top",
  gap: number,
  lift: number,
): StageCaptionRect {
  const top = body.top - gap - height - lift;
  const left = side === "top"
    ? body.left + body.width / 2 - width / 2
    : body.left + body.width * 0.42;
  return { left, top, width, height };
}

export function layoutStageCaptions(input: Readonly<{
  items: readonly {
    id: string;
    body: StageCaptionRect;
    captionWidth: number;
    captionHeight: number;
    selected: boolean;
  }[];
  obstacles: readonly StageCaptionRect[];
  viewport: StageCaptionRect;
}>): readonly StageCaptionPlacement[] {
  const order = [...input.items].sort((left, right) => {
    if (left.selected !== right.selected) return left.selected ? -1 : 1;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
  const placed: StageCaptionPlacement[] = [];
  const blockers = [...input.obstacles];
  for (const item of order) {
    const lifts = [0, 16, 36, 56, 80, 108, 140, 176];
    const sides = ["top-right", "top"] as const;
    let chosen: StageCaptionRect | null = null;
    let chosenSide: "top-right" | "top" = "top-right";
    let chosenLift = 0;
    let chosenRank = Number.POSITIVE_INFINITY;
    const shifts = [0, 32, -32, 64, -64, 96, -96, 128, -128, 160, -160];
    for (const lift of lifts) {
      for (const side of sides) {
        for (const shift of shifts) {
          const base = candidate(item.body, item.captionWidth, item.captionHeight, side, STAGE_CAPTION_GAP_PX, lift);
          const rect = { ...base, left: base.left + shift };
          const hits = blockers.some((obstacle) => overlaps(rect, obstacle, 2))
            || placed.some((other) => overlaps(rect, other.rect, 2))
            || order.some((other) => other.id !== item.id && overlaps(rect, other.body, 2));
          if (hits || !inside(rect, input.viewport)) continue;
          const gap = stageCaptionEdgeGap(rect, item.body);
          const rank = (gap > 14 ? 1000 + gap : gap) + lift * 0.01 + Math.abs(shift) * 0.001 + (side === "top" ? 0.0001 : 0);
          if (rank >= chosenRank) continue;
          chosen = rect;
          chosenSide = side;
          chosenLift = lift;
          chosenRank = rank;
        }
      }
    }
    if (!chosen) {
      chosen = candidate(item.body, item.captionWidth, item.captionHeight, "top", STAGE_CAPTION_GAP_PX, 0);
      chosenSide = "top";
      const shiftX = Math.max(input.viewport.left + 4, Math.min(chosen.left, input.viewport.left + input.viewport.width - chosen.width - 4));
      const shiftY = Math.max(input.viewport.top + 4, chosen.top);
      chosen = { ...chosen, left: shiftX, top: shiftY };
    }
    const placement: StageCaptionPlacement = Object.freeze({
      id: item.id,
      rect: Object.freeze(chosen),
      side: chosenSide,
      gapToBody: stageCaptionEdgeGap(chosen, item.body),
      lifted: chosenLift > 0,
    });
    placed.push(placement);
    blockers.push(chosen);
  }
  return Object.freeze(placed);
}

const STAGE_ROW_Y = 0;
const STAGE_ROW_SPACING = 2.1;
const STAGE_SLOT_CLEARANCE = 1.85;
const DUPLICATE_SLOT_EPSILON = 0.05;

type StagePoint = { x: number; y: number };

function sameAutomaticSlot(left: StagePoint, right: StagePoint): boolean {
  return Math.hypot(left.x - right.x, left.y - right.y) < DUPLICATE_SLOT_EPSILON;
}

function slotTaken(point: StagePoint, occupied: readonly StagePoint[]): boolean {
  return occupied.some((other) => Math.hypot(other.x - point.x, other.y - point.y) < STAGE_SLOT_CLEARANCE);
}

function rowPositions(
  ids: readonly string[],
  occupied: readonly StagePoint[],
): readonly { id: string; x: number; y: number }[] {
  if (ids.length === 0) return [];
  if (occupied.length === 0) {
    const layout = projectExecutiveStageVisualLayout({ objectIds: ids, layout: "automatic" });
    return ids.map((id) => ({
      id,
      x: layout[id]?.x ?? 0,
      y: layout[id]?.y ?? STAGE_ROW_Y,
    }));
  }
  const taken = occupied.map((point) => ({ x: point.x, y: point.y }));
  const placed: { id: string; x: number; y: number }[] = [];
  const rows = [STAGE_ROW_Y, STAGE_ROW_Y + 1.85, STAGE_ROW_Y + 3.7];
  for (const id of ids) {
    let chosen: StagePoint | null = null;
    for (const y of rows) {
      for (let step = 0; step < 4; step += 1) {
        const point = {
          x: Math.max(-2.7, Math.min(2.7, -2.1 + step * STAGE_ROW_SPACING)),
          y: Math.max(-2.65, Math.min(2.7, y)),
        };
        if (slotTaken(point, taken)) continue;
        chosen = point;
        break;
      }
      if (chosen) break;
    }
    const point = chosen ?? { x: 0, y: STAGE_ROW_Y };
    placed.push({ id, x: point.x, y: point.y });
    taken.push(point);
  }
  return placed;
}

/**
 * One pass owns ordinary Stage positions.
 * Saved manager positions win, including intentional overlaps.
 * Remembered automatic positions are kept when they still belong to that id.
 * A remembered coordinate that already belongs to another object is discarded
 * and placed again. Hidden objects count as occupied, so a later hidden CSV
 * does not reuse the first hidden CSV's slot.
 */
export function stableVisibleStagePositions(input: Readonly<{
  orderedIds: readonly string[];
  visibleIds: readonly string[];
  saved: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  remembered: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
}>): Readonly<{
  positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  remembered: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
}> {
  const positions: Record<string, StagePoint> = {};
  const remembered: Record<string, StagePoint> = {};
  const accepted: StagePoint[] = [];
  const accept = (id: string, x: number, y: number) => {
    positions[id] = { x, y };
    remembered[id] = { x, y };
    accepted.push({ x, y });
  };
  for (const id of input.orderedIds) {
    const saved = input.saved[id];
    if (saved) accept(id, saved.x, saved.y);
  }
  for (const id of input.orderedIds) {
    if (positions[id]) continue;
    const prior = input.remembered[id];
    if (!prior) continue;
    if (accepted.some((point) => sameAutomaticSlot(point, prior))) continue;
    accept(id, prior.x, prior.y);
  }
  const visibleMissing = input.visibleIds.filter((id) => !positions[id]);
  for (const entry of rowPositions(visibleMissing, accepted)) accept(entry.id, entry.x, entry.y);
  const visible = new Set(input.visibleIds);
  const hiddenMissing = input.orderedIds.filter((id) => !visible.has(id) && !positions[id]);
  for (const entry of rowPositions(hiddenMissing, accepted)) accept(entry.id, entry.x, entry.y);
  for (const [id, prior] of Object.entries(input.remembered)) {
    if (remembered[id] || input.orderedIds.includes(id)) continue;
    remembered[id] = { x: prior.x, y: prior.y };
  }
  return Object.freeze({
    positions: Object.freeze(positions),
    remembered: Object.freeze(remembered),
  });
}
