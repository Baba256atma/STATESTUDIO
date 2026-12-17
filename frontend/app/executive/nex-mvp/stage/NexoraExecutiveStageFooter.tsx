"use client";

import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

type Props = {
  readonly sceneName: string | null;
  readonly sceneModified: boolean;
  readonly sceneSaved: boolean;
};

/**
 * Scene identity and the fixed-camera status.
 * The live Stage camera fits itself. This footer does not own a second zoom model.
 */
export function NexoraExecutiveStageFooter({ sceneName, sceneModified, sceneSaved }: Props) {
  const name = sceneName && sceneName.trim().length > 0 ? sceneName : null;
  const saved = Boolean(name) && !sceneModified;
  const status = !name ? "Unsaved scene" : sceneModified ? "Unsaved changes" : "Scene saved";
  return (
    <footer
      data-testid="nexora-stage-footer"
      data-scene-save-notice={sceneSaved ? "confirmed" : "idle"}
      aria-label="Stage scene status"
      style={{
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
        minHeight: "2.75rem",
        padding: "0.35rem 1rem",
        borderTop: `1px solid ${cockpit.border}`,
        background: cockpit.charcoal,
        color: cockpit.textSoft,
        fontSize: "0.84rem",
      }}
    >
      <p style={{ margin: 0, display: "flex", alignItems: "center", gap: "0.55rem", minWidth: 0 }}>
        <span data-testid="nexora-stage-footer-scene" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {name ?? "Unsaved scene"}
        </span>
        {name ? <span aria-hidden="true" style={{ color: cockpit.lowMuted }}>|</span> : null}
        {name ? (
          <span data-testid="nexora-stage-footer-status" style={{ color: saved ? cockpit.success : cockpit.warning, whiteSpace: "nowrap" }}>
            {saved ? "✓ Scene saved" : status}
          </span>
        ) : null}
      </p>
      <p
        data-testid="nexora-stage-footer-camera"
        title="The Stage uses a fixed camera that fits the visible workspace. A separate zoom percentage is not available."
        style={{ margin: 0, color: cockpit.muted, whiteSpace: "nowrap" }}
      >
        Fitted view
      </p>
    </footer>
  );
}
