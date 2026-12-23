/**
 * NEM-NF-03 — visualization, wording, history methods, and numerical consistency.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import { answerAdvisorDataInquiry, emptyAdvisorDataDialogue } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  assignCanonicalObjectToDeck,
  createCanonicalObject,
  linkCanonicalObjectDataset,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests } from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { executeNexoFamilyAnalyticalPath, selectNexoFamilyAnalyticalMethod } from "./nexoFamilyAnalyticalPath.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";
import { presentNexoFamilyChart } from "./nexoFamilyChartPresentation.ts";
import {
  MANUFACTURING_CSV,
  MANUFACTURING_REPLACEMENT_CSV,
  NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  PRODUCTION_HISTORY_CSV,
} from "./nexoFamilyBusinessFixtures.ts";
import { formatAnalyticalPercent } from "./nexoParetoEngine.ts";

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
  resetCanonicalObjectsForTests(null);
  resetCanonicalObjectKpiSelectionsForTests(null);
  resetCanonicalMutationJournalForTests(null);
});

function isolate(): void {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

const PRODUCTION_CONFIRM = ["Date", "Product", "Planned_Production", "Actual_Production", "Defective_Units", "Operating_Cost", "Overtime_Hours"];

function productionWorkspace(name: string, csvText = MANUFACTURING_CSV) {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  if (!workspace) throw new Error(name);
  const input = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "production.csv",
    fileSize: csvText.length,
    csvText,
    importId: "production.csv",
    importedAt: NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  });
  const parse = parseCsvDeterministically(csvText);
  let mapping = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  });
  for (const columnName of PRODUCTION_CONFIRM) {
    const column = mapping.mappings.find((entry) => entry.sourceColumn === columnName);
    if (!column?.targetId) throw new Error(columnName);
    mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  });
  assert.equal(committed.committed, true, committed.reason);
  const imported = committed.current!;
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) throw new Error("deck");
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const object = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Pilot Production Line",
    responsibility: "Produce planned output",
  });
  assert.equal(object.ok, true);
  if (!object.ok) throw new Error("object");
  assert.equal(linkCanonicalObjectDataset({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const assigned = assignCanonicalObjectToDeck({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    deckId: deck.value.deckId,
  });
  assert.equal(assigned.ok, true);
  return { workspace, imported, deck: deck.value, object: assigned.ok ? assigned.value : object.value };
}

function ask(workspaceId: string, utterance: string, objectId?: string) {
  return answerAdvisorDataInquiry({
    workspaceId,
    utterance,
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId,
      focusedSubject: objectId ? { id: objectId, kind: "object", label: "Pilot Production Line" } : null,
    }),
  });
}

test("NF03 method selection covers remaining manager questions", () => {
  assert.equal(selectNexoFamilyAnalyticalMethod("Which products contribute most to defective units?"), "defect-pareto");
  assert.equal(selectNexoFamilyAnalyticalMethod("Show the variance between planned and actual production."), "production-variance");
  assert.equal(selectNexoFamilyAnalyticalMethod("Show the production trend."), "production-trend");
  assert.equal(selectNexoFamilyAnalyticalMethod("Summarize the production data."), "descriptive");
  assert.equal(selectNexoFamilyAnalyticalMethod("Is the production process stable?"), "control-chart");
  assert.equal(selectNexoFamilyAnalyticalMethod("Forecast production using the available history."), "forecast");
  assert.equal(selectNexoFamilyAnalyticalMethod("Run a scenario analysis for adding a shift."), "scenario");
  assert.equal(selectNexoFamilyAnalyticalMethod("What if we add a shift?"), null);
});

test("NF03 replacement fixture keeps 8/4/1 and 90 percent attainment", () => {
  const setup = productionWorkspace("NF03 replacement", MANUFACTURING_REPLACEMENT_CSV);
  const pareto = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Which products are responsible for most defective units?",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(pareto?.paretoResult?.total, 13);
  assert.deepEqual(pareto?.paretoResult?.groups.map((group) => group.contribution), [8, 4, 1]);
  assert.deepEqual(pareto?.paretoResult?.groups.map((group) => formatAnalyticalPercent(group.contributionPercent ?? 0)), ["61.54%", "30.77%", "7.69%"]);
  assert.deepEqual(pareto?.paretoResult?.groups.map((group) => formatAnalyticalPercent(group.cumulativePercent ?? 0)), ["61.54%", "92.31%", "100.00%"]);
  const attainment = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(attainment?.result?.status, "known");
  if (attainment?.result?.status === "known") assert.equal(attainment.result.value, 90);
  assert.deepEqual(attainment?.chart?.points.map((point) => [point.label, point.value]), [["Planned", 1000], ["Actual", 900]]);
  const chart = presentNexoFamilyChart(attainment!);
  assert.equal(chart?.recalculates, false);
  assert.deepEqual(chart?.points.map((point) => point.value), [1000, 900]);
});

test("NF03 explicit and natural-language defect requests stay numerically aligned", () => {
  const setup = productionWorkspace("NF03 wording");
  const explicit = ask(setup.workspace.workspaceId, "Run a Pareto analysis for defective units.", setup.object.canonicalObjectId);
  const natural = ask(setup.workspace.workspaceId, "Which products contribute most to defective units?", setup.object.canonicalObjectId);
  assert.equal(explicit?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.equal(natural?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.match(explicit?.text ?? "", /Finding:/);
  assert.match(natural?.text ?? "", /Finding:|61\.90%/);
  assert.doesNotMatch(explicit?.text ?? "", /NexoPareto|admission|did not invent findings/);
  assert.doesNotMatch(natural?.text ?? "", /NexoPareto|admission|did not invent findings/);
});

test("NF03 history methods calculate from ordered observations and stay labeled", () => {
  const setup = productionWorkspace("NF03 history", PRODUCTION_HISTORY_CSV);
  const trend = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Show the production trend.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(trend?.status, "SUCCESS");
  assert.equal(trend?.chart?.kind, "line");
  assert.equal(trend?.chart?.points[0]?.value, 110);
  assert.equal(trend?.chart?.points.at(-1)?.value, 119);
  const stable = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Is the production process stable?",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(stable?.status, "SUCCESS");
  assert.equal(stable?.observationCount, 10);
  assert.ok(stable?.chart?.limits);
  assert.match(stable?.interpretation ?? "", /preliminary review aid/);
  const forecast = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Forecast production using the available history.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(forecast?.status, "SUCCESS");
  assert.match(forecast?.interpretation ?? "", /labeled forecast/);
  assert.match(forecast?.interpretation ?? "", /No confidence interval is claimed/);
  assert.equal(forecast?.chart?.points.at(-1)?.series, "forecast");
});

test("NF03 short history refuses control chart and scenario stays deferred", () => {
  const setup = productionWorkspace("NF03 short");
  const stable = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Is the production process stable?",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(stable?.status, "INSUFFICIENT_DATA");
  assert.match(stable?.interpretation ?? "", /at least eight/);
  const scenario = ask(setup.workspace.workspaceId, "Run a scenario analysis for adding a shift.", setup.object.canonicalObjectId);
  assert.match(scenario?.text ?? "", /deferred/);
  assert.doesNotMatch(scenario?.text ?? "", /\d+%/);
  assert.doesNotMatch(scenario?.text ?? "", /can be answered from confirmed measures/);
});

test("NF03 same-date product rows are not treated as a historical trend or forecast", () => {
  const setup = productionWorkspace("NF03 same-date", MANUFACTURING_REPLACEMENT_CSV);
  const trend = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Show the production trend.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(trend?.status, "INSUFFICIENT_DATA");
  assert.match(trend?.interpretation ?? "", /not enough historical evidence/);
  assert.doesNotMatch(trend?.interpretation ?? "", /moved from/);
  const forecast = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Forecast actual production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(forecast?.status, "INSUFFICIENT_DATA");
  assert.match(forecast?.interpretation ?? "", /not enough historical evidence/);
  assert.doesNotMatch(forecast?.interpretation ?? "", /labeled forecast/);
});

test("NF03 planned versus actual chart uses the same calculated totals", () => {
  const setup = productionWorkspace("NF03 chart");
  const spoken = ask(setup.workspace.workspaceId, "Compare actual production with planned production.", setup.object.canonicalObjectId);
  assert.equal(spoken?.nexoFamilyRoute?.analyticalChartPresentation?.recalculates, false);
  assert.deepEqual(spoken?.nexoFamilyRoute?.analyticalChartPresentation?.points.map((point) => point.value), [1000, 820]);
  assert.match(spoken?.text ?? "", /82%/);
});

test("NF03 product shortfall uses a ranked bar chart from the same calculated groups", () => {
  const setup = productionWorkspace("NF03 shortfall");
  const spoken = ask(setup.workspace.workspaceId, "Which products have the largest production shortfall?", setup.object.canonicalObjectId);
  assert.equal(spoken?.nexoFamilyRoute?.paretoPresentation, null);
  assert.equal(spoken?.nexoFamilyRoute?.analyticalChartPresentation?.kind, "bar");
  assert.equal(spoken?.nexoFamilyRoute?.analyticalChartPresentation?.recalculates, false);
  assert.deepEqual(
    spoken?.nexoFamilyRoute?.analyticalChartPresentation?.points.map((point) => point.value),
    spoken?.nexoFamilyRoute?.paretoResult?.groups.map((group) => group.contribution),
  );
});
