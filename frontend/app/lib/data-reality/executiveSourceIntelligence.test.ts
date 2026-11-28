import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  EXECUTIVE_SOURCE_INTELLIGENCE_BOUNDARY,
  certifyExecutiveSourceIntelligence,
  classifyExecutiveSourceComparison,
  compareExecutiveSources,
  createExecutiveSourceAdvisorContext,
  executiveSourceIntelligenceIdentity,
  executiveSourceIntelligenceNamespace,
  executiveSourceIntelligenceVersion,
  projectExecutiveSourceIntelligence,
} from "./executiveSourceIntelligence.ts";
import {
  commitPreparedCsvRealDataImport,
  getCsvRealDataImport,
  removeCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
  type CsvCommittedImport,
} from "./csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  type CsvVerticalSliceInput,
} from "./csvRealDataVerticalSlice.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace, upsertWorkspace } from "../workspace/workspaceRegistryStore.ts";

const here = dirname(fileURLToPath(import.meta.url));
const baselineCsv = readFileSync(join(here, "fixtures/rdi2-baseline.csv"), "utf8");
const pressureCsv = readFileSync(join(here, "fixtures/rdi2-pressure.csv"), "utf8");

function activateLiveWorkspace(workspaceId: string): void {
  upsertWorkspace({
    workspaceId,
    workspaceName: workspaceId,
    status: "active",
    createdAt: "2026-08-16T12:00:00.000Z",
    updatedAt: "2026-08-16T12:00:00.000Z",
    lastOpenedAt: "2026-08-16T12:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  setActiveWorkspace(workspaceId);
}

function committed(
  fileName: string,
  csvText: string,
  importId: string,
  sourceContextId: string,
  workspaceId = "workspace-a",
): CsvCommittedImport {
  const input: CsvVerticalSliceInput = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-08-16T12:00:00.000Z",
    sourceContextId,
    scenario: fileName.includes("pressure") ? "operational-pressure" : "baseline",
  });
  activateLiveWorkspace(workspaceId);
  const parsed = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(
    input,
    suggestCsvColumnMappings(parsed.columns, importId),
  );
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: input.importedAt,
  });
  assert.equal(result.committed, true, result.reason);
  return result.current!;
}

test.beforeEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
});
test.afterEach(() => resetWorkspaceRegistryForTests());

test("identity and authority boundary are frozen", () => {
  assert.equal(executiveSourceIntelligenceIdentity, "RDI:3/NexoraExecutiveSourceIntelligence");
  assert.equal(executiveSourceIntelligenceVersion, "1.0.0");
  assert.equal(executiveSourceIntelligenceNamespace, "nexora.real-data-integration.executive-source-intelligence");
  assert.equal(EXECUTIVE_SOURCE_INTELLIGENCE_BOUNDARY.readsRawCsv, false);
  assert.equal(EXECUTIVE_SOURCE_INTELLIGENCE_BOUNDARY.ownsRuntime, false);
  assert.ok(Object.isFrozen(EXECUTIVE_SOURCE_INTELLIGENCE_BOUNDARY));
});

test("A/B/C — canonical Data Reality produces deterministic source intelligence and card state", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  const first = projectExecutiveSourceIntelligence(baseline);
  const second = projectExecutiveSourceIntelligence(baseline);
  assert.deepEqual(first, second);
  assert.equal(first.overallState, "attention");
  assert.equal(first.attentionCount, 4);
  assert.equal(first.criticalCount, 0);
  assert.equal(first.mappedObjectCount, 5);
  assert.match(first.interpretation, /managerial attention/);
  assert.ok(Object.isFrozen(first.affectedObjects));
  const production = first.affectedObjects.find((entry) => entry.objectKey === "production");
  assert.equal(production?.objectLabel, "Capacity");
  assert.equal(production?.stageObjectId, "obj-capacity");
});

test("workspace authority accepts the live workspace and rejects another workspace", () => {
  activateLiveWorkspace("workspace-a");
  const parsed = parseCsvDeterministically(baselineCsv);
  const prepared = prepareCsvRealDataImport(Object.freeze({
    workspaceId: "workspace-b",
    fileName: "rdi2-baseline.csv",
    fileSize: baselineCsv.length,
    csvText: baselineCsv,
    importId: "RDI-foreign",
    importedAt: "2026-08-16T12:00:00.000Z",
    sourceContextId: "csv:workspace-b:baseline",
  }), suggestCsvColumnMappings(parsed.columns, "RDI-foreign"));
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const refused = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: "workspace-b",
    mode: "new",
    committedAt: "2026-08-16T12:00:00.000Z",
  });
  assert.equal(refused.committed, false);
  assert.equal(refused.reason, "wrong_workspace");
  assert.equal(getCsvRealDataImport("workspace-b", "csv:workspace-b:baseline"), null);
});

test("quantity-only production is labeled Production and keeps the capacity stage object", () => {
  const csv = "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Product_A,10,9\n2026-11-02,Product_A,10,8\n";
  activateLiveWorkspace("workspace-a");
  const input: CsvVerticalSliceInput = Object.freeze({
    workspaceId: "workspace-a",
    fileName: "production.csv",
    fileSize: csv.length,
    csvText: csv,
    importId: "qty",
    importedAt: "2026-11-16T00:00:00.000Z",
    sourceContextId: "csv:workspace-a:production",
  });
  const parsed = parseCsvDeterministically(csv);
  let mapping = suggestCsvColumnMappings(parsed.columns, input.importId);
  const targets = new Map<string, string | null>([
    ["Date", "date"],
    ["Product", null],
    ["Planned_Production", "production.planned"],
    ["Actual_Production", "production.actual"],
  ]);
  for (const entry of mapping.mappings) {
    if (!targets.has(entry.sourceColumn)) continue;
    mapping = updateCsvColumnMapping(mapping, entry.columnIndex, targets.get(entry.sourceColumn) ?? null);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: "workspace-a",
    mode: "new",
    committedAt: input.importedAt,
  });
  assert.equal(result.committed, true, result.reason);
  const intelligence = projectExecutiveSourceIntelligence(result.current!);
  const production = intelligence.affectedObjects.find((entry) => entry.objectKey === "production");
  assert.equal(production?.objectLabel, "Production");
  assert.equal(production?.stageObjectId, "obj-capacity");
  assert.equal(intelligence.affectedObjects.filter((entry) => entry.objectKey === "production").length, 1);
});

test("D — inspection projection never mutates the active Runtime source", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  const before = getCsvRealDataImport("workspace-a", baseline.sourceContextId);
  projectExecutiveSourceIntelligence(baseline);
  assert.equal(getCsvRealDataImport("workspace-a", baseline.sourceContextId), before);
});

test("E/F/G — compatible baseline to pressure comparison uses canonical KPI and state deltas", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  const pressure = committed("rdi2-pressure.csv", pressureCsv, "RDI-p", "csv:workspace-a:pressure");
  const comparison = compareExecutiveSources(baseline, pressure);
  assert.equal(comparison.readiness, "compatible");
  assert.equal(comparison.changedObjects.length, 5);
  assert.deepEqual(comparison.deterioratedObjects, ["Capacity", "Customer", "Delivery", "Inventory", "Revenue"]);
  assert.equal(comparison.improvedObjects.length, 0);
  assert.ok(comparison.stateTransitions.every((entry) => entry.direction === "deteriorated"));
  assert.equal(comparison.metricDeltas.find((entry) => entry.kpiId === "kpi.production.capacity-utilization")?.delta, 9);
  assert.match(comparison.summary, /materially deteriorated/);
});

test("H/N — incompatible family and cross-workspace comparison are rejected", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  resetCsvRealDataImportStoreForTests();
  const otherWorkspace = committed("rdi2-pressure.csv", pressureCsv, "RDI-p", "csv:workspace-b:pressure", "workspace-b");
  assert.equal(classifyExecutiveSourceComparison(baseline, otherWorkspace).readiness, "incompatible");
  assert.equal(compareExecutiveSources(baseline, otherWorkspace).metricDeltas.length, 0);
});

test("I — intelligence and comparison retain source, snapshot, mapping, field, and transformation evidence", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  const pressure = committed("rdi2-pressure.csv", pressureCsv, "RDI-p", "csv:workspace-a:pressure");
  const intelligence = projectExecutiveSourceIntelligence(pressure);
  const comparison = compareExecutiveSources(baseline, pressure);
  assert.match(intelligence.provenance.snapshotId, /rdi2:snapshot/);
  assert.match(intelligence.provenance.mappingId, /rdi2:mapping/);
  assert.ok(intelligence.provenance.transformationRefs.some((entry) => entry.includes("aggregate")));
  assert.equal(comparison.metricDeltas.every((entry) => Boolean(entry.baseSourceField && entry.comparisonSourceField)), true);
});

test("J/K/L — Stage and Advisor contexts carry canonical evidence while current facts override memory", () => {
  const pressure = committed("rdi2-pressure.csv", pressureCsv, "RDI-p", "csv:workspace-a:pressure");
  const context = createExecutiveSourceAdvisorContext(projectExecutiveSourceIntelligence(pressure));
  assert.ok(context.affectedStageObjectIds.includes("obj-capacity"));
  assert.equal(context.sourceIds[0], pressure.sourceContextId);
  assert.equal(context.memoryPolicy, "current-facts-override-history");
  assert.ok(Object.isFrozen(context.provenance));
});

test("C/D/J/K — Executive UI keeps selection separate and routes Stage/Advisor through existing shell authorities", () => {
  const explorer = readFileSync(join(here, "../../executive/nex-mvp/data/NexoraExecutiveDataExplorer.tsx"), "utf8");
  const shell = readFileSync(join(here, "../../executive/nex-mvp/NexoraExecutiveShell.tsx"), "utf8");
  const advisor = readFileSync(join(here, "../../executive/nex-mvp/NexoraAdvisorInsightRegion.tsx"), "utf8");
  for (const evidence of ["Executive State", "Related Objects", "Signals and dates", "View on Stage", "Compare", "Ask Nexora", "Explain Change", "Evidence & provenance"]) {
    assert.match(explorer, new RegExp(evidence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.match(explorer, /onClick=\{\(\) => selectRow\(row\.id\)\}/);
  assert.match(explorer, /Use as Active Source/);
  assert.match(shell, /onViewSourceOnStage/);
  assert.match(shell, /setActiveNav\("Home"\)/);
  assert.match(shell, /sourceIntelligenceContext=\{sourceAdvisorContext\}/);
  assert.match(advisor, /nexora-rdi3-advisor-context/);
});

test("M — inactive removal succeeds and active source removal is refused", () => {
  const baseline = committed("rdi2-baseline.csv", baselineCsv, "RDI-b", "csv:workspace-a:baseline");
  const pressure = committed("rdi2-pressure.csv", pressureCsv, "RDI-p", "csv:workspace-a:pressure");
  assert.equal(removeCsvRealDataImport({ workspaceId: "workspace-a", sourceContextId: pressure.sourceContextId, activeSourceContextId: pressure.sourceContextId }).reason, "active_source");
  assert.ok(getCsvRealDataImport("workspace-a", pressure.sourceContextId));
  assert.equal(removeCsvRealDataImport({ workspaceId: "workspace-a", sourceContextId: baseline.sourceContextId, activeSourceContextId: pressure.sourceContextId }).reason, "removed");
  assert.equal(getCsvRealDataImport("workspace-a", baseline.sourceContextId), null);
});

test("O — certification requires and passes all A–O gates", () => {
  const evidence = Object.freeze(Object.fromEntries("ABCDEFGHIJKLMNO".split("").map((gate) => [gate, true]))) as Readonly<Record<"A"|"B"|"C"|"D"|"E"|"F"|"G"|"H"|"I"|"J"|"K"|"L"|"M"|"N"|"O", boolean>>;
  const result = certifyExecutiveSourceIntelligence(evidence);
  assert.equal(result.certified, true);
  assert.equal(result.passedGateCount, 15);
  assert.ok(Object.isFrozen(result.gates));
});
