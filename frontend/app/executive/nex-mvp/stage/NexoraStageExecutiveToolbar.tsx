"use client";

import { useRef, useState } from "react";
import { NexoraExecutiveOverlayMenu } from "../overlay/NexoraExecutiveOverlayMenu";
import {
  EXECUTIVE_STAGE_LAYOUT_OPTIONS,
  type ExecutiveStageLayoutId,
} from "@/app/lib/spatial-presentation/executiveStageObjectExperience";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

type Props = {
  readonly layout: ExecutiveStageLayoutId;
  readonly onLayout: (layout: ExecutiveStageLayoutId) => void;
  readonly focusActive: boolean;
  readonly canFocus: boolean;
  readonly onFocus: () => void;
  readonly onExitFocus: () => void;
  readonly presentationActive: boolean;
  readonly onTogglePresentation: () => void;
  readonly searchQuery: string;
  readonly onSearchQuery: (query: string) => void;
  readonly filter: "all" | "attention" | "missing-evidence";
  readonly onFilter: (filter: "all" | "attention" | "missing-evidence") => void;
};

const buttonStyle = {
  border: `1px solid ${cockpit.border}`,
  borderRadius: cockpit.radius.sm,
  background: "var(--nx-bg-control)",
  color: "var(--nx-text)",
  cursor: "pointer",
  font: "inherit",
  fontSize: "0.78rem",
        minHeight: "1.85rem",
  padding: "0.2rem 0.48rem",
} as const;

export function NexoraStageExecutiveToolbar({
  layout,
  onLayout,
  focusActive,
  canFocus,
  onFocus,
  onExitFocus,
  presentationActive,
  onTogglePresentation,
  searchQuery,
  onSearchQuery,
  filter,
  onFilter,
}: Props) {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const layoutRef = useRef<HTMLButtonElement>(null);
  const selected = EXECUTIVE_STAGE_LAYOUT_OPTIONS.find((option) => option.id === layout);

  return (
    <div
      data-testid="nexora-stage-executive-toolbar"
      style={{ display: "flex", alignItems: "center", gap: "0.32rem", flexWrap: "wrap", minWidth: 0, flex: "1 1 auto" }}
    >
      <div style={{ position: "relative" }}>
        <button
          ref={layoutRef}
          type="button"
          data-testid="nexora-stage-layout-selector"
          aria-haspopup="listbox"
          aria-expanded={layoutOpen}
          title={selected?.description}
          style={buttonStyle}
          onClick={() => setLayoutOpen((open) => !open)}
        >
          Layout · {selected?.label ?? "Automatic"}
        </button>
        <NexoraExecutiveOverlayMenu
          open={layoutOpen}
          onOpenChange={setLayoutOpen}
          anchorRef={layoutRef}
          testId="nexora-stage-layout-menu"
          role="listbox"
          label="Stage layout"
          width={260}
        >
            {EXECUTIVE_STAGE_LAYOUT_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="option"
                aria-selected={option.id === layout}
                data-testid={`nexora-stage-layout-${option.id}`}
                title={option.description}
                onClick={() => {
                  onLayout(option.id);
                  setLayoutOpen(false);
                }}
                style={{
                  ...buttonStyle,
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  marginBottom: "0.2rem",
                  background: option.id === layout ? "var(--nx-accent-soft)" : "transparent",
                }}
              >
                <strong>{option.label}</strong>
                <span style={{ display: "block", color: "var(--nx-muted)", fontSize: "0.72rem" }}>{option.description}</span>
              </button>
            ))}
        </NexoraExecutiveOverlayMenu>
      </div>
      {focusActive ? (
        <button type="button" data-testid="nexora-stage-exit-focus" style={buttonStyle} onClick={onExitFocus}>
          Exit Focus
        </button>
      ) : (
        <button type="button" data-testid="nexora-stage-focus" style={buttonStyle} disabled={!canFocus} onClick={onFocus}>
          Focus
        </button>
      )}
      <button
        type="button"
        data-testid="nexora-stage-presentation"
        style={buttonStyle}
        onClick={onTogglePresentation}
      >
        {presentationActive ? "Exit Presentation" : "Presentation"}
      </button>
      <input
        data-testid="nexora-stage-object-search"
        value={searchQuery}
        onChange={(event) => onSearchQuery(event.target.value)}
        placeholder="Find Object"
        aria-label="Find business Object"
        style={{
          ...buttonStyle,
          minWidth: "7.2rem",
          cursor: "text",
        }}
      />
      <select
        data-testid="nexora-stage-object-filter"
        value={filter}
        aria-label="Object filter"
        onChange={(event) => onFilter(event.target.value as "all" | "attention" | "missing-evidence")}
        style={buttonStyle}
      >
        <option value="all">All Objects</option>
        <option value="attention">Needs attention</option>
        <option value="missing-evidence">Missing evidence</option>
      </select>
    </div>
  );
}
