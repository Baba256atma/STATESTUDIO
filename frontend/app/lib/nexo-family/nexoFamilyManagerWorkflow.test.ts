/**
 * NEM-NF-02 — manager workflow, evidence integrity, and T01–T30.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  getCsvRealDataImport,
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
import { createDecisionGoal, resetDecisionDomainForTests } from "../scene-org/canonicalDecisionDomain.ts";
import {
  approveDeckGoalKpiRelationship,
  resetDeckGoalKpiRelationshipsForTests,
} from "../scene-org/deckGoalKpiRelationship.ts";
import {
  assignCanonicalObjectToDeck,
  createCanonicalObject,
  getCanonicalObject,
  linkCanonicalObjectDataset,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import {
  confirmProblem,
  createProblemProposal,
  linkProblemObject,
  resetProblemProposalsForTests,
} from "../scene-org/problemManagement.ts";
import { coordinateWorkspaceMutation } from "../workspace/workspaceAuthorityFence.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { savedSceneCurrentLayoutKey, savedSceneSpatialLayoutKey } from "../scene-org/sceneOrgSavedSceneCollectionAccess.ts";
import {
  executeNexoFamilyAnalyticalPath,
  nexoFamilyAnalyticalResultIsCurrent,
  presentNexoFamilyAnalyticalResult,
  selectNexoFamilyAnalyticalMethod,
} from "./nexoFamilyAnalyticalPath.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";
import {
  MANUFACTURING_CSV,
  MANUFACTURING_REPLACEMENT_CSV,
  NEXO_FAMILY_FIXTURE_IMPORTED_AT,
} from "./nexoFamilyBusinessFixtures.ts";
import { contributionPareto, onTimeDelivery, productionAttainment } from "./nexoFamilyCalculations.ts";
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
  resetProblemProposalsForTests(null);
  resetDecisionDomainForTests(null);
  resetDeckGoalKpiRelationshipsForTests(null);
});

function isolate(): MemoryStorage {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetProblemProposalsForTests(storage);
  resetDecisionDomainForTests(storage);
  resetDeckGoalKpiRelationshipsForTests(storage);
  resetCsvRealDataImportStoreForTests();
  return storage;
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
    if (!column.confirmed && !column.ignored) mapping = updateCsvColumnMapping(mapping, column.columnIndex, null);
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

const PRODUCTION_CONFIRM = ["Date", "Product", "Planned_Production", "Actual_Production", "Defective_Units", "Operating_Cost", "Overtime_Hours"];

function productionWorkspace(name: string, csvText = MANUFACTURING_CSV, fileName = "production.csv") {
  isolate();
  const workspace = company(name);
  const imported = commitMapped(workspace.workspaceId, csvText, fileName, fileName, PRODUCTION_CONFIRM);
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
  const assignedObject = assignCanonicalObjectToDeck({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    deckId: deck.value.deckId,
  });
  assert.equal(assignedObject.ok, true);
  return { workspace, imported, deck: deck.value, object: assignedObject.ok ? assignedObject.value : object.value };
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

test("T01 explicit Pareto request for defective units", () => {
  const setup = productionWorkspace("NF02 T01");
  const spoken = ask(setup.workspace.workspaceId, "Run a Pareto analysis for defective units.", setup.object.canonicalObjectId);
  assert.match(spoken?.text ?? "", /61\.90%/);
  assert.equal(spoken?.nexoFamilyRoute?.executionSucceeded, true);
});

test("T02 natural-language largest defect contributors", () => {
  const setup = productionWorkspace("NF02 T02");
  assert.equal(selectNexoFamilyAnalyticalMethod("Which products are responsible for most defective units?"), "defect-pareto");
  const spoken = ask(setup.workspace.workspaceId, "Which products are responsible for most defective units?", setup.object.canonicalObjectId);
  assert.match(spoken?.text ?? "", /Product A/);
  assert.match(spoken?.text ?? "", /61\.90%/);
});

test("T03 production planned versus actual comparison", () => {
  const setup = productionWorkspace("NF02 T03");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 82);
});

test("T04 operating-cost analysis by date", () => {
  const setup = productionWorkspace("NF02 T04");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Show operating cost by date.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.equal(result?.method, "cost-by-date");
});

test("T05 selected Object with an approved KPI", async () => {
  const setup = productionWorkspace("NF02 T05");
  const saved = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  assert.equal(saved.ok, true);
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Analyze the selected object.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "SUCCESS");
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 82);
  assert.deepEqual(getCanonicalObjectKpiSelection(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
});

test("T06 selected KPI with valid evidence", async () => {
  const setup = productionWorkspace("NF02 T06");
  await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Show the trend for the selected KPI.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "SUCCESS");
});

test("T07 Problem analysis uses approved relationships", async () => {
  const setup = productionWorkspace("NF02 T07");
  const created = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => createProblemProposal({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    statement: "Defects are concentrated.",
    operationId: "nf02-t07-create",
  }));
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const confirmed = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => confirmProblem({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    problemId: created.value.problemId,
    operationId: "nf02-t07-confirm",
    expectedRevision: created.value.revision,
    intent: "CONFIRM",
  }));
  assert.equal(confirmed.ok, true);
  const linked = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => linkProblemObject({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    problemId: created.value.problemId,
    canonicalObjectId: setup.object.canonicalObjectId,
  }));
  assert.equal(linked.ok, true);
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Analyze this problem.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
    problemId: created.value.problemId,
  });
  assert.equal(result?.status, "SUCCESS");
});

test("T08 Goal analysis uses approved KPI relationships", async () => {
  const setup = productionWorkspace("NF02 T08");
  const goal = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => createDecisionGoal({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    name: "Meet the production plan",
  }));
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  const approved = await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => approveDeckGoalKpiRelationship({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    goalId: goal.value.goalId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiId: "kpi.production.plan-attainment",
    reason: "Goal uses plan attainment",
  }));
  assert.equal(approved.ok, true, approved.ok ? "" : approved.reason);
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Analyze this goal.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
    goalId: goal.value.goalId,
  });
  assert.equal(result?.status, "SUCCESS");
});

test("T09 multiple applicable KPIs require clarification", async () => {
  const setup = productionWorkspace("NF02 T09");
  await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment", "kpi.production.variance"],
  }));
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Show the trend for the selected KPI.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "AMBIGUOUS_REQUEST");
  assert.match(result?.interpretation ?? "", /Which KPI/);
});

test("T10 multiple applicable datasets require clarification", () => {
  const setup = productionWorkspace("NF02 T10");
  const second = commitMapped(setup.workspace.workspaceId, MANUFACTURING_CSV, "production-b.csv", "production-b.csv", PRODUCTION_CONFIRM);
  assert.equal(assignManagerDatasetReference({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    datasetId: second.sourceContextId,
  }).ok, true);
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: null,
    dataObjectId: null,
  });
  assert.equal(result?.status, "AMBIGUOUS_REQUEST");
});

test("T11 missing semantic mappings", () => {
  isolate();
  const workspace = company("NF02 T11");
  const imported = commitMapped(workspace.workspaceId, "Date,Product,Notes\n2026-11-01,Product A,ok\n", "notes.csv", "notes.csv", ["Date", "Product"]);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  selectManagerDeck(workspace.workspaceId, deck.value.deckId);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: imported.sourceContextId });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "Which products are responsible for most defective units?",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
  });
  assert.equal(result?.status, "MISSING_MEANING");
  assert.doesNotMatch(result?.interpretation ?? "", /\d+%/);
});

test("T12 missing required analytical dimensions", () => {
  isolate();
  const workspace = company("NF02 T12");
  const imported = commitMapped(
    workspace.workspaceId,
    "Date,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,400,360,13\n",
    "defects.csv",
    "defects.csv",
    ["Date", "Planned_Production", "Actual_Production", "Defective_Units"],
  );
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  selectManagerDeck(workspace.workspaceId, deck.value.deckId);
  assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: imported.sourceContextId });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: workspace.workspaceId,
    utterance: "Which products are responsible for most defective units?",
    deckId: deck.value.deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
  });
  assert.equal(result?.status, "MISSING_MEANING");
  assert.match(result?.interpretation ?? "", /product category/);
});

test("T13 valid zero-value KPI", () => {
  const result = productionAttainment(100, 0);
  assert.equal(result.attainment.status, "known");
  if (result.attainment.status !== "known") return;
  assert.equal(result.attainment.value, 0);
});

test("T14 unknown or missing KPI evidence", () => {
  const result = productionAttainment(100, null);
  assert.equal(result.attainment.status, "unknown");
});

test("T15 invalid or zero denominator", () => {
  const result = productionAttainment(0, 50);
  assert.equal(result.attainment.status, "undefined");
});

test("T16 Dataset replacement invalidates the previous analytical result", () => {
  const setup = productionWorkspace("NF02 T16");
  const first = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.ok(first);
  const replaced = commitMapped(setup.workspace.workspaceId, MANUFACTURING_REPLACEMENT_CSV, "production.csv", "production-r2", PRODUCTION_CONFIRM, "replace");
  assert.equal(nexoFamilyAnalyticalResultIsCurrent(first!), false);
  const second = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: replaced.sourceContextId,
  });
  assert.equal(second?.result?.status, "known");
  if (second?.result?.status !== "known") return;
  assert.equal(second.result.value, 90);
  assert.equal(nexoFamilyAnalyticalResultIsCurrent(second), true);
});

test("T17 Workspace switching keeps evidence isolated", () => {
  const first = productionWorkspace("NF02 T17 A");
  const firstResult = executeNexoFamilyAnalyticalPath({
    workspaceId: first.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: first.deck.deckId,
    canonicalObjectId: first.object.canonicalObjectId,
    dataObjectId: null,
  });
  const second = productionWorkspace("NF02 T17 B", MANUFACTURING_REPLACEMENT_CSV);
  const secondResult = executeNexoFamilyAnalyticalPath({
    workspaceId: second.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: second.deck.deckId,
    canonicalObjectId: second.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(firstResult?.result?.status, "known");
  assert.equal(secondResult?.result?.status, "known");
  if (firstResult?.result?.status !== "known" || secondResult?.result?.status !== "known") return;
  assert.equal(firstResult.result.value, 82);
  assert.equal(secondResult.result.value, 90);
});

test("T18 Deck switching keeps Dataset authorization isolated", () => {
  const setup = productionWorkspace("NF02 T18");
  const finance = createManagerDeck({ workspaceId: setup.workspace.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(finance.ok, true);
  if (!finance.ok) return;
  selectManagerDeck(setup.workspace.workspaceId, finance.value.deckId);
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: finance.value.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: setup.imported.sourceContextId,
  });
  assert.equal(result?.status, "UNAUTHORIZED");
});

test("T19 Demo and real-data separation", () => {
  isolate();
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: DEMO_WORKSPACE_ID,
    utterance: "Compare actual production with planned production.",
    deckId: null,
    canonicalObjectId: null,
    dataObjectId: null,
  });
  assert.equal(result?.status, "UNAUTHORIZED");
  assert.match(result?.interpretation ?? "", /Demo evidence/);
});

test("T20 unsupported analytical method stays truthful", () => {
  const setup = productionWorkspace("NF02 T20");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Run a scenario analysis.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "UNSUPPORTED_ANALYSIS");
  assert.doesNotMatch(result?.interpretation ?? "", /\d+%/);
});

test("T21 insufficient statistical evidence", () => {
  const setup = productionWorkspace("NF02 T21");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Check process stability.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(result?.status, "INSUFFICIENT_DATA");
});

test("T22 analytical execution does not mutate business records", async () => {
  const setup = productionWorkspace("NF02 T22");
  await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Analyze the selected object.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.deepEqual(getCanonicalObjectKpiSelection(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
  assert.deepEqual(getCanonicalObject(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.datasetIds, [setup.imported.sourceContextId]);
});

test("T23 Advisor presents the analytical result", () => {
  const setup = productionWorkspace("NF02 T23");
  const spoken = ask(setup.workspace.workspaceId, "Compare actual production with planned production.", setup.object.canonicalObjectId);
  assert.match(spoken?.text ?? "", /82%/);
  assert.match(spoken?.text ?? "", /Finding:/);
  assert.match(spoken?.text ?? "", /does not approve a KPI/);
});

test("T24 visualization numbers match calculated Pareto evidence", () => {
  const setup = productionWorkspace("NF02 T24");
  const spoken = ask(setup.workspace.workspaceId, "Which products are responsible for most defective units?", setup.object.canonicalObjectId);
  assert.deepEqual(spoken?.nexoFamilyRoute?.paretoResult?.groups.map((group) => group.contribution), [13, 7, 1]);
  assert.deepEqual(spoken?.nexoFamilyRoute?.paretoPresentation?.bars.map((bar) => bar.contribution), [13, 7, 1]);
});

test("T25 Object card analysis does not change Dataset identity", () => {
  const setup = productionWorkspace("NF02 T25");
  const before = getCanonicalObject(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.datasetIds;
  ask(setup.workspace.workspaceId, "Analyze the selected object.", setup.object.canonicalObjectId);
  assert.deepEqual(getCanonicalObject(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.datasetIds, before);
});

test("T26 repeated analysis after the same evidence stays deterministic", () => {
  const setup = productionWorkspace("NF02 T26");
  const first = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  const second = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.deepEqual(first?.result, second?.result);
  assert.equal(getCsvRealDataImport(setup.workspace.workspaceId, setup.imported.sourceContextId)?.importId, first?.importId);
});

test("T27 analysis reads the workspace Dataset authority", () => {
  const setup = productionWorkspace("NF02 T27");
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: setup.deck.deckId,
    canonicalObjectId: setup.object.canonicalObjectId,
    dataObjectId: setup.imported.sourceContextId,
  });
  assert.equal(result?.datasetId, setup.imported.sourceContextId);
  assert.equal(result?.importId, setup.imported.importId);
});

test("T28 explicit filename selection wins over another selected Dataset", () => {
  const setup = productionWorkspace("NF02 T28");
  const other = commitMapped(setup.workspace.workspaceId, MANUFACTURING_REPLACEMENT_CSV, "replacement.csv", "replacement.csv", PRODUCTION_CONFIRM);
  assignManagerDatasetReference({
    workspaceId: setup.workspace.workspaceId,
    deckId: setup.deck.deckId,
    datasetId: other.sourceContextId,
  });
  const result = executeNexoFamilyAnalyticalPath({
    workspaceId: setup.workspace.workspaceId,
    utterance: "Compare actual production with planned production in production.csv.",
    deckId: setup.deck.deckId,
    canonicalObjectId: null,
    dataObjectId: other.sourceContextId,
  });
  assert.equal(result?.datasetId, setup.imported.sourceContextId);
  assert.equal(result?.result?.status, "known");
  if (result?.result?.status !== "known") return;
  assert.equal(result.result.value, 82);
});

test("T29 approved KPI selections are preserved", async () => {
  const setup = productionWorkspace("NF02 T29");
  await coordinateWorkspaceMutation({ workspaceId: setup.workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: setup.workspace.workspaceId,
    canonicalObjectId: setup.object.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  ask(setup.workspace.workspaceId, "Analyze the selected object.", setup.object.canonicalObjectId);
  assert.deepEqual(getCanonicalObjectKpiSelection(setup.workspace.workspaceId, setup.object.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
});

test("T30 saved Scene layout comparison ignores extra Dataset cards", () => {
  const saved = savedSceneSpatialLayoutKey({ "org:line": { x: 10, y: 20 } }, "stage");
  const current = savedSceneCurrentLayoutKey({
    savedObjectIds: ["org:line"],
    positions: {
      "org:line": { x: 10, y: 20 },
      "csv:production": { x: 80, y: 90 },
    },
    stageView: "stage",
  });
  assert.equal(current, saved);
});

test("numerical regressions remain 61.90, 70, 80, and 0", () => {
  const pareto = contributionPareto([
    { group: "Product A", value: 13, recordId: "1" },
    { group: "Product B", value: 7, recordId: "2" },
    { group: "Product C", value: 1, recordId: "3" },
  ]);
  assert.equal(pareto.groups.reduce((sum, group) => sum + group.contribution, 0), 21);
  assert.deepEqual(pareto.groups.map((group) => formatAnalyticalPercent(group.cumulativePercent ?? 0)), ["61.90%", "95.24%", "100.00%"]);
  const attainment = productionAttainment(200, 140);
  assert.equal(attainment.attainment.status, "known");
  if (attainment.attainment.status === "known") assert.equal(attainment.attainment.value, 70);
  const delivery = onTimeDelivery(80, 100);
  assert.equal(delivery.status, "known");
  if (delivery.status === "known") assert.equal(delivery.value, 80);
  const zero = productionAttainment(100, 0);
  assert.equal(zero.attainment.status, "known");
  if (zero.attainment.status === "known") assert.equal(zero.attainment.value, 0);
  const presented = presentNexoFamilyAnalyticalResult({
    analysisId: "n",
    capabilityId: "NexoBars",
    methodId: "production-attainment",
    status: "SUCCESS",
    workspaceId: "w",
    deckId: null,
    objectId: null,
    datasetId: null,
    importId: null,
    method: "production-attainment",
    formula: null,
    observationCount: 1,
    result: { status: "known", value: 70 },
    interpretation: "Production achieved 70% of its plan.",
    nextInvestigation: "Review the shortfall.",
    visualization: "kpi-card",
    limitations: [],
    calculatedAt: "2026-11-16T00:00:00.000Z",
    paretoResult: null,
    businessQuestion: "Compare actual production with planned production.",
    selectionReason: "A planned-versus-actual comparison is appropriate because the question asks about a gap.",
    kpiIds: [],
    chart: null,
  });
  assert.match(presented, /Finding:/);
  assert.match(presented, /70%/);
});
