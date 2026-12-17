"use client";

import { useEffect, useId, useRef } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";

export type ExecutiveCreateCommand =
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
  { id: "goal", label: "New Goal", available: true },
  { id: "problem", label: "New Problem", available: false, reason: "Problem creation is not available yet." },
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
};

export function NexoraExecutiveNewMenu({ open, onOpenChange, onCommand }: Props) {
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, onOpenChange]);

  return (
    <div style={{ position: "relative", width: "100%" }} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.stopPropagation();
        onOpenChange(false);
        buttonRef.current?.focus();
      }
    }}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="executive-new-button"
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
        + New
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          data-testid="executive-new-menu"
          aria-label="Create"
          style={{
            position: "absolute",
            left: "calc(100% + 0.45rem)",
            top: 0,
            zIndex: 80,
            width: "15rem",
            padding: "0.35rem",
            borderRadius: "0.55rem",
            border: `1px solid ${cockpit.border}`,
            background: "#071426",
            boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
          }}
        >
          {COMMANDS.map((item, index) => (
            <div key={item.id}>
              {index === 4 ? <div role="separator" style={{ height: 1, margin: "0.3rem 0.4rem", background: cockpit.border }} /> : null}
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
        </div>
      ) : null}
    </div>
  );
}
