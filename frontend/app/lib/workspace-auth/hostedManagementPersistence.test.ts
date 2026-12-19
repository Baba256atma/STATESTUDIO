import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  createAuthorizedHostedDeck,
  assignAuthorizedDeckDataset,
  listAuthorizedDeckDatasets,
  listAuthorizedHostedDecks,
  removeAuthorizedDeckDataset,
  updateAuthorizedHostedDeck,
} from "./hostedDeckCommands.ts";
import {
  applyHostedManagementSchema,
  ensureHostedExecutiveDeck,
  listHostedDecks,
  resetHostedManagementCacheForTests,
} from "./hostedManagementPersistence.ts";
import {
  createHostedWorkspace,
  updateHostedWorkspaceDescription,
} from "./hostedWorkspaceCommands.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
  readHostedWorkspaceRow,
} from "./hostedWorkspaceStore.ts";

const managerA = Object.freeze({ userId: "dev:host03_manager_a" });
const managerB = Object.freeze({ userId: "dev:host03_manager_b" });

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-host03-"));
  resetHostedManagementCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await run();
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
}

test("workspace descriptions persist and stale revisions do not overwrite", async () => {
  await withDatabase(async () => {
    const beforeSchema = await createHostedWorkspace({ principal: managerA, name: "Legacy Company", kind: "BUSINESS" });
    assert.equal(beforeSchema.ok, true);
    if (!beforeSchema.ok) return;
    assert.equal(beforeSchema.value.description ?? null, null);
    assert.equal((await listHostedDecks(beforeSchema.value.workspaceId)).length, 0);

    await applyHostedManagementSchema();
    await applyHostedManagementSchema();
    assert.equal((await readHostedWorkspaceRow(beforeSchema.value.workspaceId))?.name, "Legacy Company");
    assert.equal((await listHostedDecks(beforeSchema.value.workspaceId)).length, 0);

    const company = await createHostedWorkspace({
      principal: managerA,
      name: "ABC Manufacturing",
      kind: "BUSINESS",
      description: "An industrial manufacturing company.\nتولید قطعات",
    });
    const project = await createHostedWorkspace({
      principal: managerA,
      name: "Construction Project 01",
      kind: "PROJECT",
      description: "Construction of a residential building.",
    });
    assert.equal(company.ok && project.ok, true);
    if (!company.ok || !project.ok) return;
    assert.equal(company.value.description, "An industrial manufacturing company.\nتولید قطعات");
    assert.equal(project.value.kind, "PROJECT");
    assert.equal((await listHostedDecks(company.value.workspaceId)).filter((deck) => deck.deckId === "executive").length, 1);
    await ensureHostedExecutiveDeck({
      workspaceId: company.value.workspaceId,
      actorUserId: managerA.userId,
      createdAt: new Date().toISOString(),
    });
    assert.equal((await listHostedDecks(company.value.workspaceId)).filter((deck) => deck.deckId === "executive").length, 1);

    const updated = await updateHostedWorkspaceDescription({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      description: "Updated company context.",
      expectedRevision: company.value.metadataRevision ?? 0,
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.value.workspaceId, company.value.workspaceId);
    assert.equal(updated.value.kind, "BUSINESS");
    const stale = await updateHostedWorkspaceDescription({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      description: "Stale overwrite",
      expectedRevision: company.value.metadataRevision ?? 0,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.outcome, "CONFLICT");
    const foreign = await updateHostedWorkspaceDescription({
      principal: managerB,
      workspaceId: company.value.workspaceId,
      description: "Other manager",
      expectedRevision: updated.value.metadataRevision ?? 0,
    });
    assert.equal(foreign.ok, false);
    const oversized = await updateHostedWorkspaceDescription({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      description: "x".repeat(2001),
      expectedRevision: updated.value.metadataRevision ?? 0,
    });
    assert.equal(oversized.ok, false);
    if (!oversized.ok) assert.equal(oversized.outcome, "INVALID");
  });
});

test("hosted decks and dataset links stay workspace scoped", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: managerA, name: "ABC Manufacturing", kind: "BUSINESS" });
    const other = await createHostedWorkspace({ principal: managerB, name: "ABC Manufacturing", kind: "BUSINESS" });
    assert.equal(company.ok && other.ok, true);
    if (!company.ok || !other.ok) return;

    const production = await createAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      name: "Production",
      description: "Monitor production output.",
      kind: "DEPARTMENT",
      operationId: "create-production-1",
    });
    const replay = await createAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      name: "Production",
      description: "Monitor production output.",
      kind: "DEPARTMENT",
      operationId: "create-production-1",
    });
    assert.equal(production.ok && replay.ok, true);
    if (!production.ok || !replay.ok) return;
    assert.equal(replay.value.deckId, production.value.deckId);
    const conflict = await createAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      name: "Finance",
      description: "Different payload",
      kind: "DEPARTMENT",
      operationId: "create-production-1",
    });
    assert.equal(conflict.ok, false);

    const [firstConcurrent, secondConcurrent] = await Promise.all([
      createAuthorizedHostedDeck({
        principal: managerA,
        workspaceId: company.value.workspaceId,
        name: "Finance",
        description: "Concurrent create",
        kind: "DEPARTMENT",
        operationId: "create-finance-concurrent",
      }),
      createAuthorizedHostedDeck({
        principal: managerA,
        workspaceId: company.value.workspaceId,
        name: "Finance",
        description: "Concurrent create",
        kind: "DEPARTMENT",
        operationId: "create-finance-concurrent",
      }),
    ]);
    assert.equal(firstConcurrent.ok && secondConcurrent.ok, true);
    if (!firstConcurrent.ok || !secondConcurrent.ok) return;
    assert.equal(firstConcurrent.value.deckId, secondConcurrent.value.deckId);
    const financeDecks = (await listHostedDecks(company.value.workspaceId)).filter((deck) => deck.name === "Finance");
    assert.equal(financeDecks.length, 1);

    const renamed = await updateAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: production.value.deckId,
      name: "Production Floor",
      description: "Monitor capacity and quality.",
      expectedRevision: production.value.revision,
    });
    assert.equal(renamed.ok, true);
    if (!renamed.ok) return;
    assert.equal(renamed.value.deckId, production.value.deckId);
    const stale = await updateAuthorizedHostedDeck({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: production.value.deckId,
      name: "Stale",
      description: undefined,
      expectedRevision: production.value.revision,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.outcome, "CONFLICT");

    const foreignDecks = await listAuthorizedHostedDecks({ principal: managerB, workspaceId: company.value.workspaceId });
    assert.equal(foreignDecks.ok, false);
    const sameName = await createAuthorizedHostedDeck({
      principal: managerB,
      workspaceId: other.value.workspaceId,
      name: "Production",
      description: null,
      kind: "DEPARTMENT",
      operationId: null,
    });
    assert.equal(sameName.ok, true);

    const db = await hostedWorkspaceDatabase();
    await db.query(
      `INSERT INTO hosted_data_source (source_id, workspace_id, import_id, file_name, mapping_json, prepared_json, row_count, accepted_at)
       VALUES ($1, $2, $3, $4, '{}', '{}', 1, $5)`,
      ["src_production", company.value.workspaceId, "imp_1", "production.csv", new Date().toISOString()],
    );
    const assigned = await assignAuthorizedDeckDataset({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: production.value.deckId,
      sourceId: "src_production",
    });
    const again = await assignAuthorizedDeckDataset({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: "executive",
      sourceId: "src_production",
    });
    assert.equal(assigned.ok && again.ok, true);
    const cross = await assignAuthorizedDeckDataset({
      principal: managerB,
      workspaceId: other.value.workspaceId,
      deckId: "executive",
      sourceId: "src_production",
    });
    assert.equal(cross.ok, false);
    const removed = await removeAuthorizedDeckDataset({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: production.value.deckId,
      sourceId: "src_production",
    });
    assert.equal(removed.ok, true);
    const remaining = await listAuthorizedDeckDatasets({
      principal: managerA,
      workspaceId: company.value.workspaceId,
      deckId: "executive",
    });
    assert.equal(remaining.ok, true);
    if (remaining.ok) assert.equal(remaining.value.length, 1);
    const source = await db.query<{ file_name: string }>(
      `SELECT file_name FROM hosted_data_source WHERE workspace_id = $1 AND source_id = $2`,
      [company.value.workspaceId, "src_production"],
    );
    assert.equal(source.rows[0]?.file_name, "production.csv");
  });
});
