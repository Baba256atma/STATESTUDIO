import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { createManagerDeck } from "@/app/lib/deck/nexoraDeckRegistryAuthority";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "@/app/lib/deck/nexoraDeckRegistry";
import { createDecisionGoal, resetDecisionDomainForTests } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { resetCanonicalMutationJournalForTests } from "@/app/lib/scene-org/canonicalMutationJournal";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { resetDecisionGoalKeyResultsForTests, saveDecisionGoalKeyResult } from "@/app/lib/scene-org/decisionGoalKeyResult";
import {
  PROBLEM_STORAGE_KEY,
  closeProblem,
  confirmProblem,
  createProblemProposal,
  dismissProblem,
  linkProblemGoal,
  linkProblemKeyResult,
  linkProblemKpiContext,
  linkProblemObject,
  reopenProblem,
  resetProblemProposalsForTests,
  type ProblemLifecycleInput,
} from "@/app/lib/scene-org/problemManagement";
import { createManagerWorkspaceFromEntry } from "@/app/lib/workspace/managerWorkspaceEntry";
import { resetWorkspaceRegistryForTests } from "@/app/lib/workspace/workspaceRegistryStore";
import { DEMO_WORKSPACE_ID } from "@/app/lib/workspace/workspaceRegistryContract";
import { NexoraManagementWorkflowBar, activeProblemBadgeCount } from "./NexoraManagementWorkflowBar";
import { ProblemManagementWorkspace, problemDisplayLabel } from "./ProblemManagementWorkspace";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

const NOW = "2026-12-15T12:00:00.000Z";
const LATER = "2026-12-15T13:00:00.000Z";
const DELIVERY = "kpi.shipping.on-time-rate";

function isolate(store: MemoryStorage = new MemoryStorage()) {
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalMutationJournalForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetDecisionGoalKeyResultsForTests(new MemoryStorage());
  resetProblemProposalsForTests(store);
  return store;
}

function company(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  return created;
}

function deck(workspaceId: string, name: string) {
  const created = createManagerDeck({ workspaceId, name, kind: "DEPARTMENT" });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("deck");
  return created.value.deckId;
}

function proposal(workspaceId: string, deckId: string, statement: string, operationId: string, title?: string) {
  const created = createProblemProposal({ workspaceId, deckId, statement, title, operationId, now: NOW });
  if (!created.ok) throw new Error(created.reason);
  return created.value;
}

function move(action: "confirm" | "dismiss" | "close" | "reopen", problem: { workspaceId: string; deckId: string; problemId: string; revision: number }, operationId: string, reason: string | null) {
  const input: ProblemLifecycleInput = {
    workspaceId: problem.workspaceId,
    deckId: problem.deckId,
    problemId: problem.problemId,
    operationId,
    expectedRevision: problem.revision,
    intent: action === "confirm" ? "CONFIRM" : action === "dismiss" ? "DISMISS" : action === "close" ? "CLOSE" : "REOPEN",
    reason,
    now: LATER,
  };
  const result = action === "confirm" ? confirmProblem(input) : action === "dismiss" ? dismissProblem(input) : action === "close" ? closeProblem(input) : reopenProblem(input);
  if (!result.ok) throw new Error(result.reason);
  return result.value;
}

function renderProblems(workspaceId: string, deckId: string | null, props: { initialQuery?: string; initialFilter?: "PENDING" | "ACTIVE" | "HISTORICAL" | null; initialSelectedId?: string | null } = {}) {
  return renderToStaticMarkup(
    <ProblemManagementWorkspace workspaceId={workspaceId} deckId={deckId} {...props} />,
  );
}

test("A01-A10 workflow bar uses the existing workspace authority and does not add a sidebar Problem", () => {
  const shell = readFileSync(new URL("../NexoraExecutiveShell.tsx", import.meta.url), "utf8");
  const leftNav = readFileSync(new URL("../../exs1/shell/ExecutiveLeftNav.tsx", import.meta.url), "utf8");
  const workspace = readFileSync(new URL("./ProblemManagementWorkspace.tsx", import.meta.url), "utf8");
  assert.match(shell, /NexoraManagementWorkflowBar/);
  assert.match(shell, /onSelect=\{onWorkspaceChange\}/);
  assert.match(shell, /application\.workspace !== "problem"/);
  assert.doesNotMatch(leftNav, /Problem/);
  assert.match(workspace, /createProblemProposal/);
  assert.match(workspace, /confirmProblem/);
  assert.doesNotMatch(workspace, /restoreProblemRelationship|assessCanonicalObjectKpi|localStorage/);
  assert.doesNotMatch(leftNav, /New Problem/);
  isolate();
  const workspaceId = company("Workflow Company").workspaceId;
  const finance = deck(workspaceId, "Finance");
  const proposed = proposal(workspaceId, finance, "Several suppliers have reported late payments this week.", "late", "Late supplier payments");
  const html = renderToStaticMarkup(
    <NexoraManagementWorkflowBar active="problem" workspaceId={workspaceId} deckId={finance} onSelect={() => undefined} />,
  );
  assert.match(html, /data-testid="nexora-workflow-problem"/);
  assert.match(html, /aria-checked="true"/);
  assert.match(html, /data-testid="nexora-workflow-overview"/);
  assert.match(html, /data-testid="nexora-workflow-scenario"/);
  assert.match(html, /data-testid="nexora-workflow-decision"/);
  assert.match(html, /data-testid="nexora-workflow-execution"/);
  assert.match(html, /data-testid="nexora-workflow-problem-badge"/);
  assert.equal(activeProblemBadgeCount(workspaceId, finance), 1);
  const created = move("confirm", proposed, "confirm-late", null);
  assert.equal(created.status, "CONFIRMED");
  assert.equal(activeProblemBadgeCount(workspaceId, finance), 0);
  const zero = renderToStaticMarkup(
    <NexoraManagementWorkflowBar active="overview" workspaceId={workspaceId} deckId={deck(workspaceId, "Empty")} onSelect={() => undefined} />,
  );
  assert.doesNotMatch(zero, /nexora-workflow-problem-badge/);
});

test("B01-B13 C01-C04 empty, filters, search, selection, and statement stay manager-controlled", () => {
  const store = isolate();
  const workspaceId = company("Nexora UI Test Company").workspaceId;
  const finance = deck(workspaceId, "Finance");
  const empty = renderProblems(workspaceId, finance);
  assert.match(empty, /No problems yet/);
  assert.match(empty, /Reported management concerns will appear here/);
  assert.match(empty, /Create problem/);
  assert.doesNotMatch(empty, /New Problem/);
  const before = store.getItem(PROBLEM_STORAGE_KEY);
  const proposed = proposal(workspaceId, finance, "A supplier asked for a payment review.", "pending");
  const confirmed = move("confirm", proposal(workspaceId, finance, "Several suppliers have reported late payments this week.", "active", "Late supplier payments"), "confirm-active", null);
  const reopened = move("reopen", move("close", move("confirm", proposal(workspaceId, finance, "A closed concern was raised again.", "reopen"), "confirm-reopen", null), "close-reopen", "The concern was closed."), "reopen-again", "The concern returned.");
  const closed = move("close", move("confirm", proposal(workspaceId, finance, "An earlier payment concern was closed.", "closed"), "confirm-closed", null), "close-old", "Payments resumed.");
  const dismissed = move("dismiss", proposal(workspaceId, finance, "This concern was not a management problem.", "dismissed"), "dismiss-old", "It was a one-time delay.");
  const encoded = store.getItem(PROBLEM_STORAGE_KEY);
  const active = renderProblems(workspaceId, finance);
  assert.match(active, /nexora-problem-count-pending"> 1/);
  assert.match(active, /nexora-problem-count-active"> 2/);
  assert.match(active, /nexora-problem-count-history"> 2/);
  assert.match(active, new RegExp(`nexora-problem-row-${confirmed.problemId}`));
  assert.match(active, new RegExp(`nexora-problem-row-${reopened.problemId}`));
  assert.doesNotMatch(active, new RegExp(`nexora-problem-row-${proposed.problemId}`));
  assert.doesNotMatch(active, new RegExp(`nexora-problem-row-${closed.problemId}`));
  assert.match(active, /Late supplier payments/);
  assert.match(active, /Several suppliers have reported late payments this week\./);
  assert.match(active, /Confirmed|Reopened/);
  assert.doesNotMatch(active, /92%|95%/);
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY), encoded);
  const pending = renderProblems(workspaceId, finance, { initialFilter: "PENDING" });
  assert.match(pending, new RegExp(`nexora-problem-row-${proposed.problemId}`));
  assert.match(pending, /Pending review/);
  assert.doesNotMatch(pending, new RegExp(`nexora-problem-row-${confirmed.problemId}`));
  const history = renderProblems(workspaceId, finance, { initialFilter: "HISTORICAL", initialSelectedId: closed.problemId });
  assert.match(history, new RegExp(`nexora-problem-row-${closed.problemId}`));
  assert.match(history, new RegExp(`nexora-problem-row-${dismissed.problemId}`));
  assert.match(history, /Payments resumed\./);
  const dismissedHtml = renderProblems(workspaceId, finance, { initialFilter: "HISTORICAL", initialSelectedId: dismissed.problemId });
  assert.match(dismissedHtml, /It was a one-time delay\./);
  assert.doesNotMatch(history, new RegExp(`nexora-problem-row-${confirmed.problemId}`));
  const untitled = proposal(workspaceId, finance, "The receiving dock has no written title for this concern.", "untitled");
  const fallback = renderProblems(workspaceId, finance, { initialFilter: "PENDING", initialSelectedId: untitled.problemId });
  assert.match(fallback, /The receiving dock has no written title/);
  assert.equal(problemDisplayLabel(untitled).includes("receiving dock"), true);
  const persian = proposal(workspaceId, finance, "هزینه تولید در سه ماه گذشته افزایش پیدا کرده است\nو هنوز علت اصلی آن مشخص نیست.", "persian", "افزایش هزینه تولید");
  const persianHtml = renderProblems(workspaceId, finance, { initialFilter: "PENDING", initialQuery: "افزایش هزینه", initialSelectedId: persian.problemId });
  assert.match(persianHtml, /افزایش هزینه تولید/);
  assert.match(persianHtml, /علت اصلی آن مشخص نیست/);
  assert.doesNotMatch(persianHtml, /Production cost has increased/);
  const missed = renderProblems(workspaceId, finance, { initialFilter: "ACTIVE", initialQuery: "no-such-problem" });
  assert.match(missed, /No problems match your search/);
  assert.match(missed, /Clear search/);
  assert.doesNotMatch(missed, /No problems yet/);
  const byStatement = renderProblems(workspaceId, finance, { initialFilter: "ACTIVE", initialQuery: "late payments" });
  assert.match(byStatement, /Late supplier payments/);
  assert.notEqual(store.getItem(PROBLEM_STORAGE_KEY), before);
  const other = deck(workspaceId, "Project 2");
  const isolated = renderProblems(workspaceId, other);
  assert.match(isolated, /No problems yet/);
  assert.doesNotMatch(isolated, /Late supplier payments/);
});

test("C05-C15 D01-D08 relationships stay accurate and rendering does not restore them", () => {
  const store = isolate();
  const workspaceId = company("Construction UI Test Company").workspaceId;
  const project = deck(workspaceId, "Project 1");
  const other = deck(workspaceId, "Project 2");
  const schedule = createCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName: "Schedule", deckId: project });
  const treasury = createCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName: "Treasury", deckId: project });
  assert.equal(schedule.ok && treasury.ok, true);
  if (!schedule.ok || !treasury.ok) return;
  const created = move("confirm", proposal(workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery", "Late deliveries"), "confirm-delivery", null);
  linkProblemObject({ workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: LATER });
  linkProblemObject({ workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: treasury.value.canonicalObjectId, now: LATER });
  const goal = createDecisionGoal({ workspaceId, deckId: project, name: "Complete deliveries on time", now: NOW });
  const second = createDecisionGoal({ workspaceId, deckId: project, name: "Keep the line stable", now: NOW });
  assert.equal(goal.ok && second.ok, true);
  if (!goal.ok || !second.ok) return;
  linkProblemGoal({ workspaceId, deckId: project, problemId: created.problemId, goalId: goal.value.goalId, now: LATER });
  linkProblemGoal({ workspaceId, deckId: project, problemId: created.problemId, goalId: second.value.goalId, now: LATER });
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY] }).ok, true);
  assert.equal(approveDeckGoalKpiRelationship({ workspaceId, deckId: project, goalId: goal.value.goalId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY, reason: "Approved delivery indicator.", now: NOW }).ok, true);
  const measurable = saveDecisionGoalKeyResult({ workspaceId, deckId: project, goalId: goal.value.goalId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY, baseline: 70, target: 90, dueDate: "2026-06-30", now: NOW });
  assert.equal(measurable.ok, true);
  if (!measurable.ok) return;
  linkProblemKeyResult({ workspaceId, deckId: project, problemId: created.problemId, resultId: measurable.value.resultId, now: LATER });
  const linked = linkProblemKpiContext({ workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY, period: "2026-03", now: LATER });
  assert.equal(linked.ok, true);
  const shown = renderProblems(workspaceId, project, { initialSelectedId: created.problemId });
  assert.match(shown, /Schedule/);
  assert.match(shown, /Treasury/);
  assert.match(shown, /Complete deliveries on time/);
  assert.match(shown, /Keep the line stable/);
  assert.match(shown, /No evidence linked/);
  assert.match(shown, /No measurement linked/);
  assert.match(shown, /Approved target 90/);
  assert.doesNotMatch(shown, />80%<|>0</);
  saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [] });
  saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY] });
  const encoded = store.getItem(PROBLEM_STORAGE_KEY);
  const archived = renderProblems(workspaceId, project, { initialSelectedId: created.problemId });
  assert.match(archived, /No approved KPI is linked/);
  assert.match(archived, /A linked KPI is no longer approved/);
  assert.match(archived, /archived relationship/);
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY), encoded);
  const otherDeck = renderProblems(workspaceId, other);
  assert.match(otherDeck, /No problems yet/);
  assert.doesNotMatch(otherDeck, /Late deliveries/);
});

test("E13 corrupt Problem storage is not presented as an empty list", () => {
  const store = isolate();
  const workspaceId = company("Corrupt Company").workspaceId;
  const finance = deck(workspaceId, "Finance");
  store.setItem(PROBLEM_STORAGE_KEY, "{");
  resetProblemProposalsForTests(store);
  const html = renderProblems(workspaceId, finance);
  assert.match(html, /nexora-problem-load-error/);
  assert.match(html, /Problem information could not be loaded/);
  assert.doesNotMatch(html, /No problems yet/);
  const demo = renderProblems(DEMO_WORKSPACE_ID, "executive");
  assert.match(demo, /not available for Problem management/);
  assert.doesNotMatch(demo, /No problems yet/);
});

test("F01-F10 shell keeps the stage canvas mounted and hides it while Problem management is open", () => {
  const shell = readFileSync(new URL("../NexoraExecutiveShell.tsx", import.meta.url), "utf8");
  const advisor = readFileSync(new URL("../../exs1/advisor/ExecutiveAdvisorHeader.tsx", import.meta.url), "utf8");
  assert.match(shell, /<NexoraStageMount/);
  assert.match(shell, /stageSurfaceActive=\{!detailWorkspaceOpen && application\.workspace !== "problem"\}/);
  assert.match(shell, /NexoraWorkspaceDialMount/);
  assert.match(advisor, /Advisor/);
  assert.doesNotMatch(shell, /executive-nav-problems/);
});

test("HOST-07 manager Problem save hydrates Hosted authority and reports the actual failure", () => {
  const workspace = readFileSync(new URL("./ProblemManagementWorkspace.tsx", import.meta.url), "utf8");
  const shell = readFileSync(new URL("../NexoraExecutiveShell.tsx", import.meta.url), "utf8");
  assert.match(workspace, /ensureHostedBusinessHydrated/);
  assert.match(workspace, /Enter a management description before saving/);
  assert.match(workspace, /problemCreateFailureMessage\(created\.reason\)/);
  assert.match(workspace, /linkProblemObject/);
  assert.match(workspace, /linkedObject\.ok/);
  assert.match(workspace, /linkedKpi\.ok/);
  assert.match(workspace, /pendingCreateId/);
  assert.match(shell, /registeredActiveDeckId/);
  assert.match(shell, /deckId=\{registeredActiveDeckId\}/);
});
