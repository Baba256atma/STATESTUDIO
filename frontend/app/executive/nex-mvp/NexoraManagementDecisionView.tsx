"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { NexoraDecisionDomainControls } from "./stage/NexoraDecisionDomainControls";
import { decisionDomainRevision, subscribeDecisionDomain } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { managementActionRevision, subscribeManagementActions } from "@/app/lib/scene-org/canonicalManagementAction";
import { managementResultRevision, subscribeManagementResults } from "@/app/lib/scene-org/canonicalManagementResult";
import { explainDecisionMemory, projectDecisionMemory } from "@/app/lib/scene-org/decisionMemoryProjection";
import type { ExecutiveManagementSubject } from "@/app/lib/scene-org/executiveManagementSubject";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly onInspect: (id: string) => void;
};

export function NexoraManagementDecisionView({ workspaceId, deckId, subject, onInspect }: Props) {
  useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  useSyncExternalStore(subscribeManagementActions, managementActionRevision, () => 0);
  useSyncExternalStore(subscribeManagementResults, managementResultRevision, () => 0);
  const [query, setQuery] = useState("");
  const [state, setState] = useState("ALL");
  const records = useMemo(() => {
    if (!deckId) return [];
    return projectDecisionMemory({
      workspaceId,
      deckId,
      query: query || null,
      state: state === "ALL" ? null : state,
      goalId: subject?.entityType === "GOAL" ? subject.canonicalId : null,
      objectId: subject?.entityType === "OBJECT" ? subject.canonicalId : null,
      problemId: subject?.entityType === "PROBLEM" ? subject.canonicalId : null,
    });
  }, [workspaceId, deckId, query, state, subject]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = records.find((record) => record.decisionId === selectedId) ?? records[0] ?? null;

  return (
    <section data-testid="nexora-management-decision" style={{ position: "absolute", inset: 0, zIndex: 2, padding: "1rem 1.1rem", color: cockpit.text, overflow: "auto", display: "grid", gap: 16, pointerEvents: "auto", background: cockpit.stageBg }}>
      <div>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Decision</h2>
        <p style={{ margin: "8px 0 0", fontSize: 13, color: cockpit.textSoft }}>
          Review current Decisions and Decision Memory. Nexora proposes. The manager approves.
        </p>
      </div>
      {deckId ? <NexoraDecisionDomainControls workspaceId={workspaceId} deckId={deckId} onInspect={onInspect} /> : <p>Select a Deck to author Decisions.</p>}
      <section data-testid="nexora-decision-memory">
        <h3 style={{ margin: 0, fontSize: "0.95rem" }}>Decision Memory</h3>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input data-testid="nexora-decision-memory-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Decisions" />
          <select data-testid="nexora-decision-memory-state" value={state} onChange={(event) => setState(event.target.value)}>
            <option value="ALL">All states</option>
            <option value="PROPOSED">Proposed</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>
        {records.length === 0 ? (
          <p data-testid="nexora-decision-memory-empty" style={{ color: cockpit.muted }}>No Decision Memory records are available for this context.</p>
        ) : records.map((record) => (
          <button
            key={record.decisionId}
            type="button"
            data-testid={`nexora-decision-memory-${record.decisionId}`}
            onClick={() => { setSelectedId(record.decisionId); onInspect(record.decisionId); }}
            style={{ display: "block", width: "100%", textAlign: "left", marginTop: 8, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.45rem 0.6rem", cursor: "pointer" }}
          >
            {record.title} · {record.approvalState}
          </button>
        ))}
        {selected ? (
          <article data-testid="nexora-decision-memory-detail" style={{ marginTop: 12, border: `1px solid ${cockpit.border}`, borderRadius: 8, padding: "0.75rem" }}>
            <p data-testid="nexora-decision-memory-rationale">{selected.rationale ?? "Decision rationale is not stored."}</p>
            <p>Selected Scenario: {selected.selectedScenario ?? "Unavailable"}</p>
            <p>Alternative Scenarios: {selected.alternativeScenarios.join(", ") || "None stored"}</p>
            <p>Original Problem: {selected.originalProblem ?? "Unavailable"}</p>
            <p>Execution Plans: {selected.executionPlans.join(", ") || "None stored"}</p>
            <p>Actions: {selected.actions.join(", ") || "None stored"}</p>
            <p>Results: {selected.results.join(", ") || "None stored"}</p>
            <p data-testid="nexora-decision-memory-approver">Approver: {selected.authorizingManager ?? "Approver not recorded."}</p>
            <p data-testid="nexora-decision-memory-analysis">Saved Analysis: {selected.savedAnalysis ?? "None linked"}</p>
            <p data-testid="nexora-decision-memory-baseline">Decision-time Indicator: {selected.decisionTimeIndicator ?? "Unavailable"}</p>
            <p data-testid="nexora-decision-memory-target">Approved target at Decision time: {selected.approvedTarget ?? "Unavailable"}</p>
            <p data-testid="nexora-decision-memory-expected">Expected Scenario outcome: {selected.expectedOutcome ?? "Unavailable"}</p>
            <p data-testid="nexora-decision-memory-evidence">{selected.historicalEvidenceNote}</p>
            <p style={{ color: cockpit.muted, fontSize: 12 }}>{explainDecisionMemory(selected)}</p>
          </article>
        ) : null}
      </section>
    </section>
  );
}
