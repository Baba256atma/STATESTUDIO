import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { resetWorkspaceOkrStoreForTests } from "../okr/workspaceOkrContract.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { createDecisionGoal, resetDecisionDomainForTests } from "./canonicalDecisionDomain.ts";
import {
  assignCanonicalObjectToDeck,
  createCanonicalObject,
  resetCanonicalObjectsForTests,
} from "./canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import {
  listDecisionGoalKeyResults,
  measurableResultProgress,
  presentDecisionGoalKeyResult,
  resetDecisionGoalKeyResultsForTests,
  saveDecisionGoalKeyResult,
} from "./decisionGoalKeyResult.ts";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

test("a measurable result stays on its goal and derives progress from the KPI", () => {
  resetWorkspaceRegistryForTests();
  resetWorkspaceOkrStoreForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetDecisionGoalKeyResultsForTests(new MemoryStorage());
  const company = createManagerWorkspaceFromEntry({ name: "Key Result Check", kind: "BUSINESS" });
  assert.ok(company);
  const project1 = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Project 1", goal: "Complete deliveries on time." });
  const project2 = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Project 2", goal: "Keep materials costs within budget." });
  assert.equal(project1.ok && project2.ok && project1.goalId != null, true);
  if (!project1.ok || !project2.ok || !project1.goalId) return;
  const second = createDecisionGoal({ workspaceId: company.workspaceId, deckId: project1.deckId, name: "Deliver on time" });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Schedule",
    responsibility: "Track on-time delivery and follow up on late deliveries.",
    deckId: project1.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  assert.equal(assignCanonicalObjectToDeck({ workspaceId: company.workspaceId, canonicalObjectId: object.value.canonicalObjectId, deckId: project2.deckId }).ok, true);
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: object.value.canonicalObjectId, kpiIds: ["kpi.shipping.on-time-rate"] }).ok, true);
  const approved = approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    reason: "On-Time Delivery Rate measures on-time delivery.",
  });
  assert.equal(approved.ok, true);
  const rejected = saveDecisionGoalKeyResult({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    baseline: 70,
    target: 70,
    dueDate: "2026-06-30",
  });
  assert.equal(rejected.ok, false);
  if (rejected.ok) return;
  assert.equal(rejected.reason, "same-baseline-and-target");
  const saved = saveDecisionGoalKeyResult({
    workspaceId: company.workspaceId,
    deckId: project1.deckId,
    goalId: project1.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    baseline: 70,
    target: 90,
    dueDate: "2026-06-30",
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  const presented = presentDecisionGoalKeyResult({ result: saved.value, relationshipActive: true, current: 80, reportingMonth: "2026-03" });
  assert.equal(presented?.baseline, 70);
  assert.equal(presented?.target, 90);
  assert.equal(presented?.unit, "%");
  assert.equal(presented?.current, 80);
  assert.equal(presented?.progress, 50);
  assert.equal(measurableResultProgress(90, 80, 70), 50);
  assert.equal(listDecisionGoalKeyResults({ workspaceId: company.workspaceId, deckId: project2.deckId }).length, 0);
  assert.equal(listDecisionGoalKeyResults({ workspaceId: company.workspaceId, deckId: project1.deckId, goalId: second.value.goalId }).length, 0);
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: object.value.canonicalObjectId, kpiIds: [] }).ok, true);
  const unavailable = presentDecisionGoalKeyResult({ result: saved.value, relationshipActive: false, current: 80, reportingMonth: "2026-03" });
  assert.equal(unavailable?.state, "unavailable");
  assert.equal(unavailable?.progress, null);
  assert.equal(unavailable?.current, null);
  assert.equal(unavailable?.target, 90);
  const source = readFileSync(new URL("./decisionGoalKeyResult.ts", import.meta.url), "utf8");
  assert.equal(source.includes("suggestOkrKpiBindings"), false);
});
