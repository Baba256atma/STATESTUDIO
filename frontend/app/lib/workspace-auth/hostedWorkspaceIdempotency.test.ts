import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { applyHostedManagementSchema, listHostedDecks, resetHostedManagementCacheForTests } from "./hostedManagementPersistence.ts";
import { createHostedWorkspace, listOwnedHostedWorkspaces } from "./hostedWorkspaceCommands.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
} from "./hostedWorkspaceStore.ts";

const managerA = Object.freeze({ userId: "dev:r1c_manager_a" });
const managerB = Object.freeze({ userId: "dev:r1c_manager_b" });

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-r1c-create-"));
  resetHostedManagementCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  await applyHostedManagementSchema();
  try {
    await run();
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
}

test("same workspace creation operationId does not duplicate BUSINESS or PROJECT rows", async () => {
  await withDatabase(async () => {
    const first = await createHostedWorkspace({
      principal: managerA,
      name: "Retry Company",
      kind: "BUSINESS",
      description: "First intent",
      operationId: "wscreate_retry_business",
    });
    const replay = await createHostedWorkspace({
      principal: managerA,
      name: "Retry Company",
      kind: "BUSINESS",
      description: "First intent",
      operationId: "wscreate_retry_business",
    });
    const project = await createHostedWorkspace({
      principal: managerA,
      name: "Retry Project",
      kind: "PROJECT",
      operationId: "wscreate_retry_project",
    });
    const projectReplay = await createHostedWorkspace({
      principal: managerA,
      name: "Retry Project",
      kind: "PROJECT",
      operationId: "wscreate_retry_project",
    });
    assert.equal(first.ok && replay.ok && project.ok && projectReplay.ok, true);
    if (!first.ok || !replay.ok || !project.ok || !projectReplay.ok) return;
    assert.equal(first.value.workspaceId, replay.value.workspaceId);
    assert.equal(project.value.workspaceId, projectReplay.value.workspaceId);
    const listed = await listOwnedHostedWorkspaces(managerA);
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    assert.equal(listed.value.length, 2);
    assert.equal((await listHostedDecks(first.value.workspaceId)).filter((deck) => deck.deckId === "executive").length, 1);
  });
});

test("independent creates may reuse a display name and conflicting replay is rejected", async () => {
  await withDatabase(async () => {
    const first = await createHostedWorkspace({
      principal: managerA,
      name: "Shared Name",
      kind: "BUSINESS",
      operationId: "wscreate_independent_1",
    });
    const second = await createHostedWorkspace({
      principal: managerA,
      name: "Shared Name",
      kind: "BUSINESS",
      operationId: "wscreate_independent_2",
    });
    const conflict = await createHostedWorkspace({
      principal: managerA,
      name: "Different Name",
      kind: "BUSINESS",
      operationId: "wscreate_independent_1",
    });
    const foreign = await createHostedWorkspace({
      principal: managerB,
      name: "Shared Name",
      kind: "BUSINESS",
      operationId: "wscreate_independent_1",
    });
    assert.equal(first.ok && second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.notEqual(first.value.workspaceId, second.value.workspaceId);
    assert.equal(conflict.ok, false);
    if (!conflict.ok) assert.equal(conflict.outcome, "CONFLICT");
    assert.equal(foreign.ok, false);
    if (!foreign.ok) assert.equal(foreign.outcome, "CONFLICT");
    const listedB = await listOwnedHostedWorkspaces(managerB);
    assert.equal(listedB.ok, true);
    if (!listedB.ok) return;
    assert.equal(listedB.value.length, 0);
  });
});

test("concurrent retries of one creation identity produce one workspace", async () => {
  await withDatabase(async () => {
    const results = await Promise.all([
      createHostedWorkspace({
        principal: managerA,
        name: "Concurrent Company",
        kind: "BUSINESS",
        operationId: "wscreate_concurrent",
      }),
      createHostedWorkspace({
        principal: managerA,
        name: "Concurrent Company",
        kind: "BUSINESS",
        operationId: "wscreate_concurrent",
      }),
    ]);
    const succeeded = results.filter((entry) => entry.ok);
    assert.equal(succeeded.length >= 1, true);
    const listed = await listOwnedHostedWorkspaces(managerA);
    assert.equal(listed.ok, true);
    if (!listed.ok) return;
    assert.equal(listed.value.length, 1);
    const db = await hostedWorkspaceDatabase();
    const receipts = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM hosted_operation_receipt WHERE operation_id = $1`,
      ["wscreate_concurrent"],
    );
    assert.equal(receipts.rows[0]?.count, "1");
    const decks = await listHostedDecks(listed.value[0]!.workspaceId);
    assert.equal(decks.filter((deck) => deck.deckId === "executive").length, 1);
  });
});
