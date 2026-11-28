/**
 * NUA-6 — a cause question reads NexoCause evidence and leaves
 * the variance calculation on its existing path.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { historicalLensRange } from "../historical-truth/historicalTruthPresentation.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "./csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "./csvRealDataVerticalSlice.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  countWorkspaceCausalInvestigationRecords,
  createCausalHypothesis,
  createCausalInvestigation,
  createCausalObservation,
  resetCausalInvestigationDomainForTests,
} from "../scene-org/canonicalCausalInvestigationDomain.ts";
import {
  assignCanonicalObjectToDeck,
  associateCanonicalObjectSource,
  createCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const WEEK = historicalLensRange("week", "2026-11-02T12:00:00.000Z");
const PRODUCTION = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Producs,200,140
2026-10-01,Producs,50,25
`;
const CAUSE = "What evidence do we have about why Producs fell below its production plan in this period?";
const VARIANCE = "What was the production variance for Producs on 2026-11-02?";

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
  resetCausalInvestigationDomainForTests(null);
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
  resetCausalInvestigationDomainForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

function ask(workspaceId: string, utterance: string, focusedLabel = "Widget") {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: { ...runtime, focusedSubject: { id: "widget-focus", kind: "object", label: focusedLabel } },
    catalog,
    advisorDataWorkspaceId: workspaceId,
    selectedPeriod: WEEK,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  }).response;
}

test("NexoCause evidence stays separate from the measured variance", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NUA Cause", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const department = createManagerDeck({ workspaceId: company.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(department.ok, true);
  if (!department.ok) return;
  assert.equal(selectManagerDeck(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).ok, true);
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
  assert.equal(assignCanonicalObjectToDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    deckId: department.value.deckId,
  }).ok, true);
  assert.equal(assignCanonicalObjectToDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: widget.value.canonicalObjectId,
    deckId: department.value.deckId,
  }).ok, true);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment", "kpi.production.variance"],
  }).ok, true);
  const csv = PRODUCTION;
  const input = Object.freeze({
    workspaceId: company.workspaceId,
    fileName: "production.csv",
    fileSize: csv.length,
    csvText: csv,
    importId: "production-csv",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csv);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input, parse, structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: company.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  const source = committed.current!;
  for (const deckId of [NEXORA_EXECUTIVE_DECK_ID, department.value.deckId]) {
    assert.equal(assignManagerDatasetReference({
      workspaceId: company.workspaceId,
      deckId,
      datasetId: source.sourceContextId,
    }).ok, true);
  }
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    datasetId: source.sourceContextId,
    sourceKey: "Producs",
  }).ok, true);
  const before = ask(company.workspaceId, CAUSE);
  assert.match(before, new RegExp(producs.value.canonicalObjectId));
  assert.match(before, /no investigation/);
  assert.match(before, /department Deck/);
  assert.match(before, /Variance -60/);
  assert.match(before, /does not establish a cause/);
  assert.doesNotMatch(before, /Widget|row-3|Cause established: yes/);
  const investigation = createCausalInvestigation({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    title: "Producs below plan",
    problemStatement: "Producs finished below the production plan.",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) return;
  const other = createCausalInvestigation({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    title: "Widget output",
    problemStatement: "Widget output needs a separate investigation.",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(other.ok, true);
  if (!other.ok) return;
  const observation = createCausalObservation({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    investigationId: investigation.value.investigationId,
    statement: "Actual production for Producs on the requested day.",
    canonicalObjectId: producs.value.canonicalObjectId,
    datasetReference: {
      datasetId: source.sourceContextId,
      importId: source.importId,
      sourceKey: "Producs",
      fieldName: "Actual_Production",
    },
    periodLabel: "2026-11-02",
    measureName: "Actual Production",
    unit: "units",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(observation.ok, true, observation.ok ? "" : observation.reason);
  if (!observation.ok) return;
  const hypothesis = createCausalHypothesis({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    investigationId: investigation.value.investigationId,
    statement: "A material shortage reduced output.",
    observationIds: [observation.value.observationId],
    canonicalObjectIds: [producs.value.canonicalObjectId],
    assumptions: ["The shortage is only a hypothesis."],
    limitations: ["This record does not prove a cause."],
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(hypothesis.ok, true, hypothesis.ok ? "" : hypothesis.reason);
  if (!hypothesis.ok) return;
  const widgetHypothesis = createCausalHypothesis({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    investigationId: other.value.investigationId,
    statement: "Widget used a different material.",
    canonicalObjectIds: [widget.value.canonicalObjectId],
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(widgetHypothesis.ok, true, widgetHypothesis.ok ? "" : widgetHypothesis.reason);
  const records = countWorkspaceCausalInvestigationRecords(company.workspaceId);
  const reply = ask(company.workspaceId, CAUSE);
  assert.match(reply, new RegExp(producs.value.canonicalObjectId));
  assert.match(reply, /Variance -60/);
  assert.match(reply, /production\.csv/);
  assert.match(reply, /row-2/);
  assert.match(reply, new RegExp(investigation.value.investigationId));
  assert.match(reply, new RegExp(hypothesis.ok ? hypothesis.value.hypothesisId : "missing"));
  assert.match(reply, /Unverified hypothesis/);
  assert.match(reply, /A material shortage reduced output/);
  assert.match(reply, /Actual_Production 140/);
  assert.match(reply, /CURRENT/);
  assert.match(reply, new RegExp(observation.value.observationId));
  assert.match(reply, /Cause established: no/);
  assert.doesNotMatch(reply, /Widget output|different material|row-3|Cause established: yes/);
  assert.deepEqual(countWorkspaceCausalInvestigationRecords(company.workspaceId), records);
  const variance = ask(company.workspaceId, VARIANCE);
  assert.match(variance, /Production Variance/);
  assert.match(variance, /Variance -60/);
  assert.doesNotMatch(variance, /NexoCause|Unverified hypothesis|Cause established/);
});
