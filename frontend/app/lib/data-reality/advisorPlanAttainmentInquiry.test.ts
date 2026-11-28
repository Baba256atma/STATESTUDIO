/**
 * Object plan-attainment questions through the conversation entry point.
 * Fixture quantities are not a manager company's records.
 */
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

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
import {
  answerAdvisorDataInquiry,
  classifyAdvisorDataConversation,
} from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  createCanonicalObject,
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
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import {
  commitPreparedCsvRealDataImport,
  csvImportCandidateId,
  saveCsvImportCandidate,
  resetCsvRealDataImportStoreForTests,
} from "./csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
} from "./csvRealDataVerticalSlice.ts";

const QUESTION = "What percentage of its production plan did Producs achieve during the selected week? Show the planned and actual quantities and the CSV rows you used. If you can’t calculate it, tell me what data or mapping is missing.";
const WITHOUT_ROWS = "What percentage of its production plan did Producs achieve during the selected week? If you can’t calculate it, tell me what data or mapping is missing.";
const WITHOUT_FALLBACK = "What percentage of its production plan did Producs achieve during the selected week? Show the planned and actual quantities and the CSV rows you used.";
const CAPABILITY = "What KPIs can you calculate?";
const WEEK = historicalLensRange("week", "2026-11-02T12:00:00.000Z");
const PRODUCTION = `Date,Product,Planned_Production,Actual_Production
2026-11-01,Producs,120,100
2026-11-02,Producs,80,40
2026-10-01,Producs,50,25
`;
/** A second committed file. The existing import refuses two products in one CSV. */
const OTHER_PRODUCT = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Widget,500,400
`;
const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
const subjects = projectManagerObjectConversationalSubjects(catalog);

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
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

function commitProduction(workspaceId: string, csvText: string, fileName: string, importId: string) {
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
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  ensureManagerExecutiveDeck(workspaceId);
  assert.equal(assignManagerDatasetReference({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  }).ok, true);
  return committed.current!;
}

function pendingFile(workspaceId: string) {
  const fileName = "pending-notes.csv";
  const csvText = "Note,Amount\nhello,1\n";
  const saved = saveCsvImportCandidate({
    workspaceId,
    candidateId: csvImportCandidateId(workspaceId, fileName),
    fileName,
    status: "mapping",
    input: {
      workspaceId,
      fileName,
      fileSize: csvText.length,
      csvText,
      importId: "pending-notes",
      importedAt: "2026-11-16T00:00:00.000Z",
    },
    parse: null,
    mapping: null,
    prepared: null,
    error: null,
    replacementSourceContextId: null,
  });
  assert.equal(saved.saved, true, saved.reason);
  return saved.candidate.candidateId;
}

function objectNamed(workspaceId: string, displayName: string) {
  const created = createCanonicalObject({
    workspaceId,
    objectType: "PRODUCT",
    displayName,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(created.ok, true, created.ok ? "" : created.reason);
  return created.ok ? created.value : null;
}

function approvePlan(workspaceId: string, canonicalObjectId: string) {
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  });
  assert.equal(saved.ok, true, saved.ok ? "" : saved.reason);
}

function ask(workspaceId: string, utterance: string, sourceContextId: string | null, period = WEEK) {
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: subjects,
    runtimeState: {
      ...runtime,
      focusedSubject: { id: "executive-overview", kind: "object", label: "Executive Overview" },
    },
    catalog,
    advisorDataWorkspaceId: workspaceId,
    selectedPeriod: period,
    previousManagerObjectSession: sourceContextId
      ? {
          ...createEmptyManagerObjectSession(),
          advisorDataDialogue: {
            sourceContextId,
            fieldColumn: null,
            listedSourceContextIds: [sourceContextId],
          },
        }
      : createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  }).response;
}

test("a production-plan question keeps its KPI intent around the capability clause", () => {
  assert.equal(classifyAdvisorDataConversation(QUESTION), "production-performance");
  assert.equal(classifyAdvisorDataConversation(WITHOUT_ROWS), "production-performance");
  assert.equal(classifyAdvisorDataConversation(WITHOUT_FALLBACK), "production-performance");
  assert.equal(classifyAdvisorDataConversation("What percent of its production plan did Line A achieve this week?"), "production-performance");
  assert.equal(classifyAdvisorDataConversation(CAPABILITY), "analytical-capability");
  assert.equal(classifyAdvisorDataConversation("Can you calculate a KPI from this file?"), "analytical-capability");
});

test("the original question calculates the linked week and ignores the pending CSV", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Plan Attainment Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  const imported = commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "plan-attainment");
  commitProduction(workspace.workspaceId, OTHER_PRODUCT, "widget-fixture.csv", "widget-product");
  const pendingId = pendingFile(workspace.workspaceId);
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.canonicalObjectId,
    datasetId: imported.sourceContextId,
    sourceKey: "Producs",
  }).ok, true);
  const before = getCanonicalObject(workspace.workspaceId, object.canonicalObjectId);
  const selection = getCanonicalObjectKpiSelection(workspace.workspaceId, object.canonicalObjectId);
  for (const bound of [null, pendingId]) {
    const response = ask(workspace.workspaceId, QUESTION, bound);
    assert.match(response, /Producs/);
    assert.match(response, /Production Plan Attainment/);
    assert.match(response, new RegExp(WEEK!.from));
    assert.match(response, new RegExp(WEEK!.to));
    assert.match(response, /Planned quantity 200/);
    assert.match(response, /Actual quantity 140/);
    assert.match(response, /Attainment 70%/);
    assert.match(response, /production-fixture\.csv/);
    assert.match(response, /row-2, row-3/);
    assert.doesNotMatch(response, /row-4|pending-notes\.csv|widget-fixture\.csv|Executive Overview/);
    assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, object.canonicalObjectId)?.kpiIds.join(), selection?.kpiIds.join());
    assert.deepEqual(getCanonicalObject(workspace.workspaceId, object.canonicalObjectId)?.sourceLinks, before?.sourceLinks);
  }
  const shortened = ask(workspace.workspaceId, WITHOUT_ROWS, pendingId);
  assert.match(shortened, /Attainment 70%/);
  assert.match(ask(workspace.workspaceId, WITHOUT_FALLBACK, null), /Attainment 70%/);
});

test("the same rows without an Object link explain the missing mapping", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Missing Link Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "missing-link");
  const pendingId = pendingFile(workspace.workspaceId);
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  for (const bound of [null, pendingId]) {
    const response = ask(workspace.workspaceId, QUESTION, bound);
    assert.match(response, /Producs/);
    assert.match(response, /confirmed link/);
    assert.match(response, /product text/);
    assert.match(response, /no manager control that confirms an entire production file/);
    assert.match(response, /production-fixture\.csv/);
    assert.doesNotMatch(response, /70%|Attainment|pending-notes\.csv/);
  }
});

test("a selected week without boundaries asks for dates and does not read the file span", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Undated Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  const imported = commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "undated");
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.canonicalObjectId,
    datasetId: imported.sourceContextId,
    sourceKey: "Producs",
  });
  const response = ask(workspace.workspaceId, QUESTION, null, null);
  assert.match(response, /start and end dates of the selected week/);
  assert.doesNotMatch(response, /70%|2026-11-01 through 2026-11-02/);
});

test("a zero plan stays unavailable instead of becoming a percentage", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Zero Plan Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  const csv = "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Producs,0,10\n";
  const imported = commitProduction(workspace.workspaceId, csv, "zero-plan.csv", "zero-plan");
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.canonicalObjectId,
    datasetId: imported.sourceContextId,
    sourceKey: "Producs",
  });
  const response = ask(workspace.workspaceId, QUESTION, null);
  assert.match(response, /Planned quantity 0/);
  assert.match(response, /Actual quantity 10/);
  assert.match(response, /greater than zero/);
  assert.doesNotMatch(response, /Attainment \d/);
});

test("an unreviewed or unapproved KPI is not calculated", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Unapproved Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  const imported = commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "unapproved");
  const unreviewed = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(unreviewed);
  associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: unreviewed.canonicalObjectId,
    datasetId: imported.sourceContextId,
    sourceKey: "Producs",
  });
  const unseen = ask(workspace.workspaceId, QUESTION, null);
  assert.match(unseen, /has not been reviewed/);
  assert.doesNotMatch(unseen, /70%/);
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, unreviewed.canonicalObjectId), null);
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: unreviewed.canonicalObjectId,
    kpiIds: ["kpi.production.variance"],
  });
  assert.equal(saved.ok, true);
  const unapproved = ask(workspace.workspaceId, QUESTION, null);
  assert.match(unapproved, /not in the approved KPI selection/);
  assert.doesNotMatch(unapproved, /70%/);
});

test("an ambiguous Object name asks one clarification", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Ambiguous Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  setActiveWorkspace(workspace.workspaceId);
  const first = objectNamed(workspace.workspaceId, "Producs");
  const second = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(first && second);
  const response = ask(workspace.workspaceId, QUESTION, null);
  assert.match(response, /Which Object should I use/);
  assert.match(response, new RegExp(first.canonicalObjectId));
  assert.match(response, new RegExp(second.canonicalObjectId));
  assert.doesNotMatch(response, /70%/);
});

test("two linked sources are not combined", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Two Source Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  const first = commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "source-a");
  const secondCsv = "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Producs,10,10\n";
  const second = commitProduction(workspace.workspaceId, secondCsv, "other-production.csv", "source-b");
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  for (const imported of [first, second]) {
    assert.equal(associateCanonicalObjectSource({
      workspaceId: workspace.workspaceId,
      canonicalObjectId: object.canonicalObjectId,
      datasetId: imported.sourceContextId,
      sourceKey: "Producs",
    }).ok, true);
  }
  const response = ask(workspace.workspaceId, QUESTION, null);
  assert.match(response, /Which source should I use/);
  assert.match(response, /production-fixture\.csv/);
  assert.match(response, /other-production\.csv/);
  assert.doesNotMatch(response, /70%|210/);
});

test("a generic capability question does not become plan attainment", () => {
  isolate();
  const workspace = createManagerWorkspaceFromEntry({ name: "Capability Fixture", kind: "BUSINESS" });
  assert.ok(workspace);
  commitProduction(workspace.workspaceId, PRODUCTION, "production-fixture.csv", "capability");
  const object = objectNamed(workspace.workspaceId, "Producs");
  assert.ok(object);
  approvePlan(workspace.workspaceId, object.canonicalObjectId);
  const response = ask(workspace.workspaceId, CAPABILITY, null);
  assert.match(response, /From confirmed fields I can calculate|cannot calculate a business-valid KPI/);
  assert.doesNotMatch(response, /Attainment 70%|Production Plan Attainment/);
  const direct = answerAdvisorDataInquiry({
    workspaceId: workspace.workspaceId,
    utterance: CAPABILITY,
  });
  assert.equal(direct?.diagnostics?.dataConversationIntent, "analytical-capability");
  assert.match(direct?.text ?? "", /From confirmed fields I can calculate|cannot calculate a business-valid KPI/);
});
