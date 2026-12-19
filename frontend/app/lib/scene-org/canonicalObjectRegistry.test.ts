import assert from "node:assert/strict";
import { test } from "node:test";
import {
  analyzeCanonicalTopology,
} from "./canonicalTopologyEngine.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import {
  canonicalDataObjectId,
  declareCanonicalRelationship,
  listCanonicalRelationships,
  resetCanonicalRelationshipsForTests,
} from "./canonicalRelationshipGraph.ts";
import {
  applyDatasetReconciliation,
  approveCanonicalObjectProposal,
  archiveCanonicalObject,
  assignCanonicalObjectToDeck,
  associateCanonicalObjectSource,
  CANONICAL_OBJECT_STORAGE_KEY,
  canonicalObjectAuthorityStatus,
  createCanonicalObject,
  deleteCanonicalObject,
  getCanonicalObject,
  installHostedCanonicalObjects,
  linkCanonicalObjectDataset,
  forgetWorkspaceCanonicalObjects,
  listCanonicalObjects,
  listDeckCanonicalObjects,
  presentCanonicalObjectForStage,
  previewDatasetEntities,
  proposeCanonicalObject,
  rejectCanonicalObjectProposal,
  removeCanonicalObjectFromDeck,
  renameCanonicalObject,
  resetCanonicalObjectsForTests,
  restoreCanonicalObject,
  recoverCanonicalMutations,
  updateCanonicalObjectAttributes,
  updateCanonicalObjectResponsibility,
} from "./canonicalObjectRegistry.ts";
import { resetWorkspaceRegistryForTests, upsertWorkspace } from "../workspace/workspaceRegistryStore.ts";

function memory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear() { values.clear(); },
    getItem(key: string) { return values.get(key) ?? null; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    removeItem(key: string) { values.delete(key); },
    setItem(key: string, value: string) { values.set(key, value); },
  };
}

const workspaceId = "company-a";

test.beforeEach(() => {
  resetWorkspaceRegistryForTests();
  upsertWorkspace({
    workspaceId,
    workspaceName: "Company A",
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
});

test("manager objects keep stable ids across rename and attribute edits", () => {
  resetCanonicalObjectsForTests(memory());
  const created = createCanonicalObject({
    workspaceId,
    objectType: "MACHINE",
    displayName: "CNC Machine A",
    attributes: { machineCode: "CNC-001", capacityPerHour: 120 },
    deckId: "production",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const renamed = renameCanonicalObject({
    workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    displayName: "CNC Machine A Prime",
  });
  assert.equal(renamed.ok && renamed.value.canonicalObjectId, created.value.canonicalObjectId);
  const edited = updateCanonicalObjectAttributes({
    workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    attributes: { machineCode: "CNC-001", capacityPerHour: 140 },
  });
  assert.equal(edited.ok && edited.value.attributes.capacityPerHour, 140);
  assert.equal(updateCanonicalObjectAttributes({
    workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    attributes: { machineCode: "CNC-001", causalRule: true },
  }).ok, false);
  assert.equal(createCanonicalObject({
    workspaceId: "demo_workspace",
    objectType: "MACHINE",
    displayName: "Blocked",
  }).ok, false);
});

test("dataset mapping preserves source identity and does not merge a second dataset automatically", () => {
  resetCanonicalObjectsForTests(memory());
  resetCanonicalMutationJournalForTests(memory());
  const rows = [
    { machine_id: "M001", machine_name: "CNC Machine A", capacity: "120" },
    { machine_id: "M002", machine_name: "CNC Machine B", capacity: "95" },
    { machine_id: "M001", machine_name: "Duplicate", capacity: "1" },
    { machine_id: "", machine_name: "Missing", capacity: "1" },
  ];
  const mapping = {
    workspaceId,
    datasetId: "csv:company-a:machines",
    objectType: "MACHINE" as const,
    sourceKeyColumn: "machine_id",
    displayNameColumn: "machine_name",
    attributeColumns: { capacity: "capacityPerHour" },
    rows,
  };
  const preview = previewDatasetEntities(mapping);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(preview.value.proposed.length, 2);
  assert.equal(preview.value.rejectedRows.length, 2);
  assert.equal(preview.value.syntheticObjects, false);
  const applied = applyDatasetReconciliation({ ...mapping, rows: rows.slice(0, 2), createProposed: true, deckId: "production" });
  assert.equal(applied.ok, true);
  const first = listDeckCanonicalObjects(workspaceId, "production");
  assert.equal(first.length, 2);
  const replaced = applyDatasetReconciliation({
    ...mapping,
    rows: [
      { machine_id: "M001", machine_name: "CNC Machine A", capacity: "120" },
      { machine_id: "M002", machine_name: "CNC Machine B Updated", capacity: "95" },
      { machine_id: "M003", machine_name: "CNC Machine C", capacity: "150" },
    ],
    createProposed: true,
    updateExisting: true,
    deckId: "production",
  });
  assert.equal(replaced.ok, true);
  const after = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE" && object.provenance === "VERIFIED_DATASET_MAPPING");
  assert.equal(after.find((object) => object.sourceLinks[0]?.sourceKey === "M001")?.canonicalObjectId, first[0]?.canonicalObjectId);
  assert.equal(after.find((object) => object.sourceLinks[0]?.sourceKey === "M002")?.displayName, "CNC Machine B Updated");
  assert.equal(after.length, 3);
  const other = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "From another source" });
  assert.equal(other.ok, true);
  if (!other.ok) return;
  assert.equal(associateCanonicalObjectSource({
    workspaceId,
    canonicalObjectId: other.value.canonicalObjectId,
    datasetId: "csv:company-a:machines",
    sourceKey: "M001",
  }).ok, false);
  const linked = associateCanonicalObjectSource({
    workspaceId,
    canonicalObjectId: other.value.canonicalObjectId,
    datasetId: "csv:company-a:maintenance",
    sourceKey: "M001",
  });
  assert.equal(linked.ok, true);
  const gone = applyDatasetReconciliation({
    ...mapping,
    rows: [{ machine_id: "M002", machine_name: "CNC Machine B Updated", capacity: "95" }],
    updateExisting: true,
    createProposed: false,
  });
  assert.equal(gone.ok && gone.value.missing.length > 0, true);
  assert.equal(listDeckCanonicalObjects(workspaceId, "production").some((object) => object.sourceLinks[0]?.sourceKey === "M001"), true);
});

test("proposals stay off the stage until approval, and lifecycle does not resurrect a deleted object", () => {
  resetCanonicalRelationshipsForTests(memory());
  resetCanonicalObjectsForTests(memory());
  resetCanonicalMutationJournalForTests(memory());
  const proposal = proposeCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName: "Quality Inspection" });
  assert.equal(proposal.ok, true);
  if (!proposal.ok) return;
  assert.equal(listDeckCanonicalObjects(workspaceId, "production").length, 0);
  assert.equal(rejectCanonicalObjectProposal(workspaceId, proposal.value.proposalId).ok, true);
  const second = proposeCanonicalObject({ workspaceId, objectType: "ACTIVITY", displayName: "Quality Inspection" });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const approved = approveCanonicalObjectProposal({ workspaceId, proposalId: second.value.proposalId, deckId: "production" });
  assert.equal(approved.ok && approved.value.provenance, "MANAGER_APPROVED_PROPOSAL");
  if (!approved.ok) return;
  const machine = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "CNC Machine A", deckId: "production" });
  assert.equal(machine.ok, true);
  if (!machine.ok) return;
  const edge = declareCanonicalRelationship({
    workspaceId,
    sourceObjectId: approved.value.canonicalObjectId,
    targetObjectId: machine.value.canonicalObjectId,
    relationshipType: "DEPENDS_ON",
    knownObjectIds: [approved.value.canonicalObjectId, machine.value.canonicalObjectId, canonicalDataObjectId(workspaceId, "csv:company-a:production")],
  });
  assert.equal(edge.ok, true);
  assert.equal(archiveCanonicalObject({ workspaceId, canonicalObjectId: machine.value.canonicalObjectId }).ok, true);
  assert.equal(listDeckCanonicalObjects(workspaceId, "production").some((object) => object.canonicalObjectId === machine.value.canonicalObjectId), false);
  assert.equal(listCanonicalRelationships(workspaceId).find((relationship) => relationship.targetObjectId === machine.value.canonicalObjectId)?.status, "ARCHIVED");
  assert.equal(restoreCanonicalObject({ workspaceId, canonicalObjectId: machine.value.canonicalObjectId }).ok, true);
  assert.equal(deleteCanonicalObject({ workspaceId, canonicalObjectId: machine.value.canonicalObjectId }).ok, true);
  assert.equal(renameCanonicalObject({
    workspaceId,
    canonicalObjectId: machine.value.canonicalObjectId,
    displayName: "Returned",
  }).ok, false);
});

test("deck removal keeps one workspace object and topology reads only declared edges", () => {
  resetCanonicalRelationshipsForTests(memory());
  resetCanonicalObjectsForTests(memory());
  const department = createCanonicalObject({ workspaceId, objectType: "ORGANIZATION_UNIT", displayName: "Production", deckId: "production" });
  const machine = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "CNC Machine A", deckId: "production" });
  assert.equal(department.ok && machine.ok, true);
  if (!department.ok || !machine.ok) return;
  assignCanonicalObjectToDeck({ workspaceId, canonicalObjectId: machine.value.canonicalObjectId, deckId: "executive" });
  removeCanonicalObjectFromDeck({ workspaceId, canonicalObjectId: machine.value.canonicalObjectId, deckId: "production" });
  assert.equal(listDeckCanonicalObjects(workspaceId, "production").some((object) => object.canonicalObjectId === machine.value.canonicalObjectId), false);
  assert.equal(listDeckCanonicalObjects(workspaceId, "executive")[0]?.canonicalObjectId, machine.value.canonicalObjectId);
  declareCanonicalRelationship({
    workspaceId,
    sourceObjectId: department.value.canonicalObjectId,
    targetObjectId: machine.value.canonicalObjectId,
    relationshipType: "CONTAINS",
    knownObjectIds: [department.value.canonicalObjectId, machine.value.canonicalObjectId],
  });
  const analysis = analyzeCanonicalTopology({
    workspaceId,
    deckId: "executive",
    nodeIds: [machine.value.canonicalObjectId],
    relationships: listCanonicalRelationships(workspaceId),
  });
  assert.equal(analysis.syntheticCanonicalEdges, false);
  assert.equal(analysis.inputRelationshipIds.length, 0);
  assert.equal(analysis.busStatus, "UNSUPPORTED_SEMANTICS");
});

test("corrupt registry storage is not treated as empty and a failed write leaves memory unchanged", () => {
  const store = memory();
  store.setItem(CANONICAL_OBJECT_STORAGE_KEY, "{");
  resetCanonicalObjectsForTests(store);
  assert.equal(canonicalObjectAuthorityStatus(), "corrupt");
  assert.equal(createCanonicalObject({ workspaceId, objectType: "PRODUCT", displayName: "Finished" }).ok, false);
  assert.equal(store.getItem(CANONICAL_OBJECT_STORAGE_KEY), "{");
  const failing = memory();
  failing.setItem = () => { throw new Error("full"); };
  resetCanonicalObjectsForTests(failing);
  assert.equal(createCanonicalObject({ workspaceId, objectType: "PRODUCT", displayName: "Finished" }).ok, false);
  assert.equal(canonicalObjectAuthorityStatus(), "empty");
});

test("repeated membership and rename keep one object and one Deck reference", () => {
  resetCanonicalObjectsForTests(memory());
  const created = createCanonicalObject({ workspaceId, objectType: "PRODUCT", displayName: "Draft Product" });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const canonicalObjectId = created.value.canonicalObjectId;
  assert.equal(assignCanonicalObjectToDeck({ workspaceId, canonicalObjectId, deckId: "executive" }).ok, true);
  assert.equal(assignCanonicalObjectToDeck({ workspaceId, canonicalObjectId, deckId: "executive" }).ok, true);
  assert.deepEqual(listCanonicalObjects(workspaceId).map((object) => object.canonicalObjectId), [canonicalObjectId]);
  assert.deepEqual(listDeckCanonicalObjects(workspaceId, "executive").map((object) => object.canonicalObjectId), [canonicalObjectId]);
  assert.deepEqual(listCanonicalObjects(workspaceId)[0]?.deckIds, ["executive"]);
  const renamed = renameCanonicalObject({ workspaceId, canonicalObjectId, displayName: "Finished Product" });
  assert.equal(renamed.ok, true);
  if (!renamed.ok) return;
  assert.equal(renamed.value.canonicalObjectId, canonicalObjectId);
  assert.equal(renamed.value.displayName, "Finished Product");
  assert.equal(listCanonicalObjects(workspaceId).length, 1);
  assert.equal(removeCanonicalObjectFromDeck({ workspaceId, canonicalObjectId, deckId: "executive" }).ok, true);
  assert.equal(removeCanonicalObjectFromDeck({ workspaceId, canonicalObjectId, deckId: "executive" }).ok, true);
  assert.equal(listCanonicalObjects(workspaceId).length, 1);
  assert.deepEqual(listCanonicalObjects(workspaceId)[0]?.deckIds, []);
  assert.equal(listCanonicalObjects(workspaceId)[0]?.displayName, "Finished Product");
  assert.equal(listDeckCanonicalObjects(workspaceId, "executive").length, 0);
});

test("hand creation without a Deck leaves the object in the workspace and off the Deck", () => {
  resetCanonicalObjectsForTests(memory());
  const held = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "Packaging Machine 1" });
  assert.equal(held.ok, true);
  if (!held.ok) return;
  assert.equal(held.value.deckIds.length, 0);
  assert.equal(listCanonicalObjects(workspaceId).some((object) => object.canonicalObjectId === held.value.canonicalObjectId), true);
  assert.equal(listDeckCanonicalObjects(workspaceId, "executive").length, 0);
  const shown = createCanonicalObject({ workspaceId, objectType: "MACHINE", displayName: "Packaging Machine 1", deckId: "executive" });
  assert.equal(shown.ok, true);
  if (!shown.ok) return;
  assert.notEqual(shown.value.canonicalObjectId, held.value.canonicalObjectId);
  assert.deepEqual(listDeckCanonicalObjects(workspaceId, "executive").map((object) => object.canonicalObjectId), [shown.value.canonicalObjectId]);
  assert.equal(presentCanonicalObjectForStage(shown.value).id, shown.value.canonicalObjectId);
});

test("five hundred registry objects stay addressable without raising the topology render limit", () => {
  resetCanonicalObjectsForTests(memory());
  let lastId = "";
  for (let index = 0; index < 500; index += 1) {
    const created = createCanonicalObject({ workspaceId, objectType: "RESOURCE", displayName: `Material ${index}` });
    assert.equal(created.ok, true);
    if (created.ok) lastId = created.value.canonicalObjectId;
  }
  assert.equal(createCanonicalObject({ workspaceId, objectType: "RESOURCE", displayName: "Overflow" }).ok, false);
  assert.equal(renameCanonicalObject({ workspaceId, canonicalObjectId: lastId, displayName: "Material last" }).ok, true);
  assert.equal(forgetWorkspaceCanonicalObjects(workspaceId).ok, true);
  assert.equal(listDeckCanonicalObjects(workspaceId, "production").length, 0);
});

test("persian and multiline responsibility stay readable and a dataset link does not copy rows", () => {
  resetCanonicalObjectsForTests(memory());
  const created = createCanonicalObject({
    workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "کنترل کیفیت",
    description: "واحد کیفیت",
    responsibility: "نظارت بر کیفیت محصول\nو کاهش خروجی معیوب",
    deckId: "executive",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(created.value.description, "واحد کیفیت");
  const linked = linkCanonicalObjectDataset({
    workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: "src_quality",
  });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  assert.deepEqual(linked.value.datasetIds, ["src_quality"]);
  const installed = installHostedCanonicalObjects({
    workspaceId,
    objects: [{ ...linked.value, displayName: "Quality Control", datasetIds: ["src_quality"] }],
  });
  assert.equal(installed.ok, true);
  assert.equal(getCanonicalObject(workspaceId, created.value.canonicalObjectId)?.displayName, "Quality Control");
});

test("a responsibility is saved with the object and an older object can receive one later", () => {
  const store = memory();
  resetCanonicalObjectsForTests(store);
  const rejected = createCanonicalObject({
    workspaceId,
    objectType: "MACHINE",
    displayName: "Packaging Line A",
    responsibility: "   ",
    deckId: "executive",
  });
  assert.equal(rejected.ok, false);
  assert.equal(listCanonicalObjects(workspaceId).length, 0);
  const created = createCanonicalObject({
    workspaceId,
    objectType: "MACHINE",
    displayName: "Packaging Line A",
    responsibility: "Meet the daily packaging plan and reduce material waste",
    deckId: "executive",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const reopened = getCanonicalObject(workspaceId, created.value.canonicalObjectId);
  assert.equal(reopened?.canonicalObjectId, created.value.canonicalObjectId);
  assert.equal(reopened?.responsibility, "Meet the daily packaging plan and reduce material waste");
  assert.deepEqual(reopened?.deckIds, ["executive"]);

  const older = createCanonicalObject({ workspaceId, objectType: "PRODUCT", displayName: "Packaged Good", deckId: "executive" });
  assert.equal(older.ok, true);
  if (!older.ok) return;
  const raw = JSON.parse(store.getItem(CANONICAL_OBJECT_STORAGE_KEY) ?? "{}") as {
    workspaces: Record<string, { objects: Array<Record<string, unknown>> }>;
  };
  const stored = raw.workspaces[workspaceId]?.objects.find((entry) => entry.canonicalObjectId === older.value.canonicalObjectId);
  assert.ok(stored);
  delete stored.responsibility;
  store.setItem(CANONICAL_OBJECT_STORAGE_KEY, JSON.stringify(raw));
  resetCanonicalObjectsForTests(store);
  const opened = getCanonicalObject(workspaceId, older.value.canonicalObjectId);
  assert.equal(opened?.responsibility, null);
  assert.deepEqual(opened?.deckIds, ["executive"]);
  const updated = updateCanonicalObjectResponsibility({
    workspaceId,
    canonicalObjectId: older.value.canonicalObjectId,
    responsibility: "Reach the scheduled output target",
  });
  assert.equal(updated.ok, true);
  if (!updated.ok) return;
  assert.equal(updated.value.canonicalObjectId, older.value.canonicalObjectId);
  assert.equal(updated.value.responsibility, "Reach the scheduled output target");
  assert.deepEqual(updated.value.deckIds, ["executive"]);
});
