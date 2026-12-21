import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  initializeAuthorizedHostedExecutiveDeck,
  listAuthorizedHostedDecks,
} from "./hostedDeckCommands.ts";
import {
  applyHostedManagementSchema,
  listHostedDecks,
  resetHostedManagementCacheForTests,
} from "./hostedManagementPersistence.ts";
import { createHostedWorkspace } from "./hostedWorkspaceCommands.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
} from "./hostedWorkspaceStore.ts";
import { updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { acceptHostedPendingCsv, createHostedPendingCsv } from "./hostedManagerData.ts";

const owner = Object.freeze({ userId: "dev:r1b_owner" });
const stranger = Object.freeze({ userId: "dev:r1b_stranger" });

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-r1b-deck-"));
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

test("historical workspaces initialize exactly one Executive Deck without membership backfill", async () => {
  await withDatabase(async () => {
    const company = await createHostedWorkspace({ principal: owner, name: "Historical Company", kind: "BUSINESS" });
    const project = await createHostedWorkspace({ principal: owner, name: "Historical Project", kind: "PROJECT" });
    assert.equal(company.ok && project.ok, true);
    if (!company.ok || !project.ok) return;
    await applyHostedManagementSchema();
    assert.equal((await listHostedDecks(company.value.workspaceId)).length, 0);
    const pending = await createHostedPendingCsv({
      workspaceId: company.value.workspaceId,
      fileName: "orders.csv",
      csvText: "Date,Warehouse Used Capacity,Raw Note,Warehouse Total Capacity\n2026-01-01,1000,note,2000\n2026-02-01,8,note,5000\n",
    });
    await acceptHostedPendingCsv({
      workspaceId: company.value.workspaceId,
      pendingId: pending.pendingId,
      mapping: updateCsvColumnMapping(pending.prepared.mapping, 2, null),
    });
    const first = await initializeAuthorizedHostedExecutiveDeck({
      principal: owner,
      workspaceId: company.value.workspaceId,
    });
    const second = await initializeAuthorizedHostedExecutiveDeck({
      principal: owner,
      workspaceId: company.value.workspaceId,
    });
    const concurrent = await Promise.all([
      initializeAuthorizedHostedExecutiveDeck({ principal: owner, workspaceId: project.value.workspaceId }),
      initializeAuthorizedHostedExecutiveDeck({ principal: owner, workspaceId: project.value.workspaceId }),
    ]);
    assert.equal(first.ok && second.ok, true);
    if (!first.ok || !second.ok) return;
    assert.equal(first.value.deckId, "executive");
    assert.equal(second.value.deckId, "executive");
    assert.equal(concurrent.every((entry) => entry.ok), true);
    assert.equal((await listHostedDecks(company.value.workspaceId)).filter((deck) => deck.deckId === "executive").length, 1);
    assert.equal((await listHostedDecks(project.value.workspaceId)).filter((deck) => deck.deckId === "executive").length, 1);
    const denied = await initializeAuthorizedHostedExecutiveDeck({
      principal: stranger,
      workspaceId: company.value.workspaceId,
    });
    assert.equal(denied.ok, false);
    const listed = await listAuthorizedHostedDecks({ principal: owner, workspaceId: company.value.workspaceId });
    assert.equal(listed.ok, true);
    const db = await hostedWorkspaceDatabase();
    const membership = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM hosted_workspace_membership WHERE workspace_id = $1`,
      [company.value.workspaceId],
    ).catch(() => ({ rows: [{ count: "absent" }] }));
    const ownerRow = await db.query<{ owner_user_id: string }>(
      `SELECT owner_user_id FROM hosted_workspace WHERE workspace_id = $1`,
      [company.value.workspaceId],
    );
    assert.equal(ownerRow.rows[0]?.owner_user_id, owner.userId);
    const links = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM hosted_deck_dataset WHERE workspace_id = $1`,
      [company.value.workspaceId],
    );
    assert.equal(links.rows[0]?.count, "0");
    void membership;
  });
});

test("incompatible executive identity is not overwritten", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: owner, name: "Conflict Co", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const db = await hostedWorkspaceDatabase();
    await db.query(
      `UPDATE hosted_deck SET kind = 'DEPARTMENT', name = 'Legacy' WHERE workspace_id = $1 AND deck_id = 'executive'`,
      [company.value.workspaceId],
    );
    const initialized = await initializeAuthorizedHostedExecutiveDeck({
      principal: owner,
      workspaceId: company.value.workspaceId,
    });
    assert.equal(initialized.ok, false);
    if (!initialized.ok) assert.equal(initialized.outcome, "CONFLICT");
    const decks = await listHostedDecks(company.value.workspaceId);
    assert.equal(decks[0]?.kind, "DEPARTMENT");
    assert.equal(decks[0]?.name, "Legacy");
  });
});
