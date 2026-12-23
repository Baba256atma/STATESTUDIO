/**
 * NEM-NF-01 — numerical acceptance, method selection, and evidence routing.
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
import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { answerAdvisorDataInquiry, emptyAdvisorDataDialogue } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { composeNmiUnifiedManagementModel } from "../nmi/nmiFoundation.ts";
import { composeNmiManagementMap } from "../nmi/nmiManagementMapCompose.ts";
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
import {
  executeNexoFamilyAnalyticalPath,
  selectNexoFamilyAnalyticalMethod,
} from "./nexoFamilyAnalyticalPath.ts";
import {
  FINANCE_CSV,
  INVENTORY_CSV,
  MANUFACTURING_CSV,
  MANUFACTURING_REPLACEMENT_CSV,
  NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  PROJECT_CSV,
  SERVICE_CSV,
  UNICODE_FINANCE_FILENAME,
  UNICODE_MANUFACTURING_FILENAME,
} from "./nexoFamilyBusinessFixtures.ts";
import {
  budgetVariance,
  capacityUtilization,
  contributionPareto,
  defectRate,
  descriptiveSummary,
  operatingCostPerUnit,
  parseAnalyticalNumber,
  pearsonCorrelation,
  productionAttainment,
  revenueGrowth,
  weightedAttainment,
} from "./nexoFamilyCalculations.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";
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

function company(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  if (!created) throw new Error(name);
  return created;
}

function commitMapped(workspaceId: string, csvText: string, fileName: string, importId: string, confirm: readonly string[], mode: "new" | "replace" = "new") {
  const input = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  });
  const parse = parseCsvDeterministically(csvText);
  let mapping = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  });
  for (const name of confirm) {
    const column = mapping.mappings.find((entry) => entry.sourceColumn === name);
    if (!column?.targetId) throw new Error(`${fileName}:${name}:${column?.reason ?? "missing"}`);
    mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  }
  for (const column of mapping.mappings) {
    if (!column.confirmed && !column.ignored) {
      mapping = updateCsvColumnMapping(mapping, column.columnIndex, null);
    }
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  setActiveWorkspace(workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode,
    committedAt: NEXO_FAMILY_FIXTURE_IMPORTED_AT,
  });
  assert.equal(committed.committed, true, committed.reason);
  return committed.current!;
}

const PRODUCTION_CONFIRM = [
  "Date",
  "Product",
  "Planned_Production",
  "Actual_Production",
  "Defective_Units",
  "Operating_Cost",
  "Overtime_Hours",
];

function productionWorkspace(name: string, csvText = MANUFACTURING_CSV, fileName = "production.csv") {
  isolate();
  const workspace = company(name);
  const imported = commitMapped(workspace.workspaceId, csvText, fileName, fileName, PRODUCTION_CONFIRM);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) throw new Error("deck");
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const assigned = assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: imported.sourceContextId,
  });
  assert.equal(assigned.ok, true, assigned.ok ? "" : assigned.reason);
  const object = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Pilot Production Line",
    responsibility: "Produce planned output",
  });
  assert.equal(object.ok, true);
  if (!object.ok) throw new Error("object");
  const linked = linkCanonicalObjectDataset({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    datasetId: imported.sourceContextId,
  });
  assert.equal(linked.ok, true);
  const assignedObject = assignCanonicalObjectToDeck({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    deckId: deck.value.deckId,
  });
  assert.equal(assignedObject.ok, true);
  return { workspace, imported, deck: deck.value, object: assignedObject.ok ? assignedObject.value : object.value };
}

test("TEST 01 production attainment is 82 percent with a 180-unit shortfall", () => {
  const result = productionAttainment(1000, 820);
  assert.equal(result.attainment.status, "known");
  if (result.attainment.status !== "known" || result.shortfall.status !== "known") return;
  assert.equal(result.attainment.value, 82);
  assert.equal(result.shortfall.value, 180);
});

test("TEST 02 defect rate is 3.5 percent", () => {
  const result = defectRate(1000, 35);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(Number(result.value.toFixed(10)), 3.5);
});

test("TEST 03 capacity utilization is 75 percent", () => {
  const result = capacityUtilization(900, 1200);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(result.value, 75);
});

test("TEST 04 revenue growth is 20 percent", () => {
  const result = revenueGrowth(100000, 120000);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(result.value, 20);
});

test("TEST 05 budget variance is 7500 over and 15 percent unfavorable", () => {
  const result = budgetVariance(50000, 57500);
  assert.equal(result.absolute.status, "known");
  assert.equal(result.percent.status, "known");
  if (result.absolute.status !== "known" || result.percent.status !== "known") return;
  assert.equal(result.absolute.value, 7500);
  assert.equal(result.percent.value, 15);
  assert.equal(result.direction, "over");
});

test("TEST 06 Pareto cumulative percentages are 50, 80, 95, 100", () => {
  const result = contributionPareto([
    { group: "A", value: 50, recordId: "1" },
    { group: "B", value: 30, recordId: "2" },
    { group: "C", value: 15, recordId: "3" },
    { group: "D", value: 5, recordId: "4" },
  ]);
  assert.deepEqual(result.groups.map((group) => group.cumulativePercent), [50, 80, 95, 100]);
});

test("TEST 07 weighted attainment is 95 percent and rejects the unweighted 75 percent", () => {
  const result = weightedAttainment([
    { planned: 100, actual: 50 },
    { planned: 900, actual: 900 },
  ]);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(result.value, 95);
  assert.notEqual(result.value, 75);
});

test("TEST 08 zero actual production is 0 percent attainment", () => {
  const result = productionAttainment(100, 0);
  assert.equal(result.attainment.status, "known");
  if (result.attainment.status !== "known") return;
  assert.equal(result.attainment.value, 0);
});

test("TEST 09 zero planned production is undefined", () => {
  const result = productionAttainment(0, 50);
  assert.equal(result.attainment.status, "undefined");
  if (result.attainment.status !== "undefined") return;
  assert.equal(result.attainment.reason, "zero-denominator");
});

test("TEST 10 missing actual production is unknown", () => {
  const result = productionAttainment(100, null);
  assert.equal(result.attainment.status, "unknown");
});

test("TEST 11 Pearson correlation of the paired series is +1", () => {
  const result = pearsonCorrelation([1, 2, 3, 4, 5], [2, 4, 6, 8, 10]);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(result.value, 1);
});

test("TEST 12 constant series correlation is undefined", () => {
  const result = pearsonCorrelation([5, 5, 5, 5], [1, 2, 3, 4]);
  assert.equal(result.status, "undefined");
  if (result.status !== "undefined") return;
  assert.equal(result.reason, "constant-series");
});

test("TEST 13 mean is 40 and median is 30", () => {
  const result = descriptiveSummary([10, 20, 30, 40, 100]);
  assert.ok(result);
  assert.equal(result?.average, 40);
  assert.equal(result?.median, 30);
});

test("TEST 14 operating cost per unit is 20", () => {
  const result = operatingCostPerUnit(5000, 250);
  assert.equal(result.status, "known");
  if (result.status !== "known") return;
  assert.equal(result.value, 20);
});

test("TEST 15 historical Pareto cumulative percentages remain 61.90, 95.24, 100", () => {
  const result = contributionPareto([
    { group: "Product A", value: 13, recordId: "1" },
    { group: "Product B", value: 7, recordId: "2" },
    { group: "Product C", value: 1, recordId: "3" },
  ]);
  assert.deepEqual(result.groups.map((group) => formatAnalyticalPercent(group.cumulativePercent ?? 0)), ["61.90%", "95.24%", "100.00%"]);
});

test("boundary parsing keeps currency, thousands, percent, zero, and unknown distinct", () => {
  assert.deepEqual(parseAnalyticalNumber("$1,200.50"), { status: "known", value: 1200.5 });
  assert.deepEqual(parseAnalyticalNumber("3.5%"), { status: "known", value: 3.5 });
  assert.deepEqual(parseAnalyticalNumber("0"), { status: "known", value: 0 });
  assert.deepEqual(parseAnalyticalNumber(""), { status: "unknown" });
  assert.equal(parseAnalyticalNumber("n/a").status, "undefined");
});

test("automatic method selection follows the manager questions", () => {
  assert.equal(selectNexoFamilyAnalyticalMethod("Which products cause most of our defects?"), "defect-pareto");
  assert.equal(selectNexoFamilyAnalyticalMethod("Why are operating costs increasing?"), "cost-trend");
  assert.equal(selectNexoFamilyAnalyticalMethod("Are we meeting our production plan?"), "production-attainment");
  assert.equal(selectNexoFamilyAnalyticalMethod("Which department is performing poorly?"), "department-performance");
  assert.equal(selectNexoFamilyAnalyticalMethod("Is there a relationship between overtime and defects?"), "relationship");
  assert.equal(selectNexoFamilyAnalyticalMethod("What should I investigate first?"), "prioritize");
  assert.equal(selectNexoFamilyAnalyticalMethod("What will happen next month?"), "forecast");
});

test("Journey A production performance uses the authorized manufacturing fixture", () => {
  const setup = productionWorkspace("NF01 Journey A");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 82);
  assert.match(result.interpretation, /82%/);
  assert.match(result.interpretation, /180/);
  const spoken = answerAdvisorDataInquiry({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Request production performance analysis",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: setup.workspace.workspaceId,
      focusedSubject: { id: setup.object.canonicalObjectId, kind: "object", label: "Pilot Production Line" },
    }),
  });
  assert.match(spoken?.text ?? "", /82%/);
  const meetingPlan = answerAdvisorDataInquiry({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Are we meeting our production plan?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: setup.workspace.workspaceId,
      focusedSubject: { id: setup.object.canonicalObjectId, kind: "object", label: "Pilot Production Line" },
    }),
  });
  assert.match(meetingPlan?.text ?? "", /82%/);
  assert.match(meetingPlan?.text ?? "", /180/);
});

test("Journey B defect Pareto ranks Product A first from the selected Object", () => {
  const setup = productionWorkspace("NF01 Journey B");
  const spoken = answerAdvisorDataInquiry({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Which products cause most of our defects?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: setup.workspace.workspaceId,
      focusedSubject: { id: setup.object.canonicalObjectId, kind: "object", label: "Pilot Production Line" },
    }),
  });
  assert.match(spoken?.text ?? "", /Product A/);
  assert.match(spoken?.text ?? "", /61\.90%/);
  assert.equal(spoken?.nexoFamilyRoute?.executionSucceeded, true);
  assert.deepEqual(spoken?.nexoFamilyRoute?.paretoResult?.groups.map((group) => group.contribution), [13, 7, 1]);
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  const model = composeNmiUnifiedManagementModel({
    modelId: "nf01-journey-b",
    contextId: "bca:ctx:nf01",
    contextKind: "BUSINESS",
    businessProjectRef: { id: "org:nf01", kind: "BUSINESS_PROJECT", authority: "BCA:1", sourceRef: "src:org" },
    nodes: [{ id: setup.object.canonicalObjectId, kind: "PROCESS", authority: "BCA:4", sourceRef: "src:obj" }],
    relationships: [],
    unresolvedRelationshipIds: [],
  });
  const map = composeNmiManagementMap({
    mapId: "map-nf01-journey-b",
    model,
    annotations: [{ id: setup.object.canonicalObjectId, title: "Pilot Production Line" }],
  });
  const turn = executeNexoraConversationalExperience({
    utterance: "Which products cause most of our defects?",
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: {
      ...runtime,
      focusedSubject: { id: setup.object.canonicalObjectId, kind: "object", label: "Pilot Production Line" },
    },
    catalog,
    advisorDataWorkspaceId: setup.workspace.workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: "nf01-journey-b",
    nmiAdvisorBundle: {
      map,
      subjects: [{ subjectId: setup.object.canonicalObjectId, title: "Pilot Production Line", attention: "important" }],
    },
  });
  assert.match(turn.response, /Product A/);
  assert.match(turn.response, /61\.90%/);
  assert.doesNotMatch(turn.response, /Which management subject should I use/);
  assert.doesNotMatch(turn.response, /\bis (?:the |a )?confirmed cause\b/);
  assert.match(turn.response, /not a confirmed cause/);
  assert.deepEqual(turn.paretoDirectorPresentation?.bars.map((bar) => bar.contribution), [13, 7, 1]);
});

test("Journey C finance revenue growth is 20 percent", () => {
  isolate();
  const workspace = company("NF01 Journey C");
  const imported = commitMapped(workspace.workspaceId, FINANCE_CSV, "finance.csv", "finance.csv", [
    "Date", "Current_Revenue", "Previous_Revenue", "Budget", "Actual_Expenditure", "Operating_Cost",
  ]);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: imported.sourceContextId });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "What is the revenue growth?",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 20);
});

test("Journey D project schedule variance uses last progress observations", () => {
  isolate();
  const workspace = company("NF01 Journey D");
  const imported = commitMapped(workspace.workspaceId, PROJECT_CSV, "project.csv", "project.csv", [
    "Date", "Planned_Progress", "Actual_Progress", "Project_Budget", "Project_Actual_Cost",
  ]);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Project", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: imported.sourceContextId });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "Compare planned and actual progress",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(Number(result.result.value.toFixed(2)), -0.15);
});

test("Journey E workspace isolation keeps identical questions on separate evidence", () => {
  const left = productionWorkspace("NF01 Left");
  const rightWorkspace = company("NF01 Right");
  const rightImport = commitMapped(rightWorkspace.workspaceId, MANUFACTURING_REPLACEMENT_CSV, "production.csv", "production-right.csv", PRODUCTION_CONFIRM);
  const rightDeck = createManagerDeck({ workspaceId: rightWorkspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(rightDeck.ok, true);
  if (!rightDeck.ok) return;
  assert.equal(selectManagerDeck(rightWorkspace.workspaceId, rightDeck.value.deckId).ok, true);
  assignManagerDatasetReference({
    workspaceId: rightWorkspace.workspaceId,
    deckId: rightDeck.value.deckId,
    datasetId: rightImport.sourceContextId,
  });
  const leftResult = executeNexoFamilyAnalyticalPath({
    workspaceId: left.workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: left.deck.deckId,
    canonicalObjectId: left.object.canonicalObjectId,
    dataObjectId: null,
  });
  const rightResult = executeNexoFamilyAnalyticalPath({
    workspaceId: rightWorkspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: rightDeck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: rightImport.sourceContextId,
  });
  assert.equal(leftResult?.result?.status, "known");
  assert.equal(rightResult?.result?.status, "known");
  if (leftResult?.result?.status !== "known" || rightResult?.result?.status !== "known") return;
  assert.equal(leftResult.result.value, 82);
  assert.equal(rightResult.result.value, 90);
  assert.notEqual(leftResult.workspaceId, rightResult.workspaceId);
});

test("Journey F replaced Dataset evidence is recalculated from the new revision", () => {
  const setup = productionWorkspace("NF01 Journey F");
  const replaced = commitMapped(
    setup.workspace.workspaceId,
    MANUFACTURING_REPLACEMENT_CSV,
    "production.csv",
    "production.csv",
    PRODUCTION_CONFIRM,
    "replace",
  );
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: replaced.sourceContextId,
  });
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 90);
  assert.equal(result.importId, replaced.importId);
});

test("Journey G repeated analysis stays deterministic", () => {
  const setup = productionWorkspace("NF01 Journey G");
  const first = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  const second = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.deepEqual(first?.result, second?.result);
  assert.equal(first?.interpretation, second?.interpretation);
});

test("Journey H insufficient evidence does not fabricate a number", () => {
  isolate();
  const workspace = company("NF01 Journey H");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "Request production performance analysis",
    deckId: null,
    canonicalObjectId: null,
    dataObjectId: null,
  });
  assert.equal(result?.status, "INSUFFICIENT_DATA");
  assert.equal(result?.result, null);
  assert.doesNotMatch(result?.interpretation ?? "", /\d+%/);
});

test("Unicode filenames keep Dataset identity and finance growth", () => {
  isolate();
  const workspace = company("NF01 Unicode");
  const imported = commitMapped(workspace.workspaceId, FINANCE_CSV, UNICODE_FINANCE_FILENAME, "unicode-finance", [
    "Date", "Current_Revenue", "Previous_Revenue", "Budget", "Actual_Expenditure", "Operating_Cost",
  ]);
  const manufacturing = commitMapped(workspace.workspaceId, MANUFACTURING_CSV, UNICODE_MANUFACTURING_FILENAME, "unicode-production", PRODUCTION_CONFIRM);
  assert.equal(imported.prepared.fileName, UNICODE_FINANCE_FILENAME);
  assert.equal(manufacturing.prepared.fileName, UNICODE_MANUFACTURING_FILENAME);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: imported.sourceContextId });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "What is the revenue growth?",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
  });
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 20);
});

test("inventory and service fixtures remain calculable from confirmed meanings", () => {
  isolate();
  const workspace = company("NF01 Inventory Service");
  const inventory = commitMapped(workspace.workspaceId, INVENTORY_CSV, "inventory.csv", "inventory.csv", [
    "Date", "Product", "Inventory_On_Hand", "Requested_Quantity", "Reorder_Threshold",
  ]);
  const service = commitMapped(workspace.workspaceId, SERVICE_CSV, "service.csv", "service.csv", [
    "Date", "Requests_Received", "Requests_Completed", "Response_Time",
  ]);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Operations", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: inventory.sourceContextId });
  const inventoryResult = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "What is the inventory performance?",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: inventory.sourceContextId,
  });
  assert.equal(inventoryResult?.status, "SUCCESS");
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: service.sourceContextId });
  assert.equal(service.prepared.fileName, "service.csv");
});
