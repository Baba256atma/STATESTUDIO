import assert from "node:assert/strict";
import { test } from "node:test";

import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import {
  CANONICAL_DECISION_STORAGE_KEY,
  listDecisionGoals,
  resetDecisionDomainForTests,
} from "../scene-org/canonicalDecisionDomain.ts";
import { createDeckWithOptionalGoal } from "./createDeckWithOptionalGoal.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "./nexoraDeckIdentityContract.ts";
import {
  NEXORA_DECK_REGISTRY_STORAGE_KEY,
  listWorkspaceDecks,
  readActiveDeckId,
  recoverDeckRegistryFromStorage,
  resetDeckRegistryForTests,
  setDeckRegistryStorageForTests,
} from "./nexoraDeckRegistry.ts";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number {
    return this.values.size;
  }
  clear(): void {
    this.values.clear();
  }
  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

class DecisionWriteFailure extends MemoryStorage {
  override setItem(key: string, value: string): void {
    if (key === CANONICAL_DECISION_STORAGE_KEY) throw new Error("quota");
    super.setItem(key, value);
  }
}

function isolate(decisionStorage: Storage = new MemoryStorage()): MemoryStorage {
  const deckStorage = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(deckStorage);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(decisionStorage);
  return deckStorage;
}

function company() {
  const created = createManagerWorkspaceFromEntry({ name: "Deck Goal Check", kind: "BUSINESS" });
  assert.ok(created);
  return created;
}

test("a blank goal creates the deck by name and leaves the decision list empty", () => {
  isolate();
  const workspace = company();
  const created = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Name only",
    goal: "   ",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.goalId, null);
  assert.equal(readActiveDeckId(workspace.workspaceId), NEXORA_EXECUTIVE_DECK_ID);
  assert.equal(listDecisionGoals(workspace.workspaceId, created.deckId).length, 0);
  assert.equal(listWorkspaceDecks(workspace.workspaceId).some((deck) => deck.name === "Name only"), true);
});

test("a supplied goal is saved on the new deck and that deck becomes active", () => {
  isolate();
  const workspace = company();
  const created = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "  Project 1  ",
    goal: "  Complete deliveries on time.  ",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(readActiveDeckId(workspace.workspaceId), created.deckId);
  const goals = listDecisionGoals(workspace.workspaceId, created.deckId);
  assert.equal(goals.length, 1);
  assert.equal(goals[0]?.name, "Complete deliveries on time.");
  assert.equal(goals[0]?.description, "");
  assert.equal(goals[0]?.targetValue, null);
  assert.equal(goals[0]?.timeHorizon, null);
  assert.equal(goals[0]?.deckId, created.deckId);
});

test("each deck keeps only the goal saved with it", () => {
  isolate();
  const workspace = company();
  const first = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 1",
    goal: "Complete deliveries on time.",
  });
  const second = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 2",
    goal: "Keep materials costs within budget.",
  });
  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) return;
  assert.deepEqual(listDecisionGoals(workspace.workspaceId, first.deckId).map((goal) => goal.name), ["Complete deliveries on time."]);
  assert.deepEqual(listDecisionGoals(workspace.workspaceId, second.deckId).map((goal) => goal.name), ["Keep materials costs within budget."]);
});

test("an invalid goal is rejected before a deck is created", () => {
  isolate();
  const workspace = company();
  const created = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 9",
    goal: "x".repeat(161),
  });
  assert.deepEqual(created, { ok: false, phase: "goal-invalid", deckId: null });
  assert.equal(listWorkspaceDecks(workspace.workspaceId).some((deck) => deck.name === "Project 9"), false);
});

test("a failed goal save keeps the deck id and a retry does not create a second deck or goal", () => {
  const deckStorage = new MemoryStorage();
  const decisionStorage = new MemoryStorage();
  const failing = new DecisionWriteFailure();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(deckStorage);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(failing);
  const workspace = company();
  const failed = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 1",
    goal: "Complete deliveries on time.",
  });
  assert.equal(failed.ok, false);
  if (failed.ok) return;
  assert.equal(failed.phase, "goal");
  const deckId = failed.deckId;
  assert.equal(listWorkspaceDecks(workspace.workspaceId).filter((deck) => deck.deckId === deckId).length, 1);
  assert.equal(listDecisionGoals(workspace.workspaceId, deckId).length, 0);

  resetDecisionDomainForTests(decisionStorage);
  const retried = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 1 copy",
    goal: "Complete deliveries on time.",
    deckId,
  });
  assert.equal(retried.ok, true);
  if (!retried.ok) return;
  assert.equal(retried.deckId, deckId);
  assert.equal(listWorkspaceDecks(workspace.workspaceId).filter((deck) => deck.name === "Project 1").length, 1);
  assert.equal(listWorkspaceDecks(workspace.workspaceId).some((deck) => deck.name === "Project 1 copy"), false);
  assert.equal(listDecisionGoals(workspace.workspaceId, deckId).length, 1);

  const again = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 1 again",
    goal: "Complete deliveries on time.",
    deckId,
  });
  assert.equal(again.ok, true);
  assert.equal(listDecisionGoals(workspace.workspaceId, deckId).length, 1);
  assert.equal(listWorkspaceDecks(workspace.workspaceId).filter((deck) => deck.deckId === deckId).length, 1);
});

test("a saved deck goal is still on that deck after the registries reload", () => {
  const deckStorage = new MemoryStorage();
  const decisionStorage = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(deckStorage);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(decisionStorage);
  const workspace = company();
  const created = createDeckWithOptionalGoal({
    workspaceId: workspace.workspaceId,
    name: "Project 1",
    goal: "Complete deliveries on time.",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const deckRaw = deckStorage.getItem(NEXORA_DECK_REGISTRY_STORAGE_KEY);
  const decisionRaw = decisionStorage.getItem(CANONICAL_DECISION_STORAGE_KEY);
  assert.ok(deckRaw);
  assert.ok(decisionRaw);
  resetDeckRegistryForTests();
  deckStorage.setItem(NEXORA_DECK_REGISTRY_STORAGE_KEY, deckRaw ?? "");
  assert.equal(recoverDeckRegistryFromStorage().ok, true);
  const reloadedDecision = new MemoryStorage();
  reloadedDecision.setItem(CANONICAL_DECISION_STORAGE_KEY, decisionRaw ?? "");
  resetDecisionDomainForTests(reloadedDecision);
  assert.deepEqual(
    listDecisionGoals(workspace.workspaceId, created.deckId).map((goal) => goal.name),
    ["Complete deliveries on time."],
  );
  assert.equal(listWorkspaceDecks(workspace.workspaceId).some((deck) => deck.deckId === created.deckId), true);
});
