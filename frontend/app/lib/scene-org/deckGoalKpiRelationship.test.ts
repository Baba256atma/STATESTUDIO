import assert from "node:assert/strict";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import {
  resetDeckRegistryForTests,
  setDeckRegistryStorageForTests,
} from "../deck/nexoraDeckRegistry.ts";
import {
  adviseCanonicalObjectResponsibility,
  relateDecisionGoalToResponsibilityKpis,
} from "../data-reality/canonicalObjectKpiGuidance.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { archiveDecisionNode, createDecisionGoal, listDecisionGoals, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import {
  assignCanonicalObjectToDeck,
  createCanonicalObject,
  removeCanonicalObjectFromDeck,
  resetCanonicalObjectsForTests,
} from "./canonicalObjectRegistry.ts";
import {
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "./canonicalObjectKpiSelection.ts";
import {
  DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY,
  approveDeckGoalKpiRelationship,
  listActiveDeckGoalKpiRelationships,
  resetDeckGoalKpiRelationshipsForTests,
} from "./deckGoalKpiRelationship.ts";

const RESPONSIBILITY = "Track on-time delivery and follow up on late deliveries.";
const DELIVERY_KPI = "kpi.shipping.on-time-rate";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function isolate(): { deck: MemoryStorage; decision: MemoryStorage; objects: MemoryStorage; selection: MemoryStorage; links: MemoryStorage } {
  const deck = new MemoryStorage();
  const decision = new MemoryStorage();
  const objects = new MemoryStorage();
  const selection = new MemoryStorage();
  const links = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(deck);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(decision);
  resetCanonicalObjectsForTests(objects);
  resetCanonicalObjectKpiSelectionsForTests(selection);
  resetDeckGoalKpiRelationshipsForTests(links);
  return { deck, decision, objects, selection, links };
}

function workspace() {
  const created = createManagerWorkspaceFromEntry({ name: "Goal KPI Check", kind: "BUSINESS" });
  assert.ok(created);
  return created;
}

test("a delivery goal relates through the responsibility rule, and a budget goal does not", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: "object-1",
    displayName: "Schedule",
    objectType: "ACTIVITY",
    responsibility: RESPONSIBILITY,
  });
  const delivery = relateDecisionGoalToResponsibilityKpis({
    goalName: "Complete deliveries on time.",
    suggestions: guidance.suggestions,
  });
  assert.equal(delivery.length, 1);
  assert.equal(delivery[0]?.kpiId, DELIVERY_KPI);
  assert.match(delivery[0]?.reason ?? "", /Complete deliveries on time/);
  assert.match(delivery[0]?.reason ?? "", /on-time delivery/i);
  assert.equal(delivery[0]?.readiness, "missing");
  const budget = relateDecisionGoalToResponsibilityKpis({
    goalName: "Keep materials costs within budget.",
    suggestions: guidance.suggestions,
  });
  assert.deepEqual(budget, []);
  const nameOnly = relateDecisionGoalToResponsibilityKpis({
    goalName: "On-Time Delivery Rate",
    suggestions: [],
  });
  assert.deepEqual(nameOnly, []);
});

test("approval is explicit, deck-scoped, idempotent, and drops when the KPI or goal is no longer current", () => {
  const stores = isolate();
  const company = workspace();
  const project1 = createDeckWithOptionalGoal({
    workspaceId: company.workspaceId,
    name: "Project 1",
    goal: "Complete deliveries on time.",
  });
  const project2 = createDeckWithOptionalGoal({
    workspaceId: company.workspaceId,
    name: "Project 2",
    goal: "Keep materials costs within budget.",
  });
  assert.equal(project1.ok && project2.ok, true);
  if (!project1.ok || !project2.ok || !project1.goalId || !project2.goalId) return;
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Schedule",
    responsibility: RESPONSIBILITY,
    deckId: project1.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: object.value.canonicalObjectId,
    displayName: object.value.displayName,
    objectType: object.value.objectType,
    responsibility: object.value.responsibility,
  });
  const relation = relateDecisionGoalToResponsibilityKpis({
    goalName: "Complete deliveries on time.",
    suggestions: guidance.suggestions,
  })[0];
  assert.ok(relation);
  const blocked = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: relation.reason,
  });
  assert.equal(blocked.ok, false);
  if (blocked.ok) return;
  assert.equal(blocked.reason, "kpi-not-approved");
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI],
  }).ok, true);
  const approved = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: relation.reason,
  });
  assert.equal(approved.ok, true);
  if (!approved.ok) return;
  const repeated = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: relation.reason,
  });
  assert.equal(repeated.ok, true);
  if (!repeated.ok) return;
  assert.equal(repeated.value.relationshipId, approved.value.relationshipId);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: project1.deckId }).length, 1);
  assert.equal(assignCanonicalObjectToDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    deckId: project2.deckId,
  }).ok, true);
  assert.equal(listActiveDeckGoalKpiRelationships({
    workspaceId: company.workspaceId,
    deckId: project2.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
  }).length, 0);
  const foreign = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project2.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: relation.reason,
  });
  assert.equal(foreign.ok, false);
  if (foreign.ok) return;
  assert.equal(foreign.reason, "wrong-deck");
  const budget = relateDecisionGoalToResponsibilityKpis({
    goalName: "Keep materials costs within budget.",
    suggestions: guidance.suggestions,
  });
  assert.deepEqual(budget, []);

  const raw = stores.links.getItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY);
  assert.ok(raw);
  const reloaded = new MemoryStorage();
  reloaded.setItem(DECK_GOAL_KPI_RELATIONSHIP_STORAGE_KEY, raw ?? "");
  resetDeckGoalKpiRelationshipsForTests(reloaded);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: project1.deckId })[0]?.reason, relation.reason);

  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [],
  }).ok, true);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: project1.deckId }).length, 0);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI],
  }).ok, true);
  assert.equal(archiveDecisionNode({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    nodeId: project1.goalId,
  }).ok, true);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: project1.deckId }).length, 0);
  const stale = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: relation.reason,
  });
  assert.equal(stale.ok, false);
  if (stale.ok) return;
  assert.equal(stale.reason, "inactive-goal");
  assert.equal(removeCanonicalObjectFromDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    deckId: project2.deckId,
  }).ok, true);
  assert.equal(listDecisionGoals(company.workspaceId, project2.deckId).some((goal) => goal.name === "Keep materials costs within budget."), true);
  const second = createDecisionGoal({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    name: "Deliver on time",
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const chosen = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: second.value.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: "On-Time Delivery Rate measures on-time delivery. It relates to “Deliver on time” and to this Object’s responsibility “Track on-time delivery”.",
  });
  assert.equal(chosen.ok, true);
  if (!chosen.ok) return;
  const active = listActiveDeckGoalKpiRelationships({ workspaceId: company.workspaceId, deckId: project1.deckId });
  assert.deepEqual(active.map((entry) => entry.goalId), [second.value.goalId]);
});
