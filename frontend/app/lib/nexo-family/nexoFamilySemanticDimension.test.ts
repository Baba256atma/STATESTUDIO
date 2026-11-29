/**
 * NF-03R — Product is a confirmable dimension, and a multi-product file can
 * be committed without publishing a cross-product total or a Pareto result.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import {
  CSV_MAPPING_TARGETS,
  csvMappingRole,
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { answerAdvisorDataInquiry, emptyAdvisorDataDialogue } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  createCanonicalObject,
  listCanonicalObjects,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { listNexoFamilyCapabilities } from "./nexoFamilyBoundary.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";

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

const MANY = `Date,Product,Planned_Production,Actual_Production,Defective_Units
2026-11-01,Product A,100,90,8
2026-11-01,Product B,200,180,3
2026-11-01,Product C,150,140,1
2026-11-02,Product A,120,100,5
2026-11-02,Product B,220,200,4
`;

function review(workspaceId: string, csvText: string, fileName: string, importId: string) {
  const input = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const interpreted = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  });
  return { input, parse, interpreted };
}

test("NF03R-T01 T02 T03 T05 T06 T47 Product and Department share the dimension role without auto-confirmation", () => {
  const product = CSV_MAPPING_TARGETS.find((entry) => entry.targetId === "production.product");
  const department = CSV_MAPPING_TARGETS.find((entry) => entry.targetId === "organization.department");
  const defective = CSV_MAPPING_TARGETS.find((entry) => entry.targetId === "production.defective");
  assert.ok(product && department && defective);
  assert.equal(csvMappingRole(product), "dimension");
  assert.equal(csvMappingRole(department), "dimension");
  assert.equal(csvMappingRole(defective), "additive-measure");
  assert.equal(defective.metricKey, "defectiveUnits");
  assert.equal(product.metricKey ?? null, null);
  isolate();
  const workspace = company("NF03R Suggest");
  const suggested = review(workspace.workspaceId, MANY, "many.csv", "import-suggest");
  const column = suggested.interpreted.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.equal(column?.targetId, "production.product");
  assert.equal(column?.confirmed, false);
  assert.equal(column?.semantic?.confirmationSource, "none");
  assert.equal(column?.semantic?.confirmedMeaning, null);
});

test("NF03R-T04 T08 T09 T14 T19 T20 T29 T30 T31 T35 T36 T37 T38 a confirmed multi-product file is ready and does not calculate Pareto", () => {
  isolate();
  const workspace = company("NF03R Many");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const drafted = review(workspace.workspaceId, MANY, "many.csv", "import-many");
  const productColumn = drafted.interpreted.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(productColumn);
  const confirmed = updateCsvColumnMapping(drafted.interpreted, productColumn.columnIndex, "production.product");
  assert.equal(confirmed.mappings.find((entry) => entry.sourceColumn === "Product")?.confirmed, true);
  const prepared = prepareCsvRealDataImport(drafted.input, confirmed);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  assert.equal(prepared.handoff?.dataset.records.find((record) => record.metricKey === "defectiveUnits"), undefined);
  assert.equal(prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment"), undefined);
  const products = prepared.parse.records.map((record) => record.values[1]);
  assert.deepEqual(products, ["Product A", "Product B", "Product C", "Product A", "Product B"]);
  const beforeObjects = listCanonicalObjects(workspace.workspaceId).length;
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  assert.equal(listCanonicalObjects(workspace.workspaceId).length, beforeObjects);
  const stored = committed.current!;
  assert.equal(stored.prepared.mapping.mappings.find((entry) => entry.targetId === "production.product")?.confirmed, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: stored.sourceContextId,
  }).ok, true);
  const answer = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "Which products contribute most to defective units?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: workspace.workspaceId,
      focusedSubject: { id: stored.sourceContextId, kind: "object", label: "Production" },
    }),
  });
  const evidence = answer?.nexoFamilyRoute?.evidence;
  assert.equal(evidence?.evidenceStatus, "sufficient");
  assert.equal(evidence?.importId, "import-many");
  assert.equal(evidence?.provenance, `${workspace.workspaceId}/${stored.sourceContextId}/import-many`);
  assert.deepEqual(evidence?.recordIds, ["row-2", "row-3", "row-4", "row-5", "row-6"]);
  assert.equal(evidence?.confirmedInputs.some((entry) => entry.targetId === "production.product" && entry.role === "dimension"), true);
  assert.equal(evidence?.confirmedInputs.some((entry) => entry.targetId === "production.defective" && entry.additive), true);
  assert.equal(evidence?.executionEligible, false);
  assert.deepEqual(evidence?.findings, []);
  assert.equal(answer?.nexoFamilyRoute?.executionEligible, true);
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.match(answer?.text ?? "", /61\.90%/);
  assert.match(answer?.text ?? "", /descriptive contribution evidence/);
  assert.doesNotMatch(answer?.text ?? "", /caused|discontinue|inefficient/);
  assert.equal(listNexoFamilyCapabilities().every((record) => record.executionEligible === false), true);
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const spoken = executeNexoraConversationalExperience({
    utterance: `Which products contribute most to defective units? ${stored.sourceContextId}`,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog,
    advisorDataWorkspaceId: workspace.workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: "nf03r",
  }).response;
  assert.match(spoken, /61\.90%/);
  assert.match(spoken, /descriptive contribution evidence/);
});

test("NF03R-T07 T10 T11 T12 T13 T15 T16 T21 T33 single-product publication and rejected rows stay in force", () => {
  isolate();
  const workspace = company("NF03R Single");
  const single = "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Product A,200,140,1\n";
  const drafted = review(workspace.workspaceId, single, "single.csv", "import-single");
  const prepared = prepareCsvRealDataImport(drafted.input, drafted.interpreted);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  assert.equal(prepared.handoff?.dataset.records.find((record) => record.metricKey === "plannedProduction")?.value, 200);
  assert.equal(prepared.handoff?.dataset.records.find((record) => record.metricKey === "actualProduction")?.value, 140);
  assert.equal(prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment")?.value, 70);
  assert.equal(prepared.mapping.mappings.find((entry) => entry.sourceColumn === "Product")?.confirmed, false);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Line",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  const broken = review(workspace.workspaceId, "Date,Product,Planned_Production,Actual_Production\nnot-a-date,Product A,10,9\n2026-11-02,Product A,10,\n", "broken.csv", "import-broken");
  const rejected = prepareCsvRealDataImport(broken.input, broken.interpreted);
  assert.equal(rejected.ready, false);
  assert.match(rejected.errors.join("\n"), /readable date|missing or invalid value/);
  const both = review(workspace.workspaceId, "Date,Product,Department,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Product A,Cutting,10,9,1\n", "both.csv", "import-both");
  let mapping = both.interpreted;
  for (const name of ["Product", "Department"]) {
    const column = mapping.mappings.find((entry) => entry.sourceColumn === name);
    assert.ok(column);
    mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  }
  const ambiguous = prepareCsvRealDataImport(both.input, mapping);
  assert.equal(ambiguous.ready, true, ambiguous.errors.join("\n"));
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared: ambiguous,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok || !committed.current) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: committed.current.sourceContextId,
  }).ok, true);
  const answer = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "Which products contribute most to defective units?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: workspace.workspaceId,
      focusedSubject: { id: committed.current.sourceContextId, kind: "object", label: "Both" },
    }),
  });
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.total, 1);
  assert.deepEqual(answer?.nexoFamilyRoute?.paretoResult?.groups.map((group) => group.displayValue), ["Product A"]);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspace.workspaceId, created.value.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
});

test("NF03R-T15 T47 a linked product excludes other products and Department uses the same role", () => {
  isolate();
  const workspace = company("NF03R Scope");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const drafted = review(workspace.workspaceId, MANY, "scope.csv", "import-scope");
  const productColumn = drafted.interpreted.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(productColumn);
  const confirmed = updateCsvColumnMapping(drafted.interpreted, productColumn.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(drafted.input, confirmed);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  setActiveWorkspace(workspace.workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  const stored = committed.current!;
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: stored.sourceContextId,
  }).ok, true);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Line A",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: stored.sourceContextId,
    sourceKey: "Product A",
  }).ok, true);
  const scoped = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "Which products contribute most to defective units?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: workspace.workspaceId,
      focusedSubject: { id: created.value.canonicalObjectId, kind: "object", label: "Line A" },
    }),
  });
  assert.deepEqual(scoped?.nexoFamilyRoute?.evidence?.recordIds, ["row-2", "row-5"]);
  assert.equal(scoped?.nexoFamilyRoute?.evidence?.evidenceStatus, "sufficient");

  const cost = review(workspace.workspaceId, "Date,Department,Operating Cost\n2026-11-01,Cutting,100\n", "cost.csv", "import-cost");
  const department = cost.interpreted.mappings.find((entry) => entry.sourceColumn === "Department");
  assert.ok(department);
  assert.equal(department.confirmed, false);
  const costMapping = updateCsvColumnMapping(cost.interpreted, department.columnIndex, "organization.department");
  const costPrepared = prepareCsvRealDataImport(cost.input, costMapping);
  assert.equal(costPrepared.ready, true, costPrepared.errors.join("\n"));
  const costCommitted = commitPreparedCsvRealDataImport({
    prepared: costPrepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(costCommitted.committed, true, costCommitted.reason);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: costCommitted.current!.sourceContextId,
  }).ok, true);
  const grouped = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "Which products contribute most to defective units?",
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId: workspace.workspaceId,
      focusedSubject: { id: costCommitted.current!.sourceContextId, kind: "object", label: "Cost" },
    }),
  });
  assert.equal(grouped?.nexoFamilyRoute?.evidence?.confirmedInputs.some((entry) => entry.targetId === "organization.department" && entry.role === "dimension"), true);
  assert.ok(grouped?.nexoFamilyRoute?.evidence?.limitations.includes("missing-confirmed-dimension"));
  assert.equal(grouped?.nexoFamilyRoute?.evidence?.evidenceStatus === "sufficient", false);
});
