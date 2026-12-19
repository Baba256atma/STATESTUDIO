import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createAuthorizedHostedDeck } from "./hostedDeckCommands.ts";
import { applyHostedManagementSchema, resetHostedManagementCacheForTests } from "./hostedManagementPersistence.ts";
import {
  assignAuthorizedDeckObject,
  assignAuthorizedObjectDataset,
  createAuthorizedHostedObject,
  listAuthorizedHostedObjects,
  removeAuthorizedDeckObject,
  removeAuthorizedObjectDataset,
  updateAuthorizedHostedObject,
} from "./hostedObjectCommands.ts";
import { hostedObjectSchemaPresent, resetHostedObjectCacheForTests } from "./hostedObjectPersistence.ts";
import { createHostedWorkspace } from "./hostedWorkspaceCommands.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
} from "./hostedWorkspaceStore.ts";

const managerA = Object.freeze({ userId: "dev:host04_manager_a" });
const managerB = Object.freeze({ userId: "dev:host04_manager_b" });

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-host04-"));
  resetHostedManagementCacheForTests();
  resetHostedObjectCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await run();
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    resetHostedObjectCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
}

test("hosted objects persist identity, responsibility, decks, and datasets", async () => {
  await withDatabase(async () => {
    const company = await createHostedWorkspace({ principal: managerA, name: "Atlas Manufacturing", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const missing = await listAuthorizedHostedObjects({ principal: managerA, workspaceId: company.value.workspaceId });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.outcome, "SCHEMA_UNAVAILABLE");

    await applyHostedManagementSchema();
    await applyHostedManagementSchema();
    assert.equal(await hostedObjectSchemaPresent(), true);
    const prepared = await createHostedWorkspace({ principal: managerA, name: "Atlas Manufacturing", kind: "BUSINESS" });
    assert.equal(prepared.ok, true);
    if (!prepared.ok) return;
    const workspaceId = prepared.value.workspaceId;

    const productionDeck = await createAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: workspaceId,
      name: "Production Floor",
      description: null,
      kind: "DEPARTMENT",
      operationId: "deck-prod",
    });
    assert.equal(productionDeck.ok, true);
    if (!productionDeck.ok) return;

    const created = await createAuthorizedHostedObject({
      principal: managerA,
      workspaceId: workspaceId,
      displayName: "Production Department",
      objectType: "ORGANIZATION_UNIT",
      description: "Plant operations",
      responsibility: "Maintain production capacity, meet production targets, reduce defective output and control operating costs.",
      attributes: {},
      deckId: productionDeck.value.deckId,
      operationId: "obj-prod-1",
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    assert.match(created.value.canonicalObjectId, /^org:/);
    assert.deepEqual(created.value.deckIds, [productionDeck.value.deckId]);

    const replay = await createAuthorizedHostedObject({
      principal: managerA,
      workspaceId: workspaceId,
      displayName: "Production Department",
      objectType: "ORGANIZATION_UNIT",
      description: "Plant operations",
      responsibility: "Maintain production capacity, meet production targets, reduce defective output and control operating costs.",
      attributes: {},
      deckId: productionDeck.value.deckId,
      operationId: "obj-prod-1",
    });
    assert.equal(replay.ok, true);
    if (replay.ok) assert.equal(replay.value.canonicalObjectId, created.value.canonicalObjectId);

    const renamed = await updateAuthorizedHostedObject({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      displayName: "Production Operations",
      description: undefined,
      responsibility: undefined,
      expectedRevision: created.value.revision,
    });
    assert.equal(renamed.ok, true);
    if (!renamed.ok) return;
    assert.equal(renamed.value.canonicalObjectId, created.value.canonicalObjectId);
    const stale = await updateAuthorizedHostedObject({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      displayName: "Stale",
      description: undefined,
      responsibility: "This stale responsibility must not overwrite the accepted value.",
      expectedRevision: created.value.revision,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.outcome, "CONFLICT");

    const persian = await createAuthorizedHostedObject({
      principal: managerA,
      workspaceId: workspaceId,
      displayName: "کنترل کیفیت",
      objectType: "ORGANIZATION_UNIT",
      description: null,
      responsibility: "نظارت بر کیفیت محصول و کاهش خروجی معیوب",
      attributes: {},
      deckId: "executive",
      operationId: "obj-fa-1",
    });
    assert.equal(persian.ok, true);

    const qualityDeck = await createAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: workspaceId,
      name: "Quality Management",
      description: null,
      kind: "DEPARTMENT",
      operationId: "deck-quality",
    });
    assert.equal(qualityDeck.ok, true);
    if (!qualityDeck.ok) return;
    const assigned = await assignAuthorizedDeckObject({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      deckId: qualityDeck.value.deckId,
    });
    const assignedAgain = await assignAuthorizedDeckObject({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      deckId: qualityDeck.value.deckId,
    });
    assert.equal(assigned.ok && assignedAgain.ok, true);

    const db = await hostedWorkspaceDatabase();
    await db.query(
      `INSERT INTO hosted_data_source (source_id, workspace_id, import_id, file_name, mapping_json, prepared_json, row_count, accepted_at)
       VALUES ($1, $2, $3, $4, '{}', '{}', 1, $5)`,
      ["src_production", workspaceId, "imp_1", "production.csv", new Date().toISOString()],
    );
    await db.query(
      `INSERT INTO hosted_data_source (source_id, workspace_id, import_id, file_name, mapping_json, prepared_json, row_count, accepted_at)
       VALUES ($1, $2, $3, $4, '{}', '{}', 1, $5)`,
      ["src_quality", workspaceId, "imp_2", "quality.csv", new Date().toISOString()],
    );
    const linked = await assignAuthorizedObjectDataset({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      sourceId: "src_production",
    });
    const linkedAgain = await assignAuthorizedObjectDataset({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      sourceId: "src_production",
    });
    assert.equal(linked.ok && linkedAgain.ok, true);
    await assignAuthorizedObjectDataset({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      sourceId: "src_quality",
    });

    const other = await createHostedWorkspace({ principal: managerB, name: "Orion Manufacturing", kind: "BUSINESS" });
    assert.equal(other.ok, true);
    if (!other.ok) return;
    await applyHostedManagementSchema();
    const foreign = await listAuthorizedHostedObjects({ principal: managerB, workspaceId: workspaceId });
    assert.equal(foreign.ok, false);
    const cross = await assignAuthorizedObjectDataset({
      principal: managerB,
      workspaceId: other.value.workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      sourceId: "src_production",
    });
    assert.equal(cross.ok, false);

    const detached = await removeAuthorizedDeckObject({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      deckId: qualityDeck.value.deckId,
    });
    assert.equal(detached.ok, true);
    const unlinked = await removeAuthorizedObjectDataset({
      principal: managerA,
      workspaceId: workspaceId,
      canonicalObjectId: created.value.canonicalObjectId,
      sourceId: "src_quality",
    });
    assert.equal(unlinked.ok, true);

    const listed = await listAuthorizedHostedObjects({ principal: managerA, workspaceId: workspaceId });
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    const production = listed.value.objects.find((object) => object.canonicalObjectId === created.value.canonicalObjectId);
    assert.equal(production?.displayName, "Production Operations");
    assert.equal(production?.deckIds.includes(qualityDeck.value.deckId), false);
    assert.equal(production?.deckIds.includes(productionDeck.value.deckId), true);
    assert.deepEqual(production?.datasetIds, ["src_production"]);
    const source = await db.query<{ file_name: string; prepared_json: string }>(
      `SELECT file_name, prepared_json FROM hosted_data_source WHERE workspace_id = $1 AND source_id = $2`,
      [workspaceId, "src_quality"],
    );
    assert.equal(source.rows[0]?.file_name, "quality.csv");
    assert.equal(listed.value.objects.length, 2);
  });
});
