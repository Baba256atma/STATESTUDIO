"use client";

import { useState, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  createDecisionGoal,
  decisionDomainRevision,
  listDecisionGoals,
  renameDecisionGoal,
  subscribeDecisionDomain,
} from "@/app/lib/scene-org/canonicalDecisionDomain";
import { listDeckCanonicalObjects, subscribeCanonicalObjects, canonicalObjectRevision } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { getCanonicalObjectKpiSelection, subscribeCanonicalObjectKpiSelections, listCanonicalObjectKpiSelectionRecords } from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { listActiveDeckGoalKpiRelationships } from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "@/app/lib/data-reality/canonicalObjectKpiGuidance";
import { coordinateWorkspaceMutation, WORKSPACE_UNAVAILABLE_MESSAGE } from "@/app/lib/workspace/workspaceAuthorityFence";
import { ensureHostedBusinessHydrated, hostedBusinessSaveMessage, persistHostedBusinessIfRequired } from "@/app/lib/workspace-auth/hostedBusinessClient";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly deckName: string | null;
  readonly onReturnOverview: () => void;
  readonly onOpenKpi: (canonicalObjectId: string) => void;
  readonly onOpenObject: (canonicalObjectId: string) => void;
  readonly onOpenEvidence: () => void;
  readonly onSelectGoal?: (goalId: string) => void;
  readonly selectedGoalId?: string | null;
};

const fieldStyle = {
  width: "100%",
  font: "inherit",
  fontSize: 14,
  padding: "8px 10px",
  border: `1px solid ${cockpit.border}`,
  borderRadius: 8,
  background: "var(--nx-bg-control)",
  color: cockpit.text,
} as const;

export function NexoraExecutiveGoalsPanel({
  workspaceId,
  deckId,
  deckName,
  onReturnOverview,
  onOpenKpi,
  onOpenObject,
  onOpenEvidence,
  onSelectGoal,
  selectedGoalId = null,
}: Props) {
  useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  useSyncExternalStore(subscribeCanonicalObjects, canonicalObjectRevision, () => 0);
  useSyncExternalStore(subscribeCanonicalObjectKpiSelections, () => listCanonicalObjectKpiSelectionRecords(workspaceId).length, () => 0);
  const goals = listDecisionGoals(workspaceId, deckId).filter((goal) => goal.lifecycleStatus === "ACTIVE");
  const objects = listDeckCanonicalObjects(workspaceId, deckId);
  const evidence = readWorkspaceProductionMetricEvidence(workspaceId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const persist = (action: () => { ok: boolean; reason?: string }, success: string) => {
    if (busy) return;
    setBusy(true);
    void coordinateWorkspaceMutation({ workspaceId }, async () => {
      const hydrated = await ensureHostedBusinessHydrated(workspaceId);
      if (hydrated !== "local" && hydrated !== "installed" && hydrated !== "conflict") {
        setMessage(hostedBusinessSaveMessage(hydrated === "legacy-pending" ? "legacy-pending" : hydrated === "schema-unavailable" ? "management_schema_unavailable" : hydrated === "stale" ? "stale" : "unavailable"));
        return;
      }
      const result = action();
      if (!result.ok) {
        setMessage(result.reason === "invalid-name" ? "Enter a Goal name." : "The Goal was not saved.");
        return;
      }
      const persisted = await persistHostedBusinessIfRequired(workspaceId);
      setMessage(persisted.ok ? success : hostedBusinessSaveMessage(persisted.error));
      if (persisted.ok) {
        setName("");
        setDescription("");
        setEditingId(null);
      }
    }).catch(() => setMessage(WORKSPACE_UNAVAILABLE_MESSAGE)).finally(() => setBusy(false));
  };

  return (
    <section
      data-testid="nexora-executive-goals"
      style={{ display: "flex", flexDirection: "column", gap: 14, padding: "16px 18px", minWidth: 0, minHeight: 0, flex: "1 1 auto", overflow: "auto" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 28, color: cockpit.text }}>Goals & OKRs</h1>
          <p style={{ margin: "6px 0 0", color: cockpit.muted, fontSize: 14 }}>
            {deckName ? `${deckName} Deck` : "Current Deck"} · Goals use the existing Decision Goal records. OKR scoring is not available here.
          </p>
        </div>
        <button type="button" data-testid="nexora-goals-return-overview" onClick={onReturnOverview} style={quietButton}>
          Return to Overview
        </button>
      </div>

      {goals.length === 0 ? (
        <p data-testid="nexora-goals-empty" style={{ margin: 0, color: cockpit.textSoft }}>
          No Goal is stored for this Deck yet. Create a Goal to track the management result you want.
        </p>
      ) : goals.map((goal) => {
        const links = listActiveDeckGoalKpiRelationships({ workspaceId, deckId }).filter((link) => link.goalId === goal.goalId);
        return (
          <article
            key={goal.goalId}
            data-testid={`nexora-goals-record-${goal.goalId}`}
            data-selected={selectedGoalId === goal.goalId ? "true" : "false"}
            onClick={() => onSelectGoal?.(goal.goalId)}
            style={{ border: `1px solid ${selectedGoalId === goal.goalId ? cockpit.accent : cockpit.border}`, borderRadius: 12, padding: 14, background: "var(--nx-bg-panel)", cursor: onSelectGoal ? "pointer" : "default" }}
          >
            {editingId === goal.goalId ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  persist(() => renameDecisionGoal({ workspaceId, deckId, goalId: goal.goalId, name: editName }), "Goal saved.");
                }}
                style={{ display: "grid", gap: 8 }}
              >
                <label style={{ fontSize: 13, color: cockpit.muted }}>Goal name</label>
                <input data-testid="nexora-goals-edit-name" value={editName} onChange={(event) => setEditName(event.target.value)} style={fieldStyle} />
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="submit" data-testid="nexora-goals-save" disabled={busy} style={primaryButton}>Save Goal</button>
                  <button type="button" onClick={() => setEditingId(null)} style={quietButton}>Cancel</button>
                </div>
              </form>
            ) : (
              <>
                <h2 style={{ margin: 0, fontSize: 20, color: cockpit.text }}>{goal.name}</h2>
                {goal.description ? <p style={{ margin: "8px 0 0", color: cockpit.textSoft }}>{goal.description}</p> : null}
                <button type="button" data-testid="nexora-goals-edit" onClick={() => { setEditingId(goal.goalId); setEditName(goal.name); }} style={{ ...quietButton, marginTop: 10 }}>
                  Edit Goal
                </button>
              </>
            )}
            <h3 style={{ margin: "14px 0 6px", fontSize: 13, letterSpacing: "0.06em", textTransform: "uppercase", color: cockpit.lowMuted }}>Approved KPIs</h3>
            {links.length === 0 ? <p style={{ margin: 0, color: cockpit.muted }}>No approved KPI is linked to this Goal.</p> : links.map((link) => {
              const assessed = assessCanonicalObjectKpi({ canonicalObjectId: link.canonicalObjectId, kpiId: link.kpiId, evidence });
              const object = objects.find((entry) => entry.canonicalObjectId === link.canonicalObjectId);
              return (
                <div key={`${link.goalId}:${link.kpiId}:${link.canonicalObjectId}`} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
                  <span>{assessed?.name ?? getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === link.kpiId)?.name ?? "KPI"} · {object?.displayName ?? "Object"} · {link.assignment.classification ?? "Unclassified"}</span>
                  <button type="button" onClick={() => onOpenKpi(link.canonicalObjectId)} style={quietButton}>Review KPI</button>
                </div>
              );
            })}
          </article>
        );
      })}

      <section style={{ border: `1px solid ${cockpit.border}`, borderRadius: 12, padding: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16, color: cockpit.text }}>{goals.length === 0 ? "Create Goal" : "Create another Goal"}</h2>
        <p style={{ margin: "6px 0 10px", color: cockpit.muted, fontSize: 13 }}>
          Goals are saved through the existing Decision Goal path. OKR scoring is not available in this destination.
        </p>
        <form
          data-testid="nexora-goals-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            persist(() => createDecisionGoal({ workspaceId, deckId, name, description }), "Goal recorded.");
          }}
          style={{ display: "grid", gap: 8 }}
        >
          <label style={{ fontSize: 13, color: cockpit.muted }}>Goal name</label>
          <input data-testid="nexora-goals-create-name" value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle} />
          <label style={{ fontSize: 13, color: cockpit.muted }}>Description</label>
          <textarea data-testid="nexora-goals-create-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} style={fieldStyle} />
          <button type="submit" data-testid="nexora-goals-create" disabled={busy} style={primaryButton}>Save Goal</button>
        </form>
      </section>

      <section>
        <h2 style={{ margin: "0 0 8px", fontSize: 16, color: cockpit.text }}>Related Objects</h2>
        {objects.length === 0 ? <p style={{ margin: 0, color: cockpit.muted }}>No Objects are assigned to this Deck.</p> : objects.map((object) => {
          const selection = getCanonicalObjectKpiSelection(workspaceId, object.canonicalObjectId);
          return (
            <div key={object.canonicalObjectId} style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
              <span>{object.displayName}{selection?.kpiIds.length ? ` · ${selection.kpiIds.length} approved KPI` : ""}</span>
              <span style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => onOpenObject(object.canonicalObjectId)} style={quietButton}>Open Object</button>
                <button type="button" onClick={onOpenEvidence} style={quietButton}>Review evidence</button>
              </span>
            </div>
          );
        })}
      </section>
      {message ? <p data-testid="nexora-goals-message" role="status" style={{ margin: 0, color: cockpit.text }}>{message}</p> : null}
    </section>
  );
}

const quietButton = {
  border: `1px solid ${cockpit.border}`,
  borderRadius: 8,
  background: "transparent",
  color: cockpit.accent,
  font: "inherit",
  fontSize: 13,
  padding: "6px 10px",
  cursor: "pointer",
} as const;

const primaryButton = {
  ...quietButton,
  background: cockpit.accent,
  color: "#fff",
  border: 0,
} as const;
