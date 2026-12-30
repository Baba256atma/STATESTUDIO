"use client";

import { useState, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  decisionDomainRevision,
  listExecutionPlans,
  subscribeDecisionDomain,
  transitionExecutionPlan,
  updateExecutionPlanSchedule,
} from "@/app/lib/scene-org/canonicalDecisionDomain";
import {
  createManagementAction,
  evaluateActionSchedule,
  executionProgress,
  listManagementActions,
  managementActionRevision,
  subscribeManagementActions,
  transitionManagementAction,
  type ManagementActionStatus,
} from "@/app/lib/scene-org/canonicalManagementAction";
import {
  compareResultOutcome,
  listManagementResults,
  managementResultRevision,
  recordManagementResult,
  reviewManagementResult,
  subscribeManagementResults,
} from "@/app/lib/scene-org/canonicalManagementResult";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { listActiveDeckGoalKpiRelationships } from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { listDeckCanonicalObjects } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { evaluateNexoLoop, listFollowUpItems } from "@/app/lib/scene-org/nexoLoopProjection";
import type { ExecutiveManagementSubject } from "@/app/lib/scene-org/executiveManagementSubject";
import { coordinateWorkspaceMutation, WORKSPACE_UNAVAILABLE_MESSAGE } from "@/app/lib/workspace/workspaceAuthorityFence";
import { ensureHostedBusinessHydrated, hostedBusinessSaveMessage, persistHostedBusinessIfRequired } from "@/app/lib/workspace-auth/hostedBusinessClient";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly onInspect: (id: string) => void;
};

export function NexoraManagementExecutionView({ workspaceId, deckId, subject, onInspect }: Props) {
  useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  useSyncExternalStore(subscribeManagementActions, managementActionRevision, () => 0);
  useSyncExternalStore(subscribeManagementResults, managementResultRevision, () => 0);
  const [message, setMessage] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const plans = deckId ? listExecutionPlans(workspaceId, deckId) : [];
  const actions = deckId ? listManagementActions(workspaceId, deckId) : [];
  const results = deckId ? listManagementResults(workspaceId, deckId) : [];
  const objects = deckId ? listDeckCanonicalObjects(workspaceId, deckId) : [];
  const assignments = deckId ? listActiveDeckGoalKpiRelationships({ workspaceId, deckId }) : [];
  const preferredAssignment = assignments.find((entry) => entry.assignment.classification === "KPI" && entry.assignment.target != null) ?? assignments[0] ?? null;
  const followUp = deckId ? listFollowUpItems({ workspaceId, deckId, today }) : null;
  const selectedPlan = plans.find((plan) => subject?.entityType === "EXECUTION_PLAN" && plan.planId === subject.canonicalId) ?? plans[0] ?? null;
  const progress = selectedPlan && deckId ? executionProgress({ workspaceId, deckId, planId: selectedPlan.planId }) : null;
  const loop = selectedPlan && deckId ? evaluateNexoLoop({ workspaceId, deckId, entityType: "EXECUTION_PLAN", canonicalId: selectedPlan.planId }) : null;
  const planActions = actions.filter((action) => !selectedPlan || action.planId === selectedPlan.planId);

  const write = (action: () => void) => {
    if (!deckId) return;
    void coordinateWorkspaceMutation({ workspaceId }, async () => {
      const hydrated = await ensureHostedBusinessHydrated(workspaceId);
      if (hydrated !== "local" && hydrated !== "installed" && hydrated !== "conflict") {
        setMessage(hostedBusinessSaveMessage(hydrated === "legacy-pending" ? "legacy-pending" : "unavailable"));
        return;
      }
      action();
      const persisted = await persistHostedBusinessIfRequired(workspaceId);
      setMessage(persisted.ok ? "Saved" : hostedBusinessSaveMessage(persisted.error));
    }).catch(() => setMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
  };

  return (
    <section data-testid="nexora-management-execution" style={{ position: "absolute", inset: 0, zIndex: 2, padding: "1rem 1.1rem", color: cockpit.text, overflow: "auto", pointerEvents: "auto", background: cockpit.stageBg }}>
      <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Execution</h2>
      <p style={{ margin: "8px 0 0", fontSize: 13, color: cockpit.textSoft }}>
        Authorize Execution Plans, manage Actions, and review Results. Completing Actions is not Goal achievement.
      </p>
      {message ? <p data-testid="nexora-management-execution-message">{message}</p> : null}
      {followUp ? (
        <section data-testid="nexora-management-follow-up" style={{ marginTop: 12 }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem" }}>Follow-up</h3>
          <p>Due today: {followUp.dueToday.join(", ") || "None"}</p>
          <p>Upcoming: {followUp.upcoming.join(", ") || "None"}</p>
          <p>Overdue: {followUp.overdue.join(", ") || "None"}</p>
          <p>Blocked: {followUp.blocked.join(", ") || "None"}</p>
          <p style={{ color: cockpit.muted, fontSize: 12 }}>Follow-up is visible in the application. Nexora does not send reminders while the application is closed.</p>
        </section>
      ) : null}
      {plans.length === 0 ? <p data-testid="nexora-management-execution-empty">No Execution Plan is recorded. Create a plan from an approved Decision.</p> : null}
      {plans.map((plan) => (
        <button key={plan.planId} type="button" data-testid={`nexora-execution-plan-${plan.planId}`} data-lifecycle={plan.lifecycleStatus} onClick={() => onInspect(plan.planId)} style={{ display: "block", width: "100%", textAlign: "left", marginTop: 8, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.45rem 0.6rem", cursor: "pointer" }}>
          {plan.name} · {plan.lifecycleStatus}
        </button>
      ))}
      {selectedPlan && deckId ? (
        <article data-testid="nexora-execution-plan-detail" style={{ marginTop: 12, border: `1px solid ${cockpit.border}`, borderRadius: 8, padding: "0.75rem" }}>
          <h3 style={{ margin: 0 }}>{selectedPlan.name}</h3>
          <p data-testid="nexora-execution-progress">{progress?.label}</p>
          <p>Status: {selectedPlan.lifecycleStatus}. Draft or planned work is not authorized execution.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" data-testid="nexora-execution-authorize" onClick={() => write(() => { transitionExecutionPlan({ workspaceId, deckId, planId: selectedPlan.planId, lifecycleStatus: "AUTHORIZED" }); })}>Authorize plan</button>
            <button type="button" data-testid="nexora-execution-start" onClick={() => write(() => { transitionExecutionPlan({ workspaceId, deckId, planId: selectedPlan.planId, lifecycleStatus: "IN_PROGRESS" }); })}>Start execution</button>
            <button type="button" data-testid="nexora-execution-complete" onClick={() => write(() => { transitionExecutionPlan({ workspaceId, deckId, planId: selectedPlan.planId, lifecycleStatus: "COMPLETED" }); })}>Complete plan</button>
            <button type="button" data-testid="nexora-execution-cancel" onClick={() => write(() => { transitionExecutionPlan({ workspaceId, deckId, planId: selectedPlan.planId, lifecycleStatus: "CANCELLED" }); })}>Cancel plan</button>
          </div>
          <form
            data-testid="nexora-execution-schedule-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              write(() => {
                updateExecutionPlanSchedule({
                  workspaceId,
                  deckId,
                  planId: selectedPlan.planId,
                  plannedStartDate: String(data.get("start") ?? "") || null,
                  targetCompletionDate: String(data.get("due") ?? "") || null,
                  responsiblePerson: String(data.get("person") ?? "") || null,
                });
              });
            }}
            style={{ display: "grid", gap: 6, marginTop: 10 }}
          >
            <input name="start" data-testid="nexora-execution-start-date" type="date" />
            <input name="due" data-testid="nexora-execution-due-date" type="date" />
            <input name="person" data-testid="nexora-execution-person" placeholder="Responsible manager" />
            <button type="submit" data-testid="nexora-execution-schedule-save">Save schedule</button>
          </form>
          <form
            data-testid="nexora-action-create-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              write(() => {
                createManagementAction({
                  workspaceId,
                  deckId,
                  planId: selectedPlan.planId,
                  title: String(data.get("title") ?? ""),
                  dueDate: String(data.get("due") ?? "") || null,
                  canonicalObjectId: String(data.get("objectId") ?? "") || null,
                  assignedPerson: String(data.get("person") ?? "") || null,
                  required: true,
                });
              });
              event.currentTarget.reset();
            }}
            style={{ display: "grid", gap: 6, marginTop: 12 }}
          >
            <input name="title" data-testid="nexora-action-title" placeholder="Action title" />
            <input name="due" data-testid="nexora-action-due" type="date" />
            <select name="objectId" data-testid="nexora-action-object" defaultValue="">
              <option value="">Responsible Object</option>
              {objects.map((object) => <option key={object.canonicalObjectId} value={object.canonicalObjectId}>{object.displayName}</option>)}
            </select>
            <input name="person" data-testid="nexora-action-person" placeholder="Assigned person" />
            <button type="submit" data-testid="nexora-action-create">Create Action</button>
          </form>
          {planActions.map((action) => {
            const schedule = evaluateActionSchedule(action, today);
            return (
              <article key={action.actionId} data-testid={`nexora-action-${action.actionId}`} data-lifecycle={action.lifecycleStatus} data-schedule={schedule} style={{ marginTop: 8, borderTop: `1px solid ${cockpit.border}`, paddingTop: 8 }}>
                <p>{action.title} · {action.lifecycleStatus} · {schedule} · due {action.dueDate ?? "not set"}</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {(["IN_PROGRESS", "BLOCKED", "COMPLETED", "CANCELLED"] as ManagementActionStatus[]).map((status) => (
                    <button key={status} type="button" data-testid={`nexora-action-${status.toLowerCase()}-${action.actionId}`} onClick={() => write(() => { transitionManagementAction({ workspaceId, deckId, actionId: action.actionId, lifecycleStatus: status, blockingReason: status === "BLOCKED" ? "Blocked by manager" : null }); })}>
                      {status.replaceAll("_", " ")}
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
          <form
            data-testid="nexora-result-record-form"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              write(() => {
                recordManagementResult({
                  workspaceId,
                  deckId,
                  planId: selectedPlan.planId,
                  goalId: String(data.get("goalId") ?? "") || preferredAssignment?.goalId || null,
                  assignmentId: String(data.get("assignmentId") ?? "") || preferredAssignment?.relationshipId || null,
                  baselineValue: data.get("baseline") ? Number(data.get("baseline")) : 80,
                  expectedValue: data.get("expected") ? Number(data.get("expected")) : null,
                  evaluationPeriod: String(data.get("period") ?? "") || null,
                });
              });
            }}
            style={{ display: "grid", gap: 6, marginTop: 12 }}
          >
            <select name="assignmentId" data-testid="nexora-result-assignment" defaultValue={preferredAssignment?.relationshipId ?? ""}>
              {assignments.map((assignment) => <option key={assignment.relationshipId} value={assignment.relationshipId}>{getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === assignment.kpiId)?.name ?? "Indicator"} · {assignment.assignment.classification ?? "Unclassified"}</option>)}
            </select>
            <input name="baseline" data-testid="nexora-result-baseline" placeholder="Baseline" defaultValue="80" />
            <input name="expected" data-testid="nexora-result-expected" placeholder="Expected Scenario outcome" defaultValue="96" />
            <input name="period" data-testid="nexora-result-period" placeholder="Evaluation period" defaultValue="2026-04" />
            <button type="submit" data-testid="nexora-result-record">Record Result from Indicator evidence</button>
          </form>
          {results.filter((result) => result.planId === selectedPlan.planId).map((result) => {
            const comparison = compareResultOutcome(result);
            return (
              <article key={result.resultId} data-testid={`nexora-result-${result.resultId}`} data-status={result.status} style={{ marginTop: 8 }}>
                <p>Actual {result.actualValue ?? "unavailable"}{result.unit ?? ""} · Target {result.targetValue ?? "unavailable"} · {result.status.replaceAll("_", " ")}</p>
                <p data-testid="nexora-result-comparison">{comparison.explanation}</p>
                <p>Evidence: {result.evidenceRefs.join(", ") || "Supporting evidence is missing or not linked."}</p>
                <button type="button" data-testid={`nexora-result-review-${result.resultId}`} onClick={() => write(() => { reviewManagementResult({ workspaceId, deckId, resultId: result.resultId, reviewNote: "Manager reviewed the recorded Result." }); })}>Review Result</button>
              </article>
            );
          })}
          {loop ? <p data-testid="nexora-nexoloop-explanation">{loop.explanation}</p> : null}
        </article>
      ) : null}
    </section>
  );
}
