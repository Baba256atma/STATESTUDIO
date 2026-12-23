import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { MANUFACTURING_DEMO_PROFILE_ID } from "../demo-profile/demoProfileContract.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { BUSINESS_DEMO_WORKSPACE_ID, DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { listDecisionGoals, listDecisionScenarios, listExecutionPlans, listManagerDecisions, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import { createCanonicalObject, getCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection, resetCanonicalObjectKpiSelectionsForTests } from "./canonicalObjectKpiSelection.ts";
import { listActiveDeckGoalKpiRelationships, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import {
  PROBLEM_STORAGE_KEY,
  createProblemProposal,
  getCanonicalProblem,
  listCanonicalProblems,
  resetProblemProposalsForTests,
  type ProblemFailure,
  type ProblemProposalInput,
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

class ThrowingReadStorage extends MemoryStorage {
  override getItem(key: string): string | null {
    if (key === PROBLEM_STORAGE_KEY) throw new Error("denied");
    return super.getItem(key);
  }
}

const NOW = "2026-12-15T12:00:00.000Z";

function isolate(problemStorage: MemoryStorage = new MemoryStorage()) {
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetProblemProposalsForTests(problemStorage);
  return problemStorage;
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

function proposal(input: Partial<ProblemProposalInput> & Pick<ProblemProposalInput, "workspaceId" | "deckId" | "statement" | "operationId">): ProblemProposalInput {
  return { now: NOW, ...input };
}

function reason(input: ProblemProposalInput): ProblemFailure | "ok" {
  const result = createProblemProposal(input);
  return result.ok ? "ok" : result.reason;
}

test("A01-A11 a manager statement becomes one proposed problem without evidence", () => {
  isolate();
  const workspace = company("Construction Company");
  const project = deck(workspace.workspaceId, "Project 1");
  const english = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: project,
    statement: "Customer deliveries have been delayed for three weeks.",
    operationId: "construction-1",
  }));
  assert.equal(english.ok, true);
  if (!english.ok) return;
  assert.equal(english.value.status, "PROPOSED");
  assert.equal(english.value.source, "MANAGER_REPORTED");
  assert.equal(english.value.evidenceStatus, "MISSING");
  assert.equal(english.value.workspaceId, workspace.workspaceId);
  assert.equal(english.value.deckId, project);
  assert.equal(english.value.confirmedAt, null);
  assert.equal(english.value.links.objects.length, 0);
  assert.equal(english.value.links.kpiContexts.length, 0);
  assert.equal(english.value.links.goals.length, 0);
  assert.match(english.value.problemId, /^prb_/);
  assert.equal(english.value.createdAt, NOW);
  assert.equal(english.value.updatedAt, NOW);
  assert.equal(english.value.statement, "Customer deliveries have been delayed for three weeks.");
  const untitled = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: project,
    title: "",
    statement: "Optional title and description may be omitted.",
    description: "",
    operationId: "optional-empty-1",
  }));
  assert.equal(untitled.ok, true);
  if (untitled.ok) {
    assert.equal(untitled.value.title, null);
    assert.equal(untitled.value.description, null);
  }

  const persian = "هزینه تولید در سه ماه گذشته افزایش پیدا کرده است\nو هنوز علت آن را نمی‌دانم.";
  const stored = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: project,
    statement: `  ${persian}  `,
    description: "Line one.\nLine two.",
    operationId: "persian-1",
  }));
  assert.equal(stored.ok, true);
  if (!stored.ok) return;
  assert.equal(stored.value.statement, persian);
  assert.equal(stored.value.description, "Line one.\nLine two.");
  assert.notEqual(stored.value.problemId, english.value.problemId);
});

test("B01-B09 invalid input and authority fields are rejected", () => {
  isolate();
  const workspace = company("Validation Co");
  const project = deck(workspace.workspaceId, "Production");
  const base = { workspaceId: workspace.workspaceId, deckId: project, operationId: "op", now: NOW };
  assert.equal(reason({ ...base, statement: "   " }), "missing-statement");
  assert.equal(reason({ ...base, statement: "" }), "missing-statement");
  assert.equal(reason({ ...base, statement: 12 as unknown as string }), "invalid-attribute");
  assert.equal(reason({ ...base, statement: "Costs are up.", workspaceId: "  " }), "invalid-workspace");
  assert.equal(reason({ ...base, statement: "Costs are up.", deckId: "missing-deck" }), "invalid-deck");
  assert.equal(reason({ ...base, statement: "Costs are up.", status: "CONFIRMED" }), "unauthorized-status");
  assert.equal(reason({ ...base, statement: "Costs are up.", confirmedAt: NOW }), "confirmation-metadata");
  assert.equal(reason({ ...base, statement: "Costs are up.", source: "SIGNAL_SUGGESTED" }), "unsupported-source");
  assert.equal(reason({ ...base, statement: "Costs are up.", source: "GOAL_DEVIATION_SUGGESTED" }), "unsupported-source");
  assert.equal(reason({ ...base, statement: "Costs are up.", problemId: "prb_forced" }), "ownership-override");
  const listed = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.equal(listed.value.length, 0);
});

test("C01-C10 workspace and deck isolation, including protected demos", () => {
  isolate();
  const first = company("Construction Company");
  const second = company("Other Company");
  const project1 = deck(first.workspaceId, "Project 1");
  const project2 = deck(first.workspaceId, "Project 2");
  const otherDeck = deck(second.workspaceId, "Project 1");
  const created = createProblemProposal(proposal({
    workspaceId: first.workspaceId,
    deckId: project1,
    statement: "Customer deliveries have been delayed for three weeks.",
    operationId: "shared-op",
  }));
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const object = createCanonicalObject({
    workspaceId: first.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Schedule",
    deckId: project1,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  const foreignList = listCanonicalProblems(second.workspaceId, otherDeck);
  assert.equal(foreignList.ok, true);
  if (!foreignList.ok) return;
  assert.equal(foreignList.value.length, 0);
  const foreignGet = getCanonicalProblem(second.workspaceId, otherDeck, created.value.problemId);
  assert.equal(foreignGet.ok, false);
  if (foreignGet.ok) return;
  assert.equal(foreignGet.reason, "missing");
  assert.equal(reason(proposal({
    workspaceId: first.workspaceId,
    deckId: "deck-only-on-the-other-workspace",
    statement: "Wrong deck.",
    operationId: "cross",
  })), "invalid-deck");
  const switched = listCanonicalProblems(first.workspaceId, project2);
  assert.equal(switched.ok, true);
  if (!switched.ok) return;
  assert.equal(switched.value.length, 0);
  const restored = listCanonicalProblems(first.workspaceId, project1);
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.equal(restored.value[0]?.problemId, created.value.problemId);
  assert.equal(getCanonicalObject(first.workspaceId, object.value.canonicalObjectId)?.displayName, "Schedule");
  assert.equal(reason(proposal({ workspaceId: DEMO_WORKSPACE_ID, deckId: project1, statement: "Demo must not become a manager problem.", operationId: "demo" })), "protected-workspace");
  assert.equal(reason(proposal({ workspaceId: BUSINESS_DEMO_WORKSPACE_ID, deckId: project1, statement: "Business demo must not become a manager problem.", operationId: "business-demo" })), "protected-workspace");
  assert.equal(reason(proposal({ workspaceId: MANUFACTURING_DEMO_PROFILE_ID, deckId: project1, statement: "Manufacturing demo must not become a manager problem.", operationId: "manufacturing" })), "protected-workspace");
  const fixture = getCanonicalProblem(first.workspaceId, project1, "ctx-problem-capacity");
  assert.equal(fixture.ok, false);
  if (fixture.ok) return;
  assert.equal(fixture.reason, "missing");
  assert.equal(reason(proposal({ workspaceId: first.workspaceId, deckId: "not-a-deck", statement: "Do not fall back.", operationId: "fallback" })), "invalid-deck");
  const executive = listCanonicalProblems(first.workspaceId, "executive");
  assert.equal(executive.ok, true);
  if (!executive.ok) return;
  assert.equal(executive.value.some((problem) => problem.statement === "Do not fall back."), false);
});

test("D01-D12 persistence, failure, and immutability", () => {
  const store = isolate();
  const workspace = company("Manufacturing Company Test Workspace");
  const production = deck(workspace.workspaceId, "Production");
  const first = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "Production costs are increasing and I do not yet know why.",
    operationId: "proposal-a",
  }));
  assert.equal(first.ok, true);
  if (!first.ok) return;
  resetProblemProposalsForTests(store);
  const reloaded = getCanonicalProblem(workspace.workspaceId, production, first.value.problemId);
  assert.equal(reloaded.ok, true);
  if (!reloaded.ok) return;
  assert.equal(reloaded.value.statement, first.value.statement);
  const second = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "A second concern.",
    operationId: "proposal-b",
  }));
  assert.equal(second.ok, true);
  store.failProblemWrites = 1;
  const failed = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "This write must fail.",
    operationId: "proposal-c",
  }));
  assert.equal(failed.ok, false);
  if (failed.ok) return;
  assert.equal(failed.reason, "storage-failed");
  const still = listCanonicalProblems(workspace.workspaceId, production);
  assert.equal(still.ok, true);
  if (!still.ok) return;
  assert.equal(still.value.length, 2);
  assert.equal(still.value.some((problem) => problem.statement.includes("must fail")), false);
  const denied = new ThrowingReadStorage();
  denied.values.set(PROBLEM_STORAGE_KEY, store.getItem(PROBLEM_STORAGE_KEY) ?? "");
  resetProblemProposalsForTests(denied);
  const deniedList = listCanonicalProblems(workspace.workspaceId, production);
  assert.equal(deniedList.ok, false);
  if (deniedList.ok) return;
  assert.equal(deniedList.reason, "storage-failed");
  resetProblemProposalsForTests(store);
  store.values.set(PROBLEM_STORAGE_KEY, "{");
  resetProblemProposalsForTests(store);
  const corrupt = listCanonicalProblems(workspace.workspaceId, production);
  assert.equal(corrupt.ok, false);
  if (corrupt.ok) return;
  assert.equal(corrupt.reason, "corrupt");
  store.values.set(PROBLEM_STORAGE_KEY, JSON.stringify({ identity: "nexora.problem", schemaVersion: 1, workspaces: { [workspace.workspaceId]: { next: 1, problems: [{ bad: true }], operations: {} } } }));
  resetProblemProposalsForTests(store);
  const invalid = listCanonicalProblems(workspace.workspaceId, production);
  assert.equal(invalid.ok, false);
  if (invalid.ok) return;
  assert.equal(invalid.reason, "corrupt");
  store.values.set(PROBLEM_STORAGE_KEY, JSON.stringify({ identity: "nexora.problem", schemaVersion: 99, workspaces: {} }));
  resetProblemProposalsForTests(store);
  const unsupported = listCanonicalProblems(workspace.workspaceId, production);
  assert.equal(unsupported.ok, false);
  if (unsupported.ok) return;
  assert.equal(unsupported.reason, "unsupported-version");
  assert.equal(store.getItem(PROBLEM_STORAGE_KEY)?.includes("\"schemaVersion\":99"), true);
  store.values.delete(PROBLEM_STORAGE_KEY);
  resetProblemProposalsForTests(store);
  const again = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "Production costs are increasing and I do not yet know why.",
    operationId: "proposal-a",
  }));
  assert.equal(again.ok, true);
  if (!again.ok) return;
  assert.throws(() => { (again.value.links.objects as unknown as { push(value: string): void }).push("mutated"); });
  const reread = getCanonicalProblem(workspace.workspaceId, production, again.value.problemId);
  assert.equal(reread.ok, true);
  if (!reread.ok) return;
  assert.equal(reread.value.links.objects.length, 0);
  const raw = store.getItem(PROBLEM_STORAGE_KEY);
  store.values.set(PROBLEM_STORAGE_KEY, `${raw} `);
  const conflict = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "Another.",
    operationId: "proposal-d",
  }));
  assert.equal(conflict.ok, false);
  if (conflict.ok) return;
  assert.equal(conflict.reason, "revision-conflict");
});

test("E01-E10 and G01-G08 a proposal does not approve, invent, or execute", () => {
  isolate();
  const workspace = company("Manufacturing Company Test Workspace");
  const production = deck(workspace.workspaceId, "Production");
  const created = createProblemProposal(proposal({
    workspaceId: workspace.workspaceId,
    deckId: production,
    statement: "Our operating costs are increasing.",
    operationId: "evidence",
  }));
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.value.status, "PROPOSED");
  assert.equal(created.value.confirmedAt, null);
  assert.equal(created.value.closedAt, null);
  assert.equal(created.value.confirmedByLabel, null);
  assert.equal(created.value.evidenceStatus, "MISSING");
  assert.equal(JSON.stringify(created.value).includes("20%"), false);
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, "none"), null);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: workspace.workspaceId, deckId: production }).length, 0);
  assert.equal(listDecisionGoals(workspace.workspaceId, production).length, 0);
  assert.equal(listDecisionScenarios(workspace.workspaceId, production).length, 0);
  assert.equal(listManagerDecisions(workspace.workspaceId, production).length, 0);
  assert.equal(listExecutionPlans(workspace.workspaceId, production).length, 0);
  const source = readFileSync(new URL("./problemManagement.ts", import.meta.url), "utf8");
  for (const symbol of ["saveCanonicalObjectKpiSelection", "approveDeckGoalKpiRelationship", "createCausalInvestigation", "approveManagerDecision", "createExecutionPlan", "nexoParetoEngine", "createCanonicalObject"]) {
    assert.equal(source.includes(symbol), false, symbol);
  }
});

test("F01-F06 retries are safe and similar statements stay distinct", () => {
  const store = isolate();
  const workspace = company("Retry Co");
  const project = deck(workspace.workspaceId, "Project 1");
  const other = deck(workspace.workspaceId, "Project 2");
  const input = proposal({
    workspaceId: workspace.workspaceId,
    deckId: project,
    statement: "Customer deliveries have been delayed for three weeks.",
    operationId: "same-op",
  });
  const first = createProblemProposal(input);
  const second = createProblemProposal(input);
  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) return;
  assert.equal(second.replayed, true);
  assert.equal(second.value.problemId, first.value.problemId);
  const once = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(once.ok, true);
  if (!once.ok) return;
  assert.equal(once.value.length, 1);
  assert.equal(reason({ ...input, statement: "A different concern." }), "operation-conflict");
  const similar = createProblemProposal({ ...input, operationId: "other-op" });
  assert.equal(similar.ok, true);
  if (!similar.ok) return;
  assert.notEqual(similar.value.problemId, first.value.problemId);
  const elsewhere = createProblemProposal({ ...input, deckId: other });
  assert.equal(elsewhere.ok, true);
  if (!elsewhere.ok) return;
  assert.notEqual(elsewhere.value.problemId, first.value.problemId);
  store.failProblemWrites = 1;
  const failed = createProblemProposal({ ...input, operationId: "after-fail", statement: "Retry me." });
  assert.equal(failed.ok, false);
  const retried = createProblemProposal({ ...input, operationId: "after-fail", statement: "Retry me." });
  assert.equal(retried.ok, true);
  const listed = listCanonicalProblems(workspace.workspaceId, project);
  assert.equal(listed.ok, true);
  if (!listed.ok) return;
  assert.equal(listed.value.filter((problem) => problem.statement === "Retry me.").length, 1);
});
