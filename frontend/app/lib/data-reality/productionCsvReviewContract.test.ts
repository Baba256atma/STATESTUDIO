/**
 * Shared CSV review contract for a general production file.
 * Planned production is not total capacity. Actual production is not used capacity.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";

import { retainDeckStageSelection } from "../deck/nexoraDeckStageProjection.ts";
import { workspaceDataRailSelectableIds } from "../../executive/nex-mvp/data/nexoraDataRailPresentation.ts";
import { describeCsvNeedsAttentionForManager } from "../../executive/nex-mvp/data/nexoraDataRailPresentation.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import {
  commitPreparedCsvRealDataImport,
  csvImportCandidateId,
  exportCsvRealDataImportState,
  getCsvImportCandidate,
  hydrateCsvRealDataImportState,
  listCsvImportCandidates,
  listCsvRealDataImports,
  resetCsvRealDataImportStoreForTests,
  saveCsvImportCandidate,
} from "./csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  type CsvMappingReview,
} from "./csvRealDataVerticalSlice.ts";

const PRODUCTION_CSV = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,Product_A,120,115,3,2300
2026-11-02,Product_A,120,108,5,2400
2026-11-03,Product_A,120,95,8,2500
2026-11-04,Product_A,120,110,4,2350
2026-11-05,Product_A,120,90,10,2700
2026-11-06,Product_A,120,105,6,2550
2026-11-07,Product_A,120,85,12,2800
`;

const CAPACITY_CSV = `Date,Production Used Capacity,Production Total Capacity
2026-11-01,85,120
`;

const explorer = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../executive/nex-mvp/data/NexoraExecutiveDataExplorer.tsx"), "utf8");
const flow = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../executive/nex-mvp/data/NexoraCsvRealDataImportFlow.tsx"), "utf8");

afterEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
});

function column(review: CsvMappingReview, name: string) {
  const mapping = review.mappings.find((entry) => entry.sourceColumn === name);
  assert.ok(mapping, name);
  return mapping;
}

function interpreted(workspaceId: string) {
  const input = Object.freeze({
    workspaceId,
    fileName: "production.csv",
    fileSize: PRODUCTION_CSV.length,
    csvText: PRODUCTION_CSV,
    importId: "production-review",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(PRODUCTION_CSV);
  const review = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, input.importId),
  });
  return { input, parse, review };
}

test("production.csv is not auto-assigned to production capacity metrics", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Nexora Test Company", kind: "BUSINESS" });
  assert.ok(company);
  const { parse, review } = interpreted(company.workspaceId);
  assert.equal(parse.valid, true);
  assert.equal(parse.records.length, 7);
  assert.equal(parse.columns.length, 6);
  assert.equal(column(review, "Date").targetId, "date");
  assert.equal(column(review, "Operating_Cost").targetId, "cost.operating");
  for (const name of ["Product", "Planned_Production", "Actual_Production", "Defective_Units"]) {
    const mapping = column(review, name);
    assert.notEqual(mapping.targetId, "production.used");
    assert.notEqual(mapping.targetId, "production.total");
    assert.notEqual(mapping.semantic?.confirmedTargetId, "production.used");
    assert.notEqual(mapping.semantic?.confirmedTargetId, "production.total");
  }
});

test("duplicate capacity assignment reports the conflict and does not commit", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Nexora Test Company", kind: "BUSINESS" });
  assert.ok(company);
  const { input, review } = interpreted(company.workspaceId);
  let mapping = review;
  for (const name of ["Planned_Production", "Actual_Production"]) {
    mapping = updateCsvColumnMapping(mapping, column(mapping, name).columnIndex, "production.used");
  }
  for (const name of ["Product", "Defective_Units"]) {
    mapping = updateCsvColumnMapping(mapping, column(mapping, name).columnIndex, null);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, false);
  assert.match(prepared.errors.join("\n"), /Duplicate record identity production\.usedCapacity/);
  const managerCopy = prepared.errors.map(describeCsvNeedsAttentionForManager).join("\n");
  assert.match(managerCopy, /Mapping conflict/);
  assert.match(managerCopy, /Used Capacity/);
  assert.doesNotMatch(managerCopy, /required business field is not in this source/);
  assert.equal(listCsvRealDataImports(company.workspaceId).length, 0);
  const commit = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: company.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(commit.committed, false);
});

test("an explicit capacity mapping is the manager's assignment, not evidence that planned production is capacity", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Nexora Test Company", kind: "BUSINESS" });
  assert.ok(company);
  const { input, review } = interpreted(company.workspaceId);
  let mapping = updateCsvColumnMapping(review, column(review, "Planned_Production").columnIndex, "production.total");
  mapping = updateCsvColumnMapping(mapping, column(mapping, "Actual_Production").columnIndex, "production.used");
  mapping = updateCsvColumnMapping(mapping, column(mapping, "Product").columnIndex, null);
  mapping = updateCsvColumnMapping(mapping, column(mapping, "Defective_Units").columnIndex, null);
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const metrics = prepared.handoff?.dataset.records.map((record) => `${record.objectKey}.${record.metricKey}`) ?? [];
  assert.equal(metrics.includes("production.usedCapacity"), true);
  assert.equal(metrics.includes("production.totalCapacity"), true);
  assert.equal(metrics.some((metric) => metric.includes("planned")), false);
  assert.equal(listCsvRealDataImports(company.workspaceId).length, 0);
});

test("a dataset that already uses the capacity contract can be confirmed into its workspace", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Capacity Company", kind: "BUSINESS" });
  assert.ok(company);
  const prepared = prepareCsvRealDataImport({
    workspaceId: company.workspaceId,
    fileName: "capacity.csv",
    fileSize: CAPACITY_CSV.length,
    csvText: CAPACITY_CSV,
    importId: "capacity-ready",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  assert.equal(listCsvRealDataImports(company.workspaceId).length, 0);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: company.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true);
  assert.equal(committed.current?.workspaceId, company.workspaceId);
  assert.equal(listCsvRealDataImports(company.workspaceId).some((entry) => entry.prepared.fileName === "capacity.csv"), true);
});

test("pending review identity, mapping, and workspace stay intact across close and restore", () => {
  const companyA = createManagerWorkspaceFromEntry({ name: "Workspace A", kind: "BUSINESS" });
  const companyB = createManagerWorkspaceFromEntry({ name: "Workspace B", kind: "BUSINESS" });
  const project = createManagerWorkspaceFromEntry({ name: "Workspace C", kind: "PROJECT" });
  assert.ok(companyA && companyB && project);
  setActiveWorkspace(companyA.workspaceId);
  const { input, parse, review } = interpreted(companyA.workspaceId);
  const changed = updateCsvColumnMapping(review, column(review, "Product").columnIndex, null);
  const candidateId = csvImportCandidateId(companyA.workspaceId, "production.csv");
  const saved = saveCsvImportCandidate(Object.freeze({
    workspaceId: companyA.workspaceId,
    candidateId,
    fileName: "production.csv",
    status: "mapping" as const,
    input,
    parse,
    mapping: changed,
    prepared: null,
    error: null,
    replacementSourceContextId: null,
  }));
  assert.equal(saved.saved, true);
  const selectable = workspaceDataRailSelectableIds({
    committedSourceIds: listCsvRealDataImports(companyA.workspaceId).map((entry) => entry.sourceContextId),
    pendingCandidateIds: listCsvImportCandidates(companyA.workspaceId).map((entry) => entry.candidateId),
  });
  assert.equal(retainDeckStageSelection(candidateId, selectable), candidateId);
  assert.equal(listCsvImportCandidates(companyA.workspaceId).length, 1);
  assert.equal(listCsvImportCandidates(companyB.workspaceId).length, 0);
  assert.equal(listCsvImportCandidates(project.workspaceId).length, 0);
  assert.equal(listCsvImportCandidates(DEMO_WORKSPACE_ID).some((entry) => entry.candidateId === candidateId), false);
  const otherSelectable = workspaceDataRailSelectableIds({
    committedSourceIds: [],
    pendingCandidateIds: listCsvImportCandidates(companyB.workspaceId).map((entry) => entry.candidateId),
  });
  assert.equal(retainDeckStageSelection(candidateId, otherSelectable), null);

  const snapshot = exportCsvRealDataImportState();
  resetCsvRealDataImportStoreForTests();
  assert.equal(getCsvImportCandidate(companyA.workspaceId, candidateId), null);
  hydrateCsvRealDataImportState(snapshot);
  const restored = getCsvImportCandidate(companyA.workspaceId, candidateId);
  assert.equal(restored?.fileName, "production.csv");
  assert.equal(restored?.mapping?.mappings.find((entry) => entry.sourceColumn === "Product")?.ignored, true);
  assert.equal(listCsvRealDataImports(companyA.workspaceId).length, 0);
});

test("pending review navigation does not fall through to New Source", () => {
  assert.match(explorer, /row\.lifecycle === "pending"/);
  assert.match(explorer, /setCsvIntake\("resume"\)/);
  assert.match(explorer, /nexora-csv-pending-unavailable/);
  assert.match(explorer, /initialCandidate=\{csvIntake === "resume" \? resumingCandidate/);
  assert.doesNotMatch(flow, /required business field is not in this source/);
  assert.match(flow, /attentionItems/);
});
