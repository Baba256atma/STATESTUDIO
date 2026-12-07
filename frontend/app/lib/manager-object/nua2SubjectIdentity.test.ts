/**
 * NUA-2 — Stage identity reaches the conversation entry point.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { projectCsvImportAsDecisionTheatreDataObject } from "../decision-theatre/nexoraDecisionTheatreDataObjectProjection.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { NexoraStageDataObjectInspection } from "../../executive/nex-mvp/stage/NexoraStageDataObjectInspection.tsx";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "../data-reality/csvRealDataVerticalSlice.ts";
import { projectManagerObjectConversationalSubjects } from "./managerObjectCatalog.ts";
import { activateManagerObjectFromClick, createEmptyManagerObjectSession } from "./managerObjectActive.ts";
import { followUpSubjectReference, stageAskNexoraRequest, stageParticipantFocusId } from "./nexoraSubjectReference.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  focusSuppliedInteractionSubject,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  createCanonicalObject,
  deleteCanonicalObject,
  getCanonicalObject,
  presentCanonicalObjectForStage,
  renameCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const PRODUCTION = `Date,Product,Planned_Production,Actual_Production
2026-11-01,Producs,120,100
2026-11-02,Producs,80,40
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

function workspace(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  setActiveWorkspace(created.workspaceId);
  return created.workspaceId;
}

function object(workspaceId: string, displayName: string, objectType: "PRODUCT" | "ORGANIZATION_UNIT" = "PRODUCT") {
  const created = createCanonicalObject({
    workspaceId,
    objectType,
    displayName,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(created.ok, true, created.ok ? "" : created.reason);
  return created.ok ? created.value : null;
}

function commit(workspaceId: string, fileName: string) {
  const csvText = PRODUCTION;
  const input = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId: fileName,
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, fileName),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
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

function ask(input: {
  workspaceId: string;
  utterance: string;
  reference?: ReturnType<typeof stageAskNexoraRequest>["reference"] | null;
  focusedId?: string | null;
  focusedLabel?: string | null;
  activeObjectId?: string | null;
}) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  const focused = input.focusedId
    ? focusSuppliedInteractionSubject(runtime, {
      id: input.focusedId,
      kind: "object",
      label: input.focusedLabel ?? input.focusedId,
    })
    : {
      ...runtime,
      focusedSubject: { id: "executive-overview", kind: "object" as const, label: "Executive Overview" },
    };
  const session = input.activeObjectId
    ? activateManagerObjectFromClick(createEmptyManagerObjectSession(), input.activeObjectId)
    : createEmptyManagerObjectSession();
  return executeNexoraConversationalExperience({
    utterance: input.utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: focused,
    catalog,
    advisorDataWorkspaceId: input.workspaceId,
    subjectReference: input.reference ?? null,
    previousManagerObjectSession: session,
    messageIdSeed: input.utterance,
  });
}

test("Ask Nexora on an organizational card carries the canonical Object into the reply", () => {
  isolate();
  const workspaceId = workspace("NUA Object Card");
  const created = object(workspaceId, "Producs");
  assert.ok(created);
  const before = getCanonicalObjectKpiSelection(workspaceId, created.canonicalObjectId);
  const participant = presentCanonicalObjectForStage(created);
  const html = renderToStaticMarkup(React.createElement(NexoraStageDataObjectInspection, {
    dataObject: participant,
    onRemoveFromStage: () => undefined,
    onOpenDataRail: () => undefined,
    onAskNexora: () => undefined,
  }));
  assert.match(html, /data-testid="nexora-stage-data-object-ask"/);
  assert.match(html, /data-source-type="organizational-object"/);
  assert.equal(html.includes("Explain this data source."), false);
  const request = stageAskNexoraRequest(participant);
  assert.equal(request.reference.kind, "organizational-object");
  assert.equal(request.reference.canonicalObjectId, created.canonicalObjectId);
  assert.equal(request.utterance, "Explain Producs.");
  const result = ask({ workspaceId, utterance: request.utterance, reference: request.reference });
  assert.match(result.response, /Producs is a PRODUCT Object in this Workspace/);
  assert.equal(result.response.includes("this data source"), false);
  assert.equal(result.response.includes("couldn't find a clear match"), false);
  assert.equal(result.nextRuntimeState.focusedSubject?.id, "executive-overview");
  assert.equal(getCanonicalObjectKpiSelection(workspaceId, created.canonicalObjectId), before);
  assert.equal(getCanonicalObject(workspaceId, created.canonicalObjectId)?.displayName, "Producs");
});

test("Ask Nexora on a CSV card keeps that source when another filename contains it", () => {
  isolate();
  const workspaceId = workspace("NUA Overlapping CSV");
  const production = commit(workspaceId, "production.csv");
  const nf05 = commit(workspaceId, "nf05_production.csv");
  const referenceFor = (source: typeof production) => Object.freeze({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    kind: "data-source" as const,
    canonicalObjectId: null,
    sourceId: source.sourceContextId,
    label: source.prepared.fileName,
    intent: "explain" as const,
  });
  const productionAnswer = ask({
    workspaceId,
    utterance: "Explain production.csv.",
    reference: referenceFor(production),
  });
  assert.match(productionAnswer.response, /production\.csv is ready/);
  assert.equal(productionAnswer.response.includes("nf05_production.csv"), false);
  assert.equal(productionAnswer.response.includes("matches more than one source"), false);
  const nf05Answer = ask({
    workspaceId,
    utterance: "Explain nf05_production.csv.",
    reference: referenceFor(nf05),
  });
  assert.match(nf05Answer.response, /nf05_production\.csv is ready/);
  assert.equal(nf05Answer.response.includes("matches more than one source"), false);
  const typed = ask({ workspaceId, utterance: "Explain production.csv." });
  assert.match(typed.response, /production\.csv is ready/);
  assert.equal(typed.response.includes("nf05_production.csv"), false);
  assert.equal(typed.response.includes("matches more than one source"), false);
  commit(workspaceId, "west_data.csv");
  commit(workspaceId, "east_data.csv");
  const fuzzy = ask({ workspaceId, utterance: "Explain data.csv." });
  assert.match(fuzzy.response, /matches more than one source/);
});

test("Ask Nexora on a CSV card explains that source", () => {
  isolate();
  const workspaceId = workspace("NUA Source Card");
  const production = commit(workspaceId, "production.csv");
  commit(workspaceId, "notes.csv");
  const participant = projectCsvImportAsDecisionTheatreDataObject(production);
  const request = stageAskNexoraRequest(participant);
  assert.equal(request.reference.kind, "data-source");
  assert.equal(request.reference.sourceId, production.sourceContextId);
  const result = ask({ workspaceId, utterance: request.utterance, reference: request.reference });
  assert.match(result.response, /production\.csv/);
  assert.equal(result.response.includes("notes.csv"), false);
  assert.equal(result.response.includes("couldn't find a clear match"), false);
});

test("a later Stage selection replaces the Object used for it and its KPIs", () => {
  isolate();
  const workspaceId = workspace("NUA Continuity");
  const alpha = object(workspaceId, "Alpha");
  const beta = object(workspaceId, "Beta", "ORGANIZATION_UNIT");
  assert.ok(alpha && beta);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: beta.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  const first = ask({
    workspaceId,
    utterance: "Explain it.",
    focusedId: alpha.canonicalObjectId,
    focusedLabel: "Alpha",
    activeObjectId: alpha.canonicalObjectId,
  });
  assert.match(first.response, /Alpha is a PRODUCT Object/);
  assert.equal(first.response.includes("Beta"), false);
  const second = ask({
    workspaceId,
    utterance: "What are its KPIs?",
    focusedId: beta.canonicalObjectId,
    focusedLabel: "Beta",
    activeObjectId: beta.canonicalObjectId,
  });
  assert.match(second.response, /Approved KPIs for Beta: Production Plan Attainment/);
  assert.equal(second.response.includes("Alpha"), false);
  assert.equal(stageParticipantFocusId(presentCanonicalObjectForStage(beta)), beta.canonicalObjectId);
});

test("an explicit Object name takes precedence over the selected Object", () => {
  isolate();
  const workspaceId = workspace("NUA Precedence");
  const alpha = object(workspaceId, "Alpha");
  const beta = object(workspaceId, "Beta");
  assert.ok(alpha && beta);
  const result = ask({
    workspaceId,
    utterance: "Explain Beta.",
    focusedId: alpha.canonicalObjectId,
    focusedLabel: "Alpha",
    activeObjectId: alpha.canonicalObjectId,
  });
  assert.match(result.response, /Beta is a PRODUCT Object/);
  assert.equal(result.response.includes("Alpha"), false);
});

test("a renamed Object keeps its canonical identity", () => {
  isolate();
  const workspaceId = workspace("NUA Rename");
  const created = object(workspaceId, "Producs");
  assert.ok(created);
  const request = stageAskNexoraRequest(presentCanonicalObjectForStage(created));
  assert.equal(renameCanonicalObject({
    workspaceId,
    canonicalObjectId: created.canonicalObjectId,
    displayName: "Finished Goods",
  }).ok, true);
  const result = ask({ workspaceId, utterance: request.utterance, reference: request.reference });
  assert.match(result.response, /Finished Goods is a PRODUCT Object/);
  assert.equal(result.response.includes("Producs is a"), false);
});

test("workspace change, deletion, and a missing source are not reused", () => {
  isolate();
  const first = workspace("NUA Workspace A");
  const second = workspace("NUA Workspace B");
  const created = object(first, "Producs");
  assert.ok(created);
  const request = stageAskNexoraRequest(presentCanonicalObjectForStage(created));
  const switched = ask({ workspaceId: second, utterance: request.utterance, reference: request.reference });
  assert.match(switched.response, /no longer available/);
  assert.equal(switched.response.includes("PRODUCT Object"), false);
  const removed = ask({
    workspaceId: first,
    utterance: "Explain it.",
    focusedId: created.canonicalObjectId,
    activeObjectId: created.canonicalObjectId,
  });
  assert.match(removed.response, /Producs is a PRODUCT Object/);
  assert.equal(deleteCanonicalObject({ workspaceId: first, canonicalObjectId: created.canonicalObjectId }).ok, true);
  const afterDelete = ask({
    workspaceId: first,
    utterance: "Explain it.",
    focusedId: created.canonicalObjectId,
    activeObjectId: created.canonicalObjectId,
  });
  assert.match(afterDelete.response, /no longer available/);
  const missingSource = ask({
    workspaceId: first,
    utterance: "Explain production.csv.",
    reference: {
      workspaceId: first,
      kind: "data-source",
      sourceId: "csv:missing:production",
      label: "production.csv",
      intent: "explain",
    },
  });
  assert.match(missingSource.response, /no longer available/);
});

test("Show names the canonical Object without turning an explanation into a focus change", () => {
  isolate();
  const workspaceId = workspace("NUA Show");
  const created = object(workspaceId, "Producs");
  assert.ok(created);
  const shown = ask({ workspaceId, utterance: "Show Producs." });
  assert.equal(shown.nextRuntimeState.focusedSubject?.id, created.canonicalObjectId);
  assert.equal(shown.nextRuntimeState.focusedSubject?.label, "Producs");
  assert.equal(shown.shouldCommitRuntime, true);
  const explained = ask({ workspaceId, utterance: "Explain Producs." });
  assert.match(explained.response, /Producs is a PRODUCT Object/);
  assert.equal(explained.nextRuntimeState.focusedSubject?.id, "executive-overview");
  assert.equal(explained.shouldCommitRuntime, false);
});

test("two Objects with the same name ask for one clarification", () => {
  isolate();
  const workspaceId = workspace("NUA Ambiguous");
  const first = object(workspaceId, "Producs");
  const second = object(workspaceId, "Producs");
  assert.ok(first && second);
  const result = ask({ workspaceId, utterance: "Explain Producs." });
  assert.match(result.response, /More than one Object/);
  assert.match(result.response, new RegExp(first.canonicalObjectId));
  assert.match(result.response, new RegExp(second.canonicalObjectId));
  assert.equal(result.response.includes("PRODUCT Object in this Workspace."), false);
});

test("Data Explorer Ask Nexora answers the clicked source and a source follow-up keeps it", () => {
  isolate();
  const workspaceId = workspace("NUA Source Ask");
  const focused = object(workspaceId, "Plant Cell", "ORGANIZATION_UNIT");
  const source = commit(workspaceId, "production.csv");
  assert.ok(focused);
  const reference = Object.freeze({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    kind: "data-source" as const,
    canonicalObjectId: null,
    sourceId: source.sourceContextId,
    label: "production.csv",
    intent: "explain" as const,
  });
  const explained = ask({
    workspaceId,
    utterance: "Explain production.csv.",
    reference,
    focusedId: focused.canonicalObjectId,
    focusedLabel: "Plant Cell",
  });
  assert.match(explained.response, /production\.csv/);
  assert.doesNotMatch(explained.response, /Plant Cell is a/);
  assert.equal(explained.shouldCommitRuntime, false);
  const followUp = followUpSubjectReference({
    utterance: "What fields are confirmed in this source?",
    remembered: reference,
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  });
  assert.equal(followUp?.sourceId, source.sourceContextId);
  const fields = ask({
    workspaceId,
    utterance: "What fields are confirmed in this source?",
    reference: followUp,
    focusedId: focused.canonicalObjectId,
    focusedLabel: "Plant Cell",
  });
  assert.match(fields.response, /Confirmed fields in production\.csv/);
  assert.match(fields.response, /Date|Planned production|Actual production/i);
  assert.doesNotMatch(fields.response, /Plant Cell/);
  const department = createManagerDeck({ workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(department.ok, true);
  if (!department.ok) return;
  assert.equal(followUpSubjectReference({
    utterance: "What fields are confirmed in this source?",
    remembered: reference,
    workspaceId,
    deckId: department.value.deckId,
  }), null);
  const other = workspace("NUA Source Other");
  assert.equal(followUpSubjectReference({
    utterance: "What fields are confirmed in this source?",
    remembered: reference,
    workspaceId: other,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  }), null);
  assert.equal(followUpSubjectReference({
    utterance: "What fields are confirmed in this source?",
    remembered: null,
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  }), null);
});
