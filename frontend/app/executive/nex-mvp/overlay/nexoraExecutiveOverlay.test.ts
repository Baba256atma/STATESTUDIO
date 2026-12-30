import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NEXORA_EXECUTIVE_OVERLAY_Z, placeExecutiveOverlay } from "./nexoraExecutiveOverlay.ts";

describe("NEM-UI-02B-R overlay placement", () => {
  it("keeps dropdowns above navigation and below dialogs", () => {
    assert.ok(NEXORA_EXECUTIVE_OVERLAY_Z.dropdown > NEXORA_EXECUTIVE_OVERLAY_Z.navigation);
    assert.ok(NEXORA_EXECUTIVE_OVERLAY_Z.dialog > NEXORA_EXECUTIVE_OVERLAY_Z.dropdown);
    assert.ok(NEXORA_EXECUTIVE_OVERLAY_Z.confirm > NEXORA_EXECUTIVE_OVERLAY_Z.dialog);
  });

  it("opens downward when space exists and stays inside the viewport", () => {
    const box = placeExecutiveOverlay(
      { top: 40, bottom: 80, left: 24, right: 180, width: 156 },
      { width: 1280, height: 800 },
      { width: 280 },
    );
    assert.equal(box.openUp, false);
    assert.ok(box.top >= 80);
    assert.ok(box.left >= 8);
    assert.ok(box.maxHeight <= 420);
  });

  it("opens upward near the bottom edge and shifts away from the right edge", () => {
    const box = placeExecutiveOverlay(
      { top: 740, bottom: 780, left: 1180, right: 1260, width: 80 },
      { width: 1280, height: 800 },
      { width: 280, align: "end" },
    );
    assert.equal(box.openUp, true);
    assert.ok(box.left + box.width <= 1272);
    assert.ok(box.top >= 8);
  });
});
