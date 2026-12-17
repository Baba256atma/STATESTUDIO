"use client";

import { useState, useSyncExternalStore } from "react";

import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { coordinateWorkspaceMutation, WORKSPACE_UNAVAILABLE_MESSAGE } from "@/app/lib/workspace/workspaceAuthorityFence";
import {
  decisionGoalKeyResultRevision,
  listDecisionGoalKeyResults,
  saveDecisionGoalKeyResult,
  subscribeDecisionGoalKeyResults,
} from "@/app/lib/scene-org/decisionGoalKeyResult";
import {
  deckGoalKpiRelationshipRevision,
  listActiveDeckGoalKpiRelationships,
  subscribeDeckGoalKpiRelationships,
} from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { getCanonicalObject } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

type Props = Readonly<{
  workspaceId: string;
  deckId: string;
}>;

/** Explicit save of a baseline, target, and due date for one approved relationship. */
export function NexoraDecisionGoalMeasurableResultForm({ workspaceId, deckId }: Props) {
  useSyncExternalStore(subscribeDeckGoalKpiRelationships, deckGoalKpiRelationshipRevision, () => 0);
  useSyncExternalStore(subscribeDecisionGoalKeyResults, decisionGoalKeyResultRevision, () => 0);
  const relationships = listActiveDeckGoalKpiRelationships({ workspaceId, deckId });
  const [relationshipId, setRelationshipId] = useState("");
  const [baseline, setBaseline] = useState("");
  const [target, setTarget] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (relationships.length === 0) return null;
  const selected = relationships.find((entry) => entry.relationshipId === relationshipId) ?? relationships[0];
  if (!selected) return null;
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === selected.kpiId);
  const objectName = getCanonicalObject(workspaceId, selected.canonicalObjectId)?.displayName ?? selected.canonicalObjectId;
  const baselineNumber = Number(baseline);
  const targetNumber = Number(target);
  const ready = definition != null && baseline.trim() !== "" && target.trim() !== "" && Number.isFinite(baselineNumber) && Number.isFinite(targetNumber) && /^\d{4}-\d{2}-\d{2}$/.test(dueDate);
  const save = () => {
    if (!definition || !ready) return;
    void coordinateWorkspaceMutation({ workspaceId }, () => {
      const result = saveDecisionGoalKeyResult({
        workspaceId,
        deckId,
        goalId: selected.goalId,
        canonicalObjectId: selected.canonicalObjectId,
        kpiId: selected.kpiId,
        baseline: baselineNumber,
        target: targetNumber,
        dueDate,
      });
      setMessage(result.ok ? "Measurable result saved" : result.reason === "same-baseline-and-target" ? "Baseline and target must differ." : "The measurable result was not saved.");
      if (result.ok) setReviewing(false);
    }).catch(() => setMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
  };
  const saved = listDecisionGoalKeyResults({ workspaceId, deckId, goalId: selected.goalId }).some((entry) =>
    entry.canonicalObjectId === selected.canonicalObjectId && entry.kpiId === selected.kpiId);
  return (
    <form
      data-testid="nexora-key-result-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!reviewing) {
          if (baselineNumber === targetNumber) {
            setMessage("Baseline and target must differ.");
            return;
          }
          setReviewing(true);
          setMessage(null);
          return;
        }
        save();
      }}
      style={{ display: "grid", gap: "0.25rem" }}
    >
      <strong style={{ fontSize: "0.68rem" }}>Add measurable result</strong>
      <select data-testid="nexora-key-result-relationship" value={selected.relationshipId} onChange={(event) => { setRelationshipId(event.target.value); setReviewing(false); }}>
        {relationships.map((entry) => {
          const name = getCanonicalObject(workspaceId, entry.canonicalObjectId)?.displayName ?? entry.canonicalObjectId;
          const kpi = getExecutiveOperationsKpiDefinitions().find((item) => item.id === entry.kpiId)?.name ?? entry.kpiId;
          return <option key={entry.relationshipId} value={entry.relationshipId}>{kpi} · {name}</option>;
        })}
      </select>
      <span data-testid="nexora-key-result-unit" style={{ fontSize: "0.62rem", color: cockpit.muted }}>Unit {definition?.unit ?? ""}</span>
      <input data-testid="nexora-key-result-baseline" inputMode="decimal" placeholder="Baseline" value={baseline} onChange={(event) => { setBaseline(event.target.value); setReviewing(false); }} />
      <input data-testid="nexora-key-result-target" inputMode="decimal" placeholder="Target" value={target} onChange={(event) => { setTarget(event.target.value); setReviewing(false); }} />
      <input data-testid="nexora-key-result-due" type="date" aria-label="Due date" value={dueDate} onChange={(event) => { setDueDate(event.target.value); setReviewing(false); }} />
      {reviewing ? (
        <p data-testid="nexora-key-result-review" style={{ margin: 0, fontSize: "0.62rem" }}>
          Review {objectName}: baseline {baselineNumber} {definition?.unit}, target {targetNumber} {definition?.unit}, due {dueDate}.
        </p>
      ) : null}
      <button type="submit" data-testid={reviewing ? "nexora-key-result-save" : "nexora-key-result-review-action"} disabled={!ready}>
        {reviewing ? "Save measurable result" : saved ? "Review updated result" : "Review measurable result"}
      </button>
      {message ? <span data-testid="nexora-key-result-message" style={{ fontSize: "0.62rem" }}>{message}</span> : null}
    </form>
  );
}
