import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { projectNexoraPrincipal } from "../auth/nexoraPrincipal.ts";
import { authorizeNexoraWorkspace, hostedRoleAllows } from "./authorizeNexoraWorkspace.ts";
import {
  bindNexoraAccountStorage,
  hostedAccountSessionKey,
  legacyBusinessRecordsPresent,
  readNexoraBusinessStorage,
  resetNexoraAccountStorageForTests,
} from "./hostedAccountStorage.ts";
import { hostedResponseStillCurrent } from "./hostedStaleResponse.ts";
import {
  createHostedWorkspace,
  listOwnedHostedWorkspaces,
} from "./hostedWorkspaceCommands.ts";
import {
  applyHostedMembershipSchema,
  readHostedMembership,
  writeHostedMembershipForTests,
} from "./hostedWorkspaceMembership.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
  readHostedWorkspaceRow,
} from "./hostedWorkspaceStore.ts";

const managerA = Object.freeze({ userId: "dev:host02_manager_a" });
const managerB = Object.freeze({ userId: "dev:host02_manager_b" });
const managerC = Object.freeze({ userId: "dev:host02_manager_c" });

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

test("stable principal ignores display name and email changes", () => {
  const first = projectNexoraPrincipal({
    user: { id: "github:4242", name: "Ada", email: "ada@example.com" },
  });
  const renamed = projectNexoraPrincipal({
    user: { id: "github:4242", name: "Ada Lovelace", email: "ada.l@example.com" },
  });
  assert.equal(first?.userId, "github:4242");
  assert.equal(renamed?.userId, first?.userId);
  assert.equal(projectNexoraPrincipal({ user: { id: "ada@example.com" } }), null);
  assert.equal(projectNexoraPrincipal(null), null);
});

test("membership schema preserves owners and denies unsupported roles", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nexora-host02-"));
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await applyHostedMembershipSchema();
    const company = await createHostedWorkspace({ principal: managerA, name: "A Manufacturing Company", kind: "BUSINESS" });
    const project = await createHostedWorkspace({ principal: managerA, name: "A Construction Project", kind: "PROJECT" });
    const finance = await createHostedWorkspace({ principal: managerB, name: "B Independent Finance Company", kind: "BUSINESS" });
    assert.equal(company.ok && project.ok && finance.ok, true);
    if (!company.ok || !project.ok || !finance.ok) return;

    const before = await readHostedWorkspaceRow(company.value.workspaceId);
    await applyHostedMembershipSchema();
    const after = await readHostedWorkspaceRow(company.value.workspaceId);
    assert.equal(after?.ownerUserId, "dev:host02_manager_a");
    assert.equal(after?.workspaceId, before?.workspaceId);
    assert.equal(after?.kind, "BUSINESS");
    assert.equal((await readHostedWorkspaceRow(project.value.workspaceId))?.kind, "PROJECT");

    assert.equal((await authorizeNexoraWorkspace({ principal: managerA, workspaceId: company.value.workspaceId })).outcome, "AUTHORIZED");
    assert.equal((await authorizeNexoraWorkspace({ principal: managerB, workspaceId: company.value.workspaceId })).outcome, "NOT_AUTHORIZED");
    assert.equal((await authorizeNexoraWorkspace({ principal: null, workspaceId: company.value.workspaceId })).outcome, "NOT_AUTHENTICATED");
    assert.equal((await authorizeNexoraWorkspace({ principal: managerA, workspaceId: "demo_workspace" })).outcome, "WORKSPACE_NOT_FOUND");

    const listedA = await listOwnedHostedWorkspaces(managerA);
    const listedB = await listOwnedHostedWorkspaces(managerB);
    const listedC = await listOwnedHostedWorkspaces(managerC);
    assert.deepEqual(listedA.ok ? listedA.value.map((row) => row.name).sort() : [], ["A Construction Project", "A Manufacturing Company"]);
    assert.deepEqual(listedB.ok ? listedB.value.map((row) => row.name) : [], ["B Independent Finance Company"]);
    assert.deepEqual(listedC.ok ? listedC.value : ["missing"], []);

    const ownerMembership = await readHostedMembership(company.value.workspaceId, managerA.userId);
    assert.equal(ownerMembership?.role, "OWNER");
    assert.equal(ownerMembership?.status, "ACTIVE");

    await writeHostedMembershipForTests({
      workspaceId: company.value.workspaceId,
      userId: managerB.userId,
      role: "VIEWER",
      status: "ACTIVE",
      grantedByUserId: managerA.userId,
    });
    assert.equal(hostedRoleAllows("VIEWER", "WORKSPACE_READ"), false);
    assert.equal((await authorizeNexoraWorkspace({ principal: managerB, workspaceId: company.value.workspaceId })).outcome, "NOT_AUTHORIZED");

    await writeHostedMembershipForTests({
      workspaceId: company.value.workspaceId,
      userId: managerB.userId,
      role: "VIEWER",
      status: "REVOKED",
      grantedByUserId: managerA.userId,
    });
    assert.equal((await authorizeNexoraWorkspace({ principal: managerB, workspaceId: company.value.workspaceId })).outcome, "NOT_AUTHORIZED");
    assert.equal((await readHostedWorkspaceRow(company.value.workspaceId))?.ownerUserId, managerA.userId);

    const db = await hostedWorkspaceDatabase();
    const duplicates = await db.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM hosted_workspace_membership WHERE workspace_id = $1 AND user_id = $2`,
      [company.value.workspaceId, managerA.userId],
    );
    assert.equal(Number(duplicates.rows[0]?.n), 1);
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    await rm(directory, { recursive: true, force: true });
  }
});

test("pre-membership database keeps the original owner after additive schema", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nexora-host02-legacy-"));
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    const db = await hostedWorkspaceDatabase();
    const createdAt = "2026-01-01T00:00:00.000Z";
    await db.query(
      `INSERT INTO hosted_workspace (workspace_id, owner_user_id, name, kind, created_at, updated_at)
       VALUES ($1, $2, $3, 'BUSINESS', $4, $4)`,
      ["ws_legacyowner00000001", "dev:host02_manager_a", "Legacy Company", createdAt],
    );
    await db.query(
      `INSERT INTO hosted_data_source (source_id, workspace_id, import_id, file_name, mapping_json, prepared_json, row_count, accepted_at)
       VALUES ('src_legacy', 'ws_legacyowner00000001', 'imp_legacy', 'production.csv', '{}', '{}', 1, $1)`,
      [createdAt],
    );
    await applyHostedMembershipSchema();
    const workspace = await readHostedWorkspaceRow("ws_legacyowner00000001");
    assert.equal(workspace?.ownerUserId, "dev:host02_manager_a");
    assert.equal(workspace?.name, "Legacy Company");
    const source = await db.query<{ source_id: string }>(
      `SELECT source_id FROM hosted_data_source WHERE workspace_id = $1`,
      ["ws_legacyowner00000001"],
    );
    assert.equal(source.rows[0]?.source_id, "src_legacy");
    assert.equal((await authorizeNexoraWorkspace({
      principal: managerA,
      workspaceId: "ws_legacyowner00000001",
    })).outcome, "AUTHORIZED");
    assert.equal((await authorizeNexoraWorkspace({
      principal: managerB,
      workspaceId: "ws_legacyowner00000001",
    })).outcome, "NOT_AUTHORIZED");
    assert.equal(await readHostedMembership("ws_legacyowner00000001", managerA.userId), null);
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    await rm(directory, { recursive: true, force: true });
  }
});

test("hosted browser storage is account scoped and leaves legacy records untouched", () => {
  const memory = new MemoryStorage();
  const previous = globalThis.window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: memory } });
  try {
    resetNexoraAccountStorageForTests();
    memory.setItem("nexora.canonical-objects.v1", JSON.stringify({ legacy: "Manager A object" }));
    memory.setItem("nexora.problem.v1", JSON.stringify({ legacy: true }));
    bindNexoraAccountStorage({ deploymentMode: "hosted", userId: managerB.userId });
    const scoped = readNexoraBusinessStorage();
    assert.equal(scoped?.getItem("nexora.canonical-objects.v1"), null);
    scoped?.setItem("nexora.canonical-objects.v1", JSON.stringify({ owner: "B" }));
    assert.equal(memory.getItem("nexora.canonical-objects.v1")?.includes("Manager A object"), true);
    assert.equal(legacyBusinessRecordsPresent(memory), true);
    bindNexoraAccountStorage({ deploymentMode: "hosted", userId: managerA.userId });
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.canonical-objects.v1"), null);
    bindNexoraAccountStorage({ deploymentMode: "hosted", userId: managerB.userId });
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.canonical-objects.v1")?.includes("\"B\""), true);
    bindNexoraAccountStorage({ deploymentMode: "hosted", userId: null });
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.canonical-objects.v1"), null);
    assert.equal(hostedAccountSessionKey("nexora.executive-shell.canonical-decision-runtime.v1").includes("signed-out"), true);
    bindNexoraAccountStorage({ deploymentMode: "local", userId: null });
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.canonical-objects.v1")?.includes("Manager A object"), true);
    assert.equal(memory.getItem("nexora.problem.v1")?.includes("legacy"), true);
  } finally {
    resetNexoraAccountStorageForTests();
    if (previous === undefined) delete (globalThis as { window?: unknown }).window;
    else Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
  }
});

test("delayed hosted responses from a previous account are rejected", () => {
  assert.equal(hostedResponseStillCurrent({
    startedGeneration: 1,
    currentGeneration: 2,
    startedWorkspaceId: "ws_a",
    currentWorkspaceId: "ws_b",
    startedUserId: managerA.userId,
    currentUserId: managerB.userId,
  }), false);
  assert.equal(hostedResponseStillCurrent({
    startedGeneration: 4,
    currentGeneration: 4,
    startedWorkspaceId: "ws_b",
    currentWorkspaceId: "ws_b",
    startedUserId: managerB.userId,
    currentUserId: managerB.userId,
  }), true);
});
