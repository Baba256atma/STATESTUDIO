"use client";

import { useState, useSyncExternalStore } from "react";

import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "@/app/lib/data-reality/canonicalObjectKpiGuidance";
import { getCsvRealDataImportVersion, subscribeCsvRealDataImports } from "@/app/lib/data-reality/csvRealDataImportStore";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import {
  decisionDomainRevision,
  listDecisionGoals,
  subscribeDecisionDomain,
} from "@/app/lib/scene-org/canonicalDecisionDomain";
import {
  canonicalObjectRevision,
  getCanonicalObject,
  subscribeCanonicalObjects,
} from "@/app/lib/scene-org/canonicalObjectRegistry";
import {
  canonicalObjectKpiSelectionRevision,
  subscribeCanonicalObjectKpiSelections,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import {
  deckGoalKpiRelationshipRevision,
  listActiveDeckGoalKpiRelationships,
  subscribeDeckGoalKpiRelationships,
} from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { projectDecisionGoalStageCard } from "@/app/lib/scene-org/decisionGoalStageCard";
import {
  decisionGoalKeyResultRevision,
  listDecisionGoalKeyResults,
  presentDecisionGoalKeyResult,
  subscribeDecisionGoalKeyResults,
} from "@/app/lib/scene-org/decisionGoalKeyResult";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

const REPORTING_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

function progressLabel(progress: number): string {
  const rounded = Math.round(progress * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

function reportingPeriodLabel(period: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(period);
  const month = match ? REPORTING_MONTHS[Number(match[2]) - 1] : undefined;
  return month && match ? `${month} ${match[1]}` : period;
}

type Props = Readonly<{
  workspaceId: string;
  deckId: string;
  onOpenObject: (canonicalObjectId: string) => void;
  onOpenEvidence: (datasetId: string) => void;
  onAskNexora?: (question: string) => void;
}>;

/** Compact read-only Decision Goal summary for the current Deck. */
export function NexoraDecisionGoalStageCard({ workspaceId, deckId, onOpenObject, onOpenEvidence, onAskNexora }: Props) {
  useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  useSyncExternalStore(subscribeDeckGoalKpiRelationships, deckGoalKpiRelationshipRevision, () => 0);
  useSyncExternalStore(subscribeCanonicalObjects, canonicalObjectRevision, () => 0);
  useSyncExternalStore(subscribeCanonicalObjectKpiSelections, canonicalObjectKpiSelectionRevision, () => 0);
  useSyncExternalStore(subscribeCsvRealDataImports, getCsvRealDataImportVersion, () => 0);
  useSyncExternalStore(subscribeDecisionGoalKeyResults, decisionGoalKeyResultRevision, () => 0);
  const [chosenGoalId, setChosenGoalId] = useState("");
  const [open, setOpen] = useState(false);
  const goals = listDecisionGoals(workspaceId, deckId).filter((goal) => goal.lifecycleStatus === "ACTIVE" && goal.deckId === deckId);
  if (goals.length === 0) return null;
  const selected = goals.find((goal) => goal.goalId === chosenGoalId) ?? goals[0];
  if (!selected) return null;
  const relationships = listActiveDeckGoalKpiRelationships({ workspaceId, deckId, }).filter((entry) => entry.goalId === selected.goalId);
  const evidence = readWorkspaceProductionMetricEvidence(workspaceId);
  const catalog = getExecutiveOperationsKpiDefinitions();
  const objects = relationships.flatMap((entry) => {
    const object = getCanonicalObject(workspaceId, entry.canonicalObjectId);
    return object ? [object] : [];
  });
  const assessments = relationships.flatMap((entry) => {
    const assessed = assessCanonicalObjectKpi({
      canonicalObjectId: entry.canonicalObjectId,
      kpiId: entry.kpiId,
      evidence,
    });
    const named = catalog.find((item) => item.id === entry.kpiId);
    if (!assessed || !named) return [];
    return [{ ...assessed, name: named.name, canonicalObjectId: entry.canonicalObjectId }];
  });
  const model = projectDecisionGoalStageCard({
    goal: { goalId: selected.goalId, name: selected.name },
    relationships,
    objects,
    assessments,
  });
  if (!model) return null;
  const savedResults = listDecisionGoalKeyResults({ workspaceId, deckId, goalId: selected.goalId });
  const activeResultKeys = new Set(relationships.map((entry) => `${entry.canonicalObjectId}:${entry.kpiId}`));
  const summaryLine = model.rows.length === 0
    ? "No KPI approved for this goal yet."
    : model.rows.map((row) => `${row.kpiName} · ${row.objectName}`).join("; ");
  return (
    <section
      data-testid="nexora-decision-goal-card"
      data-deck-id={deckId}
      data-goal-id={model.goalId}
      style={{
        flex: "0 1 12rem",
        minWidth: "8rem",
        maxWidth: "12rem",
        border: `1px solid ${cockpit.border}`,
        borderRadius: "0.35rem",
        background: cockpit.panelSoft,
        color: cockpit.text,
        padding: "0.28rem 0.4rem",
      }}
    >
      {goals.length > 1 ? (
        <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.58rem", color: cockpit.lowMuted }}>
          Decision goal
          <select
            data-testid="nexora-decision-goal-card-choice"
            value={selected.goalId}
            onChange={(event) => setChosenGoalId(event.target.value)}
            style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem" }}
          >
            {goals.map((goal) => <option key={goal.goalId} value={goal.goalId}>{goal.name}</option>)}
          </select>
        </label>
      ) : null}
      <button
        type="button"
        data-testid="nexora-decision-goal-card-summary"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        style={{
          display: "grid",
          gap: "0.1rem",
          width: "100%",
          textAlign: "left",
          border: 0,
          background: "transparent",
          color: cockpit.text,
          font: "inherit",
          padding: 0,
          cursor: "pointer",
        }}
      >
        <span data-testid="nexora-decision-goal-card-title" style={{ fontSize: "0.72rem", lineHeight: 1.3 }}>{model.goalName}</span>
        <span data-testid="nexora-decision-goal-card-summary-line" style={{ fontSize: "0.62rem", color: cockpit.muted, lineHeight: 1.3, maxWidth: "12rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{summaryLine}</span>
      </button>
      {onAskNexora ? (
        <button type="button" data-testid="nexora-decision-goal-card-analyze" onClick={() => onAskNexora("Analyze this Goal.")} style={{ marginTop: "0.25rem", font: "inherit", fontSize: "0.62rem" }}>
          Analyze Goal
        </button>
      ) : null}
      {open ? (
        <div data-testid="nexora-decision-goal-card-details" style={{ display: "grid", gap: "0.35rem", marginTop: "0.3rem" }}>
          {model.rows.length === 0 ? (
            <p data-testid="nexora-decision-goal-card-empty" style={{ margin: 0, fontSize: "0.64rem", lineHeight: 1.4 }}>No KPI approved for this goal yet.</p>
          ) : null}
          {model.rows.length === 0 ? savedResults.map((saved) => {
            const presented = presentDecisionGoalKeyResult({ result: saved, relationshipActive: false, current: null, reportingMonth: null });
            if (!presented) return null;
            return (
              <div key={saved.resultId} data-testid={`nexora-key-result-card-${saved.kpiId}`} data-key-result-state={presented.state} style={{ display: "grid", gap: "0.1rem" }}>
                <p style={{ margin: 0, fontSize: "0.62rem" }}>Baseline {presented.baseline} {presented.unit}</p>
                <p style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>This result is not available for tracking.</p>
                <p style={{ margin: 0, fontSize: "0.62rem" }}>Target {presented.target} {presented.unit}</p>
                <p style={{ margin: 0, fontSize: "0.62rem" }}>Due {presented.dueDate}</p>
                <p data-testid={`nexora-key-result-progress-${saved.kpiId}`} style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>Progress is not available.</p>
              </div>
            );
          }) : null}
          {model.rows.length > 0 ? model.rows.map((row) => (
            <article key={`${row.canonicalObjectId}:${row.kpiId}`} data-testid={`nexora-decision-goal-card-row-${row.kpiId}`} data-kpi-value={row.value ?? ""} style={{ display: "grid", gap: "0.15rem" }}>
              <p style={{ margin: 0, fontSize: "0.66rem" }}>{row.kpiName} · {row.objectName}</p>
              <p data-testid={`nexora-decision-goal-card-status-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>{row.evidenceStatus}</p>
              {row.value != null ? (
                <p data-testid={`nexora-decision-goal-card-value-${row.kpiId}`} style={{ margin: 0, fontSize: "0.66rem" }}>
                  {row.value}{row.unit ? ` ${row.unit}` : ""}{row.reportingMonth ? ` · ${reportingPeriodLabel(row.reportingMonth)}` : ""}
                </p>
              ) : null}
              {row.missingInputs.length > 0 ? (
                <p data-testid={`nexora-decision-goal-card-missing-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>
                  Missing input: {row.missingInputs.join(", ")}
                </p>
              ) : null}
              <p data-testid={`nexora-decision-goal-card-reason-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem", lineHeight: 1.4 }}>{row.reason}</p>
              {(() => {
                const saved = savedResults.find((entry) => entry.canonicalObjectId === row.canonicalObjectId && entry.kpiId === row.kpiId);
                const presented = saved ? presentDecisionGoalKeyResult({
                  result: saved,
                  relationshipActive: activeResultKeys.has(`${row.canonicalObjectId}:${row.kpiId}`),
                  current: row.value,
                  reportingMonth: row.reportingMonth,
                }) : null;
                if (!presented) return null;
                return (
                  <div data-testid={`nexora-key-result-card-${row.kpiId}`} data-key-result-state={presented.state} style={{ display: "grid", gap: "0.1rem" }}>
                    <p style={{ margin: 0, fontSize: "0.62rem" }}>Baseline {presented.baseline} {presented.unit}</p>
                    {presented.state === "tracking" && presented.current != null ? (
                      <p data-testid={`nexora-key-result-current-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem" }}>
                        Current {presented.current} {presented.unit}{presented.reportingMonth ? ` · ${reportingPeriodLabel(presented.reportingMonth)}` : ""}
                      </p>
                    ) : (
                      <p style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>
                        {presented.state === "unavailable" ? "This result is not available for tracking." : "Current value is not available."}
                      </p>
                    )}
                    <p style={{ margin: 0, fontSize: "0.62rem" }}>Target {presented.target} {presented.unit}</p>
                    <p style={{ margin: 0, fontSize: "0.62rem" }}>Due {presented.dueDate}</p>
                    {presented.progress != null ? (
                      <p data-testid={`nexora-key-result-progress-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem" }}>Progress {progressLabel(presented.progress)}</p>
                    ) : (
                      <p data-testid={`nexora-key-result-progress-${row.kpiId}`} style={{ margin: 0, fontSize: "0.62rem", color: cockpit.muted }}>Progress is not available.</p>
                    )}
                  </div>
                );
              })()}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                <button type="button" data-testid={`nexora-decision-goal-card-object-${row.canonicalObjectId}`} onClick={() => onOpenObject(row.canonicalObjectId)} style={{ font: "inherit", fontSize: "0.62rem" }}>
                  Open {row.objectName}
                </button>
                {row.evidenceSource === "identified" && row.evidenceSourceId ? (
                  <button type="button" data-testid={`nexora-decision-goal-card-evidence-${row.kpiId}`} onClick={() => onOpenEvidence(row.evidenceSourceId ?? "")} style={{ font: "inherit", fontSize: "0.62rem" }}>
                    Open evidence
                  </button>
                ) : (
                  <span data-testid={`nexora-decision-goal-card-evidence-state-${row.kpiId}`} style={{ fontSize: "0.62rem", color: cockpit.muted }}>
                    {row.evidenceSource === "linked"
                      ? "A dataset is linked to this Object. The calculation does not identify it as this KPI's evidence."
                      : row.evidenceSource === "many"
                        ? "More than one dataset is linked to this Object. The calculation does not identify this KPI's evidence."
                        : "No dataset is linked to this Object. The calculation does not identify an evidence source."}
                  </span>
                )}
              </div>
            </article>
          )) : null}
        </div>
      ) : null}
    </section>
  );
}
