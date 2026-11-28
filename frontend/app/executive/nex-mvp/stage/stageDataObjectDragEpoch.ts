/** A drag continues only while the Stage spatial identity captured at pointer-down is still current. */
export function dragContinues(capturedEpoch: string, liveEpoch: string): boolean {
  return capturedEpoch === liveEpoch;
}

export type StageDragMove = "idle" | "cancel" | "continue";

/** Pointer movement follows the captured epoch. A Workspace, Deck, or demo change cancels the drag. */
export function stageDragMove(dragging: boolean, capturedEpoch: string, liveEpoch: string): StageDragMove {
  if (!dragging) return "idle";
  return dragContinues(capturedEpoch, liveEpoch) ? "continue" : "cancel";
}

/** A click stays below this screen distance. Placement is unchanged until a real drag. */
export const STAGE_DRAG_CLICK_THRESHOLD_PX = 4;

/**
 * Clicks select. Only a pointer that has moved past the click threshold
 * may write a new Stage position, and only while the captured epoch is current.
 */
export function stagePointerDrag(
  dragging: boolean,
  capturedEpoch: string,
  liveEpoch: string,
  pointerDeltaPx: number,
): StageDragMove {
  const move = stageDragMove(dragging, capturedEpoch, liveEpoch);
  if (move !== "continue") return move;
  return pointerDeltaPx >= STAGE_DRAG_CLICK_THRESHOLD_PX ? "continue" : "idle";
}

/**
 * The Stage body is placed in the offset group's local plane.
 * A camera ray hits that plane in world space, so the visual offset
 * has to be removed before the position is stored.
 */
export function semanticStagePositionFromWorldHit(
  hit: Readonly<{ x: number; y: number }>,
  presentationOffset: Readonly<{ x: number; y: number }>,
): Readonly<{ x: number; y: number; z: 0 }> {
  return Object.freeze({
    x: hit.x - presentationOffset.x,
    y: hit.y - presentationOffset.y,
    z: 0 as const,
  });
}
