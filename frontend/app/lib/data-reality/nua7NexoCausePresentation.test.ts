/**
 * NUA-7 — a dated NexoCause observation uses the matching source row,
 * and a show request hands that investigation to Director.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { commitNexoCausePresentation } from "../director/nexoraSemanticPresentationDirector.ts";
import { historicalLensRange } from "../historical-truth/historicalTruthPresentation.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck, readManagerActiveDeckId, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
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
} from "../scene-org/canonicalCausalInvestigationDomain.ts";
import { resetCausalInvestigationDomainForTests } from "../scene-org/canonicalCausalInvestigationDomain.ts";
import { resolveCausalInvestigationEvidence } from "../scene-org/causalInvestigationEvidenceResolver.ts";
import {
  readCausalInvestigationUiSelection,
  resetCausalInvestigationUiSessionForTests,
  setCausalInvestigationUiStorageForTests,
} from "../scene-org/causalInvestigationUiSession.ts";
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
const DATED = `Date,Product,Planned_Production,Actual_Production
2026-11-01,Producs,120,100
2026-11-02,Producs,80,40
`;
const AMBIGUOUS = `Date,Product,Reading
2026-11-02,Producs,40
2026-11-02,Producs,100
`;
const EVIDENCE = "What evidence do we have about why Producs fell below plan?";
const SHOW = "Show the NexoCause investigation for Producs.";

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
  resetCausalInvestigationUiSessionForTests();
});

function isolate() {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  setCausalInvestigationUiStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetCausalInvestigationDomainForTests(storage);
  resetCausalInvestigationUiSessionForTests();
  setCausalInvestigationUiStorageForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

function turn(workspaceId: string, utterance: string) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: { ...runtime, focusedSubject: { id: "widget-focus", kind: "object", label: "Widget" } },
    catalog,
    advisorDataWorkspaceId: workspaceId,
    selectedPeriod: WEEK,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  });
}

function workspace(csv: string, periodLabel: string, fieldName = "Actual_Production") {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NUA Presentation", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const department = createManagerDeck({ workspaceId: company.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(department.ok, true);
  if (!department.ok) assert.fail("department deck was not created");
  assert.equal(selectManagerDeck(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).ok, true);
  const producs = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "PRODUCT",
    displayName: "Producs",
    responsibility: "Meets the production plan",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(producs.ok, true);
  if (!producs.ok) assert.fail("Producs was not created");
  assert.equal(assignCanonicalObjectToDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    deckId: department.value.deckId,
  }).ok, true);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: producs.value.canonicalObjectId,
    kpiIds: ["kpi.production.variance"],
  }).ok, true);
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
  const investigation = createCausalInvestigation({
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    title: "Producs below plan",
    problemStatement: "Producs finished below the production plan.",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) assert.fail("investigation was not created");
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
      fieldName,
    },
    periodLabel,
    measureName: "Actual Production",
    unit: "units",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(observation.ok, true, observation.ok ? "" : observation.reason);
  if (!observation.ok) assert.fail("observation was not created");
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
  if (!hypothesis.ok) assert.fail("hypothesis was not created");
  return {
    workspaceId: company.workspaceId,
    deckId: department.value.deckId,
    objectId: producs.value.canonicalObjectId,
    investigationId: investigation.value.investigationId,
    hypothesisId: hypothesis.value.hypothesisId,
    observationId: observation.value.observationId,
  };
}

test("a dated observation selects the November 2 row and a show request opens that investigation", () => {
  const fixture = workspace(DATED, "2026-11-02");
  const reading = resolveCausalInvestigationEvidence({
    workspaceId: fixture.workspaceId,
    deckId: fixture.deckId,
    investigationId: fixture.investigationId,
    hypothesisId: fixture.hypothesisId,
  });
  assert.equal(reading.status, "ready");
  if (reading.status !== "ready") return;
  assert.equal(reading.report.items[0]?.resolvedValue, "40");
  assert.equal(reading.report.items[0]?.recordId, "row-3");
  assert.equal(reading.report.evidenceSupportedCausal, false);
  const before = countWorkspaceCausalInvestigationRecords(fixture.workspaceId);
  const explained = turn(fixture.workspaceId, EVIDENCE);
  assert.match(explained.response, /Actual_Production 40/);
  assert.match(explained.response, /CSV row row-3/);
  assert.match(explained.response, /Variance -60/);
  assert.match(explained.response, /CSV rows row-2, row-3/);
  const dated = turn(fixture.workspaceId, "What evidence do we have about why Producs fell below plan on 2026-11-02?");
  assert.match(dated.response, /Actual_Production 40/);
  assert.match(dated.response, /CSV row row-3/);
  assert.match(dated.response, /Variance -40/);
  assert.equal(dated.directorPlan?.investigation ?? null, null);
  assert.match(explained.response, /does not establish a cause/);
  assert.match(explained.response, /Unverified hypothesis/);
  assert.match(explained.response, /Cause established: no/);
  assert.doesNotMatch(explained.response, /Actual_Production 100|Showing the NexoCause investigation/);
  assert.equal(explained.directorPlan?.investigation ?? null, null);
  assert.equal(readManagerActiveDeckId(fixture.workspaceId), NEXORA_EXECUTIVE_DECK_ID);
  const shown = turn(fixture.workspaceId, SHOW);
  assert.match(shown.response, /Showing the NexoCause investigation on Production/);
  assert.match(shown.response, /The Executive deck does not hold this investigation/);
  assert.match(shown.response, /Actual_Production 40/);
  assert.match(shown.response, /CSV row row-3/);
  assert.match(shown.response, new RegExp(fixture.investigationId));
  assert.match(shown.response, /Cause established: no/);
  assert.doesNotMatch(shown.response, /Actual_Production 100|I created/);
  assert.equal(shown.directorPlan?.intent, "SHOW_CONTEXT");
  assert.equal(shown.directorPlan?.investigation?.deckId, fixture.deckId);
  assert.equal(shown.directorPlan?.investigation?.investigationId, fixture.investigationId);
  assert.equal(shown.directorPlan?.investigation?.canonicalObjectId, fixture.objectId);
  assert.equal(commitNexoCausePresentation(fixture.workspaceId, shown.directorPlan!), true);
  assert.equal(readManagerActiveDeckId(fixture.workspaceId), fixture.deckId);
  const selection = readCausalInvestigationUiSelection(fixture.workspaceId, fixture.deckId);
  assert.equal(selection?.investigationId, fixture.investigationId);
  assert.equal(selection?.hypothesisId, fixture.hypothesisId);
  assert.equal(selection?.canonicalObjectId, fixture.objectId);
  assert.deepEqual(countWorkspaceCausalInvestigationRecords(fixture.workspaceId), before);
});

test("an ambiguous same-period match and a missing row withhold the observation value", () => {
  const ambiguous = workspace(AMBIGUOUS, "2026-11-02", "Reading");
  const ambiguousReading = resolveCausalInvestigationEvidence({
    workspaceId: ambiguous.workspaceId,
    deckId: ambiguous.deckId,
    investigationId: ambiguous.investigationId,
    hypothesisId: ambiguous.hypothesisId,
  });
  assert.equal(ambiguousReading.status, "ready");
  if (ambiguousReading.status !== "ready") return;
  assert.equal(ambiguousReading.report.items[0]?.resolvedValue, null);
  assert.equal(ambiguousReading.report.items[0]?.availability, "AMBIGUOUS_ROW");
  const ambiguousReply = turn(ambiguous.workspaceId, EVIDENCE);
  assert.match(ambiguousReply.response, /More than one row matches/);
  assert.match(ambiguousReply.response, /value is withheld/);
  assert.doesNotMatch(ambiguousReply.response, /Actual_Production 40|Actual_Production 100/);
  const ambiguousShow = turn(ambiguous.workspaceId, SHOW);
  assert.match(ambiguousShow.response, /More than one row matches/);
  assert.match(ambiguousShow.response, /value is withheld/);
  assert.equal(ambiguousShow.directorPlan?.investigation?.investigationId, ambiguous.investigationId);

  const missing = workspace(DATED, "2026-12-01");
  const missingReading = resolveCausalInvestigationEvidence({
    workspaceId: missing.workspaceId,
    deckId: missing.deckId,
    investigationId: missing.investigationId,
    hypothesisId: missing.hypothesisId,
  });
  assert.equal(missingReading.status, "ready");
  if (missingReading.status !== "ready") return;
  assert.equal(missingReading.report.items[0]?.resolvedValue, null);
  assert.equal(missingReading.report.items[0]?.availability, "PERIOD_UNMATCHED");
  const missingReply = turn(missing.workspaceId, SHOW);
  assert.match(missingReply.response, /No row for this source key falls in the observation period/);
  assert.match(missingReply.response, /value is withheld/);
  assert.doesNotMatch(missingReply.response, /Actual_Production 40|Actual_Production 100/);
  assert.equal(missingReply.directorPlan?.investigation?.investigationId, missing.investigationId);
});

test("several investigations ask one question and do not open a view", () => {
  const fixture = workspace(DATED, "2026-11-02");
  const second = createCausalInvestigation({
    workspaceId: fixture.workspaceId,
    deckId: fixture.deckId,
    title: "Producs material check",
    problemStatement: "A second investigation remains unresolved.",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const hypothesis = createCausalHypothesis({
    workspaceId: fixture.workspaceId,
    deckId: fixture.deckId,
    investigationId: second.value.investigationId,
    statement: "A second hypothesis is not selected.",
    canonicalObjectIds: [fixture.objectId],
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(hypothesis.ok, true);
  const before = countWorkspaceCausalInvestigationRecords(fixture.workspaceId);
  const shown = turn(fixture.workspaceId, SHOW);
  assert.match(shown.response, /more than one NexoCause investigation/);
  assert.match(shown.response, /Producs below plan/);
  assert.match(shown.response, /Producs material check/);
  assert.equal(shown.directorPlan?.investigation ?? null, null);
  assert.equal(commitNexoCausePresentation(fixture.workspaceId, shown.directorPlan ?? {
    intent: "NO_CHANGE",
    primaryTarget: null,
    targets: [],
    collection: null,
    relationship: null,
    framing: "PRESERVE",
    stageEffect: "NONE",
    currentStageMode: "OVERVIEW",
    desiredStageMode: "OVERVIEW",
    alreadySatisfied: true,
    mutationRequired: false,
    presentationRelevant: false,
    businessMutationAllowed: false,
    reason: "none",
    authority: "DIR:1/SemanticPresentationDirectorStageIntentFoundation",
    preservesConversationTruth: true,
  }), false);
  assert.equal(readManagerActiveDeckId(fixture.workspaceId), NEXORA_EXECUTIVE_DECK_ID);
  assert.deepEqual(countWorkspaceCausalInvestigationRecords(fixture.workspaceId), before);
});
