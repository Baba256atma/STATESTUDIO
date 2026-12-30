"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cockpit } from "@/app/executive/exs1/shell/executiveCockpitTheme";
import { getCanonicalObject, listDeckCanonicalObjects } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { listDecisionGoals } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { getCanonicalObjectKpiSelection } from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { getCsvRealDataImport } from "@/app/lib/data-reality/csvRealDataImportStore";
import { getWorkspaceKeyResult } from "@/app/lib/okr/workspaceOkrContract";
import { coordinateWorkspaceMutation } from "@/app/lib/workspace/workspaceAuthorityFence";
import {
  ensureHostedBusinessHydrated,
  hostedBusinessSaveMessage,
  persistHostedBusinessIfRequired,
} from "@/app/lib/workspace-auth/hostedBusinessClient";
import {
  closeProblem,
  confirmProblem,
  createProblemProposal,
  dismissProblem,
  getAvailableProblemActions,
  getProblemLifecycleHistory,
  getProblemRecordVersion,
  getProblemRelationshipHistory,
  getProblemRelationshipRestorationEligibility,
  linkProblemGoal,
  linkProblemKpiContext,
  linkProblemObject,
  listProblemsByLifecycle,
  reopenProblem,
  resolveProblemContext,
  subscribeProblemRecords,
  type CanonicalProblem,
  type ProblemContext,
  type ProblemFailure,
  type ProblemLinkValidity,
  type ProblemManagementGroup,
  type ProblemStatus,
  type ResolvedProblemRelationship,
} from "@/app/lib/scene-org/problemManagement";

export type ProblemFilter = "PENDING" | "ACTIVE" | "HISTORICAL";

const FILTERS: readonly { id: ProblemFilter; label: string; slug: string }[] = [
  { id: "PENDING", label: "Pending", slug: "pending" },
  { id: "ACTIVE", label: "Active", slug: "active" },
  { id: "HISTORICAL", label: "History", slug: "history" },
];

const STATUS_LABEL: Record<ProblemStatus, string> = {
  PROPOSED: "Pending review",
  CONFIRMED: "Confirmed",
  REOPENED: "Reopened",
  CLOSED: "Closed",
  DISMISSED: "Dismissed",
};

const STATUS_COLOR: Record<ProblemStatus, string> = {
  PROPOSED: "#fbbf24",
  CONFIRMED: "#38bdf8",
  REOPENED: "#c084fc",
  CLOSED: "#4ade80",
  DISMISSED: "#94a3b8",
};

const LIFECYCLE_LABEL: Record<string, string> = {
  PROBLEM_PROPOSED: "Proposal saved",
  PROBLEM_CONFIRMED: "Problem confirmed",
  PROBLEM_DISMISSED: "Problem dismissed",
  PROBLEM_CLOSED: "Problem closed",
  PROBLEM_REOPENED: "Problem reopened",
};

const HISTORY_FILTER: ProblemManagementGroup = "HISTORICAL";

export function normalizeProblemSearch(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

export function problemDisplayLabel(problem: Pick<CanonicalProblem, "title" | "statement">): string {
  const title = problem.title?.trim();
  if (title) return title;
  const compact = problem.statement.replace(/\s+/g, " ").trim();
  if (!compact) return "Untitled problem";
  return compact.length > 72 ? `${compact.slice(0, 71)}…` : compact;
}

export function preferredProblemFilter(counts: { pending: number; active: number; history: number }): ProblemFilter | null {
  if (counts.active > 0) return "ACTIVE";
  if (counts.pending > 0) return "PENDING";
  if (counts.history > 0) return "HISTORICAL";
  return null;
}

function loadError(reason: ProblemFailure): string {
  if (reason === "protected-workspace") return "This workspace is not available for Problem management.";
  if (reason === "invalid-deck") return "Select a deck before reviewing problems.";
  if (reason === "invalid-workspace") return "Select a workspace before reviewing problems.";
  return "Problem information could not be loaded.";
}

function problemCreateFailureMessage(reason: ProblemFailure): string {
  if (reason === "missing-statement") return "Enter a management description before saving.";
  if (reason === "invalid-attribute") return "Check the Problem title and description before saving.";
  if (reason === "invalid-deck") return "Select a deck before saving this Problem.";
  if (reason === "invalid-workspace" || reason === "protected-workspace") return "Workspace access is unavailable. Refresh and try again.";
  if (reason === "deletion-in-progress") return "This Workspace is being deleted. The Problem was not saved.";
  if (reason === "revision-conflict") return "Your business information has changed. Refresh the Problem before saving again.";
  if (reason === "storage-failed" || reason === "storage-unavailable" || reason === "corrupt" || reason === "unsupported-version") {
    return "The server could not save this Problem. Your input has been preserved. Please retry.";
  }
  return "The Problem was not saved. Your input is still here. Please retry.";
}

function problemRelationshipFailureMessage(reason: ProblemFailure): string {
  if (reason === "missing-target" || reason === "inactive-target" || reason === "out-of-scope" || reason === "cross-workspace") {
    return "The selected Object or KPI is no longer available.";
  }
  return "The Problem was saved, but the selected relationship was not stored. Review the Object and KPI, then retry.";
}

async function hostedProblemWriteReady(workspaceId: string): Promise<string | null> {
  const hydrated = await ensureHostedBusinessHydrated(workspaceId);
  if (hydrated === "local" || hydrated === "installed" || hydrated === "conflict") return null;
  if (hydrated === "legacy-pending") return hostedBusinessSaveMessage("legacy-pending");
  if (hydrated === "schema-unavailable") return hostedBusinessSaveMessage("management_schema_unavailable");
  if (hydrated === "stale") return hostedBusinessSaveMessage("stale");
  return hostedBusinessSaveMessage("unavailable");
}

function kpiName(kpiId: string): string {
  return getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId)?.name ?? "KPI";
}

function objectName(workspaceId: string, canonicalObjectId: string): string {
  return getCanonicalObject(workspaceId, canonicalObjectId)?.displayName ?? "Unavailable object";
}

function goalName(workspaceId: string, deckId: string, goalId: string): string {
  return listDecisionGoals(workspaceId, deckId).find((goal) => goal.goalId === goalId)?.name ?? "Unavailable goal";
}

function keyResultName(workspaceId: string, keyResultId: string): string {
  return getWorkspaceKeyResult(workspaceId, keyResultId)?.title ?? "Unavailable key result";
}

function evidenceName(workspaceId: string, datasetId: string): string {
  return getCsvRealDataImport(workspaceId, datasetId)?.prepared.fileName ?? "Evidence";
}

function validityLabel(validity: ProblemLinkValidity, reason: string | null): string {
  if (validity === "active") return "Active";
  if (validity === "archived") return "Archived";
  if (reason === "EVIDENCE_REVISION_REPLACED") return "Source replaced";
  if (validity === "stale") return "Review required";
  if (validity === "unavailable") return "Unavailable";
  return "Review required";
}

function measurementNote(period: string | null, validity: ProblemLinkValidity): string {
  if (validity !== "active") return validityLabel(validity, null);
  if (!period) return "Measurement period required";
  return "No measurement linked";
}

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly initialQuery?: string;
  readonly initialFilter?: ProblemFilter | null;
  readonly initialSelectedId?: string | null;
  readonly relatedProblemIds?: readonly string[] | null;
  readonly onAdvisorContext?: (context: {
    readonly workspaceId: string;
    readonly deckId: string | null;
    readonly pending: number;
    readonly active: number;
    readonly history: number;
    readonly selected: { readonly id: string; readonly title: string; readonly status: string } | null;
  } | null) => void;
  readonly onAskNexora?: (question: string) => void;
};

export function ProblemManagementWorkspace({
  workspaceId,
  deckId,
  initialQuery = "",
  initialFilter = null,
  initialSelectedId = null,
  relatedProblemIds = null,
  onAdvisorContext,
  onAskNexora,
}: Props) {
  const version = useSyncExternalStore(subscribeProblemRecords, getProblemRecordVersion, getProblemRecordVersion);
  const [query, setQuery] = useState(initialQuery);
  const [chosenFilter, setChosenFilter] = useState<ProblemFilter | null>(initialFilter);
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId);
  const [pane, setPane] = useState<"list" | "detail">("list");
  const [statementExpanded, setStatementExpanded] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createStatement, setCreateStatement] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createObjectId, setCreateObjectId] = useState("");
  const [createKpiId, setCreateKpiId] = useState("");
  const [createGoalId, setCreateGoalId] = useState("");
  const [createMessage, setCreateMessage] = useState<string | null>(null);
  const [createBusy, setCreateBusy] = useState(false);
  const pendingCreateId = useRef<string | null>(null);
  void version;

  const loaded = useMemo(() => {
    if (!deckId) return { ok: false as const, reason: "invalid-deck" as const };
    const pending = listProblemsByLifecycle(workspaceId, deckId, "PENDING");
    if (!pending.ok) return pending;
    const active = listProblemsByLifecycle(workspaceId, deckId, "ACTIVE");
    if (!active.ok) return active;
    const history = listProblemsByLifecycle(workspaceId, deckId, HISTORY_FILTER);
    if (!history.ok) return history;
    return { ok: true as const, pending: pending.value, active: active.value, history: history.value };
  }, [workspaceId, deckId, version]);

  const counts = loaded.ok
    ? { pending: loaded.pending.length, active: loaded.active.length, history: loaded.history.length }
    : null;
  const filter = chosenFilter ?? (counts ? preferredProblemFilter(counts) : null) ?? "ACTIVE";
  const group = loaded.ok
    ? filter === "PENDING" ? loaded.pending : filter === "ACTIVE" ? loaded.active : loaded.history
    : [];
  const scoped = relatedProblemIds
    ? group.filter((problem) => relatedProblemIds.includes(problem.problemId))
    : group;
  const needle = normalizeProblemSearch(query);
  const visible = needle
    ? scoped.filter((problem) => problemMatches(workspaceId, deckId ?? "", problem, needle))
    : scoped;
  const selected = visible.find((problem) => problem.problemId === selectedId) ?? visible[0] ?? null;
  const context = selected && deckId ? resolveProblemContext(workspaceId, deckId, selected.problemId) : null;
  const advisorSelectedId = selected?.problemId ?? null;
  const advisorSelectedTitle = selected ? problemDisplayLabel(selected) : null;
  const advisorSelectedStatus = selected ? STATUS_LABEL[selected.status] : null;
  useEffect(() => {
    if (!onAdvisorContext) return;
    if (!counts) {
      onAdvisorContext(null);
      return;
    }
    onAdvisorContext({
      workspaceId,
      deckId,
      pending: counts.pending,
      active: counts.active,
      history: counts.history,
      selected: advisorSelectedId && advisorSelectedTitle && advisorSelectedStatus
        ? { id: advisorSelectedId, title: advisorSelectedTitle, status: advisorSelectedStatus }
        : null,
    });
  }, [
    advisorSelectedId,
    advisorSelectedStatus,
    advisorSelectedTitle,
    deckId,
    workspaceId,
    counts?.active,
    counts?.history,
    counts?.pending,
    onAdvisorContext,
  ]);
  useEffect(() => () => onAdvisorContext?.(null), [onAdvisorContext]);

  return (
    <section
      className="nexora-problem-management"
      data-testid="nexora-problem-management"
      data-advisor-context="neutral"
      data-pane={pane}
      aria-label="Problem management"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 2,
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        pointerEvents: "auto",
        background: cockpit.stageBg,
        color: cockpit.text,
      }}
    >
      <style>{`
        .nexora-problem-split { display: flex; flex: 1 1 auto; min-height: 0; min-width: 0; }
        .nexora-problem-list { flex: 0 1 32%; min-width: 15rem; max-width: 24rem; }
        .nexora-problem-detail { flex: 1 1 auto; min-width: 0; }
        @media (max-width: 900px) {
          .nexora-problem-split { flex-direction: column; }
          .nexora-problem-management[data-pane="detail"] .nexora-problem-list { display: none; }
          .nexora-problem-management[data-pane="list"] .nexora-problem-detail { display: none; }
          .nexora-problem-list { max-width: none; flex-basis: auto; }
        }
        @media (min-width: 901px) {
          .nexora-problem-back { display: none; }
        }
      `}</style>
      <div className="nexora-problem-split">
        <div
          className="nexora-problem-list"
          style={{
            display: "flex",
            flexDirection: "column",
            minHeight: 0,
            borderRight: `1px solid ${cockpit.border}`,
            background: cockpit.panel,
          }}
        >
          <div style={{ padding: "0.85rem 0.9rem 0.45rem" }}>
            <h2 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600 }}>Problems</h2>
            <button type="button" data-testid="nexora-problem-create-open" onClick={() => setCreateOpen((value) => !value)} style={{ ...quietButton, marginTop: "0.45rem" }}>
              Create problem
            </button>
            {createOpen && deckId ? (
              <form
                data-testid="nexora-problem-create-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (createBusy) return;
                  setCreateBusy(true);
                  setCreateMessage("Saving");
                  void coordinateWorkspaceMutation({ workspaceId }, async () => {
                    if (!createStatement.trim()) {
                      setCreateMessage("Enter a management description before saving.");
                      return;
                    }
                    const hostedReady = await hostedProblemWriteReady(workspaceId);
                    if (hostedReady) {
                      setCreateMessage(hostedReady);
                      return;
                    }
                    let problemId = pendingCreateId.current;
                    if (!problemId) {
                      const created = createProblemProposal({
                        workspaceId,
                        deckId,
                        title: createTitle,
                        statement: createStatement,
                        description: createDescription,
                        operationId: `problem-${Date.now().toString(36)}`,
                      });
                      if (!created.ok) {
                        setCreateMessage(problemCreateFailureMessage(created.reason));
                        return;
                      }
                      problemId = created.value.problemId;
                      pendingCreateId.current = problemId;
                    }
                    if (createObjectId) {
                      const linkedObject = linkProblemObject({ workspaceId, deckId, problemId, canonicalObjectId: createObjectId });
                      if (!linkedObject.ok && linkedObject.reason !== "duplicate-relationship") {
                        const persisted = await persistHostedBusinessIfRequired(workspaceId);
                        setCreateMessage(persisted.ok ? problemRelationshipFailureMessage(linkedObject.reason) : hostedBusinessSaveMessage(persisted.error));
                        return;
                      }
                    }
                    if (createObjectId && createKpiId) {
                      const linkedKpi = linkProblemKpiContext({ workspaceId, deckId, problemId, canonicalObjectId: createObjectId, kpiId: createKpiId });
                      if (!linkedKpi.ok && linkedKpi.reason !== "duplicate-relationship") {
                        const persisted = await persistHostedBusinessIfRequired(workspaceId);
                        setCreateMessage(persisted.ok ? problemRelationshipFailureMessage(linkedKpi.reason) : hostedBusinessSaveMessage(persisted.error));
                        return;
                      }
                    }
                    if (createGoalId) {
                      const linkedGoal = linkProblemGoal({ workspaceId, deckId, problemId, goalId: createGoalId });
                      if (!linkedGoal.ok && linkedGoal.reason !== "duplicate-relationship") {
                        const persisted = await persistHostedBusinessIfRequired(workspaceId);
                        setCreateMessage(persisted.ok ? problemRelationshipFailureMessage(linkedGoal.reason) : hostedBusinessSaveMessage(persisted.error));
                        return;
                      }
                    }
                    const persisted = await persistHostedBusinessIfRequired(workspaceId);
                    if (!persisted.ok) {
                      setCreateMessage(hostedBusinessSaveMessage(persisted.error));
                      return;
                    }
                    pendingCreateId.current = null;
                    setSelectedId(problemId);
                    setChosenFilter("PENDING");
                    setCreateOpen(false);
                    setCreateTitle("");
                    setCreateStatement("");
                    setCreateDescription("");
                    setCreateObjectId("");
                    setCreateKpiId("");
                    setCreateGoalId("");
                    setCreateMessage("Problem saved");
                    setPane("detail");
                  }).catch(() => setCreateMessage("The Problem was not saved. Your input is still here. Please retry.")).finally(() => setCreateBusy(false));
                }}
                style={{ display: "grid", gap: "0.35rem", marginTop: "0.45rem" }}
              >
                <input data-testid="nexora-problem-create-title" value={createTitle} onChange={(event) => setCreateTitle(event.target.value)} placeholder="Problem title" style={fieldStyle} />
                <textarea data-testid="nexora-problem-create-statement" value={createStatement} onChange={(event) => setCreateStatement(event.target.value)} placeholder="Management description" style={{ ...fieldStyle, minHeight: "4.5rem" }} />
                <textarea data-testid="nexora-problem-create-description" value={createDescription} onChange={(event) => setCreateDescription(event.target.value)} placeholder="Additional description" style={{ ...fieldStyle, minHeight: "3.2rem" }} />
                <select data-testid="nexora-problem-create-object" value={createObjectId} onChange={(event) => setCreateObjectId(event.target.value)} style={fieldStyle}>
                  <option value="">No object selected</option>
                  {listDeckCanonicalObjects(workspaceId, deckId).map((object) => (
                    <option key={object.canonicalObjectId} value={object.canonicalObjectId}>{object.displayName}</option>
                  ))}
                </select>
                <select data-testid="nexora-problem-create-kpi" value={createKpiId} onChange={(event) => setCreateKpiId(event.target.value)} style={fieldStyle}>
                  <option value="">No approved KPI selected</option>
                  {(createObjectId ? getCanonicalObjectKpiSelection(workspaceId, createObjectId)?.kpiIds ?? [] : []).map((kpiId) => (
                    <option key={kpiId} value={kpiId}>{kpiName(kpiId)}</option>
                  ))}
                </select>
                <select data-testid="nexora-problem-create-goal" value={createGoalId} onChange={(event) => setCreateGoalId(event.target.value)} style={fieldStyle}>
                  <option value="">No Goal selected</option>
                  {listDecisionGoals(workspaceId, deckId).filter((goal) => goal.lifecycleStatus === "ACTIVE").map((goal) => (
                    <option key={goal.goalId} value={goal.goalId}>{goal.name}</option>
                  ))}
                </select>
                <button type="submit" data-testid="nexora-problem-create-save" disabled={createBusy} style={quietButton}>Save problem</button>
                {createMessage ? <p data-testid="nexora-problem-create-message" style={{ margin: 0, color: cockpit.muted }}>{createMessage}</p> : null}
              </form>
            ) : null}
            <label htmlFor="nexora-problem-search" style={cockpit.visuallyHidden}>Search problems</label>
            <input
              id="nexora-problem-search"
              data-testid="nexora-problem-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search problems"
              style={fieldStyle}
            />
            {query ? (
              <button type="button" data-testid="nexora-problem-clear-search" onClick={() => setQuery("")} style={quietButton}>
                Clear search
              </button>
            ) : null}
            <div role="group" aria-label="Problem lifecycle" style={{ display: "flex", gap: "0.35rem", marginTop: "0.55rem" }}>
              {FILTERS.map((entry) => {
                const count = entry.id === "PENDING" ? counts?.pending : entry.id === "ACTIVE" ? counts?.active : counts?.history;
                const selectedFilter = filter === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    aria-pressed={selectedFilter}
                    data-testid={`nexora-problem-filter-${entry.slug}`}
                    onClick={() => setChosenFilter(entry.id)}
                    style={{
                      ...quietButton,
                      color: selectedFilter ? cockpit.text : cockpit.muted,
                      boxShadow: selectedFilter ? `inset 0 -2px 0 ${cockpit.accent}` : "none",
                    }}
                  >
                    {entry.label}
                    {counts ? <span data-testid={`nexora-problem-count-${entry.slug}`}> {count}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
          <div role="listbox" aria-label="Problems" style={{ overflow: "auto", minHeight: 0, padding: "0.2rem 0.45rem 0.8rem" }}>
            {!loaded.ok ? (
              <p data-testid="nexora-problem-load-error" role="alert">{loadError(loaded.reason)}</p>
            ) : counts && counts.pending + counts.active + counts.history === 0 ? (
              <div data-testid="nexora-problem-empty">
                <p style={{ marginBottom: "0.25rem" }}>No problems yet</p>
                <p style={{ color: cockpit.muted, margin: 0 }}>Reported management concerns will appear here.</p>
              </div>
            ) : visible.length === 0 && needle ? (
              <div data-testid="nexora-problem-no-results">
                <p>No problems match your search.</p>
                <button type="button" data-testid="nexora-problem-clear-search-empty" onClick={() => setQuery("")} style={quietButton}>Clear search</button>
              </div>
            ) : visible.length === 0 ? (
              <p data-testid="nexora-problem-filter-empty">{emptyFilterCopy(filter)}</p>
            ) : visible.map((problem) => {
              const isSelected = selected?.problemId === problem.problemId;
              return (
                <button
                  key={problem.problemId}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`nexora-problem-row-${problem.problemId}`}
                  onClick={() => {
                    setSelectedId(problem.problemId);
                    setStatementExpanded(false);
                    setPane("detail");
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "start",
                    marginBottom: "0.35rem",
                    padding: "0.55rem 0.6rem",
                    borderRadius: cockpit.radius.md,
                    border: `1px solid ${isSelected ? cockpit.accent : cockpit.border}`,
                    background: isSelected ? "rgba(56, 189, 248, 0.12)" : "transparent",
                    color: cockpit.text,
                    cursor: "pointer",
                  }}
                >
                  <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{problemDisplayLabel(problem)}</span>
                  <span data-testid={`nexora-problem-row-status-${problem.problemId}`} style={{ color: STATUS_COLOR[problem.status], fontSize: "0.72rem" }}>
                    {STATUS_LABEL[problem.status]}
                  </span>
                  <span style={{ display: "block", color: cockpit.muted, fontSize: "0.68rem" }}>{formatWhen(problem.updatedAt)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="nexora-problem-detail" style={{ overflow: "auto", minHeight: 0, padding: "0.9rem 1rem 1.4rem" }}>
          <button type="button" className="nexora-problem-back" data-testid="nexora-problem-back" onClick={() => setPane("list")} style={{ ...quietButton, marginBottom: "0.6rem" }}>
            Back to problems
          </button>
          {!loaded.ok ? (
            <p>{loadError(loaded.reason)}</p>
          ) : !selected || !context?.ok ? (
            <p data-testid="nexora-problem-no-selection">Select a problem to review its details.</p>
          ) : (
            <ProblemDetails
              problem={selected}
              context={context.value}
              workspaceId={workspaceId}
              deckId={deckId ?? ""}
              statementExpanded={statementExpanded}
              onToggleStatement={() => setStatementExpanded((value) => !value)}
              onAskNexora={onAskNexora}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function problemMatches(workspaceId: string, deckId: string, problem: CanonicalProblem, needle: string): boolean {
  const own = `${problemDisplayLabel(problem)} ${problem.statement}`;
  if (normalizeProblemSearch(own).includes(needle)) return true;
  const context = resolveProblemContext(workspaceId, deckId, problem.problemId);
  if (!context.ok) return false;
  const names = [
    ...context.value.explicitObjects.map((entry) => objectName(workspaceId, entry.relationship.canonicalObjectId)),
    ...context.value.derivedObjects.map((entry) => objectName(workspaceId, entry.relationship.canonicalObjectId)),
    ...context.value.explicitGoals.map((entry) => goalName(workspaceId, deckId, entry.relationship.goalId)),
    ...context.value.derivedGoals.map((entry) => goalName(workspaceId, deckId, entry.relationship.goalId)),
    ...context.value.kpiContexts.filter((entry) => entry.validity === "active").map((entry) => kpiName(entry.relationship.kpiId)),
  ];
  return normalizeProblemSearch(names.join(" ")).includes(needle);
}

function emptyFilterCopy(filter: ProblemFilter): string {
  if (filter === "PENDING") return "No problems awaiting review.";
  if (filter === "ACTIVE") return "No active problems in this deck.";
  return "No closed or dismissed problems.";
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString();
}

const fieldStyle = {
  width: "100%",
  marginTop: "0.55rem",
  boxSizing: "border-box" as const,
  padding: "0.45rem 0.55rem",
  borderRadius: cockpit.radius.md,
  border: `1px solid ${cockpit.border}`,
  background: cockpit.panelSoft,
  color: cockpit.text,
  font: "inherit",
};

const quietButton = {
  border: 0,
  background: "transparent",
  color: cockpit.accent,
  font: "inherit",
  fontSize: "0.75rem",
  padding: "0.28rem 0.15rem",
  cursor: "pointer",
};

function ProblemDetails({
  problem,
  context,
  workspaceId,
  deckId,
  statementExpanded,
  onToggleStatement,
  onAskNexora,
}: {
  readonly problem: CanonicalProblem;
  readonly context: ProblemContext;
  readonly workspaceId: string;
  readonly deckId: string;
  readonly statementExpanded: boolean;
  readonly onToggleStatement: () => void;
  readonly onAskNexora?: (question: string) => void;
}) {
  const history = getProblemLifecycleHistory(workspaceId, deckId, problem.problemId);
  const relationships = getProblemRelationshipHistory(workspaceId, deckId, problem.problemId);
  const activeKpis = context.kpiContexts.filter((entry) => entry.validity === "active");
  const archived = [
    ...context.explicitObjects,
    ...context.kpiContexts,
    ...context.explicitGoals,
    ...context.keyResults,
    ...context.evidence,
  ].filter((entry) => entry.validity === "archived");
  const review = [
    ...context.explicitObjects,
    ...context.derivedObjects,
    ...context.kpiContexts,
    ...context.explicitGoals,
    ...context.derivedGoals,
    ...context.keyResults,
    ...context.evidence,
  ].filter((entry) => entry.validity === "stale" || entry.validity === "unavailable");
  const longStatement = problem.statement.length > 360;
  const statement = longStatement && !statementExpanded ? `${problem.statement.slice(0, 360)}…` : problem.statement;

  return (
    <article data-testid="nexora-problem-details" style={{ display: "grid", gap: "0.9rem", maxWidth: "46rem" }}>
      <p data-testid="nexora-problem-status" style={{ margin: 0, color: STATUS_COLOR[problem.status] }}>
        <span aria-hidden="true" style={{ display: "inline-block", width: "0.45rem", height: "0.45rem", borderRadius: "50%", background: STATUS_COLOR[problem.status], marginRight: "0.4rem" }} />
        {STATUS_LABEL[problem.status]}
      </p>
      <h2 data-testid="nexora-problem-title" style={{ margin: 0, fontSize: "1.15rem", overflowWrap: "anywhere" }}>{problemDisplayLabel(problem)}</h2>
      <ProblemLifecycleActions problem={problem} workspaceId={workspaceId} deckId={deckId} />
      {onAskNexora && (problem.status === "CONFIRMED" || problem.status === "REOPENED") ? (
        <button type="button" data-testid="nexora-problem-analyze" onClick={() => onAskNexora("Analyze this Problem.")} style={quietButton}>
          Analyze this Problem
        </button>
      ) : null}
      <section>
        <h3 style={sectionTitle}>Manager statement</h3>
        <p data-testid="nexora-problem-statement" dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0 }}>{statement}</p>
        {longStatement ? (
          <button type="button" data-testid="nexora-problem-statement-toggle" onClick={onToggleStatement} style={quietButton}>
            {statementExpanded ? "Show less" : "Show full statement"}
          </button>
        ) : null}
      </section>
      <section data-testid="nexora-problem-kpis">
        <h3 style={sectionTitle}>Related KPIs</h3>
        {activeKpis.length === 0 ? <p style={muted}>No approved KPI is linked.</p> : activeKpis.map((entry) => (
          <div key={entry.relationship.relationshipId} data-testid={`nexora-problem-kpi-${entry.relationship.relationshipId}`} style={rowCard}>
            <strong>{kpiName(entry.relationship.kpiId)}</strong>
            <div style={muted}>{objectName(workspaceId, entry.relationship.canonicalObjectId)}</div>
            <div style={muted}>{entry.relationship.period ?? "Measurement period required"}</div>
            <div data-testid={`nexora-problem-kpi-measurement-${entry.relationship.relationshipId}`}>{measurementNote(entry.relationship.period, entry.validity)}</div>
          </div>
        ))}
      </section>
      <section data-testid="nexora-problem-objects">
        <h3 style={sectionTitle}>Related objects</h3>
        {context.explicitObjects.filter((entry) => entry.validity === "active").length + context.derivedObjects.filter((entry) => entry.validity === "active").length === 0
          ? <p style={muted}>No object is linked.</p>
          : <>
            {context.explicitObjects.filter((entry) => entry.validity === "active").map((entry) => (
              <ObjectRow key={entry.relationship.relationshipId} workspaceId={workspaceId} entry={entry} derived={false} />
            ))}
            {context.derivedObjects.filter((entry) => entry.validity === "active").map((entry) => (
              <ObjectRow key={entry.relationship.relationshipId} workspaceId={workspaceId} entry={entry} derived />
            ))}
          </>}
      </section>
      <section data-testid="nexora-problem-goals">
        <h3 style={sectionTitle}>Related decision goals</h3>
        {[...context.explicitGoals, ...context.derivedGoals].filter((entry) => entry.validity === "active").length === 0
          ? <p data-testid="nexora-problem-goals-empty" style={muted}>No decision goal linked.</p>
          : [...context.explicitGoals, ...context.derivedGoals].filter((entry) => entry.validity === "active").map((entry) => {
            const goal = listDecisionGoals(workspaceId, deckId).find((item) => item.goalId === entry.relationship.goalId);
            return (
              <div key={entry.relationship.relationshipId} style={rowCard}>
                <strong>{goal?.name ?? "Unavailable goal"}</strong>
                <div style={muted}>{entry.provenance === "DERIVED" ? "Related through a key result" : "Direct relationship"}</div>
                {goal?.targetValue ? <div>Target {goal.targetValue}{goal.measurementUnit ? ` ${goal.measurementUnit}` : ""}</div> : null}
              </div>
            );
          })}
      </section>
      <section data-testid="nexora-problem-key-results">
        <h3 style={sectionTitle}>Related key results</h3>
        {context.keyResults.filter((entry) => entry.validity === "active").length === 0
          ? <p style={muted}>No key result linked.</p>
          : context.keyResults.filter((entry) => entry.validity === "active").map((entry) => {
            const result = getWorkspaceKeyResult(workspaceId, entry.relationship.keyResultId);
            return (
              <div key={entry.relationship.relationshipId} style={rowCard}>
                <strong>{keyResultName(workspaceId, entry.relationship.keyResultId)}</strong>
                {result && Number.isFinite(result.targetValue) ? <div>Approved target {result.targetValue}{result.unit ? ` ${result.unit}` : ""}</div> : <div style={muted}>Target unknown</div>}
                <div style={muted}>{validityLabel(entry.validity, entry.validityReason)}</div>
              </div>
            );
          })}
      </section>
      <section data-testid="nexora-problem-evidence">
        <h3 style={sectionTitle}>Evidence</h3>
        {context.evidence.length === 0 ? <p data-testid="nexora-problem-evidence-empty">No evidence linked</p> : context.evidence.map((entry) => (
          <div key={entry.relationship.relationshipId} data-testid={`nexora-problem-evidence-${entry.relationship.relationshipId}`} style={rowCard}>
            <strong>{evidenceName(workspaceId, entry.relationship.datasetId)}</strong>
            <div>{entry.validityReason === "EVIDENCE_REVISION_REPLACED" ? "Source replaced" : entry.validity === "active" ? "Available" : entry.validity === "archived" ? "Archived" : "Evidence unavailable"}</div>
            <div style={muted}>{validityLabel(entry.validity, entry.validityReason)}</div>
          </div>
        ))}
      </section>
      <section data-testid="nexora-problem-integrity">
        <h3 style={sectionTitle}>Relationship integrity</h3>
        {archived.length === 0 && review.length === 0 ? <p style={muted}>No relationship needs review.</p> : (
          <>
            {archived.length > 0 ? <p data-testid="nexora-problem-archived-count">{archived.length} archived relationship{archived.length === 1 ? "" : "s"}</p> : null}
            {review.length > 0 ? <p data-testid="nexora-problem-review-count">{review.length} relationship{review.length === 1 ? "" : "s"} need review</p> : null}
            {context.kpiContexts.some((entry) => entry.validityReason === "KPI_APPROVAL_WITHDRAWN") ? <p>A linked KPI is no longer approved</p> : null}
            {context.evidence.some((entry) => entry.validityReason === "EVIDENCE_REVISION_REPLACED") ? <p>The linked dataset has been replaced</p> : null}
          </>
        )}
        <details data-testid="nexora-problem-integrity-details">
          <summary>Relationship details</summary>
          {[...archived, ...review].map((entry) => {
            const eligibility = getProblemRelationshipRestorationEligibility(workspaceId, deckId, problem.problemId, entry.relationship.relationshipId);
            return (
              <div key={entry.relationship.relationshipId} style={rowCard}>
                <div>{relationshipCategory(entry.relationship)}</div>
                <div>{relationshipItem(workspaceId, deckId, entry.relationship)}</div>
                <div>{validityLabel(entry.validity, entry.validityReason)}</div>
                {entry.validityReason ? <div style={muted}>{entry.validityReason}</div> : null}
                {eligibility.ok && eligibility.value.eligible ? <div>Eligible for restoration</div> : null}
              </div>
            );
          })}
        </details>
      </section>
      <section data-testid="nexora-problem-history">
        <h3 style={sectionTitle}>Problem history</h3>
        {history.ok && history.value.length === 0 ? <p style={muted}>No lifecycle history is recorded.</p> : null}
        {history.ok ? history.value.map((event) => (
          <div key={event.eventId} data-testid={`nexora-problem-lifecycle-${event.sequence}`} style={rowCard}>
            <div>{LIFECYCLE_LABEL[event.kind] ?? event.kind}</div>
            <div style={muted}>{formatWhen(event.at)}</div>
            {event.reason ? <div>{event.reason}</div> : null}
          </div>
        )) : null}
      </section>
      <section data-testid="nexora-problem-relationship-history">
        <h3 style={sectionTitle}>Relationship history</h3>
        {relationships.ok && relationships.value.length === 0 ? <p style={muted}>No relationship history is recorded.</p> : null}
        {relationships.ok ? relationships.value.map((event) => (
          <div key={event.transitionId} style={rowCard}>
            <div>{event.kind === "CREATED" ? "Relationship added" : event.kind === "ARCHIVED" ? "Relationship archived" : "Relationship restored"}</div>
            <div style={muted}>{formatWhen(event.at)}</div>
            {event.reason ? <div>{event.reason}</div> : null}
          </div>
        )) : null}
      </section>
    </article>
  );
}

function ProblemLifecycleActions({
  problem,
  workspaceId,
  deckId,
}: {
  readonly problem: CanonicalProblem;
  readonly workspaceId: string;
  readonly deckId: string;
}) {
  const actions = getAvailableProblemActions(workspaceId, deckId, problem.problemId);
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  if (!actions.ok) return null;
  const run = (action: "confirm" | "dismiss" | "close" | "reopen") => {
    void coordinateWorkspaceMutation({ workspaceId }, async () => {
      const hostedReady = await hostedProblemWriteReady(workspaceId);
      if (hostedReady) {
        setMessage(hostedReady);
        return;
      }
      const input = {
        workspaceId,
        deckId,
        problemId: problem.problemId,
        operationId: `${action}-${problem.problemId}-${problem.revision}`,
        expectedRevision: problem.revision,
        intent: action.toUpperCase(),
        reason: action === "confirm" ? null : reason,
      };
      const result = action === "confirm" ? confirmProblem(input)
        : action === "dismiss" ? dismissProblem(input)
          : action === "close" ? closeProblem(input)
            : reopenProblem(input);
      if (!result.ok) {
        setMessage("The problem change was not saved.");
        return;
      }
      const persisted = await persistHostedBusinessIfRequired(workspaceId);
      setMessage(persisted.ok ? "Problem updated" : hostedBusinessSaveMessage(persisted.error));
    }).catch(() => setMessage("The problem change was not saved."));
  };
  return (
    <section data-testid="nexora-problem-lifecycle-actions" style={{ display: "grid", gap: "0.35rem" }}>
      {actions.value.some((entry) => entry.available && entry.action !== "confirm") ? (
        <input data-testid="nexora-problem-lifecycle-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason" style={fieldStyle} />
      ) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
        {actions.value.filter((entry) => entry.available).map((entry) => (
          <button key={entry.action} type="button" data-testid={`nexora-problem-${entry.action}`} onClick={() => run(entry.action)} style={quietButton}>
            {entry.action === "confirm" ? "Confirm problem" : entry.action === "dismiss" ? "Dismiss problem" : entry.action === "close" ? "Close problem" : "Reopen problem"}
          </button>
        ))}
      </div>
      {message ? <p data-testid="nexora-problem-lifecycle-message" style={{ margin: 0, color: cockpit.muted }}>{message}</p> : null}
    </section>
  );
}

function ObjectRow({ workspaceId, entry, derived }: { workspaceId: string; entry: ResolvedProblemRelationship<{ canonicalObjectId: string; relationshipId: string }>; derived: boolean }) {
  return (
    <div data-testid={`nexora-problem-object-${entry.relationship.relationshipId}`} style={rowCard}>
      <strong>{objectName(workspaceId, entry.relationship.canonicalObjectId)}</strong>
      <div style={muted}>{derived ? "Related through an approved KPI" : "Direct relationship"}</div>
    </div>
  );
}

function relationshipCategory(relationship: { canonicalObjectId?: string; kpiId?: string; goalId?: string; resultId?: string; datasetId?: string }): string {
  if ("datasetId" in relationship && relationship.datasetId) return "Evidence";
  if ("kpiId" in relationship && relationship.kpiId) return "KPI";
  if ("resultId" in relationship && relationship.resultId) return "Key result";
  if ("goalId" in relationship && relationship.goalId && !("kpiId" in relationship)) return "Goal";
  return "Object";
}

function relationshipItem(workspaceId: string, deckId: string, relationship: { canonicalObjectId?: string; kpiId?: string; goalId?: string; keyResultId?: string; datasetId?: string }): string {
  if (relationship.datasetId) return evidenceName(workspaceId, relationship.datasetId);
  if (relationship.kpiId) return kpiName(relationship.kpiId);
  if (relationship.keyResultId) return keyResultName(workspaceId, relationship.keyResultId);
  if (relationship.goalId && !relationship.kpiId) return goalName(workspaceId, deckId, relationship.goalId);
  if (relationship.canonicalObjectId) return objectName(workspaceId, relationship.canonicalObjectId);
  return "Related item";
}

const sectionTitle = { margin: "0 0 0.35rem", fontSize: "0.72rem", letterSpacing: "0.08em", textTransform: "uppercase" as const, color: cockpit.muted };
const muted = { color: cockpit.muted, margin: "0.2rem 0" };
const rowCard = { padding: "0.45rem 0", borderBottom: `1px solid ${cockpit.border}` };
