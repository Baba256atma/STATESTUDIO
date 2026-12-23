/**
 * NF-02 — Advisor calls the real NF-01 admission function and does not
 * execute an unimplemented capability.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "../data-reality/csvRealDataVerticalSlice.ts";
import { defineNexoBarsRecipe } from "../dth-exp/dthExpNexoFamilyRecipes.ts";
import { selectNexoraDirectorNexoFamily } from "../dth-exp/dthExpSelectDirectorNexoFamily.ts";
import { DTH_EXP_NEXO_FAMILY_BOUNDARY } from "../dth-exp/dthExpNexoFamilyBoundary.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { answerAdvisorDataInquiry, emptyAdvisorDataDialogue } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  createCanonicalObject,
  deleteCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { listManagerDecisions } from "../scene-org/canonicalDecisionDomain.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { listNexoFamilyCapabilities } from "./nexoFamilyBoundary.ts";
import { buildNexoFamilyAdvisorContext, nexoFamilyExecutionRemainsClosed } from "./nexoFamilyAdvisorRoute.ts";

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

function inquire(workspaceId: string, utterance: string, routing = buildNexoFamilyAdvisorContext({ workspaceId })) {
  return answerAdvisorDataInquiry({
    workspaceId,
    utterance,
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: routing,
  });
}

test("NF02-T01 T02 T11 an Advisor Pareto request reaches admission without findings", () => {
  isolate();
  const workspace = company("NF02 Pareto");
  const direct = inquire(workspace.workspaceId, "Which products contribute most to our defective units?");
  assert.equal(direct?.nexoFamilyRoute?.admissionCalled, true);
  assert.equal(direct?.nexoFamilyRoute?.capabilityId, "NexoPareto");
  assert.equal(direct?.nexoFamilyRoute?.executionSucceeded, false);
  assert.equal(direct?.nexoFamilyRoute?.executionStatus, "unsupported");
  assert.ok(direct?.nexoFamilyRoute?.limitations.includes("missing-evidence"));
  assert.match(direct?.text ?? "", /Select a confirmed measure|confirmed defective-unit|Product categories/);
  assert.match(direct?.text ?? "", /No ranking or percentage was calculated/);
  assert.doesNotMatch(direct?.text ?? "", /\d+%/);
  assert.doesNotMatch(direct?.text ?? "", /NexoPareto|admission|did not invent findings/);
  const spoken = ask(workspace.workspaceId, "Which products contribute most to our defective units?");
  assert.match(spoken, /Select a confirmed measure|confirmed defective-unit|Product categories/);
  assert.match(spoken, /No ranking or percentage was calculated/);
  assert.doesNotMatch(spoken, /\d+%/);
  assert.doesNotMatch(spoken, /NexoPareto|admission|did not invent findings/);
});

test("NF02-T03 T04 ordinary and KPI inquiries stay on their existing routes", () => {
  isolate();
  const workspace = company("NF02 KPI");
  const attainment = inquire(workspace.workspaceId, "What is the production plan attainment for this week?");
  assert.equal(attainment?.nexoFamilyRoute, undefined);
  assert.doesNotMatch(attainment?.text ?? "", /NexoTime|NexoPareto|did not run it/);
  assert.doesNotMatch(ask(workspace.workspaceId, "What is the production plan attainment for this week?"), /NexoTime|NexoPareto|did not run it/);
  const explain = inquire(workspace.workspaceId, "Explain this data source.");
  assert.equal(explain?.nexoFamilyRoute, undefined);
  const compare = inquire(workspace.workspaceId, "Compare the two plants.");
  assert.equal(compare?.nexoFamilyRoute, undefined);
});

test("NF02-T05 T06 T07 T18 selected identity, data source, and foreign workspace stay distinct", () => {
  isolate();
  const left = company("NF02 Left");
  const right = company("NF02 Right");
  const created = createCanonicalObject({ workspaceId: left.workspaceId, objectType: "ORGANIZATION_UNIT", displayName: "Packaging" });
  const foreign = createCanonicalObject({ workspaceId: right.workspaceId, objectType: "ORGANIZATION_UNIT", displayName: "Foreign Press" });
  assert.equal(created.ok && foreign.ok, true);
  if (!created.ok || !foreign.ok) return;
  const selected = inquire(left.workspaceId, "Which products contribute most to defects?", buildNexoFamilyAdvisorContext({
    workspaceId: left.workspaceId,
    focusedSubject: { id: created.value.canonicalObjectId, kind: "object", label: "Packaging" },
  }));
  assert.equal(selected?.nexoFamilyRoute?.canonicalObjectId, created.value.canonicalObjectId);
  const data = inquire(left.workspaceId, "Which products contribute most to defects?", buildNexoFamilyAdvisorContext({
    workspaceId: left.workspaceId,
    subjectReference: {
      workspaceId: left.workspaceId,
      kind: "data-source",
      sourceId: "csv:left:orders",
      label: "orders.csv",
    },
  }));
  assert.equal(data?.nexoFamilyRoute?.canonicalObjectId, null);
  assert.equal(data?.nexoFamilyRoute?.dataObjectId, "csv:left:orders");
  assert.match(data?.text ?? "", /stays a Dataset/);
  assert.doesNotMatch(data?.text ?? "", /csv:left:orders|canonical Object/);
  const crossed = inquire(left.workspaceId, "Which products contribute most to defects for Foreign Press?");
  assert.ok(crossed?.nexoFamilyRoute?.limitations.includes("cross-workspace-object"));
  assert.equal(crossed?.nexoFamilyRoute?.executionSucceeded, false);
  const stale = inquire(right.workspaceId, "Analyze recurring performance patterns.", buildNexoFamilyAdvisorContext({
    workspaceId: right.workspaceId,
    focusedSubject: { id: created.value.canonicalObjectId, kind: "object", label: "Packaging" },
  }));
  assert.equal(stale?.nexoFamilyRoute?.canonicalObjectId, null);
  assert.match(stale?.text ?? "", /did not reuse it/);
});

test("NF02-T08 T09 T10 T19 deck, KPI, and meaning checks stay inside admission", () => {
  isolate();
  const workspace = company("NF02 Deck");
  const finance = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(finance.ok, true);
  if (!finance.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, finance.value.deckId).ok, true);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Payables",
    deckId: finance.value.deckId,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const denied = inquire(workspace.workspaceId, "Which products contribute most to defects csv:other:secret?");
  assert.ok(denied?.nexoFamilyRoute?.limitations.includes("unauthorized-dataset"));
  assert.doesNotMatch(denied?.text ?? "", /secret row|4242/);
  const csvText = "Invoice Id,Payable Account,Due Date,Full Settlement Date,Invoice Amount,Amount Paid,Payment Date,Currency,Payable Balance,Payable Balance Date\nINV-1,Payables,2026-03-10,2026-03-09,100,100,2026-03-09,CAD,0,2026-03-31\n";
  const importInput = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "payables.csv",
    fileSize: csvText.length,
    csvText,
    importId: "import-nf02",
    importedAt: "2026-03-31T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(importInput, interpretCsvSemantics({
    input: importInput,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "payables.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-03-31T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  const datasetId = committed.current?.sourceContextId ?? "";
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: finance.value.deckId,
    datasetId,
  }).ok, true);
  const allowed = inquire(workspace.workspaceId, `Which products contribute most to defects ${datasetId}`);
  assert.equal(allowed?.nexoFamilyRoute?.limitations.includes("unauthorized-dataset"), false);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  const unapproved = inquire(workspace.workspaceId, "Which products contribute most to defects using kpi.not-saved?", buildNexoFamilyAdvisorContext({
    workspaceId: workspace.workspaceId,
    focusedSubject: { id: created.value.canonicalObjectId, kind: "object", label: "Payables" },
  }));
  assert.ok(unapproved?.nexoFamilyRoute?.limitations.includes("unapproved-kpi"));
  assert.deepEqual(getCanonicalObjectKpiSelection(workspace.workspaceId, created.value.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
  const meaning = inquire(workspace.workspaceId, "Which products contribute most to defects and reinterpret the confirmed meaning?");
  assert.ok(meaning?.nexoFamilyRoute?.limitations.includes("meaning-authority"));
  const otherDeck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Shipping", kind: "DEPARTMENT" });
  assert.equal(otherDeck.ok, true);
  if (!otherDeck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, otherDeck.value.deckId).ok, true);
  const moved = inquire(workspace.workspaceId, `Which products contribute most to defects ${datasetId}`);
  assert.ok(moved?.nexoFamilyRoute?.limitations.includes("unauthorized-dataset"));
  assert.equal(listManagerDecisions(workspace.workspaceId, finance.value.deckId).length, 0);
});

test("NF02-T12 T13 T16 T17 T21 T22 T23 ambiguous, Director, Cause, Demo, and Sync stay closed", () => {
  isolate();
  assert.equal(nexoFamilyExecutionRemainsClosed(), true);
  assert.equal(listNexoFamilyCapabilities().length, 13);
  assert.equal(DTH_EXP_NEXO_FAMILY_BOUNDARY.calculatesKpi, false);
  const ambiguous = inquire("workspace-a", "Compare performance between products and analyze recurring performance patterns.");
  assert.equal(ambiguous?.nexoFamilyRoute?.admissionCalled, false);
  assert.match(ambiguous?.text ?? "", /will not choose/);
  const cause = inquire("workspace-a", "Why did production performance decline?");
  assert.equal(cause?.nexoFamilyRoute, undefined);
  assert.match(cause?.text ?? "", /does not establish a cause/);
  assert.doesNotMatch(cause?.text ?? "", /I did not create one|investigation has been created/i);
  const demo = inquire(DEMO_WORKSPACE_ID, "Run a NexoCause analysis.");
  assert.match(demo?.text ?? "", /protected Demo/);
  assert.equal(demo?.nexoFamilyRoute?.executionSucceeded, false);
  const executive = inquire("workspace-a", "Run a NexoCause analysis.", {
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    canonicalObjectId: null,
    dataObjectId: null,
    previousObjectRejected: false,
    selectedPeriod: null,
  });
  assert.match(executive?.text ?? "", /Executive deck/);
  const sync = inquire("workspace-a", "Synchronize the external data source.");
  assert.equal(sync?.nexoFamilyRoute?.capabilityId, "NexoSync");
  assert.ok(sync?.nexoFamilyRoute?.limitations.includes("synchronization-not-enabled"));
  assert.match(sync?.text ?? "", /did not synchronize/);
  const director = selectNexoraDirectorNexoFamily({ managementNeed: "MAGNITUDE_COMPARISON" });
  assert.equal(director.supportState, "supported");
  assert.equal(director.writesDecision, false);
  const recipe = defineNexoBarsRecipe({ recipeId: "nf02-bars", comparable: [{ canonicalObjectId: "object-a" }] });
  assert.equal(recipe.recipe.nexoFamilyRecipeImplemented, false);
  assert.equal(recipe.calculatesKpi, false);
  const deletedWorkspace = company("NF02 Deleted");
  const deleted = createCanonicalObject({ workspaceId: deletedWorkspace.workspaceId, objectType: "ORGANIZATION_UNIT", displayName: "Retired" });
  assert.equal(deleted.ok, true);
  if (!deleted.ok) return;
  assert.equal(deleteCanonicalObject({ workspaceId: deletedWorkspace.workspaceId, canonicalObjectId: deleted.value.canonicalObjectId }).ok, true);
  const staleObject = inquire(deletedWorkspace.workspaceId, "Analyze recurring performance patterns.", buildNexoFamilyAdvisorContext({
    workspaceId: deletedWorkspace.workspaceId,
    focusedSubject: { id: deleted.value.canonicalObjectId, kind: "object", label: "Retired" },
  }));
  assert.ok(staleObject?.nexoFamilyRoute?.limitations.includes("stale-object"));
});

test("NF02-T20 sequential analytical answers do not inherit each other's subject", () => {
  isolate();
  const first = company("NF02 First");
  const second = company("NF02 Second");
  const object = createCanonicalObject({ workspaceId: first.workspaceId, objectType: "ORGANIZATION_UNIT", displayName: "Alpha" });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  const earlier = inquire(first.workspaceId, "Which products contribute most to defects?", buildNexoFamilyAdvisorContext({
    workspaceId: first.workspaceId,
    focusedSubject: { id: object.value.canonicalObjectId, kind: "object", label: "Alpha" },
  }));
  const later = inquire(second.workspaceId, "Analyze recurring performance patterns.");
  assert.equal(earlier?.nexoFamilyRoute?.canonicalObjectId, object.value.canonicalObjectId);
  assert.equal(later?.nexoFamilyRoute?.canonicalObjectId, null);
  assert.equal(later?.nexoFamilyRoute?.capabilityId, "NexoLoop");
  assert.doesNotMatch(later?.text ?? "", new RegExp(object.value.canonicalObjectId));
});
