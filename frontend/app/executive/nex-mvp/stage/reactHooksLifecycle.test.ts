import assert from "node:assert/strict";
import test from "node:test";

import {
  causalHandoffDraftForBoundary,
  emptyCausalHandoffDraft,
} from "./NexoraCausalInvestigationView.tsx";
import {
  decisionSelectionForBoundary,
  emptyDecisionSelection,
} from "./NexoraDecisionDomainControls.tsx";
import {
  semanticStagePositionFromWorldHit,
  STAGE_DRAG_CLICK_THRESHOLD_PX,
  stageDragMove,
  stagePointerDrag,
} from "./stageDataObjectDragEpoch.ts";

test("NexoCause keeps a Scenario draft inside one Workspace and Deck", () => {
  const boundary = "company-a\0production";
  const draft = {
    ...emptyCausalHandoffDraft(boundary),
    scenarioName: "Reduce delay",
    intervention: "Add a shift",
    acknowledged: true,
    goalId: "goal-1",
  };
  assert.equal(causalHandoffDraftForBoundary(draft, boundary), draft);
  assert.equal(draft.acknowledged, true);
});

test("NexoCause drops a Scenario draft when Workspace or Deck changes", () => {
  const draft = {
    ...emptyCausalHandoffDraft("company-a\0production"),
    scenarioName: "Reduce delay",
    acknowledged: true,
    proposal: null,
  };
  const otherWorkspace = causalHandoffDraftForBoundary(draft, "company-b\0production");
  const otherDeck = causalHandoffDraftForBoundary(draft, "company-a\0finance");
  assert.equal(otherWorkspace.scenarioName, "");
  assert.equal(otherWorkspace.acknowledged, false);
  assert.equal(otherWorkspace.proposal, null);
  assert.equal(otherDeck.scenarioName, "");
  assert.notEqual(otherDeck.boundary, draft.boundary);
});

test("Decision selection stays while the Workspace and Deck stay the same", () => {
  const boundary = "company-a\0production";
  const selection = { ...emptyDecisionSelection(boundary), selectedId: "scenario-1", message: "Scenario recorded" };
  assert.deepEqual(decisionSelectionForBoundary(selection, boundary), selection);
});

test("Decision selection and status text reset across Workspace and Deck boundaries", () => {
  const selection = {
    ...emptyDecisionSelection("company-a\0production"),
    selectedId: "decision-1",
    message: "Decision approved",
  };
  const otherWorkspace = decisionSelectionForBoundary(selection, "company-b\0production");
  const otherDeck = decisionSelectionForBoundary(selection, "company-a\0finance");
  assert.deepEqual(otherWorkspace, emptyDecisionSelection("company-b\0production"));
  assert.deepEqual(otherDeck, emptyDecisionSelection("company-a\0finance"));
});

test("Stage drag follows the captured spatial epoch and cancels when that identity changes", () => {
  const epoch = "company-a|production|";
  assert.equal(stageDragMove(false, epoch, epoch), "idle");
  assert.equal(stageDragMove(true, epoch, epoch), "continue");
  assert.equal(stageDragMove(true, epoch, "company-b|production|"), "cancel");
  assert.equal(stageDragMove(true, epoch, "company-a|finance|"), "cancel");
  assert.equal(stageDragMove(true, epoch, "company-a|production|manufacturing"), "cancel");
});

test("A click does not write a Stage position, and a drag stores the local plane", () => {
  const epoch = "company-a|production|";
  const offset = { x: -1.25, y: 0.5 };
  const settled = { x: 0.25, y: -1.5 };
  const clickHit = { x: settled.x + offset.x, y: settled.y + offset.y };
  assert.equal(
    stagePointerDrag(true, epoch, epoch, STAGE_DRAG_CLICK_THRESHOLD_PX - 0.1),
    "idle",
  );
  assert.equal(stagePointerDrag(true, epoch, epoch, STAGE_DRAG_CLICK_THRESHOLD_PX), "continue");
  assert.equal(stagePointerDrag(true, epoch, "company-b|production|", 40), "cancel");
  const stored = semanticStagePositionFromWorldHit(clickHit, offset);
  assert.deepEqual(stored, { x: settled.x, y: settled.y, z: 0 });
  const again = semanticStagePositionFromWorldHit(
    { x: stored.x + offset.x, y: stored.y + offset.y },
    offset,
  );
  assert.deepEqual(again, { x: settled.x, y: settled.y, z: 0 });
});
