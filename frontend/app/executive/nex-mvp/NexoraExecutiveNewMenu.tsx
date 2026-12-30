"use client";

import { useId, useRef } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { NexoraExecutiveOverlayMenu } from "./overlay/NexoraExecutiveOverlayMenu";

export type ExecutiveCreateCommand =
  | "company"
  | "project"
  | "goal"
  | "problem"
  | "scenario"
  | "decision"
  | "object"
  | "deck"
  | "import";

type Item = {
  readonly id: ExecutiveCreateCommand;
  readonly label: string;
  readonly available: boolean;
  readonly reason?: string;
};

const COMMANDS: readonly Item[] = Object.freeze([
  { id: "company", label: "New Company", available: true },
  { id: "project", label: "New Project", available: true },
  { id: "goal", label: "New Goal", available: true },
  { id: "problem", label: "New Problem", available: true },
  { id: "scenario", label: "New Scenario", available: true },
  { id: "decision", label: "New Decision", available: true },
  { id: "object", label: "New Object", available: true },
  { id: "deck", label: "New Deck", available: true },
  { id: "import", label: "Import Data", available: true },
]);

type Props = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCommand: (command: ExecutiveCreateCommand) => void;
  readonly collapsed?: boolean;
};

export function NexoraExecutiveNewMenu({ open, onOpenChange, onCommand, collapsed = false }: Props) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="executive-new-button"
        aria-label="+ New"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => onOpenChange(!open)}
        style={{
          width: "100%",
          minHeight: "2.6rem",
          borderRadius: "0.55rem",
          border: 0,
          background: cockpit.accent,
          color: "#fff",
          font: "inherit",
          fontSize: "0.82rem",
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        {collapsed ? "+" : "+ New"}
      </button>
      <NexoraExecutiveOverlayMenu
        open={open}
        onOpenChange={onOpenChange}
        anchorRef={buttonRef}
        id={menuId}
        testId="executive-new-menu"
        role="menu"
        label="Create"
        width={240}
      >
          {COMMANDS.map((item, index) => (
            <div key={item.id}>
              {index === 6 ? <div role="separator" style={{ height: 1, margin: "0.3rem 0.4rem", background: cockpit.border }} /> : null}
              <button
                type="button"
                role="menuitem"
                data-testid={`executive-new-${item.id}`}
                disabled={!item.available}
                aria-disabled={!item.available}
                title={item.reason}
                onClick={() => {
                  if (!item.available) return;
                  onOpenChange(false);
                  onCommand(item.id);
                }}
                style={{
                  display: "flex",
                  width: "100%",
                  minHeight: "2.2rem",
                  alignItems: "center",
                  padding: "0.35rem 0.55rem",
                  border: 0,
                  borderRadius: "0.4rem",
                  background: "transparent",
                  color: item.available ? cockpit.text : cockpit.muted,
                  font: "inherit",
                  fontSize: "0.88rem",
                  textAlign: "left",
                  cursor: item.available ? "pointer" : "not-allowed",
                }}
              >
                {item.label}
              </button>
            </div>
          ))}
      </NexoraExecutiveOverlayMenu>
    </div>
  );
}
