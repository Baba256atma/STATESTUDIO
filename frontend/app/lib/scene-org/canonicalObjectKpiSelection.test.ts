import assert from "node:assert/strict";
import { test } from "node:test";
import { getKpiObjectBindings } from "../kpi/workspaceKpiObjectBinding.ts";
import { resetWorkspaceRegistryForTests, upsertWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { adviseCanonicalObjectResponsibility } from "../data-reality/canonicalObjectKpiGuidance.ts";
import {
  assignCanonicalObjectToDeck,
  createCanonicalObject,
  resetCanonicalObjectsForTests,
  updateCanonicalObjectResponsibility,
} from "./canonicalObjectRegistry.ts";
import {
  CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY,
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "./canonicalObjectKpiSelection.ts";

const workspaceId = "company-a";

function memory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => values.set(key, value),
  };
}

function workspace(id = workspaceId, name = "Company A") {
  upsertWorkspace({
    workspaceId: id,
    workspaceName: name,
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
}

test.beforeEach(() => {
  resetWorkspaceRegistryForTests();
  workspace();
});

test("approved KPI selection is one set per canonical object and is not written by guidance", () => {
  const store = memory();
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  const created = createCanonicalObject({
    workspaceId,
    objectType: "MACHINE",
    displayName: "Output Cell",
    responsibility: "Meet the daily packaging plan and report production variance",
    deckId: "executive",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const objectId = created.value.canonicalObjectId;
  const before = store.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY);
  adviseCanonicalObjectResponsibility({
    canonicalObjectId: objectId,
    displayName: "Output Cell",
    objectType: "MACHINE",
    responsibility: created.value.responsibility,
  });
  assert.equal(getCanonicalObjectKpiSelection(workspaceId, objectId), null);
  assert.equal(store.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY), before);
  assert.equal(JSON.stringify(getKpiObjectBindings(workspaceId)), "[]");

  const saved = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: objectId,
    kpiIds: ["kpi.production.variance", "kpi.production.plan-attainment", "kpi.cost.monthly-operating-cost", "kpi.production.plan-attainment"],
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.deepEqual(saved.value.kpiIds, [
    "kpi.production.variance",
    "kpi.production.plan-attainment",
    "kpi.cost.monthly-operating-cost",
  ]);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, objectId)?.kpiIds, saved.value.kpiIds);
  const repeated = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: objectId,
    kpiIds: saved.value.kpiIds,
  });
  assert.equal(repeated.ok, true);
  const stored = JSON.parse(store.getItem(CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) ?? "{}") as {
    workspaces: Record<string, Record<string, { kpiIds: string[] }>>;
  };
  assert.equal(Object.keys(stored.workspaces[workspaceId] ?? {}).length, 1);
  assert.equal(stored.workspaces[workspaceId]?.[objectId]?.kpiIds.length, 3);

  assignCanonicalObjectToDeck({ workspaceId, canonicalObjectId: objectId, deckId: "operations" });
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, objectId)?.kpiIds, saved.value.kpiIds);

  const updated = updateCanonicalObjectResponsibility({
    workspaceId,
    canonicalObjectId: objectId,
    responsibility: "Manage packaging",
  });
  assert.equal(updated.ok, true);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, objectId)?.kpiIds, saved.value.kpiIds);

  const cleared = saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId: objectId, kpiIds: [] });
  assert.equal(cleared.ok, true);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, objectId)?.kpiIds, []);
  const reselected = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: objectId,
    kpiIds: ["kpi.production.variance"],
  });
  assert.equal(reselected.ok, true);
  assert.deepEqual(reselected.ok ? reselected.value.kpiIds : [], ["kpi.production.variance"]);
});

test("a failed save keeps the approved set, and another object or workspace stays isolated", () => {
  const values = new Map<string, string>();
  let fail = false;
  const store: Storage = {
    get length() { return values.size; },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => values.delete(key),
    setItem: (key, value) => {
      if (fail && key === CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) throw new Error("full");
      values.set(key, value);
    },
  };
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  const first = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "Output Cell", responsibility: "Meet the daily packaging plan" });
  const second = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "Packaging Line B", responsibility: "Meet the daily packaging plan" });
  assert.equal(first.ok && second.ok, true);
  if (!first.ok || !second.ok) return;
  const approved = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: first.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment", "kpi.cost.monthly-operating-cost"],
  });
  assert.equal(approved.ok, true);
  fail = true;
  const failed = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: first.value.canonicalObjectId,
    kpiIds: ["kpi.production.variance"],
  });
  assert.equal(failed.ok, false);
  if (failed.ok) return;
  assert.equal(failed.reason, "storage-failed");
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, first.value.canonicalObjectId)?.kpiIds, [
    "kpi.production.plan-attainment",
    "kpi.cost.monthly-operating-cost",
  ]);
  fail = false;
  const other = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: second.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  });
  assert.equal(other.ok, true);
  const removed = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: first.value.canonicalObjectId,
    kpiIds: ["kpi.cost.monthly-operating-cost"],
  });
  assert.equal(removed.ok, true);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, second.value.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);

  workspace("company-b", "Company B");
  const elsewhere = createCanonicalObject({ workspaceId: "company-b", objectType: "MACHINE", displayName: "Output Cell", responsibility: "Meet the daily packaging plan" });
  assert.equal(elsewhere.ok, true);
  if (!elsewhere.ok) return;
  assert.equal(getCanonicalObjectKpiSelection("company-b", elsewhere.value.canonicalObjectId), null);
  assert.equal(getCanonicalObjectKpiSelection("company-b", first.value.canonicalObjectId), null);

  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: first.value.canonicalObjectId,
    kpiIds: ["not-a-kpi"],
  }).ok, false);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, first.value.canonicalObjectId)?.kpiIds, ["kpi.cost.monthly-operating-cost"]);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: "org:company-a:missing",
    kpiIds: ["kpi.production.variance"],
  }).ok, false);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, first.value.canonicalObjectId)?.kpiIds, ["kpi.cost.monthly-operating-cost"]);
});
