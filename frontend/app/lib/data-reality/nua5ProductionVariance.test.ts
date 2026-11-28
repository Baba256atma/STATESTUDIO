/**
 * NUA-5 — Plan Attainment and Production Variance stay separate
 * for one Object, one period, and the same confirmed rows.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { historicalLensRange } from "../historical-truth/historicalTruthPresentation.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { ensureManagerExecutiveDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { requestedProductionKpiId } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import {
  commitPreparedCsvRealDataImport,
  csvImportCandidateId,
  resetCsvRealDataImportStoreForTests,
  saveCsvImportCandidate,
} from "./csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "./csvRealDataVerticalSlice.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  createCanonicalObject,
  detachCanonicalDatasetSource,
  getCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const WEEK = historicalLensRange("week", "2026-11-02T12:00:00.000Z");
const IN_PERIOD = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Producs,200,140
2026-10-01,Producs,50,25
`;
const OTHER = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Widget,500,400
`;
const REPLACEMENT = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Producs,200,100
2026-10-01,Producs,50,25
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
  resetCanonicalObjectsForTests(null);
  resetCanonicalObjectKpiSelectionsForTests(null);
  resetCanonicalMutationJournalForTests(null);
});

function isolate() {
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

function commitFile(workspaceId: string, csvText: string, fileName: string, importId: string, mode: "new" | "replace" = "new") {
  const input = Object.freeze({ workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-11-16T00:00:00.000Z" });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input, parse, structural: suggestCsvColumnMappings(parse.columns, fileName),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode,
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, `${mode}:${committed.reason}`);
  ensureManagerExecutiveDeck(workspaceId);
  if (mode === "new") {
    assert.equal(assignManagerDatasetReference({
      workspaceId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
      datasetId: committed.current!.sourceContextId,
    }).ok, true);
  }
  return committed.current!;
}

function ask(workspaceId: string, utterance: string) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: runtime,
    catalog,
    advisorDataWorkspaceId: workspaceId,
    selectedPeriod: WEEK,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  }).response;
}

test("approved Plan Attainment and Production Variance answer separately for the same rows", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NUA Variance", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  const producs = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "PRODUCT",
    displayName: "Producs",
    responsibility: "Meets the production plan",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    now: "2026-11-16T00:00:00.000Z",
  });
  const widget = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "PRODUCT",
    displayName: "Widget",
    responsibility: "Meets the production plan",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(producs.ok && widget.ok, true);
  if (!producs.ok || !widget.ok) return;
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment", "kpi.production.variance"],
  });
  assert.equal(saved.ok, true);
  const production = commitFile(company.workspaceId, IN_PERIOD, "production.csv", "production-csv");
  const widgetFile = commitFile(company.workspaceId, OTHER, "widget.csv", "widget-csv");
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    datasetId: production.sourceContextId,
    sourceKey: "Producs",
  }).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: widget.value.canonicalObjectId,
    datasetId: widgetFile.sourceContextId,
    sourceKey: "Widget",
  }).ok, true);
  const pending = "Date,Product,Planned_Production,Actual_Production\n2026-11-02,Producs,1,1\n";
  assert.equal(saveCsvImportCandidate({
    workspaceId: company.workspaceId,
    candidateId: csvImportCandidateId(company.workspaceId, "pending.csv"),
    fileName: "pending.csv",
    status: "mapping",
    input: { workspaceId: company.workspaceId, fileName: "pending.csv", fileSize: pending.length, csvText: pending, importId: "pending", importedAt: "2026-11-16T00:00:00.000Z" },
    parse: null,
    mapping: null,
    prepared: null,
    error: null,
    replacementSourceContextId: null,
  }).saved, true);
  const beforeLinks = getCanonicalObject(company.workspaceId, producs.value.canonicalObjectId)?.sourceLinks;
  const beforeSelection = getCanonicalObjectKpiSelection(company.workspaceId, producs.value.canonicalObjectId);
  const attainmentQuestion = "What percent of its production plan did Producs achieve on 2026-11-02?";
  const varianceQuestion = "What was the production variance for Producs on 2026-11-02?";
  assert.equal(requestedProductionKpiId(attainmentQuestion), "kpi.production.plan-attainment");
  assert.equal(requestedProductionKpiId(varianceQuestion), "kpi.production.variance");
  const attainment = ask(company.workspaceId, attainmentQuestion);
  const variance = ask(company.workspaceId, varianceQuestion);
  assert.match(attainment, /Producs — Production Plan Attainment/);
  assert.match(attainment, /Planned quantity 200/);
  assert.match(attainment, /Actual quantity 140/);
  assert.match(attainment, /Attainment 70%/);
  assert.match(attainment, /production\.csv/);
  assert.match(attainment, /row-2/);
  assert.doesNotMatch(attainment, /row-3|-60|widget\.csv|500/);
  assert.match(variance, /Producs — Production Variance/);
  assert.match(variance, /Planned quantity 200/);
  assert.match(variance, /Actual quantity 140/);
  assert.match(variance, /Variance -60/);
  assert.match(variance, /Actual Production − Planned Production/);
  assert.match(variance, /production\.csv/);
  assert.match(variance, /row-2/);
  assert.doesNotMatch(variance, /70%|widget\.csv|500|row-3/);
  assert.equal(requestedProductionKpiId("What is the production variance and plan attainment for Producs?"), "ambiguous");
  const ambiguous = ask(company.workspaceId, "What is the production variance and plan attainment for Producs?");
  assert.match(ambiguous, /Which KPI should I calculate/);
  assert.doesNotMatch(ambiguous, /70%|Variance -60/);
  assert.deepEqual(getCanonicalObject(company.workspaceId, producs.value.canonicalObjectId)?.sourceLinks, beforeLinks);
  assert.deepEqual(getCanonicalObjectKpiSelection(company.workspaceId, producs.value.canonicalObjectId), beforeSelection);
  const replaced = commitFile(company.workspaceId, REPLACEMENT, "production.csv", "production-replaced", "replace");
  const replacedVariance = ask(company.workspaceId, varianceQuestion);
  assert.match(replacedVariance, /Variance -100/);
  assert.doesNotMatch(replacedVariance, /Variance -60/);
  assert.equal(detachCanonicalDatasetSource({
    workspaceId: company.workspaceId,
    datasetId: replaced.sourceContextId,
    now: "2026-11-16T00:00:00.000Z",
  }).ok, true);
  const detached = ask(company.workspaceId, varianceQuestion);
  assert.match(detached, /confirmed link|No linked rows|not a confirmed Object link/);
  assert.doesNotMatch(detached, /Variance -100|Variance -60|70%/);
});

test("an unapproved Production Variance question does not substitute Plan Attainment", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NUA Variance Only", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  const producs = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "PRODUCT",
    displayName: "Producs",
    responsibility: "Meets the production plan",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(producs.ok, true);
  if (!producs.ok) return;
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  const production = commitFile(company.workspaceId, IN_PERIOD, "production.csv", "production-csv");
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    datasetId: production.sourceContextId,
    sourceKey: "Producs",
  }).ok, true);
  const reply = ask(company.workspaceId, "What was the production variance for Producs on 2026-11-02?");
  assert.match(reply, /Production Variance is not in the approved KPI selection/);
  assert.doesNotMatch(reply, /70%|Variance -60/);
});
