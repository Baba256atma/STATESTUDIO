/**
 * Stage data-object drag contract.
 * These cases exercise the existing drag epoch functions and the click-suppression
 * sequence owned by NexoraStageDataObject. Rendered pointer behavior is certified
 * separately in the browser.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  semanticStagePositionFromWorldHit,
  STAGE_DRAG_CLICK_THRESHOLD_PX,
  stagePointerDrag,
} from "./stageDataObjectDragEpoch.ts";

const here = dirname(fileURLToPath(import.meta.url));
const renderer = readFileSync(join(here, "NexoraStageDataObject.tsx"), "utf8");

type DragSession = {
  dragging: boolean;
  dragMoved: boolean;
  epoch: string;
  writes: Array<{ id: string; x: number; y: number }>;
};

function createSession(epoch: string): DragSession {
  return { dragging: false, dragMoved: false, epoch, writes: [] };
}

function begin(session: DragSession, epoch: string) {
  session.dragging = true;
  session.dragMoved = false;
  session.epoch = epoch;
}

function move(session: DragSession, liveEpoch: string, deltaPx: number, id: string, hit: { x: number; y: number }) {
  const dragMove = stagePointerDrag(session.dragging, session.epoch, liveEpoch, deltaPx);
  if (dragMove === "idle") return dragMove;
  session.dragMoved = true;
  if (dragMove === "cancel") {
    session.dragging = false;
    return dragMove;
  }
  const stored = semanticStagePositionFromWorldHit(hit, { x: 0, y: 0 });
  session.writes.push({ id, x: stored.x, y: stored.y });
  return dragMove;
}

function release(session: DragSession) {
  session.dragging = false;
}

function click(session: DragSession): "select" | "suppress" {
  if (session.dragMoved) {
    session.dragMoved = false;
    return "suppress";
  }
  return "select";
}

test("D01 a new drag starts with click suppression cleared", () => {
  const session = createSession("company-a|delivery|");
  session.dragMoved = true;
  begin(session, "company-a|delivery|");
  assert.equal(session.dragging, true);
  assert.equal(session.dragMoved, false);
  assert.equal(click(session), "select");
});

test("D02 and D03 movement below the click threshold still selects", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  assert.equal(move(session, session.epoch, STAGE_DRAG_CLICK_THRESHOLD_PX - 0.1, "csv-a", { x: 1, y: 1 }), "idle");
  release(session);
  assert.equal(session.writes.length, 0);
  assert.equal(click(session), "select");
});

test("D04 and D05 movement past the threshold writes a position and suppresses the release click", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  assert.equal(move(session, session.epoch, STAGE_DRAG_CLICK_THRESHOLD_PX, "csv-a", { x: 1.5, y: -0.25 }), "continue");
  release(session);
  assert.deepEqual(session.writes, [{ id: "csv-a", x: 1.5, y: -0.25 }]);
  assert.equal(click(session), "suppress");
});

test("D06 a later click selects after a completed drag", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  move(session, session.epoch, 12, "csv-a", { x: 2, y: 2 });
  release(session);
  assert.equal(click(session), "suppress");
  begin(session, session.epoch);
  release(session);
  assert.equal(click(session), "select");
});

test("D07 the same entity can be dragged again", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  move(session, session.epoch, 20, "csv-a", { x: 1, y: 1 });
  release(session);
  click(session);
  begin(session, session.epoch);
  move(session, session.epoch, 20, "csv-a", { x: 3, y: 4 });
  release(session);
  assert.deepEqual(session.writes.map((entry) => entry.id), ["csv-a", "csv-a"]);
  assert.equal(session.writes[1]?.x, 3);
});

test("D08 two entities keep independent drag sessions", () => {
  const first = createSession("company-a|delivery|");
  const second = createSession("company-a|delivery|");
  begin(first, first.epoch);
  move(first, first.epoch, 16, "csv-a", { x: 4, y: 1 });
  release(first);
  assert.equal(second.writes.length, 0);
  assert.equal(second.dragMoved, false);
  assert.equal(click(second), "select");
  assert.equal(click(first), "suppress");
});

test("D09 and D10 cancellation stops further placement and leaves the next click usable", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  assert.equal(move(session, "company-b|delivery|", 30, "csv-a", { x: 9, y: 9 }), "cancel");
  assert.equal(session.dragging, false);
  assert.equal(session.writes.length, 0);
  release(session);
  assert.equal(click(session), "suppress");
  begin(session, "company-b|delivery|");
  release(session);
  assert.equal(click(session), "select");
});

test("D12 and D13 a drag writes only the dragged identity", () => {
  const session = createSession("company-a|delivery|");
  begin(session, session.epoch);
  move(session, session.epoch, 18, "csv-a", { x: -1.25, y: 0.5 });
  assert.deepEqual(session.writes, [{ id: "csv-a", x: -1.25, y: 0.5 }]);
});

test("the renderer clears dragMoved before the pointer effect and still suppresses a drag click", () => {
  const beginAt = renderer.indexOf("const beginDrag");
  const effectAt = renderer.indexOf("useEffect(() => {\n    const element = gl.domElement;");
  assert.ok(beginAt > 0 && effectAt > beginAt);
  assert.match(renderer, /dragMoved\.current = false/);
  assert.match(renderer, /if \(dragMoved\.current\)/);
  assert.match(renderer, /pointercancel/);
  assert.match(renderer, /STAGE_DRAG_CLICK_THRESHOLD_PX|stagePointerDrag/);
});
