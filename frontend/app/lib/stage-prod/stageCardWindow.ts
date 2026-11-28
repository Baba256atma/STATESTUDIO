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
  return stack([...cards.filter((card) => card.cardId !== cardId), next]);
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
  return stack(cards.map((card) => card.cardId === cardId
    ? Object.freeze({ ...card, open: true, status: "normal", position: card.normalPosition })
    : card));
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
