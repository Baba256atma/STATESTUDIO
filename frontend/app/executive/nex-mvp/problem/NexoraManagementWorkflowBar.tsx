"use client";

import { useSyncExternalStore } from "react";
import { cockpit } from "@/app/executive/exs1/shell/executiveCockpitTheme";
import {
  NEXORA_MVP_WORKSPACE_KINDS,
  NEXORA_MVP_WORKSPACE_LABELS,
  type NexoraMVPWorkspaceKind,
} from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import {
  getProblemRecordVersion,
  listProblemsByLifecycle,
  subscribeProblemRecords,
} from "@/app/lib/scene-org/problemManagement";

type Props = {
  readonly active: NexoraMVPWorkspaceKind;
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly onSelect: (kind: NexoraMVPWorkspaceKind) => void;
};

function subscribe(listener: () => void): () => void {
  return subscribeProblemRecords(listener);
}

/** Problems awaiting review: PROPOSED in the current Workspace and Deck. Zero is omitted. */
export function activeProblemBadgeCount(workspaceId: string, deckId: string | null): number | null {
  if (!workspaceId || !deckId) return null;
  const listed = listProblemsByLifecycle(workspaceId, deckId, "PENDING");
  if (!listed.ok) return null;
  return listed.value.length;
}

export function NexoraManagementWorkflowBar({ active, workspaceId, deckId, onSelect }: Props) {
  const version = useSyncExternalStore(subscribe, getProblemRecordVersion, getProblemRecordVersion);
  const badge = activeProblemBadgeCount(workspaceId, deckId);
  void version;

  return (
    <div
      data-testid="nexora-management-workflow"
      role="radiogroup"
      aria-label="Management workflow"
      style={{
        display: "flex",
        flex: "0 0 auto",
        alignItems: "stretch",
        justifyContent: "space-around",
        gap: "0.25rem",
        minWidth: 0,
        minHeight: "3.5rem",
        padding: "0 0.75rem",
        background: cockpit.charcoal,
        borderBottom: `1px solid ${cockpit.border}`,
      }}
    >
      {NEXORA_MVP_WORKSPACE_KINDS.map((kind) => {
        const selected = kind === active;
        const count = kind === "problem" && badge != null && badge > 0 ? badge : null;
        return (
          <button
            key={kind}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={count == null ? NEXORA_MVP_WORKSPACE_LABELS[kind] : `${NEXORA_MVP_WORKSPACE_LABELS[kind]}, ${count} awaiting review`}
            data-testid={`nexora-workflow-${kind}`}
            data-active={selected ? "true" : "false"}
            onClick={() => onSelect(kind)}
            style={{
              display: "inline-flex",
              flex: "1 1 0",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.45rem",
              minHeight: "2.75rem",
              border: 0,
              borderBottom: selected ? `3px solid ${cockpit.accent}` : "3px solid transparent",
              padding: "0.35rem 0.5rem",
              font: "inherit",
              fontSize: "0.95rem",
              color: selected ? cockpit.text : cockpit.muted,
              background: "transparent",
              cursor: "pointer",
            }}
          >
            <WorkflowIcon kind={kind} />
            {NEXORA_MVP_WORKSPACE_LABELS[kind]}
            {count != null ? (
              <span
                data-testid="nexora-workflow-problem-badge"
                style={{
                  minWidth: "1.15rem",
                  padding: "0 0.35rem",
                  borderRadius: "999px",
                  background: "#E11D48",
                  color: "#fff",
                  fontSize: "0.72rem",
                  lineHeight: 1.45,
                }}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function WorkflowIcon({ kind }: { readonly kind: NexoraMVPWorkspaceKind }) {
  const common = { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true as const };
  if (kind === "problem") return <svg {...common}><path d="M10 3.2 17.2 16H2.8L10 3.2z" /><path d="M10 8v3.2" /><circle cx="10" cy="13.6" r="0.6" fill="currentColor" /></svg>;
  if (kind === "scenario") return <svg {...common}><path d="M4 6.5 10 3.5l6 3v7l-6 3-6-3v-7z" /><path d="M4 6.5 10 9.5 16 6.5M10 9.5V16.5" /></svg>;
  if (kind === "decision") return <svg {...common}><path d="M10 3v4M7 4h6M5 8h10l-1.4 6.2H6.4L5 8zM8 16.5h4" /></svg>;
  if (kind === "execution") return <svg {...common}><path d="M4 11.5 10 3.5l6 8h-3.2V16.5H7.2V11.5H4z" /></svg>;
  return <svg {...common}><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="11" y="3" width="6" height="6" rx="1" /><rect x="3" y="11" width="6" height="6" rx="1" /><rect x="11" y="11" width="6" height="6" rx="1" /></svg>;
}
