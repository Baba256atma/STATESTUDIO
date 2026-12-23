/**
 * NF-03 — evidence readiness through the Advisor route.
 * The admission function stays the execution gate. No Pareto result is calculated.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference, removeManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  getCsvRealDataImportVersion,
  removeCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "../data-reality/csvRealDataVerticalSlice.ts";
import { suggestKpiObjectBindings } from "../kpi/workspaceKpiObjectBinding.ts";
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
  deleteCanonicalObject,
  getCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  canonicalObjectKpiSelectionRevision,
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { listNexoFamilyCapabilities } from "./nexoFamilyBoundary.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";
import { resolveNexoFamilyEvidence } from "./nexoFamilyEvidenceReadiness.ts";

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

function deck(workspaceId: string) {
  const created = createManagerDeck({ workspaceId, name: "Production", kind: "DEPARTMENT" });
  if (!created.ok) throw new Error(created.reason);
  if (!selectManagerDeck(workspaceId, created.value.deckId).ok) throw new Error("deck");
  return created.value.deckId;
}

function commitCsv(workspaceId: string, csvText: string, fileName: string, importId: string, mode: "new" | "replace" = "new") {
  const input = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  setActiveWorkspace(workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode,
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  return committed.current!;
}

function inquire(workspaceId: string, utterance: string, focusedId: string | null = null) {
  return answerAdvisorDataInquiry({
    workspaceId,
    utterance,
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId,
      focusedSubject: focusedId ? { id: focusedId, kind: "object", label: "Selected" } : null,
    }),
  });
}

function ask(workspaceId: string, utterance: string) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog,
    advisorDataWorkspaceId: workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  }).response;
}

const PARETO = "Which products contribute most to defective units?";
const READY = "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Alpha,10,8,2\n2026-11-08,Alpha,10,9,3\n";

test("NF03-T26 T27 T28 T35 Pareto readiness is specific and does not calculate", () => {
  isolate();
  const workspace = company("NF03 Pareto");
  const deckId = deck(workspace.workspaceId);
  const imported = commitCsv(workspace.workspaceId, READY, "production.csv", "import-ready");
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const ready = inquire(workspace.workspaceId, PARETO, imported.sourceContextId);
  const evidence = ready?.nexoFamilyRoute?.evidence;
  assert.equal(evidence?.evidenceStatus, "incomplete");
  assert.equal(evidence?.datasetId, imported.sourceContextId);
  assert.equal(evidence?.importId, "import-ready");
  assert.equal(evidence?.provenance, `${workspace.workspaceId}/${imported.sourceContextId}/import-ready`);
  assert.deepEqual(evidence?.recordIds, []);
  assert.equal(evidence?.rowIdentityStableAcrossReplacement, false);
  assert.equal(evidence?.historicalSeriesAuthority, false);
  assert.equal(evidence?.engineImplemented, false);
  assert.equal(evidence?.executionEligible, false);
  assert.equal(evidence?.analysisExecuted, false);
  assert.deepEqual(evidence?.findings, []);
  assert.equal(evidence?.confirmedInputs.some((entry) => entry.targetId === "production.product"), false);
  assert.ok(evidence?.limitations.includes("missing-confirmed-dimension"));
  assert.equal(evidence?.confirmedInputs.some((entry) => entry.targetId === "production.defective" && entry.additive), true);
  assert.equal(ready?.nexoFamilyRoute?.admissionCalled, true);
  assert.equal(ready?.nexoFamilyRoute?.limitations.includes("missing-evidence"), true);
  assert.equal(ready?.nexoFamilyRoute?.limitations.includes("engine-not-implemented"), true);
  assert.match(ready?.text ?? "", /Product categories are required to group defective units/);
  assert.doesNotMatch(ready?.text ?? "", /\d+%|80\/20/);
  assert.doesNotMatch(ready?.text ?? "", /Alpha|Beta/);
  const spoken = ask(workspace.workspaceId, `${PARETO} ${imported.sourceContextId}`);
  assert.match(spoken, /Product categories are required to group defective units/);
  assert.doesNotMatch(spoken, /Alpha|Beta|\d+%/);
  assert.match(spoken, /No ranking or percentage was calculated/);
  const multiple = "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Alpha,10,8,2\n2026-11-08,Beta,10,9,3\n";
  const multipleInput = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "many.csv",
    fileSize: multiple.length,
    csvText: multiple,
    importId: "import-many",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const multipleParse = parseCsvDeterministically(multiple);
  const multiplePrepared = prepareCsvRealDataImport(multipleInput, interpretCsvSemantics({
    input: multipleInput,
    parse: multipleParse,
    structural: suggestCsvColumnMappings(multipleParse.columns, multipleInput.importId),
  }));
  assert.equal(multiplePrepared.ready, true, multiplePrepared.errors.join("\n"));
  assert.equal(multiplePrepared.handoff?.dataset.records.find((record) => record.metricKey === "defectiveUnits"), undefined);
  const missing = commitCsv(workspace.workspaceId, "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Alpha,10,8\n", "notes.csv", "import-missing");
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId,
    datasetId: missing.sourceContextId,
  }).ok, true);
  const incomplete = inquire(workspace.workspaceId, PARETO, missing.sourceContextId);
  assert.equal(incomplete?.nexoFamilyRoute?.evidence?.evidenceStatus, "incomplete");
  assert.ok(incomplete?.nexoFamilyRoute?.evidence?.limitations.includes("missing-confirmed-measure"));
  assert.match(incomplete?.text ?? "", /does not contain confirmed defective-unit evidence/);
  assert.doesNotMatch(incomplete?.text ?? "", /Alpha/);
});

test("NF03-T02 T03 T04 T05 T06 T10 T11 object, KPI, and data-source resolution stay authoritative", () => {
  isolate();
  const workspace = company("NF03 Object");
  const deckId = deck(workspace.workspaceId);
  const imported = commitCsv(workspace.workspaceId, READY, "production.csv", "import-object");
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Packaging",
    deckId,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  suggestKpiObjectBindings(workspace.workspaceId);
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, created.value.canonicalObjectId), null);
  const unsaved = inquire(workspace.workspaceId, PARETO, created.value.canonicalObjectId);
  assert.equal(unsaved?.nexoFamilyRoute?.evidence?.kpiResolution, "none");
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: imported.sourceContextId,
    sourceKey: "Alpha",
  }).ok, true);
  const saved = inquire(workspace.workspaceId, PARETO, created.value.canonicalObjectId);
  assert.equal(saved?.nexoFamilyRoute?.evidence?.canonicalObjectId, created.value.canonicalObjectId);
  assert.deepEqual(saved?.nexoFamilyRoute?.evidence?.approvedKpiIds, ["kpi.production.plan-attainment"]);
  assert.equal(saved?.nexoFamilyRoute?.evidence?.kpiResolution, "saved");
  assert.equal(saved?.nexoFamilyRoute?.evidence?.datasetId, imported.sourceContextId);
  assert.equal(saved?.nexoFamilyRoute?.evidence?.confirmedInputs.some((entry) => entry.role === "kpi" && entry.additive === false), true);
  assert.equal(saved?.nexoFamilyRoute?.evidence?.confirmedInputs.some((entry) => entry.role === "measure" && entry.targetId === "production.defective"), true);
  assert.deepEqual(saved?.nexoFamilyRoute?.evidence?.recordIds, []);
  assert.doesNotMatch(saved?.text ?? "", /100|attainment percent/i);
  const data = inquire(workspace.workspaceId, PARETO, imported.sourceContextId);
  assert.equal(data?.nexoFamilyRoute?.evidence?.dataObjectId, imported.sourceContextId);
  assert.equal(data?.nexoFamilyRoute?.evidence?.canonicalObjectId, null);
  assert.match(data?.text ?? "", /stays a Dataset/);
  assert.doesNotMatch(data?.text ?? "", /canonical Object|csv:/);
});

test("NF03-T07 T08 T12 T13 T14 T15 T16 T17 unauthorized, quality, and time limits stay truthful", () => {
  isolate();
  const workspace = company("NF03 Quality");
  const deckId = deck(workspace.workspaceId);
  const denied = inquire(workspace.workspaceId, `${PARETO} csv:other:secret`);
  assert.ok(denied?.nexoFamilyRoute?.evidence?.limitations.includes("unauthorized-dataset"));
  assert.equal(denied?.nexoFamilyRoute?.evidence?.recordIds.length, 0);
  const other = company("NF03 Other");
  const foreign = commitCsv(other.workspaceId, READY, "foreign.csv", "import-foreign");
  const crossed = inquire(workspace.workspaceId, `${PARETO} ${foreign.sourceContextId}`);
  assert.equal(crossed?.nexoFamilyRoute?.evidence?.recordIds.length, 0);
  assert.doesNotMatch(crossed?.text ?? "", /Alpha/);
  const ratio = commitCsv(workspace.workspaceId, "Date,Product,Planned_Production,Actual_Production,Customer Satisfaction\n2026-11-01,Alpha,10,8,4\n", "ratio.csv", "import-ratio");
  assert.equal(assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId, datasetId: ratio.sourceContextId }).ok, true);
  const nonadditive = inquire(workspace.workspaceId, PARETO, ratio.sourceContextId);
  assert.ok(nonadditive?.nexoFamilyRoute?.evidence?.limitations.includes("nonadditive-measure"));
  assert.equal(nonadditive?.nexoFamilyRoute?.evidence?.evidenceStatus, "invalid");
  const mixed = commitCsv(workspace.workspaceId, "Date,Product,Planned_Production,Actual_Production,Current Revenue,Previous Revenue,On-Time Deliveries,Total Deliveries\n2026-11-01,Alpha,10,8,100,80,9,10\n", "mixed.csv", "import-mixed");
  assert.equal(assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId, datasetId: mixed.sourceContextId }).ok, true);
  const units = inquire(workspace.workspaceId, "Compare performance between products.", mixed.sourceContextId);
  assert.ok(units?.nexoFamilyRoute?.evidence?.limitations.includes("incompatible-units"));
  const negative = commitCsv(workspace.workspaceId, "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Alpha,10,8,-1\n", "negative.csv", "import-negative");
  assert.equal(assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId, datasetId: negative.sourceContextId }).ok, true);
  const signed = inquire(workspace.workspaceId, PARETO, negative.sourceContextId);
  assert.ok(signed?.nexoFamilyRoute?.evidence?.limitations.includes("negative-measure"));
  assert.equal(signed?.nexoFamilyRoute?.evidence?.evidenceStatus, "invalid");
  const brokenInput = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "broken.csv",
    fileSize: 64,
    csvText: "Date,Product,Defective Units\nnot-a-date,Alpha,\n2026-11-02,Alpha,nope\n",
    importId: "import-broken",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const brokenParse = parseCsvDeterministically(brokenInput.csvText);
  const broken = prepareCsvRealDataImport(brokenInput, interpretCsvSemantics({
    input: brokenInput,
    parse: brokenParse,
    structural: suggestCsvColumnMappings(brokenParse.columns, brokenInput.importId),
  }));
  assert.equal(broken.ready, false);
  assert.match(broken.errors.join("\n"), /missing or invalid value|readable date/);
  const withheld = inquire(workspace.workspaceId, PARETO);
  assert.equal(withheld?.nexoFamilyRoute?.evidence?.recordIds.length ?? 0, 0);
  assert.doesNotMatch(withheld?.text ?? "", /nope|Alpha/);
  const datedId = importedId(workspace.workspaceId, READY, deckId);
  const dated = inquire(workspace.workspaceId, `${PARETO} during 2026-12-01`, datedId);
  assert.ok(dated?.nexoFamilyRoute?.evidence?.limitations.includes("outside-time-coverage"));
  assert.notEqual(dated?.nexoFamilyRoute?.evidence?.requestedTimeScope, dated?.nexoFamilyRoute?.evidence?.availableDateRange);
  const trend = inquire(workspace.workspaceId, "Show the production performance trend over the last six months.", datedId);
  assert.equal(trend?.nexoFamilyRoute?.capabilityId, "NexoTime");
  assert.equal(trend?.nexoFamilyRoute?.evidence?.historicalSeriesAuthority, false);
  assert.equal(trend?.nexoFamilyRoute?.evidence?.requestedTimeScope, "relative-unresolved");
  assert.ok(trend?.nexoFamilyRoute?.evidence?.limitations.includes("historical-series-authority-missing"));
  assert.equal(trend?.nexoFamilyRoute?.evidence?.evidenceStatus, "incomplete");
  assert.match(trend?.text ?? "", /not a historical KPI series/);
  assert.doesNotMatch(trend?.text ?? "", /Alpha|2,3|series of/);
});

function importedId(workspaceId: string, csvText: string, deckId: string): string {
  const imported = commitCsv(workspaceId, csvText, "dated.csv", "import-dated");
  assert.equal(assignManagerDatasetReference({ workspaceId, deckId, datasetId: imported.sourceContextId }).ok, true);
  return imported.sourceContextId;
}

test("NF03-T19 T20 T21 T22 T23 T24 context changes revalidate the current revision", () => {
  isolate();
  const left = company("NF03 Left");
  const right = company("NF03 Right");
  const leftDeck = deck(left.workspaceId);
  const rightDeck = deck(right.workspaceId);
  const first = commitCsv(left.workspaceId, READY, "production.csv", "import-first");
  const secondFile = commitCsv(left.workspaceId, "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Alpha,10,8,4\n", "other.csv", "import-second");
  assert.equal(assignManagerDatasetReference({ workspaceId: left.workspaceId, deckId: leftDeck, datasetId: first.sourceContextId }).ok, true);
  assert.equal(assignManagerDatasetReference({ workspaceId: left.workspaceId, deckId: leftDeck, datasetId: secondFile.sourceContextId }).ok, true);
  const created = createCanonicalObject({
    workspaceId: left.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Packaging",
    deckId: leftDeck,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(associateCanonicalObjectSource({
    workspaceId: left.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: first.sourceContextId,
    sourceKey: "Alpha",
  }).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: left.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: secondFile.sourceContextId,
    sourceKey: "Alpha",
  }).ok, true);
  const ambiguous = inquire(left.workspaceId, PARETO, created.value.canonicalObjectId);
  assert.ok(ambiguous?.nexoFamilyRoute?.evidence?.limitations.includes("ambiguous-dataset"));
  assert.equal(ambiguous?.nexoFamilyRoute?.evidence?.recordIds.length, 0);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: left.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment", "kpi.production.variance"],
  }).ok, true);
  const kpis = inquire(left.workspaceId, PARETO, created.value.canonicalObjectId);
  assert.equal(kpis?.nexoFamilyRoute?.evidence?.kpiResolution, "ambiguous");
  assert.deepEqual(kpis?.nexoFamilyRoute?.evidence?.approvedKpiIds, ["kpi.production.variance", "kpi.production.plan-attainment"]);
  const replaced = commitCsv(left.workspaceId, "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-02,Alpha,10,8,9\n", "production.csv", "import-replaced", "replace");
  const current = inquire(left.workspaceId, PARETO, first.sourceContextId);
  assert.equal(current?.nexoFamilyRoute?.evidence?.importId, "import-replaced");
  assert.notEqual(current?.nexoFamilyRoute?.evidence?.importId, "import-first");
  assert.equal(current?.nexoFamilyRoute?.evidence?.provenance?.endsWith("/import-replaced"), true);
  assert.equal(removeManagerDatasetReference({
    workspaceId: left.workspaceId,
    deckId: leftDeck,
    datasetId: replaced.sourceContextId,
  }).ok, true);
  const detached = inquire(left.workspaceId, PARETO, replaced.sourceContextId);
  assert.ok(detached?.nexoFamilyRoute?.evidence?.limitations.includes("unauthorized-dataset"));
  assert.equal(removeCsvRealDataImport({
    workspaceId: left.workspaceId,
    sourceContextId: secondFile.sourceContextId,
    activeSourceContextId: null,
    confirmedActiveRemoval: true,
  }).removed, true);
  const removed = inquire(left.workspaceId, `${PARETO} ${secondFile.sourceContextId}`);
  assert.equal(removed?.nexoFamilyRoute?.evidence?.recordIds.length, 0);
  assert.equal(deleteCanonicalObject({
    workspaceId: left.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
  }).ok, true);
  const deleted = inquire(left.workspaceId, PARETO, created.value.canonicalObjectId);
  assert.ok(deleted?.nexoFamilyRoute?.evidence?.limitations.includes("stale-object"));
  assert.equal(getCanonicalObject(left.workspaceId, created.value.canonicalObjectId)?.lifecycleStatus, "DELETED");
  const rightFile = commitCsv(right.workspaceId, READY, "right.csv", "import-right");
  assert.equal(assignManagerDatasetReference({ workspaceId: right.workspaceId, deckId: rightDeck, datasetId: rightFile.sourceContextId }).ok, true);
  const moved = inquire(right.workspaceId, PARETO, rightFile.sourceContextId);
  assert.equal(moved?.nexoFamilyRoute?.evidence?.datasetId, rightFile.sourceContextId);
  assert.notEqual(moved?.nexoFamilyRoute?.evidence?.datasetId, first.sourceContextId);
  const remapped = commitCsv(left.workspaceId, "Date,Product,Planned_Production,Actual_Production\n2026-11-02,Alpha,10,9\n", "remap.csv", "import-remap");
  assert.equal(assignManagerDatasetReference({ workspaceId: left.workspaceId, deckId: leftDeck, datasetId: remapped.sourceContextId }).ok, true);
  const revalidated = inquire(left.workspaceId, PARETO, remapped.sourceContextId);
  assert.ok(revalidated?.nexoFamilyRoute?.evidence?.limitations.includes("missing-confirmed-measure"));
});

test("NF03-T01 T25 T29 T33 T34 readiness reuses authorities and does not execute or mutate", () => {
  isolate();
  const workspace = company("NF03 Closed");
  const deckId = deck(workspace.workspaceId);
  const imported = commitCsv(workspace.workspaceId, READY, "production.csv", "import-closed");
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const beforeVersion = getCsvRealDataImportVersion();
  const beforeKpi = canonicalObjectKpiSelectionRevision();
  const answer = inquire(workspace.workspaceId, PARETO, imported.sourceContextId);
  assert.equal(answer?.nexoFamilyRoute?.evidence?.datasetId, imported.sourceContextId);
  assert.equal(getCsvRealDataImportVersion(), beforeVersion);
  assert.equal(canonicalObjectKpiSelectionRevision(), beforeKpi);
  assert.equal(answer?.mutatesDataReality, false);
  assert.equal(answer?.mutatesStage, false);
  const sync = inquire(workspace.workspaceId, "Synchronize the external data source.");
  assert.equal(sync?.nexoFamilyRoute?.capabilityId, "NexoSync");
  assert.equal(sync?.nexoFamilyRoute?.evidence?.evidenceStatus, "not-applicable");
  assert.ok(sync?.nexoFamilyRoute?.evidence?.limitations.includes("synchronization-not-enabled"));
  assert.equal(sync?.nexoFamilyRoute?.executionSucceeded, false);
  assert.equal(listNexoFamilyCapabilities().every((record) => record.executionEligible === false), true);
  const resolved = resolveNexoFamilyEvidence({
    capabilityId: "NexoPareto",
    workspaceId: workspace.workspaceId,
    deckId,
    canonicalObjectId: null,
    dataObjectId: imported.sourceContextId,
    explicitDatasetIds: [],
    explicitKpiIds: [],
    utterance: PARETO,
  });
  assert.equal(typeof (resolved as { then?: unknown }).then, "undefined");
});
