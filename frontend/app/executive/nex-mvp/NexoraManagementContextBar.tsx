"use client";

import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  executiveManagementSubjectTypeLabel,
  type ExecutiveManagementSubject,
} from "@/app/lib/scene-org/executiveManagementSubject";

type Props = {
  readonly companyName: string | null;
  readonly deckName: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly canGoBack: boolean;
  readonly onBack: () => void;
  readonly onClear: () => void;
};

export function NexoraManagementContextBar({
  companyName,
  deckName,
  subject,
  canGoBack,
  onBack,
  onClear,
}: Props) {
  return (
    <div
      data-testid="nexora-management-context-bar"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.85rem",
        minHeight: "2.15rem",
        padding: "0.2rem 0.9rem",
        borderBottom: `1px solid ${cockpit.border}`,
        background: "var(--nx-header-bg)",
        color: cockpit.text,
        fontSize: "0.78rem",
      }}
    >
      <span data-testid="nexora-management-context-company" style={{ color: cockpit.muted }}>
        Company: {companyName ?? "Not selected"}
      </span>
      <span data-testid="nexora-management-context-deck" style={{ color: cockpit.muted }}>
        Deck: {deckName ?? "Not selected"}
      </span>
      <span data-testid="nexora-management-context-subject">
        Selected subject: {subject?.label ?? "None"}
      </span>
      <span data-testid="nexora-management-context-type" style={{ color: cockpit.muted }}>
        Subject type: {subject ? executiveManagementSubjectTypeLabel(subject.entityType) : "None"}
      </span>
      <span style={{ marginLeft: "auto", display: "flex", gap: "0.4rem" }}>
        <button
          type="button"
          data-testid="nexora-management-context-back"
          disabled={!canGoBack}
          onClick={onBack}
          style={buttonStyle(!canGoBack)}
        >
          Back
        </button>
        <button
          type="button"
          data-testid="nexora-management-context-clear"
          disabled={subject == null}
          onClick={onClear}
          style={buttonStyle(subject == null)}
        >
          Clear subject
        </button>
      </span>
    </div>
  );
}

function buttonStyle(disabled: boolean) {
  return {
    border: `1px solid ${cockpit.border}`,
    background: "transparent",
    color: disabled ? cockpit.lowMuted : cockpit.text,
    borderRadius: 8,
    padding: "0.15rem 0.5rem",
    cursor: disabled ? "default" : "pointer",
    font: "inherit",
    fontSize: "0.75rem",
  } as const;
}
