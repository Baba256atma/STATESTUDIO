/**
 * Isolated fixture for PRODUCTION-SEMANTIC-INTEGRATION:2.
 * These rows are not the manager's imported production.csv.
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { answerAdvisorDataInquiry } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { assignManagerDatasetReference, listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import {
  commitPreparedCsvRealDataImport,
  listCsvRealDataImports,
  removeCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "./csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  type CsvVerticalSliceInput,
} from "./csvRealDataVerticalSlice.ts";
import { getExecutiveOperationsKpiDefinitions } from "./demo/executiveOperationsKPIDefinitions.ts";
import type { NexoraBoundBusinessFact } from "./dataRealityContracts.ts";
import { computeNexoraKPIs } from "./kpiComputation.ts";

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

function company(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  return created;
}

function reviewInput(workspaceId: string, csvText: string, fileName: string, importId: string): CsvVerticalSliceInput {
  return Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-11-16T00:00:00.000Z",
  });
}

function prepareFixture(workspaceId: string, csvText = FIXTURE, fileName = "production-fixture.csv", importId = "production-fixture") {
  const input = reviewInput(workspaceId, csvText, fileName, importId);
  const parse = parseCsvDeterministically(csvText);
  const review = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  });
  return prepareCsvRealDataImport(input, review);
}

function fact(metricKey: string, value: number, unit?: string): NexoraBoundBusinessFact {
  return Object.freeze({
    objectKey: "production",
    metricKey,
    value,
    ...(unit ? { unit } : {}),
    sourceDatasetId: "isolated-fixture",
    nexoraObjectId: "nexora.executive-operations.object.production",
  });
}

function productionDefinitions() {
  return getExecutiveOperationsKpiDefinitions().filter((definition) =>
    definition.id === "kpi.production.variance" ||
    definition.id === "kpi.production.plan-attainment" ||
    definition.id === "kpi.production.capacity-utilization",
  );
}

test("production headers map to quantity targets and stay distinct from capacity", () => {
  isolate();
  const workspace = company("Fixture Company");
  const prepared = prepareFixture(workspace.workspaceId);
  const mapped = (name: string) => prepared.mapping.mappings.find((entry) => entry.sourceColumn === name);
  assert.equal(mapped("Date")?.targetId, "date");
  assert.equal(mapped("Planned_Production")?.targetId, "production.planned");
  assert.equal(mapped("Actual_Production")?.targetId, "production.actual");
  assert.equal(mapped("Defective_Units")?.targetId, "production.defective");
  assert.equal(mapped("Operating_Cost")?.targetId, "cost.operating");
  assert.equal(mapped("Product")?.targetId, "production.product");
  assert.equal(mapped("Product")?.confirmed, false);
  assert.equal(mapped("Defective_Units")?.targetId === "production.product", false);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const records = prepared.handoff?.dataset.records ?? [];
  assert.equal(records.find((record) => record.metricKey === "plannedProduction")?.value, 840);
  assert.equal(records.find((record) => record.metricKey === "actualProduction")?.value, 708);
  assert.equal(records.find((record) => record.metricKey === "defectiveUnits")?.value, 48);
  assert.equal(records.find((record) => record.metricKey === "operatingCost")?.value, 17600);
  assert.equal(records.find((record) => record.metricKey === "operatingCost")?.unit, "USD");
  assert.equal(records.find((record) => record.metricKey === "plannedProduction")?.unit, undefined);
  const provenance = prepared.handoff?.factProvenance.find((entry) => entry.metricKey === "plannedProduction")?.provenance;
  assert.equal(provenance?.sourceRecordId, null);
  assert.deepEqual(provenance?.contributingSourceRecordIds, ["row-2", "row-3", "row-4", "row-5", "row-6", "row-7", "row-8"]);
  assert.equal(provenance?.productScope, "Product_A");
  assert.equal(provenance?.reportingPeriod, "2026-11-01 through 2026-11-07");
  assert.equal(provenance?.unitStatus, "unknown");
  assert.equal(prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.variance")?.value, -132);
  assert.equal(prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment")?.value, (708 / 840) * 100);
  assert.equal(prepared.dataReality?.kpis.some((entry) => entry.kpiId === "kpi.production.capacity-utilization"), false);
});

test("ambiguous, cumulative, multi-product, and missing values do not publish a total", () => {
  isolate();
  const workspace = company("Fixture Company");
  const ambiguous = prepareFixture(workspace.workspaceId, "Date,Production\n2026-11-01,10\n", "notes.csv", "ambiguous");
  assert.equal(ambiguous.mapping.mappings.find((entry) => entry.sourceColumn === "Production")?.targetId ?? null, null);

  const increasing = prepareFixture(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Product_A,10,9\n2026-11-02,Product_A,20,8\n2026-11-03,Product_A,30,11\n",
    "increasing.csv",
    "increasing",
  );
  assert.equal(increasing.ready, true, increasing.errors.join("; "));
  assert.equal(increasing.handoff?.dataset.records.find((record) => record.metricKey === "plannedProduction")?.value, 60);

  const labeled = prepareFixture(
    workspace.workspaceId,
    "Date,Product,Cumulative_Planned_Production,Actual_Production\n2026-11-01,Product_A,10,9\n2026-11-02,Product_A,20,8\n",
    "labeled.csv",
    "labeled",
  );
  assert.equal(labeled.ready, true, labeled.errors.join("; "));
  assert.equal(labeled.handoff?.dataset.records.find((record) => record.metricKey === "plannedProduction")?.value, 20);

  const mixed = prepareFixture(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Product_A,10,9\n2026-11-02,Product_B,10,8\n",
    "mixed.csv",
    "mixed",
  );
  assert.equal(mixed.ready, true, mixed.errors.join("; "));
  assert.equal(mixed.handoff?.dataset.records.find((record) => record.metricKey === "plannedProduction"), undefined);
  assert.equal(mixed.parse.records.map((record) => record.values[1]).join(","), "Product_A,Product_B");

  const missing = prepareFixture(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Product_A,10,9\n2026-11-02,Product_A,10,\n",
    "missing.csv",
    "missing",
  );
  assert.equal(missing.ready, false);
  assert.match(missing.errors.join("\n"), /not treated as zero/);
  assert.equal(listCsvRealDataImports(workspace.workspaceId).length, 0);
});

test("dataset replacement and removal change the current production answer", () => {
  isolate();
  const workspace = company("Fixture Company");
  const first = prepareFixture(workspace.workspaceId);
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared: first,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  ensureManagerExecutiveDeck(workspace.workspaceId);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  }).ok, true);
  const before = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "How much did we plan to produce?",
  });
  assert.match(before?.text ?? "", /840/);

  const replacement = prepareFixture(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-12-01,Product_A,10,10,1\n",
    "production-fixture.csv",
    "production-fixture-replaced",
  );
  const replaced = commitPreparedCsvRealDataImport({
    prepared: replacement,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "replace",
    committedAt: "2026-12-02T00:00:00.000Z",
  });
  assert.equal(replaced.committed, true, replaced.reason);
  assert.equal(replaced.current?.sourceContextId, committed.current?.sourceContextId);
  const after = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "How much did we plan to produce?",
  });
  assert.match(after?.text ?? "", /10/);
  assert.doesNotMatch(after?.text ?? "", /840/);
  assert.match(after?.text ?? "", /2026-12-01/);

  const removed = removeCsvRealDataImport({
    workspaceId: workspace.workspaceId,
    sourceContextId: replaced.current!.sourceContextId,
    activeSourceContextId: null,
  });
  assert.equal(removed.removed, true, removed.reason);
  const gone = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "How much did we actually produce?",
  });
  assert.match(gone?.text ?? "", /no confirmed production dataset/);
});

test("advisor answers the five production questions from the isolated fixture and refuses unsupported questions", () => {
  isolate();
  const workspace = company("Fixture Company");
  const other = company("Other Company");
  const prepared = prepareFixture(workspace.workspaceId);
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  ensureManagerExecutiveDeck(workspace.workspaceId);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  }).ok, true);
  const department = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Shipping", kind: "DEPARTMENT" });
  assert.equal(department.ok, true);
  if (!department.ok) return;

  const planned = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "How much did we plan to produce?" });
  const actual = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "How much did we actually produce?" });
  const met = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "Did production meet its target?" });
  const variance = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "What was the production variance?" });
  const attainment = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "What percentage of the production plan was achieved?" });
  assert.match(planned?.text ?? "", /840/);
  assert.match(actual?.text ?? "", /708/);
  assert.match(met?.text ?? "", /below the plan by 132/);
  assert.match(variance?.text ?? "", /-132/);
  assert.match(variance?.text ?? "", /Actual Production − Planned Production/);
  assert.match(attainment?.text ?? "", /84\.29%/);
  assert.match(attainment?.text ?? "", /Capacity utilization stays a separate metric/);
  for (const reply of [planned, actual, met, variance, attainment]) {
    assert.match(reply?.text ?? "", /Product_A/);
    assert.match(reply?.text ?? "", /2026-11-01 through 2026-11-07/);
    assert.match(reply?.text ?? "", /row-2, row-3, row-4, row-5, row-6, row-7, row-8/);
    assert.match(reply?.text ?? "", /unknown until a manager confirms it/);
    assert.match(reply?.text ?? "", /production-fixture/);
  }

  const line = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "Which production line performed best?" });
  const cause = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "What caused the production decline?" });
  const action = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "What should management do?" });
  assert.match(line?.text ?? "", /no production-line field/);
  assert.match(cause?.text ?? "", /does not establish a cause/);
  assert.match(action?.text ?? "", /separate manager action/);
  assert.doesNotMatch(action?.text ?? "", /I created/);

  const leaked = answerAdvisorDataInquiry({ workspaceId: other.workspaceId, utterance: "How much did we plan to produce?" });
  assert.doesNotMatch(leaked?.text ?? "", /840/);

  assert.equal(selectManagerDeck(workspace.workspaceId, department.value.deckId).ok, true);
  assert.equal(listManagerDeckDatasetIds(workspace.workspaceId, department.value.deckId).length, 0);
  const otherDeck = answerAdvisorDataInquiry({ workspaceId: workspace.workspaceId, utterance: "What was the production variance?" });
  assert.match(otherDeck?.text ?? "", /another deck/);
  assert.doesNotMatch(otherDeck?.text ?? "", /-132/);
});

test("production variance and plan attainment follow the verified formulas", () => {
  const context = Object.freeze({ calculatedAt: "2026-11-16T00:00:00.000Z" });
  const definitions = productionDefinitions();
  const below = computeNexoraKPIs(definitions, [fact("plannedProduction", 370), fact("actualProduction", 330)], context);
  assert.equal(below.kpis.find((entry) => entry.kpiId === "kpi.production.variance")?.value, -40);
  assert.ok(Math.abs((below.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment")?.value ?? 0) - 89.1891891891892) < 1e-9);

  const above = computeNexoraKPIs(definitions, [fact("plannedProduction", 370), fact("actualProduction", 400)], context);
  assert.equal(above.kpis.find((entry) => entry.kpiId === "kpi.production.variance")?.value, 30);

  const matched = computeNexoraKPIs(definitions, [fact("plannedProduction", 370), fact("actualProduction", 370)], context);
  assert.equal(matched.kpis.find((entry) => entry.kpiId === "kpi.production.variance")?.value, 0);
  assert.equal(matched.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment")?.value, 100);

  const zeroPlan = computeNexoraKPIs(definitions, [fact("plannedProduction", 0), fact("actualProduction", 10)], context);
  assert.equal(zeroPlan.kpis.find((entry) => entry.kpiId === "kpi.production.variance")?.value, 10);
  assert.equal(zeroPlan.kpis.some((entry) => entry.kpiId === "kpi.production.plan-attainment"), false);
  assert.equal(zeroPlan.issues.some((entry) => entry.code === "ZERO_DENOMINATOR"), true);

  const missing = computeNexoraKPIs(definitions, [fact("plannedProduction", 370)], context);
  assert.equal(missing.kpis.some((entry) => entry.kpiId === "kpi.production.variance"), false);
  assert.equal(missing.issues.some((entry) => entry.code === "MISSING_REQUIRED_METRIC"), true);

  const units = computeNexoraKPIs(
    definitions,
    [fact("plannedProduction", 370, "kg"), fact("actualProduction", 330, "m")],
    context,
  );
  assert.equal(units.kpis.length, 0);
  assert.equal(units.issues.some((entry) => entry.code === "INCOMPATIBLE_UNITS"), true);

  const capacity = computeNexoraKPIs(definitions, [fact("usedCapacity", 87, "units"), fact("totalCapacity", 100, "units")], context);
  assert.equal(capacity.kpis.find((entry) => entry.kpiId === "kpi.production.capacity-utilization")?.value, 87);
  assert.equal(capacity.kpis.some((entry) => entry.kpiId === "kpi.production.variance"), false);
});
