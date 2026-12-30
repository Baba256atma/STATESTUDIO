"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { NexoraExecutiveOverlayMenu } from "../overlay/NexoraExecutiveOverlayMenu";
import { cockpit } from "@/app/executive/exs1/shell/executiveCockpitTheme";
import {
  type NexoraMVPWorkspaceKind,
} from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import {
  getProblemRecordVersion,
  listProblemsByLifecycle,
  subscribeProblemRecords,
} from "@/app/lib/scene-org/problemManagement";

export type ExecutiveMasterWorkflowDestination =
  | "overview"
  | "problem"
  | "analyze"
  | "scenario"
  | "decision"
  | "execution"
  | "advisor"
  | "stage"
  | "data";

type Props = {
  readonly active: NexoraMVPWorkspaceKind;
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly onSelect: (kind: NexoraMVPWorkspaceKind) => void;
  readonly masterDestination?: ExecutiveMasterWorkflowDestination | null;
  readonly onMasterSelect?: (destination: ExecutiveMasterWorkflowDestination) => void;
  readonly counts?: Readonly<{
    problems?: string | null;
    analysis?: string | null;
    scenarios?: string | null;
    decisions?: string | null;
    execution?: string | null;
  }>;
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

const PRIMARY: readonly { id: ExecutiveMasterWorkflowDestination; label: string }[] = Object.freeze([
  { id: "overview", label: "Overview" },
  { id: "problem", label: "Problem" },
  { id: "analyze", label: "Analyze" },
  { id: "scenario", label: "Scenario" },
  { id: "decision", label: "Decision" },
  { id: "execution", label: "Execution" },
]);

const SECONDARY: readonly ExecutiveMasterWorkflowDestination[] = Object.freeze(["advisor", "stage", "data"]);

export function NexoraManagementWorkflowBar({
  active,
  workspaceId,
  deckId,
  onSelect,
  masterDestination,
  onMasterSelect,
  counts,
}: Props) {
  const version = useSyncExternalStore(subscribe, getProblemRecordVersion, getProblemRecordVersion);
  const badge = activeProblemBadgeCount(workspaceId, deckId);
  void version;
  const current = masterDestination !== undefined
    ? masterDestination
    : (active === "problem" ? "problem" : active === "scenario" ? "scenario" : active === "decision" ? "decision" : active === "execution" ? "execution" : active === "overview" ? "overview" : null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);

  const selectPrimary = (destination: ExecutiveMasterWorkflowDestination) => {
    if (onMasterSelect) {
      onMasterSelect(destination);
      return;
    }
    if (destination === "problem") onSelect("problem");
    else if (destination === "scenario" || destination === "decision" || destination === "execution") onSelect(destination);
    else onSelect("overview");
  };

  return (
    <div
      data-testid="nexora-management-workflow"
      role="radiogroup"
      aria-label="Management workflow"
      style={{
        display: "flex",
        flex: "0 0 auto",
        alignItems: "stretch",
        justifyContent: "center",
        gap: "0.25rem",
        minWidth: 0,
        minHeight: "3.25rem",
        padding: "0 0.75rem",
        background: "var(--nx-header-bg)",
        borderBottom: `1px solid ${cockpit.border}`,
      }}
    >
      {PRIMARY.map((item) => {
        const selected = current === item.id || (item.id === "problem" && active === "problem") || (item.id === active);
        const related = item.id === "problem" ? counts?.problems
          : item.id === "analyze" ? counts?.analysis
            : item.id === "scenario" ? counts?.scenarios
              : item.id === "decision" ? counts?.decisions
                : item.id === "execution" ? counts?.execution
                  : null;
        const count = item.id === "problem" && badge != null && badge > 0 ? badge : null;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={count == null ? item.label : `${item.label}, ${count} awaiting review`}
            data-testid={`nexora-workflow-${item.id}`}
            data-active={selected ? "true" : "false"}
            onClick={() => selectPrimary(item.id)}
            style={workflowButtonStyle(selected)}
          >
            <WorkflowIcon kind={item.id} />
            {item.label}
            {related ? (
              <span data-testid={`nexora-workflow-${item.id}-count`} style={{ fontSize: "0.72rem", color: cockpit.muted }}>
                {related}
              </span>
            ) : null}
            {count != null ? (
              <span
                data-testid="nexora-workflow-problem-badge"
                style={{
                  minWidth: "1.15rem",
                  padding: "0 0.35rem",
                  borderRadius: "999px",
                  background: "var(--nx-risk)",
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
      <div data-testid="nexora-workflow-more" style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <button
          ref={moreRef}
          type="button"
          aria-label="More workflows"
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
          style={{
            ...workflowButtonStyle(current != null && SECONDARY.includes(current)),
            cursor: "pointer",
          }}
        >
          More
        </button>
        <NexoraExecutiveOverlayMenu
          open={moreOpen}
          onOpenChange={setMoreOpen}
          anchorRef={moreRef}
          role="menu"
          label="More workflows"
          width={180}
          align="end"
        >
          {SECONDARY.map((kind) => {
            const selected = current === kind;
            return (
              <button
                key={kind}
                type="button"
                role="menuitem"
                aria-checked={selected}
                data-testid={`nexora-workflow-${kind}`}
                data-active={selected ? "true" : "false"}
                onClick={() => {
                  selectPrimary(kind);
                  setMoreOpen(false);
                }}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  border: 0,
                  background: selected ? cockpit.accentSoft : "transparent",
                  color: cockpit.text,
                  font: "inherit",
                  fontSize: "0.88rem",
                  padding: "0.4rem 0.5rem",
                  cursor: "pointer",
                }}
              >
                {kind === "advisor" ? "Advisor" : kind === "stage" ? "Stage" : "Data"}
              </button>
            );
          })}
        </NexoraExecutiveOverlayMenu>
      </div>
    </div>
  );
}

function workflowButtonStyle(selected: boolean) {
  return {
    display: "inline-flex",
    flex: "0 1 auto",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.45rem",
    minHeight: "2.75rem",
    minWidth: "5.4rem",
    border: 0,
    borderBottom: selected ? `3px solid ${cockpit.accent}` : "3px solid transparent",
    padding: "0.35rem 0.85rem",
    font: "inherit",
    fontSize: "0.95rem",
    color: selected ? cockpit.text : cockpit.muted,
    background: "transparent",
    cursor: "pointer",
  } as const;
}

function WorkflowIcon({ kind }: { readonly kind: ExecutiveMasterWorkflowDestination }) {
  const common = { width: 18, height: 18, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.4, "aria-hidden": true as const };
  if (kind === "problem") return <svg {...common}><path d="M10 3.2 17.2 16H2.8L10 3.2z" /><path d="M10 8v3.2" /><circle cx="10" cy="13.6" r="0.6" fill="currentColor" /></svg>;
  if (kind === "analyze") return <svg {...common}><circle cx="9" cy="9" r="5.2" /><path d="M13 13.2 17 17.2" /></svg>;
  if (kind === "scenario") return <svg {...common}><path d="M4 14.5 10 4.5 16 14.5z" /></svg>;
  if (kind === "decision") return <svg {...common}><path d="M4 10h12M10 4v12" /></svg>;
  if (kind === "execution") return <svg {...common}><path d="M5 10.5 8.5 14 15.5 6" /></svg>;
  if (kind === "advisor") return <svg {...common}><circle cx="10" cy="10" r="6.5" /><path d="M7.5 10.2c.6 1.3 1.6 2 2.5 2s1.9-.7 2.5-2" /><circle cx="8" cy="8.4" r="0.6" fill="currentColor" /><circle cx="12" cy="8.4" r="0.6" fill="currentColor" /></svg>;
  if (kind === "stage") return <svg {...common}><path d="M10 3.2 16.5 7v6L10 16.8 3.5 13V7L10 3.2z" /></svg>;
  if (kind === "data") return <svg {...common}><ellipse cx="10" cy="5.5" rx="6" ry="2.2" /><path d="M4 5.5v9c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v-9" /><path d="M4 10c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2" /></svg>;
  return <svg {...common}><rect x="3" y="3" width="6" height="6" rx="1" /><rect x="11" y="3" width="6" height="6" rx="1" /><rect x="3" y="11" width="6" height="6" rx="1" /><rect x="11" y="11" width="6" height="6" rx="1" /></svg>;
}
