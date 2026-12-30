import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  STAGE_CAPTION_GAP_PX,
  layoutStageCaptions,
  stableVisibleStagePositions,
  stageCaptionEdgeGap,
} from "./stageCaptionScreenPlacement.ts";

test("a single caption sits 12px above its body on the top-right", () => {
  const body = { left: 400, top: 320, width: 64, height: 64 };
  const [placement] = layoutStageCaptions({
    items: [{ id: "org:ap", body, captionWidth: 138, captionHeight: 44, selected: false }],
    obstacles: [],
    viewport: { left: 0, top: 0, width: 1000, height: 700 },
  });
  assert.ok(placement);
  assert.equal(placement.side, "top-right");
  assert.ok(placement.gapToBody >= 8 && placement.gapToBody <= 14, `gap ${placement.gapToBody}`);
  assert.equal(placement.gapToBody, STAGE_CAPTION_GAP_PX);
  assert.ok(placement.rect.left + placement.rect.width > body.left + body.width);
  assert.ok(placement.rect.top + placement.rect.height <= body.top - 8);
});

test("a caption near the right edge stays inside on the top-right or top", () => {
  const body = { left: 860, top: 320, width: 64, height: 64 };
  const [placement] = layoutStageCaptions({
    items: [{ id: "org:ap", body, captionWidth: 180, captionHeight: 44, selected: false }],
    obstacles: [],
    viewport: { left: 0, top: 0, width: 1000, height: 700 },
  });
  assert.ok(placement);
  assert.ok(placement.side === "top-right" || placement.side === "top");
  assert.ok(placement.rect.left >= 0);
  assert.ok(placement.rect.left + placement.rect.width <= 1000);
  assert.ok(placement.gapToBody >= 8);
});

test("nearby objects keep a short caption gap by sliding before they lift", () => {
  const items = [
    { id: "org:left", body: { left: 360, top: 340, width: 56, height: 56 }, captionWidth: 168, captionHeight: 44, selected: false },
    { id: "org:right", body: { left: 470, top: 340, width: 56, height: 56 }, captionWidth: 168, captionHeight: 44, selected: false },
  ];
  const placed = layoutStageCaptions({
    items,
    obstacles: [],
    viewport: { left: 0, top: 0, width: 1100, height: 760 },
  });
  assert.equal(placed.length, 2);
  for (const placement of placed) {
    const owner = items.find((item) => item.id === placement.id)!;
    assert.ok(placement.gapToBody >= 8 && placement.gapToBody <= 36, `${placement.id} gap ${placement.gapToBody}`);
    assert.equal(stageCaptionEdgeGap(placement.rect, owner.body) >= 8, true);
  }
  assert.ok(stageCaptionEdgeGap(placed[0]!.rect, placed[1]!.rect) >= 0);
});

test("captions avoid each other and a solar center obstacle", () => {
  const items = [
    { id: "b", body: { left: 420, top: 300, width: 50, height: 50 }, captionWidth: 160, captionHeight: 44, selected: false },
    { id: "a", body: { left: 470, top: 300, width: 50, height: 50 }, captionWidth: 160, captionHeight: 44, selected: false },
  ];
  const center = { left: 450, top: 240, width: 90, height: 16 };
  const placed = layoutStageCaptions({
    items,
    obstacles: [center],
    viewport: { left: 0, top: 0, width: 1000, height: 700 },
  });
  assert.equal(placed.length, 2);
  assert.ok(stageCaptionEdgeGap(placed[0]!.rect, placed[1]!.rect) >= 0);
  for (const placement of placed) {
    assert.ok(stageCaptionEdgeGap(placement.rect, center) >= 0);
  }
});

test("one visible object keeps the single-object slot when two csvs are hidden", () => {
  const hidden = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a", "csv:b"],
    visibleIds: ["org:ap"],
    saved: {},
    remembered: {},
  });
  assert.deepEqual(hidden.positions["org:ap"], { x: 0, y: 0 });
  const revealed = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a", "csv:b"],
    visibleIds: ["org:ap", "csv:a", "csv:b"],
    saved: {},
    remembered: hidden.remembered,
  });
  assert.deepEqual(revealed.positions["org:ap"], { x: 0, y: 0 });
  assert.deepEqual(revealed.positions["csv:a"], { x: -2.1, y: 0 });
  assert.deepEqual(revealed.positions["csv:b"], { x: 2.1, y: 0 });
  assert.notDeepEqual(revealed.positions["csv:a"], revealed.positions["csv:b"]);
});

test("a CSV imported while hidden does not reuse the previous hidden CSV slot", () => {
  const first = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a"],
    visibleIds: ["org:ap"],
    saved: {},
    remembered: {},
  });
  const second = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a", "csv:b"],
    visibleIds: ["org:ap"],
    saved: {},
    remembered: first.remembered,
  });
  assert.deepEqual(second.positions["org:ap"], { x: 0, y: 0 });
  assert.deepEqual(second.positions["csv:a"], { x: -2.1, y: 0 });
  assert.deepEqual(second.positions["csv:b"], { x: 2.1, y: 0 });
  const revealed = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a", "csv:b"],
    visibleIds: ["org:ap", "csv:a", "csv:b"],
    saved: {},
    remembered: second.remembered,
  });
  assert.deepEqual(revealed.positions["csv:a"], second.positions["csv:a"]);
  assert.deepEqual(revealed.positions["csv:b"], second.positions["csv:b"]);
  assert.deepEqual(revealed.positions["org:ap"], second.positions["org:ap"]);
});

test("duplicated automatic memory is repaired and a saved overlap is kept", () => {
  const repaired = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a", "csv:b"],
    visibleIds: ["org:ap", "csv:a", "csv:b"],
    saved: {},
    remembered: {
      "org:ap": { x: 0, y: -1.72 },
      "csv:a": { x: -2.1, y: -1.72 },
      "csv:b": { x: -2.1, y: -1.72 },
    },
  });
  assert.deepEqual(repaired.positions["org:ap"], { x: 0, y: -1.72 });
  assert.deepEqual(repaired.positions["csv:a"], { x: -2.1, y: -1.72 });
  assert.deepEqual(repaired.positions["csv:b"], { x: 2.1, y: 0 });
  const savedOverlap = stableVisibleStagePositions({
    orderedIds: ["csv:a", "csv:b"],
    visibleIds: ["csv:a", "csv:b"],
    saved: {
      "csv:a": { x: -2.1, y: -1.72 },
      "csv:b": { x: -2.1, y: -1.72 },
    },
    remembered: {},
  });
  assert.deepEqual(savedOverlap.positions["csv:a"], { x: -2.1, y: -1.72 });
  assert.deepEqual(savedOverlap.positions["csv:b"], { x: -2.1, y: -1.72 });
});

test("a saved position is not replaced by automatic placement", () => {
  const placed = stableVisibleStagePositions({
    orderedIds: ["org:ap"],
    visibleIds: ["org:ap"],
    saved: { "org:ap": { x: 1.25, y: -0.4 } },
    remembered: { "org:ap": { x: 0, y: -1.72 } },
  });
  assert.deepEqual(placed.positions["org:ap"], { x: 1.25, y: -0.4 });
});

test("repeated placement does not drift and a clipped caption is pulled inside", () => {
  const body = { left: 960, top: 40, width: 48, height: 48 };
  const input = {
    items: [{ id: "org:edge", body, captionWidth: 140, captionHeight: 44, selected: false }],
    obstacles: [],
    viewport: { left: 0, top: 0, width: 1000, height: 700 },
  };
  const first = layoutStageCaptions(input);
  const second = layoutStageCaptions(input);
  assert.deepEqual(second, first);
  const rect = first[0]!.rect;
  assert.ok(rect.left >= 0);
  assert.ok(rect.top >= 0);
  assert.ok(rect.left + rect.width <= 1000);
  assert.ok(rect.top + rect.height <= 700);
});

test("a saved stage position survives a remembered solar coordinate", () => {
  const stage = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a"],
    visibleIds: ["org:ap", "csv:a"],
    saved: { "org:ap": { x: 2.1, y: -1.72 }, "csv:a": { x: 0, y: -1.72 } },
    remembered: { "org:ap": { x: -1.386, y: 0.8 }, "csv:a": { x: 1.386, y: 0.8 } },
  });
  assert.deepEqual(stage.positions["org:ap"], { x: 2.1, y: -1.72 });
  assert.deepEqual(stage.positions["csv:a"], { x: 0, y: -1.72 });
  const again = stableVisibleStagePositions({
    orderedIds: ["org:ap", "csv:a"],
    visibleIds: ["org:ap", "csv:a"],
    saved: stage.positions,
    remembered: stage.remembered,
  });
  assert.deepEqual(again.positions, stage.positions);
});

test("solar entry does not write ring coordinates into the stage session", () => {
  const shell = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../executive/nex-mvp/NexoraExecutiveShell.tsx"),
    "utf8",
  );
  assert.doesNotMatch(shell, /stageView !== ORGANIZATIONAL_SOLAR_VIEW \|\| solarLayout == null/);
  assert.doesNotMatch(shell, /next\[placement\.canonicalObjectId\] = \{\s*x: placement\.position\.x/);
  assert.match(shell, /proposed: null/);
  assert.match(shell, /onRepositionDataObject=\{stageView === STAGE_PRESENTATION_VIEW/);
  assert.match(shell, /spatialPositions: executivePresentationPositions/);
  assert.match(shell, /stagePositionPlan.positions/);
  assert.match(shell, /hiddenDataSourceIds/);
});
