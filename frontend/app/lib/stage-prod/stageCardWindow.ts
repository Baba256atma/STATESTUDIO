/**
 * Session presentation for informational cards floating over the Stage.
 * This is not object placement, CSV data, or a Saved Scene.
 */

export type StageCardWindowStatus = "normal" | "minimized" | "maximized";

export type StageCardPoint = Readonly<{ x: number; y: number }>;

export type StageCardWindow = Readonly<{
  cardId: string;
  scopeKey: string;
  objectId: string;
  open: boolean;
  status: StageCardWindowStatus;
  position: StageCardPoint;
  normalPosition: StageCardPoint;
  zIndex: number;
}>;

export type StageCardViewport = Readonly<{
  width: number;
  height: number;
}>;

const HEADER_REACH = 44;
const STACK_BASE = 20;

export function stageCardId(scopeKey: string, objectId: string): string {
  return `${scopeKey}\0${objectId}`;
}

export function stageCardHeaderDragAllowed(tagName: string): boolean {
  const tag = tagName.toLowerCase();
  return tag !== "button" && tag !== "input" && tag !== "select" && tag !== "textarea" && tag !== "a" && tag !== "option" && tag !== "label";
}

export function clampStageCardPosition(
  position: StageCardPoint,
  viewport: StageCardViewport,
): StageCardPoint {
  const maxX = Math.max(0, viewport.width - HEADER_REACH);
  const maxY = Math.max(0, viewport.height - HEADER_REACH);
  return Object.freeze({
    x: Math.min(Math.max(0, position.x), maxX),
    y: Math.min(Math.max(0, position.y), maxY),
  });
}

function stack(cards: readonly StageCardWindow[]): readonly StageCardWindow[] {
  return Object.freeze(cards.map((card, index) => Object.freeze({
    ...card,
    zIndex: STACK_BASE + index,
  })));
}

function defaultPosition(index: number): StageCardPoint {
  return Object.freeze({ x: 16 + (index % 6) * 28, y: 56 + (index % 6) * 28 });
}

function collapseOtherExpandedCards(
  cards: readonly StageCardWindow[],
  expandedCardId: string,
): readonly StageCardWindow[] {
  return cards.map((card) => {
    if (card.cardId === expandedCardId || !card.open || card.status === "minimized") return card;
    const normalPosition = card.status === "normal" ? card.position : card.normalPosition;
    return Object.freeze({ ...card, open: true, status: "minimized" as const, normalPosition });
  });
}

export function openStageCard(
  cards: readonly StageCardWindow[],
  input: Readonly<{ scopeKey: string; objectId: string }>,
): readonly StageCardWindow[] {
  const cardId = stageCardId(input.scopeKey, input.objectId);
  const existing = cards.find((card) => card.cardId === cardId) ?? null;
  const position = existing?.normalPosition ?? defaultPosition(cards.length);
  const next: StageCardWindow = Object.freeze({
    cardId,
    scopeKey: input.scopeKey,
    objectId: input.objectId,
    open: true,
    status: "normal",
    position,
    normalPosition: position,
    zIndex: STACK_BASE,
  });
  return stack(collapseOtherExpandedCards([...cards.filter((card) => card.cardId !== cardId), next], cardId));
}

export function closeStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
): readonly StageCardWindow[] {
  return stack(cards.map((card) => card.cardId === cardId ? Object.freeze({ ...card, open: false }) : card));
}

export function minimizeStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
): readonly StageCardWindow[] {
  return stack(cards.map((card) => {
    if (card.cardId !== cardId) return card;
    const normalPosition = card.status === "normal" ? card.position : card.normalPosition;
    return Object.freeze({ ...card, open: true, status: "minimized", normalPosition });
  }));
}

export function maximizeStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
): readonly StageCardWindow[] {
  return stack(cards.map((card) => {
    if (card.cardId !== cardId) return card;
    const normalPosition = card.status === "normal" ? card.position : card.normalPosition;
    return Object.freeze({ ...card, open: true, status: "maximized", normalPosition });
  }));
}

export function restoreStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
): readonly StageCardWindow[] {
  return stack(collapseOtherExpandedCards(cards.map((card) => card.cardId === cardId
    ? Object.freeze({ ...card, open: true, status: "normal" as const, position: card.normalPosition })
    : card), cardId));
}

export function moveStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
  position: StageCardPoint,
  viewport: StageCardViewport,
): readonly StageCardWindow[] {
  const next = clampStageCardPosition(position, viewport);
  return stack(cards.map((card) => {
    if (card.cardId !== cardId || card.status === "maximized") return card;
    return Object.freeze({
      ...card,
      position: next,
      normalPosition: card.status === "normal" ? next : card.normalPosition,
    });
  }));
}

export function focusStageCard(
  cards: readonly StageCardWindow[],
  cardId: string,
): readonly StageCardWindow[] {
  const selected = cards.find((card) => card.cardId === cardId);
  if (!selected) return cards;
  return stack([...cards.filter((card) => card.cardId !== cardId), selected]);
}

export function retainStageCards(
  cards: readonly StageCardWindow[],
  input: Readonly<{ scopeKey: string; objectIds: readonly string[] }>,
): readonly StageCardWindow[] {
  return stack(cards.filter((card) => card.scopeKey === input.scopeKey && input.objectIds.includes(card.objectId)));
}

const PARETO_RESERVE_LEFT = 20;
const PARETO_RESERVE_BOTTOM = 72;
const PARETO_RESERVE_MAX_WIDTH = 560;
const PARETO_RESERVE_HEIGHT_RATIO = 0.62;
const EXPANDED_CARD_WIDTH = 352;
const EXPANDED_CARD_HEIGHT = 200;

export type StageCardReservedRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;

export function stageParetoReservedRect(viewport: StageCardViewport): StageCardReservedRect {
  const width = Math.min(PARETO_RESERVE_MAX_WIDTH, Math.max(120, viewport.width - 40));
  const height = Math.min(
    Math.round(viewport.height * PARETO_RESERVE_HEIGHT_RATIO),
    Math.max(0, viewport.height - PARETO_RESERVE_BOTTOM - 8),
  );
  return Object.freeze({
    x: PARETO_RESERVE_LEFT,
    y: Math.max(0, viewport.height - PARETO_RESERVE_BOTTOM - height),
    width,
    height,
  });
}

function expandedCardBox(position: StageCardPoint, viewport: StageCardViewport) {
  return Object.freeze({
    x: position.x,
    y: position.y,
    width: Math.min(EXPANDED_CARD_WIDTH, Math.max(120, viewport.width - 16)),
    height: EXPANDED_CARD_HEIGHT,
  });
}

function boxesOverlap(
  left: Readonly<{ x: number; y: number; width: number; height: number }>,
  right: StageCardReservedRect,
): boolean {
  return left.x < right.x + right.width
    && left.x + left.width > right.x
    && left.y < right.y + right.height
    && left.y + left.height > right.y;
}

function cardFits(
  position: StageCardPoint,
  viewport: StageCardViewport,
  reserved: StageCardReservedRect,
): boolean {
  const box = expandedCardBox(position, viewport);
  return position.x >= 0
    && position.y >= 0
    && position.x + box.width <= viewport.width
    && position.y + box.height <= viewport.height
    && !boxesOverlap(box, reserved);
}

/**
 * Keep an expanded card out of the active Pareto panel.
 * Move it beside or above the reserved area when it fits, and minimize it when it does not.
 */
export function placeStageCardsClearOfChart(
  cards: readonly StageCardWindow[],
  viewport: StageCardViewport,
  chartOpen: boolean,
): readonly StageCardWindow[] {
  if (!chartOpen) return cards;
  const reserved = stageParetoReservedRect(viewport);
  let changed = false;
  const next = cards.map((card) => {
    if (!card.open || card.status === "minimized") return card;
    const width = expandedCardBox(card.position, viewport).width;
    if (card.status === "normal" && cardFits(card.position, viewport, reserved)) return card;
    const above = Object.freeze({ x: card.position.x, y: reserved.y - EXPANDED_CARD_HEIGHT - 8 });
    if (cardFits(above, viewport, reserved)) {
      changed = true;
      return Object.freeze({ ...card, status: "normal" as const, position: above, normalPosition: above });
    }
    const beside = Object.freeze({
      x: reserved.x + reserved.width + 8,
      y: Math.min(card.position.y, Math.max(0, viewport.height - EXPANDED_CARD_HEIGHT)),
    });
    if (beside.x + width <= viewport.width && cardFits(beside, viewport, reserved)) {
      changed = true;
      return Object.freeze({ ...card, status: "normal" as const, position: beside, normalPosition: beside });
    }
    changed = true;
    const normalPosition = card.status === "normal" ? card.position : card.normalPosition;
    return Object.freeze({ ...card, open: true, status: "minimized" as const, normalPosition });
  });
  return changed ? stack(next) : cards;
}

export function reconcileStageCardViewport(
  cards: readonly StageCardWindow[],
  viewport: StageCardViewport,
): readonly StageCardWindow[] {
  return stack(cards.map((card) => {
    const position = clampStageCardPosition(card.position, viewport);
    const normalPosition = clampStageCardPosition(card.normalPosition, viewport);
    return Object.freeze({ ...card, position, normalPosition });
  }));
}
