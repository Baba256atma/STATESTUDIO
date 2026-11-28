import assert from "node:assert/strict";
import test from "node:test";

import {
  clampStageCardPosition,
  closeStageCard,
  focusStageCard,
  maximizeStageCard,
  minimizeStageCard,
  moveStageCard,
  openStageCard,
  reconcileStageCardViewport,
  restoreStageCard,
  retainStageCards,
  stageCardHeaderDragAllowed,
  stageCardId,
} from "./stageCardWindow.ts";

const scopeA = "company-a|executive|";
const scopeB = "company-b|executive|";
const projectScope = "company-c|production|";
const manufacturing = "demo_workspace|executive|manufacturing";
const projectDemo = "demo_workspace|executive|project";
const viewport = Object.freeze({ width: 1024, height: 768 });

test("close hides the card and leaves object identity in the presentation record", () => {
  const opened = openStageCard([], { scopeKey: scopeA, objectId: "csv:production" });
  const closed = closeStageCard(opened, opened[0]!.cardId);
  assert.equal(closed[0]?.open, false);
  assert.equal(closed[0]?.objectId, "csv:production");
  assert.equal(closed[0]?.scopeKey, scopeA);
  const reopened = openStageCard(closed, { scopeKey: scopeA, objectId: "csv:production" });
  assert.equal(reopened.find((card) => card.objectId === "csv:production")?.open, true);
});

test("minimize and restore keep the normal position", () => {
  const opened = moveStageCard(
    openStageCard([], { scopeKey: scopeA, objectId: "csv:production" }),
    stageCardId(scopeA, "csv:production"),
    { x: 180, y: 96 },
    viewport,
  );
  const minimized = minimizeStageCard(opened, opened[0]!.cardId);
  assert.equal(minimized[0]?.status, "minimized");
  assert.deepEqual(minimized[0]?.normalPosition, { x: 180, y: 96 });
  const restored = restoreStageCard(minimized, minimized[0]!.cardId);
  assert.equal(restored[0]?.status, "normal");
  assert.deepEqual(restored[0]?.position, { x: 180, y: 96 });
});

test("maximize restores the previous normal position and drag does not apply while maximized", () => {
  const opened = moveStageCard(
    openStageCard([], { scopeKey: scopeA, objectId: "csv:production" }),
    stageCardId(scopeA, "csv:production"),
    { x: 40, y: 50 },
    viewport,
  );
  const maximized = maximizeStageCard(opened, opened[0]!.cardId);
  assert.equal(maximized[0]?.status, "maximized");
  const dragged = moveStageCard(maximized, maximized[0]!.cardId, { x: 400, y: 400 }, viewport);
  assert.deepEqual(dragged[0]?.position, { x: 40, y: 50 });
  const restored = restoreStageCard(dragged, dragged[0]!.cardId);
  assert.equal(restored[0]?.status, "normal");
  assert.deepEqual(restored[0]?.position, { x: 40, y: 50 });
});

test("drag changes card coordinates and clamps the header into the viewport", () => {
  const opened = openStageCard([], { scopeKey: scopeA, objectId: "csv:production" });
  const moved = moveStageCard(opened, opened[0]!.cardId, { x: 5000, y: -20 }, viewport);
  assert.deepEqual(moved[0]?.position, clampStageCardPosition({ x: 5000, y: -20 }, viewport));
  assert.equal(moved[0]?.position.x <= viewport.width - 44, true);
  assert.equal(moved[0]?.position.y, 0);
  const resized = reconcileStageCardViewport(moved, { width: 800, height: 600 });
  assert.equal(resized[0]!.position.x <= 800 - 44, true);
});

test("overview does not close cards, and a second object stacks above the first", () => {
  const first = openStageCard([], { scopeKey: scopeA, objectId: "csv:production" });
  const both = openStageCard(first, { scopeKey: scopeA, objectId: "org:cost" });
  assert.equal(both.filter((card) => card.open).length, 2);
  assert.equal(both[both.length - 1]?.objectId, "org:cost");
  assert.equal(both[both.length - 1]!.zIndex > both[0]!.zIndex, true);
  const focused = focusStageCard(both, both[0]!.cardId);
  assert.equal(focused[focused.length - 1]?.objectId, "csv:production");
});

test("workspace, deck, and demo profile scopes do not share cards", () => {
  const cards = openStageCard(
    openStageCard([], { scopeKey: scopeA, objectId: "csv:production" }),
    { scopeKey: manufacturing, objectId: "csv:production" },
  );
  assert.equal(retainStageCards(cards, { scopeKey: scopeB, objectIds: ["csv:production"] }).length, 0);
  assert.equal(retainStageCards(cards, { scopeKey: projectScope, objectIds: ["csv:production"] }).length, 0);
  assert.equal(retainStageCards(cards, { scopeKey: projectDemo, objectIds: ["csv:production"] }).length, 0);
  const manufacturingCards = retainStageCards(cards, { scopeKey: manufacturing, objectIds: ["csv:production"] });
  assert.equal(manufacturingCards.length, 1);
  assert.equal(manufacturingCards[0]?.scopeKey, manufacturing);
  assert.equal(retainStageCards(manufacturingCards, { scopeKey: manufacturing, objectIds: [] }).length, 0);
});

test("header drag ignores controls and form fields", () => {
  assert.equal(stageCardHeaderDragAllowed("strong"), true);
  assert.equal(stageCardHeaderDragAllowed("BUTTON"), false);
  assert.equal(stageCardHeaderDragAllowed("select"), false);
  assert.equal(stageCardHeaderDragAllowed("input"), false);
  assert.equal(stageCardHeaderDragAllowed("textarea"), false);
});
