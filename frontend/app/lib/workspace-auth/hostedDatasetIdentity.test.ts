import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { csvCanonicalSourceContextId, csvCanonicalSourceContextIdFromImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { createHostedWorkspace } from "./hostedWorkspaceCommands.ts";
import {
  acceptHostedPendingCsv,
  createHostedPendingCsv,
  readHostedManagerDataSnapshot,
} from "./hostedManagerData.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
} from "./hostedWorkspaceStore.ts";

const manager = Object.freeze({ userId: "dev:r1a_manager" });

function csv(value: string): string {
  return `Date,Warehouse Used Capacity,Raw Note,Warehouse Total Capacity\n2026-01-01,1000,note,2000\n2026-02-01,${value},note,5000\n`;
}

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-r1a-identity-"));
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await run();
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    await rm(directory, { recursive: true, force: true });
  }
}

async function acceptFile(workspaceId: string, fileName: string, value: string) {
  const pending = await createHostedPendingCsv({ workspaceId, fileName, csvText: csv(value) });
  const accepted = await acceptHostedPendingCsv({
    workspaceId,
    pendingId: pending.pendingId,
    mapping: updateCsvColumnMapping(pending.prepared.mapping, 2, null),
  });
  return { pending, accepted };
}

test("new hosted Dataset identity is independent of filename collapse", async () => {
  await withDatabase(async () => {
    const created = await createHostedWorkspace({ principal: manager, name: "Identity Co", kind: "BUSINESS" });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const workspaceId = created.value.workspaceId;
    const first = await acceptFile(workspaceId, "الف.csv", "8");
    const second = await acceptFile(workspaceId, "الب.csv", "3");
    const arabicA = await acceptFile(workspaceId, "تقرير.csv", "1");
    const arabicB = await acceptFile(workspaceId, "مبيعات.csv", "2");
    const chineseA = await acceptFile(workspaceId, "销售.csv", "4");
    const chineseB = await acceptFile(workspaceId, "报告.csv", "5");
    const japaneseA = await acceptFile(workspaceId, "売上.csv", "6");
    const japaneseB = await acceptFile(workspaceId, "報告.csv", "7");
    const englishA = await acceptFile(workspaceId, "sales report.csv", "9");
    const englishB = await acceptFile(workspaceId, "sales+report.csv", "0");
    const snapshot = await readHostedManagerDataSnapshot(workspaceId);
    assert.equal(snapshot.sources.length, 10);
    const ids = new Set(snapshot.sources.map((source) => source.sourceContextId));
    assert.equal(ids.size, 10);
    assert.equal(first.accepted.sources.some((source) => source.fileName === "الف.csv"), true);
    assert.equal(second.accepted.sources.some((source) => source.fileName === "الب.csv"), true);
    assert.equal(englishB.accepted.sources.some((source) => source.fileName === "sales+report.csv"), true);
    for (const source of snapshot.sources) {
      assert.equal(source.sourceContextId.startsWith(`csv:${workspaceId}:`), true);
      assert.notEqual(source.sourceContextId, csvCanonicalSourceContextId(workspaceId as never, source.fileName));
      assert.equal(source.sourceContextId, csvCanonicalSourceContextIdFromImport(workspaceId as never, source.importId));
    }
    const db = await hostedWorkspaceDatabase();
    const rows = await db.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM hosted_data_source WHERE workspace_id = $1`,
      [workspaceId],
    );
    assert.equal(rows.rows[0]?.count, "10");
    const replay = await acceptHostedPendingCsv({ workspaceId, pendingId: first.pending.pendingId });
    assert.equal(replay.sources.length, 10);
    assert.equal(replay.sources.some((source) => source.importId === first.pending.pendingId), true);
    void arabicA;
    void arabicB;
    void chineseA;
    void chineseB;
    void japaneseA;
    void japaneseB;
    void englishA;
  });
});

test("identical content remains two independent Datasets", async () => {
  await withDatabase(async () => {
    const created = await createHostedWorkspace({ principal: manager, name: "Content Co", kind: "PROJECT" });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const first = await acceptFile(created.value.workspaceId, "same.csv", "8");
    const second = await acceptFile(created.value.workspaceId, "same.csv", "8");
    const snapshot = await readHostedManagerDataSnapshot(created.value.workspaceId);
    assert.equal(snapshot.sources.length, 2);
    assert.notEqual(first.pending.pendingId, second.pending.pendingId);
    assert.notEqual(snapshot.sources[0]?.sourceContextId, snapshot.sources[1]?.sourceContextId);
  });
});

test("historical collapsed source identity remains readable", async () => {
  await withDatabase(async () => {
    const created = await createHostedWorkspace({ principal: manager, name: "Legacy Co", kind: "BUSINESS" });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const workspaceId = created.value.workspaceId;
    const historicalId = csvCanonicalSourceContextId(workspaceId as never, "الف.csv");
    const db = await hostedWorkspaceDatabase();
    await db.query(
      `INSERT INTO hosted_data_source (
         source_id, workspace_id, import_id, file_name, mapping_json, prepared_json, row_count, accepted_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        historicalId,
        workspaceId,
        "imp_historical",
        "الف.csv",
        JSON.stringify({ mappingId: "historical", mappings: [] }),
        JSON.stringify({
          ready: true,
          workspaceId,
          sourceContextId: historicalId,
          importId: "imp_historical",
          fileName: "الف.csv",
          fileSize: 12,
          parse: { valid: true, columns: [], records: [], issues: [] },
          mapping: { mappingId: "historical", mappings: [] },
        }),
        1,
        "2026-01-01T00:00:00.000Z",
      ],
    );
    const next = await acceptFile(workspaceId, "الب.csv", "4");
    const snapshot = await readHostedManagerDataSnapshot(workspaceId);
    assert.equal(snapshot.sources.some((source) => source.sourceContextId === historicalId), true);
    assert.equal(snapshot.sources.some((source) => source.fileName === "الب.csv"), true);
    assert.equal(snapshot.sources.length, 2);
    assert.notEqual(next.accepted.sources.find((source) => source.fileName === "الب.csv")?.sourceContextId, historicalId);
  });
});
