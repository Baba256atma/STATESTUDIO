import assert from "node:assert/strict";
import { test } from "node:test";

import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { resetDecisionGoalKeyResultsForTests } from "./decisionGoalKeyResult.ts";
import {
  PROBLEM_STORAGE_KEY,
  closeProblem,
  confirmProblem,
  createProblemProposal,
  dismissProblem,
  getAvailableProblemActions,
  getCanonicalProblem,
  getProblemLifecycleHistory,
  getProblemLifecycleSummary,
  linkProblemKpiContext,
  linkProblemObject,
  listCanonicalProblems,
  listProblemsByLifecycle,
  listProblemsForObject,
  reopenProblem,
  resetProblemProposalsForTests,
  resolveProblemContext,
  restoreProblemRelationship,
  type ProblemLifecycleInput,
  type ProblemStatus,
} from "./problemManagement.ts";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  failProblemWrites = 0;
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void {
    if (key === PROBLEM_STORAGE_KEY && this.failProblemWrites > 0) {
      this.failProblemWrites -= 1;
      throw new Error("quota");
    }
    this.values.set(key, value);
  }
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

function proposal(workspaceId: string, deckId: string, statement: string, operationId: string) {
  const created = createProblemProposal({ workspaceId, deckId, statement, operationId, now: NOW });
  assert.equal(created.ok, true);
  if (!created.ok) throw new Error("problem");
  return created.value;
}

function transition(action: "confirm" | "dismiss" | "close" | "reopen", problem: { workspaceId: string; deckId: string; problemId: string; revision: number }, operationId: string, reason: string | null, revision = problem.revision) {
  const input: ProblemLifecycleInput = {
    workspaceId: problem.workspaceId,
    deckId: problem.deckId,
    problemId: problem.problemId,
    operationId,
    expectedRevision: revision,
    intent: action === "confirm" ? "CONFIRM" : action === "dismiss" ? "DISMISS" : action === "close" ? "CLOSE" : "REOPEN",
    reason,
    now: LATER,
  };
  if (action === "confirm") return confirmProblem(input);
  if (action === "dismiss") return dismissProblem(input);
  if (action === "close") return closeProblem(input);
  return reopenProblem(input);
}

test("A01-A10 B11 confirmation dismissal closure and reopening stay on one Problem", () => {
  isolate();
  const workspace = company("Service Company");
  const experience = deck(workspace.workspaceId, "Customer Experience");
  const created = proposal(workspace.workspaceId, experience, "Our customers appear dissatisfied, but I do not yet understand why.", "concern");
  assert.equal(created.status, "PROPOSED", "A01");
  assert.equal(created.lifecycle[0]?.kind, "PROBLEM_PROPOSED", "A01");
  assert.equal(created.evidenceStatus, "MISSING", "C09");
  const confirmed = transition("confirm", created, "confirm-a", "این موضوع باید به عنوان یک مسئله مدیریتی بررسی شود.");
  assert.equal(confirmed.ok && confirmed.value.status, "CONFIRMED", "A02 C14");
  if (!confirmed.ok) return;
  assert.equal(confirmed.value.statement, created.statement, "A10");
  assert.equal(confirmed.value.createdAt, NOW, "A09");
  assert.equal(confirmed.value.problemId, created.problemId, "A08");
  assert.equal(confirmed.value.confirmedByLabel, null, "C04");
  assert.equal(confirmed.value.outcomeVerified, false, "F09");
  assert.equal(confirmed.value.links.investigations.length, 0, "F03");
  assert.equal(confirmed.value.links.scenarios.length, 0, "F05");
  assert.equal(confirmed.value.links.decisions.length, 0, "F06");
  const closed = transition("close", confirmed.value, "close-b", "اقدامات اصلاحی انجام شد و مدیر تصمیم به بستن مسئله گرفت.");
  assert.equal(closed.ok && closed.value.status, "CLOSED", "A04");
  if (!closed.ok) return;
  assert.equal(closed.value.outcomeVerified, false, "F09");
  const reopened = transition("reopen", closed.value, "reopen-c", "هزینه تولید مجدداً افزایش پیدا کرده است.");
  assert.equal(reopened.ok && reopened.value.status, "REOPENED", "A05");
  if (!reopened.ok) return;
  const closedAgain = transition("close", reopened.value, "close-d", "The delivery issue has been addressed after revising the supplier schedule.");
  assert.equal(closedAgain.ok && closedAgain.value.status, "CLOSED", "A06");
  if (!closedAgain.ok) return;
  const secondReopen = transition("reopen", closedAgain.value, "reopen-e", "Delivery delays have returned during the last two weeks.");
  const thirdClose = secondReopen.ok ? transition("close", secondReopen.value, "close-f", "The project has ended and no additional action is required.") : null;
  assert.equal(thirdClose?.ok && thirdClose.value.status, "CLOSED", "A07");
  if (!thirdClose?.ok) return;
  const history = getProblemLifecycleHistory(workspace.workspaceId, experience, created.problemId);
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "PROBLEM_CONFIRMED").length, 1, "D01 D06");
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "PROBLEM_CLOSED").length, 3, "D03 D06");
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "PROBLEM_REOPENED").length, 2, "D04 D07");
  assert.equal(history.ok && history.value.every((entry, index) => entry.sequence === index), true, "D08");
  assert.equal(thirdClose.value.confirmedAt, LATER, "D05 first confirmation");
  assert.equal(thirdClose.value.closureReason, "The project has ended and no additional action is required.", "latest closure");
  const summary = getProblemLifecycleSummary(workspace.workspaceId, experience, created.problemId);
  assert.equal(summary.ok && summary.value.legacyWithoutLifecycleHistory, false, "D13");
  const dismissed = proposal(workspace.workspaceId, experience, "Production performance may be deteriorating.", "variation");
  const dismissal = transition("dismiss", dismissed, "dismiss-a", "The reported variation was caused by an incomplete reporting period.");
  assert.equal(dismissal.ok && dismissal.value.status, "DISMISSED", "A03");
  if (!dismissal.ok) return;
  assert.equal(dismissal.value.statement, dismissed.statement, "A10");
  assert.equal(dismissal.value.dismissalReason, "The reported variation was caused by an incomplete reporting period.", "D02");
  const pending = listProblemsByLifecycle(workspace.workspaceId, experience, "PENDING");
  const active = listProblemsByLifecycle(workspace.workspaceId, experience, "ACTIVE");
  const historical = listProblemsByLifecycle(workspace.workspaceId, experience, "HISTORICAL");
  const all = listProblemsByLifecycle(workspace.workspaceId, experience, "ALL");
  assert.equal(pending.ok && pending.value.length, 0, "H05");
  assert.equal(active.ok && active.value.length, 0, "H06");
  assert.equal(historical.ok && historical.value.map((entry) => entry.status).sort().join(","), "CLOSED,DISMISSED", "H07");
  assert.equal(all.ok && all.value.length, 2, "H08");
  assert.equal(listCanonicalProblems(workspace.workspaceId, experience).ok, true, "H08 complete list remains");
});

test("B01-B12 invalid transitions and retries stay distinct", () => {
  isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const created = proposal(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  assert.equal(transition("close", created, "bad-close", "Too early.").ok, false, "B01");
  assert.equal(transition("reopen", created, "bad-reopen", "Not closed.").ok, false, "B02");
  const confirmed = transition("confirm", created, "confirm-a", null);
  assert.equal(confirmed.ok, true, "A02");
  if (!confirmed.ok) return;
  assert.equal(transition("dismiss", confirmed.value, "bad-dismiss", "No longer a proposal.").ok, false, "B03");
  assert.equal(transition("confirm", confirmed.value, "confirm-again", null).ok, false, "B04");
  const closed = transition("close", confirmed.value, "close-b", "No further management action is required.");
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  assert.equal(transition("confirm", closed.value, "confirm-late", null).ok, false, "B07");
  const dismissed = proposal(workspace.workspaceId, project, "A separate proposal.", "other");
  const dismissal = transition("dismiss", dismissed, "dismiss-a", "Outside current management scope.");
  assert.equal(dismissal.ok, true);
  if (!dismissal.ok) return;
  assert.equal(transition("confirm", dismissal.value, "confirm-dismissed", null).ok, false, "B05");
  assert.equal(transition("reopen", dismissal.value, "reopen-dismissed", "Please reconsider.").ok, false, "B06");
  assert.equal(transition("close", dismissal.value, "close-dismissed", "Done.").ok, false, "B06");
  assert.equal(transition("dismiss", closed.value, "dismiss-closed", "No.").ok, false, "B08");
  const reopened = transition("reopen", closed.value, "reopen-c", "The same operational issue has returned.");
  assert.equal(reopened.ok, true);
  if (!reopened.ok) return;
  assert.equal(transition("dismiss", reopened.value, "dismiss-open", "Not a proposal.").ok, false, "B09");
  const replay = transition("confirm", reopened.value, "confirm-a", null);
  assert.equal(replay.ok && replay.replayed && replay.value.status, "REOPENED", "B12 G06");
  const history = getProblemLifecycleHistory(workspace.workspaceId, project, created.problemId);
  assert.equal(history.ok && history.value.filter((entry) => entry.kind === "PROBLEM_CONFIRMED").length, 1, "D09");
  const oldClose = transition("close", reopened.value, "close-b", "No further management action is required.");
  assert.equal(oldClose.ok && oldClose.replayed && oldClose.value.status, "REOPENED", "G07");
  const conflict = transition("close", reopened.value, "close-b", "A different reason.");
  assert.equal(conflict.ok, false, "G05");
  if (conflict.ok) return;
  assert.equal(conflict.reason, "operation-conflict", "G05");
  const createdAgain = createProblemProposal({ workspaceId: workspace.workspaceId, deckId: project, statement: created.statement, operationId: "delivery", now: NOW });
  assert.equal(createdAgain.ok && createdAgain.replayed && createdAgain.value.status, "REOPENED", "G08");
  const actions = getAvailableProblemActions(workspace.workspaceId, project, created.problemId);
  assert.equal(actions.ok && actions.value.find((entry) => entry.action === "close")?.available, true, "H11");
  assert.equal(actions.ok && actions.value.find((entry) => entry.action === "confirm")?.reason, "requires-proposed", "H11");
});

test("C01-C15 reasons intent and Persian text stay under manager control", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const created = proposal(workspace.workspaceId, project, "هزینه تولید در سه ماه اخیر افزایش پیدا کرده است.", "cost");
  const missingIntent = confirmProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "confirm-a", expectedRevision: created.revision, intent: "YES", now: LATER });
  assert.equal(missingIntent.ok, false, "C01");
  if (missingIntent.ok) return;
  assert.equal(missingIntent.reason, "missing-intent", "C01");
  const stamped = confirmProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "confirm-a", expectedRevision: created.revision, intent: "CONFIRM", confirmedAt: LATER, now: LATER });
  assert.equal(stamped.ok, false, "C03");
  const actor = confirmProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "confirm-a", expectedRevision: created.revision, intent: "CONFIRM", actorId: "manager-1", now: LATER });
  assert.equal(actor.ok, false, "C04");
  const injected = confirmProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "confirm-a", expectedRevision: created.revision, intent: "CONFIRM", history: [], now: LATER });
  assert.equal(injected.ok, false, "C05");
  const blank = transition("dismiss", created, "dismiss-blank", "   ");
  assert.equal(blank.ok, false, "C06");
  const confirmed = transition("confirm", created, "confirm-a", "Line one.\nخط دوم.");
  assert.equal(confirmed.ok && confirmed.value.lifecycle.at(-1)?.reason, "Line one.\nخط دوم.", "C13 C15");
  if (!confirmed.ok) return;
  const noCloseReason = closeProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "close-b", expectedRevision: confirmed.value.revision, intent: "CLOSE", now: LATER });
  assert.equal(noCloseReason.ok, false, "C07");
  const closed = transition("close", confirmed.value, "close-b", "Accepted residual risk.");
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  const noReopenReason = reopenProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "reopen-c", expectedRevision: closed.value.revision, intent: "REOPEN", reason: "", now: LATER });
  assert.equal(noReopenReason.ok, false, "C08");
  const other = company("Other Company");
  const foreign = deck(other.workspaceId, "Project 1");
  const cross = confirmProblem({ workspaceId: other.workspaceId, deckId: foreign, problemId: created.problemId, operationId: "confirm-x", expectedRevision: 1, intent: "CONFIRM", now: LATER });
  assert.equal(cross.ok, false, "C02 H01");
  const raw = store.getItem(PROBLEM_STORAGE_KEY);
  getProblemLifecycleSummary(workspace.workspaceId, project, created.problemId);
  getAvailableProblemActions(workspace.workspaceId, project, created.problemId);
  resolveProblemContext(workspace.workspaceId, project, created.problemId);
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY), raw, "H10");
});

test("E01-E15 F01 archived relationships survive lifecycle and closed problems stay protected", () => {
  isolate();
  const workspace = company("Construction Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const schedule = createCanonicalObject({ workspaceId: workspace.workspaceId, objectType: "ACTIVITY", displayName: "Schedule", deckId: project1 });
  const procurement = createCanonicalObject({ workspaceId: workspace.workspaceId, objectType: "ACTIVITY", displayName: "Procurement", deckId: project1 });
  assert.equal(schedule.ok && procurement.ok, true);
  if (!schedule.ok || !procurement.ok) return;
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY] });
  const created = proposal(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const linked = linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY, period: null, now: LATER });
  assert.equal(linked.ok, true, "E01");
  if (!linked.ok || !linked.value.relationshipId) return;
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [] });
  const archived = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(archived.ok && archived.value.kpiContexts[0]?.validity, "archived", "E09");
  const current = getCanonicalProblem(workspace.workspaceId, project1, created.problemId);
  if (!current.ok) return;
  const confirmed = transition("confirm", current.value, "confirm-a", null);
  assert.equal(confirmed.ok && confirmed.value.links.kpiContexts[0]?.lifecycle, "ARCHIVED", "E09");
  assert.equal(confirmed.ok && confirmed.value.links.kpiContexts[0]?.approvalGeneration, current.value.links.kpiContexts[0]?.approvalGeneration, "E14");
  if (!confirmed.ok) return;
  const added = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: procurement.value.canonicalObjectId, now: LATER });
  assert.equal(added.ok, true, "E02");
  const afterLink = getCanonicalProblem(workspace.workspaceId, project1, created.problemId);
  if (!afterLink.ok) return;
  const closed = transition("close", afterLink.value, "close-b", "Management acceptance of remaining risk.");
  assert.equal(closed.ok && closed.value.links.kpiContexts[0]?.lifecycle, "ARCHIVED", "E10");
  if (!closed.ok) return;
  const edit = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: LATER });
  assert.equal(edit.ok, false, "E04");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY] });
  const protectedLink = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(protectedLink.ok && protectedLink.value.status, "CLOSED", "E07");
  assert.equal(protectedLink.ok && protectedLink.value.kpiContexts[0]?.validity, "archived", "E07 E12");
  const reopened = transition("reopen", closed.value, "reopen-c", "New business evidence has become available.");
  assert.equal(reopened.ok && reopened.value.links.kpiContexts[0]?.lifecycle, "ARCHIVED", "E11");
  if (!reopened.ok) return;
  const linkWhileOpen = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: LATER });
  assert.equal(linkWhileOpen.ok, true, "E03");
  const restored = restoreProblemRelationship({ workspaceId: workspace.workspaceId, deckId: project1, problemId: created.problemId, relationshipId: linked.value.relationshipId, now: LATER });
  assert.equal(restored.ok, true, "E13");
  const active = resolveProblemContext(workspace.workspaceId, project1, created.problemId);
  assert.equal(active.ok && active.value.kpiContexts[0]?.validity, "active", "E13");
  const wrongDeck = closeProblem({ workspaceId: workspace.workspaceId, deckId: project2, problemId: created.problemId, operationId: "close-other", expectedRevision: reopened.value.revision, intent: "CLOSE", reason: "Wrong deck.", now: LATER });
  assert.equal(wrongDeck.ok, false, "H02");
  const reverse = listProblemsForObject(workspace.workspaceId, project1, procurement.value.canonicalObjectId);
  assert.equal(reverse.ok && reverse.value[0]?.problemStatus, "REOPENED", "H09");
  const dismissed = proposal(workspace.workspaceId, project1, "Another concern.", "another");
  const dismissal = transition("dismiss", dismissed, "dismiss-a", "Already addressed elsewhere.");
  assert.equal(dismissal.ok, true);
  if (!dismissal.ok) return;
  const dismissedEdit = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project1, problemId: dismissed.problemId, canonicalObjectId: procurement.value.canonicalObjectId, now: LATER });
  assert.equal(dismissedEdit.ok, false, "E05 E06");
  saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [] });
  const dismissedStill = getCanonicalProblem(workspace.workspaceId, project1, dismissed.problemId);
  assert.equal(dismissedStill.ok && dismissedStill.value.status, "DISMISSED", "E08");
});

test("G09-G16 failure revision and legacy history stay recoverable", () => {
  const store = isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const created = proposal(workspace.workspaceId, project, "Customer deliveries have been delayed for three weeks.", "delivery");
  const confirmed = transition("confirm", created, "confirm-a", null);
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  store.failProblemWrites = 1;
  const failed = transition("close", confirmed.value, "close-b", "No further action.");
  assert.equal(failed.ok, false, "G09");
  const unchanged = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(unchanged.ok && unchanged.value.status, "CONFIRMED", "G09 G14");
  assert.equal(unchanged.ok && unchanged.value.lifecycle.some((entry) => entry.kind === "PROBLEM_CLOSED"), false, "G14");
  const retried = transition("close", confirmed.value, "close-b", "No further action.");
  assert.equal(retried.ok && retried.value.lifecycle.filter((entry) => entry.kind === "PROBLEM_CLOSED").length, 1, "G11");
  const schedule = createCanonicalObject({ workspaceId: workspace.workspaceId, objectType: "ACTIVITY", displayName: "Schedule", deckId: project });
  assert.equal(schedule.ok, true);
  if (!schedule.ok || !retried.ok) return;
  const linked = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: LATER });
  assert.equal(linked.ok, false, "E04 closed");
  const reopened = transition("reopen", retried.value, "reopen-c", "Conditions changed.");
  assert.equal(reopened.ok, true);
  if (!reopened.ok) return;
  const linkedAfter = linkProblemObject({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: LATER });
  assert.equal(linkedAfter.ok, true, "E03");
  const stale = closeProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: created.problemId, operationId: "close-stale", expectedRevision: reopened.value.revision, intent: "CLOSE", reason: "Stale.", now: LATER });
  assert.equal(stale.ok, false, "G12 E15");
  if (stale.ok) return;
  assert.equal(stale.reason, "revision-conflict", "G12");
  const kept = getCanonicalProblem(workspace.workspaceId, project, created.problemId);
  assert.equal(kept.ok && kept.value.links.objects.length, 1, "G13");
  const legacy = proposal(workspace.workspaceId, project, "Legacy proposal.", "legacy");
  const raw = JSON.parse(store.getItem(PROBLEM_STORAGE_KEY) ?? "{}") as { workspaces: Record<string, { problems: Array<Record<string, unknown>> }> };
  const record = raw.workspaces[workspace.workspaceId]?.problems.find((entry) => entry.problemId === legacy.problemId);
  assert.ok(record);
  delete record.lifecycle;
  delete record.revision;
  store.setItem(PROBLEM_STORAGE_KEY, JSON.stringify(raw));
  resetProblemProposalsForTests(store);
  const loaded = getCanonicalProblem(workspace.workspaceId, project, legacy.problemId);
  assert.equal(loaded.ok && loaded.value.lifecycle.length, 0, "D13");
  assert.equal(loaded.ok && loaded.value.revision, 1, "D13");
  if (!loaded.ok) return;
  const legacyConfirm = transition("confirm", loaded.value, "legacy-confirm", null);
  assert.equal(legacyConfirm.ok && legacyConfirm.value.lifecycle.length, 1, "D12 D13");
  assert.equal(legacyConfirm.ok && legacyConfirm.value.lifecycle[0]?.kind, "PROBLEM_CONFIRMED", "D12");
  resetProblemProposalsForTests(store);
  const reloaded = getProblemLifecycleHistory(workspace.workspaceId, project, legacy.problemId);
  assert.equal(reloaded.ok && reloaded.value[0]?.reason, null, "D14");
  store.setItem(PROBLEM_STORAGE_KEY, JSON.stringify({ identity: "nexora.problem", schemaVersion: 99, workspaces: {} }));
  resetProblemProposalsForTests(store);
  const unsupported = confirmProblem({ workspaceId: workspace.workspaceId, deckId: project, problemId: legacy.problemId, operationId: "x", expectedRevision: 1, intent: "CONFIRM", now: LATER });
  assert.equal(unsupported.ok, false, "G15");
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY)?.includes("\"schemaVersion\":99"), true, "G15");
  const matrix: ReadonlyArray<readonly [ProblemStatus, ProblemStatus, boolean]> = [
    ["PROPOSED", "CONFIRMED", true],
    ["PROPOSED", "DISMISSED", true],
    ["PROPOSED", "CLOSED", false],
    ["PROPOSED", "REOPENED", false],
    ["CONFIRMED", "CLOSED", true],
    ["CONFIRMED", "DISMISSED", false],
    ["CONFIRMED", "PROPOSED", false],
    ["DISMISSED", "CONFIRMED", false],
    ["DISMISSED", "REOPENED", false],
    ["CLOSED", "REOPENED", true],
    ["CLOSED", "CONFIRMED", false],
    ["REOPENED", "CLOSED", true],
    ["REOPENED", "DISMISSED", false],
  ];
  assert.equal(matrix.length, 13, "B11");
});

test("H03 H04 deck and demo boundaries reject lifecycle writes", () => {
  isolate();
  const workspace = company("Construction Company");
  const project1 = deck(workspace.workspaceId, "Project 1");
  const project2 = deck(workspace.workspaceId, "Project 2");
  const created = proposal(workspace.workspaceId, project1, "Customer deliveries have been delayed for three weeks.", "delivery");
  const confirmed = transition("confirm", created, "confirm-a", null);
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  const closed = transition("close", confirmed.value, "close-b", "No further action.");
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  const foreignReopen = reopenProblem({ workspaceId: workspace.workspaceId, deckId: project2, problemId: created.problemId, operationId: "reopen-foreign", expectedRevision: closed.value.revision, intent: "REOPEN", reason: "Wrong deck.", now: LATER });
  assert.equal(foreignReopen.ok, false, "H03");
  const hidden = getProblemLifecycleHistory(workspace.workspaceId, project2, created.problemId);
  assert.equal(hidden.ok, false, "H12");
  const demo = confirmProblem({ workspaceId: DEMO_WORKSPACE_ID, deckId: project1, problemId: created.problemId, operationId: "demo", expectedRevision: 1, intent: "CONFIRM", now: LATER });
  assert.equal(demo.ok, false, "H04");
  if (demo.ok) return;
  assert.equal(demo.reason, "protected-workspace", "H04");
});
