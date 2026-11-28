/**
 * In-place meaning recovery uses stored rows. It does not read the manager's browser CSV.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";

import { answerAdvisorDataInquiry } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { assignManagerDatasetReference, resolveManagerDeckDataset } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { ensureManagerExecutiveDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { projectExecutiveSourceIntelligence } from "./executiveSourceIntelligence.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import {
  commitPreparedCsvRealDataImport,
  exportCsvRealDataImportState,
  hydrateCsvRealDataImportState,
  listCsvPublishedKpiObservations,
  listCsvRealDataImports,
  resetCsvRealDataImportStoreForTests,
} from "./csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  proposeCsvMeaningRevision,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  updateCsvQuantitySemantics,
} from "./csvRealDataVerticalSlice.ts";

const FIXTURE = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,Product_A,120,115,3,2300
2026-11-02,Product_A,120,108,5,2400
2026-11-03,Product_A,120,95,8,2500
2026-11-04,Product_A,120,110,4,2350
2026-11-05,Product_A,120,90,10,2700
2026-11-06,Product_A,120,105,6,2550
2026-11-07,Product_A,120,85,12,2800
`;

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

afterEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
});

function isolate() {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
}

test("change meaning recomputes stored rows without a new file and keeps identity", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "Nexora Test Company", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  const input = Object.freeze({
    workspaceId: company.workspaceId,
    fileName: "production.csv",
    fileSize: FIXTURE.length,
    csvText: FIXTURE,
    importId: "saved-capacity",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(FIXTURE);
  let mapping = interpretCsvSemantics({ input, parse, structural: suggestCsvColumnMappings(parse.columns, input.importId) });
  mapping = updateCsvColumnMapping(mapping, mapping.mappings.find((entry) => entry.sourceColumn === "Planned_Production")!.columnIndex, "production.total");
  mapping = updateCsvColumnMapping(mapping, mapping.mappings.find((entry) => entry.sourceColumn === "Actual_Production")!.columnIndex, "production.used");
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: company.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  ensureManagerExecutiveDeck(company.workspaceId);
  assert.equal(assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  }).ok, true);
  const capacityAnswer = answerAdvisorDataInquiry({
    workspaceId: company.workspaceId,
    utterance: "How much did we plan to produce?",
  });
  assert.doesNotMatch(capacityAnswer?.text ?? "", /\b840\b/);

  let revised = committed.current!.prepared.mapping;
  for (const [column, target] of [
    ["Planned_Production", "production.planned"],
    ["Actual_Production", "production.actual"],
    ["Defective_Units", "production.defective"],
  ] as const) {
    const current = revised.mappings.find((entry) => entry.sourceColumn === column)!;
    revised = updateCsvColumnMapping(revised, current.columnIndex, target);
    revised = updateCsvQuantitySemantics(revised, current.columnIndex, "period");
  }
  const preview = proposeCsvMeaningRevision({
    workspaceId: company.workspaceId,
    fileName: "production.csv",
    sourceContextId: committed.current!.sourceContextId,
    parse: committed.current!.prepared.parse,
    mapping: revised,
    revisedAt: "2026-11-17T00:00:00.000Z",
  });
  assert.ok(preview);
  assert.equal(preview!.ready, true, preview!.errors.join("; "));
  assert.equal(preview!.parse.records.length, 7);
  assert.equal(preview!.sourceContextId, committed.current!.sourceContextId);
  assert.equal(preview!.handoff?.dataset.records.find((record) => record.metricKey === "plannedProduction")?.value, 840);
  assert.equal(listCsvRealDataImports(company.workspaceId)[0]?.importId, "saved-capacity");

  const unknown = updateCsvQuantitySemantics(revised, revised.mappings.find((entry) => entry.sourceColumn === "Planned_Production")!.columnIndex, "unknown");
  const blocked = proposeCsvMeaningRevision({
    workspaceId: company.workspaceId,
    fileName: "production.csv",
    sourceContextId: committed.current!.sourceContextId,
    parse: committed.current!.prepared.parse,
    mapping: unknown,
    revisedAt: "2026-11-17T00:00:00.000Z",
  });
  assert.equal(blocked?.ready, false);
  assert.match(blocked?.errors.join("\n") ?? "", /no confirmed period or cumulative meaning/);
  assert.equal(listCsvRealDataImports(company.workspaceId)[0]?.importId, "saved-capacity");

  const beforeRevision = exportCsvRealDataImportState();
  const replaced = commitPreparedCsvRealDataImport({
    prepared: preview!,
    expectedWorkspaceId: company.workspaceId,
    mode: "replace",
    committedAt: "2026-11-17T00:00:00.000Z",
  });
  const again = commitPreparedCsvRealDataImport({
    prepared: preview!,
    expectedWorkspaceId: company.workspaceId,
    mode: "replace",
    committedAt: "2026-11-17T00:00:00.000Z",
  });
  assert.equal(again.committed, true, again.reason);
  assert.equal(listCsvRealDataImports(company.workspaceId).length, 1);
  hydrateCsvRealDataImportState(beforeRevision);
  assert.equal(listCsvRealDataImports(company.workspaceId)[0]?.importId, "saved-capacity");
  assert.equal(listCsvPublishedKpiObservations().some((entry) => entry.sourceContextId === committed.current!.sourceContextId && entry.supersededAt), false);
  const rolledBack = commitPreparedCsvRealDataImport({
    prepared: preview!,
    expectedWorkspaceId: company.workspaceId,
    mode: "replace",
    committedAt: "2026-11-17T00:00:01.000Z",
  });
  assert.equal(rolledBack.committed, true, rolledBack.reason);
  assert.equal(replaced.committed, true, replaced.reason);
  assert.equal(replaced.current?.sourceContextId, committed.current!.sourceContextId);
  assert.equal(listCsvRealDataImports(company.workspaceId).length, 1);
  assert.equal(resolveManagerDeckDataset({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  })?.sourceContextId, committed.current!.sourceContextId);
  const planned = answerAdvisorDataInquiry({
    workspaceId: company.workspaceId,
    utterance: "How much did we plan to produce?",
  });
  assert.match(planned?.text ?? "", /840/);
  assert.match(planned?.text ?? "", /Product_A/);
  assert.equal(projectExecutiveSourceIntelligence(replaced.current!).affectedObjects.find((entry) => entry.objectKey === "production")?.objectLabel, "Production");
  const retired = listCsvPublishedKpiObservations().filter((entry) => entry.kpiId === "kpi.production.capacity-utilization" && entry.sourceContextId === committed.current!.sourceContextId);
  assert.equal(retired.length > 0, true);
  assert.equal(retired.every((entry) => Boolean(entry.supersededAt)), true);
});

test("change meaning, replace source, and add data stay separate controls", () => {
  const explorer = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../executive/nex-mvp/data/NexoraExecutiveDataExplorer.tsx"), "utf8");
  const flow = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../executive/nex-mvp/data/NexoraCsvRealDataImportFlow.tsx"), "utf8");
  assert.match(explorer, /data-testid="nexora-csv-change-meaning"/);
  assert.match(explorer, /proposeCsvMeaningRevision/);
  assert.doesNotMatch(explorer, /nexora-csv-change-meaning-confirm[\s\S]{0,400}onUpdate\(\)/);
  assert.match(explorer, /data-testid="nexora-csv-replace-source"/);
  assert.match(explorer, /setCsvIntake\("update"\)/);
  assert.match(explorer, /data-testid="nexora-rdi2-add-data"/);
  assert.match(explorer, /setCsvIntake\("new"\)/);
  assert.match(explorer, /Cancel — keep existing meaning/);
  assert.match(flow, /type="file"/);
  assert.match(explorer, /deck-dataset-remove-/);
  assert.match(explorer, /removeManagerDatasetReference/);
});
