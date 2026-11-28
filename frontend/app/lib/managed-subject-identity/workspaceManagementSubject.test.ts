/**
 * A business workspace starts from an empty catalog.
 * Import and deck assignment leave Capacity pending until the manager activates it.
 */

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { isManagementContextSubjectId } from "../conversational-control/executiveScenarioResolver.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  type CsvMappingReview,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import {
  createEmptyNexoraMVPObjectInteractionCatalog,
  createInitialNexoraMVPObjectInteractionState,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import {
  activateCapacityManagementSubject,
  canonicalObjectIdsForManagementSubject,
  catalogWithVisibleManagementSubjects,
  proposeCapacityManagementSubject,
  proposeManagementSubjectActivation,
  proposeOperatingCostManagementSubject,
  reloadWorkspaceManagementSubjectsForTests,
  resetWorkspaceManagementSubjectsForTests,
  resolveWorkspaceManagementSubject,
  WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY,
} from "./workspaceManagementSubject.ts";

const CSV = "usedCapacity,totalCapacity\n80,100\n";

function commitCapacity(workspaceId: string, importId: string) {
  setActiveWorkspace(workspaceId);
  const prepared = prepareCsvRealDataImport({
    workspaceId,
    fileName: "baseline.csv",
    fileSize: CSV.length,
    csvText: CSV,
    importId,
    importedAt: "2026-11-20T08:00:00.000Z",
    sourceContextId: `csv:capacity-subject:${importId}`,
  });
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-11-20T08:00:00.000Z",
  });
  assert.equal(result.committed, true, result.reason);
  assert.ok(result.current);
  return result.current;
}

beforeEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceManagementSubjectsForTests();
});

test("activation is pending after import and deck assignment, then one subject is reused", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Capacity Subject Co", kind: "BUSINESS" });
  assert.ok(company);
  const other = createManagerWorkspaceFromEntry({ name: "Other Capacity Co", kind: "BUSINESS" });
  assert.ok(other);
  const imported = commitCapacity(company.workspaceId, "capacity-first");
  const empty = createEmptyNexoraMVPObjectInteractionCatalog();
  const proposal = proposeCapacityManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    source: imported,
  });
  assert.ok(proposal);
  assert.equal(proposal.displayName, "Capacity");
  assert.equal(proposal.kpiName, "Capacity Utilization");
  assert.equal(proposal.pending, true);
  assert.equal(catalogWithVisibleManagementSubjects(empty, company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).objects.length, 0);

  const assigned = assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: imported.sourceContextId,
  });
  assert.equal(proposeCapacityManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    source: imported,
  })?.pending, true);
  void assigned;

  const first = activateCapacityManagementSubject(proposal, "2026-11-20T08:05:00.000Z");
  assert.equal(first.ok, true);
  if (!first.ok) return;
  const second = activateCapacityManagementSubject(proposal, "2026-11-20T08:06:00.000Z");
  assert.equal(second.ok, true);
  if (!second.ok) return;
  assert.equal(second.reused, true);
  assert.equal(second.subject.subjectId, first.subject.subjectId);
  assert.equal(second.subject.approvedAt, first.subject.approvedAt);
  assert.equal(isManagementContextSubjectId(first.subject.subjectId), true);
  assert.equal(isManagementContextSubjectId(`ms:${company.workspaceId}:not-a-subject`), false);

  const reimported = commitCapacity(company.workspaceId, "capacity-again");
  const again = proposeCapacityManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    source: reimported,
  });
  assert.equal(again?.pending, false);
  assert.equal(again?.existingSubjectId, first.subject.subjectId);
  const reused = activateCapacityManagementSubject(again!, "2026-11-20T08:10:00.000Z");
  assert.equal(reused.ok && reused.subject.subjectId, first.subject.subjectId);

  const catalog = catalogWithVisibleManagementSubjects(empty, company.workspaceId, NEXORA_EXECUTIVE_DECK_ID);
  assert.deepEqual(catalog.objects.map((object) => object.id), [first.subject.subjectId]);
  assert.equal(catalog.objects[0]?.managerWorkspaceId, company.workspaceId);
  const hidden = resolveWorkspaceManagementSubject({
    workspaceId: company.workspaceId,
    subjectId: first.subject.subjectId,
    deckId: "not-the-executive-deck",
  });
  assert.equal(hidden.ok, false);
  if (!hidden.ok) assert.equal(hidden.reason, "not-visible");
  assert.equal(catalogWithVisibleManagementSubjects(empty, company.workspaceId, "not-the-executive-deck").objects.length, 0);

  const refused = resolveWorkspaceManagementSubject({
    workspaceId: other.workspaceId,
    subjectId: first.subject.subjectId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  });
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.equal(refused.reason, "wrong-workspace");
  assert.equal(catalogWithVisibleManagementSubjects(empty, other.workspaceId, NEXORA_EXECUTIVE_DECK_ID).objects.length, 0);

  const memory = new Map<string, string>();
  const previousWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    },
  } as unknown as Window & typeof globalThis;
  try {
    activateCapacityManagementSubject(proposal, "2026-11-20T08:05:00.000Z");
    assert.equal(memory.has(WORKSPACE_MANAGEMENT_SUBJECT_STORAGE_KEY), true);
    reloadWorkspaceManagementSubjectsForTests();
    const refreshed = resolveWorkspaceManagementSubject({
      workspaceId: company.workspaceId,
      subjectId: first.subject.subjectId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
    });
    assert.equal(refreshed.ok, true);
    if (refreshed.ok) assert.equal(refreshed.subject.subjectId, first.subject.subjectId);
  } finally {
    globalThis.window = previousWindow;
    resetWorkspaceManagementSubjectsForTests();
    activateCapacityManagementSubject(proposal, "2026-11-20T08:05:00.000Z");
  }

  const subjects = projectManagerObjectConversationalSubjects(catalog);
  const focused = executeNexoraConversationalExperience({
    utterance: "Capacity. Details.",
    conversationContext: Object.freeze({ currentSubjectId: null, previousSubjectIds: Object.freeze([]) }),
    executiveContext: null,
    executiveSubjects: subjects,
    runtimeState: createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog,
    previousUtterance: null,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    scenarioSession: null,
    decisionSession: null,
    pendingTurnExpectation: null,
    messageIdSeed: "capacity-subject-details",
  });
  assert.equal(focused.nextConversationContext.currentSubjectId, first.subject.subjectId);
  const options = executeNexoraConversationalExperience({
    utterance: "Options.",
    conversationContext: focused.nextConversationContext,
    executiveContext: focused.nextExecutiveContext,
    executiveSubjects: subjects,
    runtimeState: focused.nextRuntimeState,
    catalog,
    previousUtterance: "Capacity. Details.",
    previousManagerObjectSession: focused.managerObjectTurn.session,
    scenarioSession: focused.nextScenarioSession,
    decisionSession: focused.nextDecisionSession,
    pendingTurnExpectation: focused.nextPendingTurnExpectation,
    messageIdSeed: "capacity-subject-options",
  });
  const evaluations = Object.values(options.nextScenarioSession?.evaluationsById ?? {});
  const eligible = evaluations.filter((evaluation) => evaluation.status === "evaluated" || evaluation.status === "partial");
  assert.equal(eligible.length >= 2, true, options.response);
  assert.doesNotMatch(options.response, /at least two evaluated scenarios/i);
});

function confirmMapping(review: CsvMappingReview): CsvMappingReview {
  return review.mappings.reduce((current, entry) => {
    if (entry.confirmed || !entry.targetId) return current;
    return updateCsvColumnMapping(current, entry.columnIndex, entry.targetId);
  }, review);
}

function octoberOperatingCost(workspaceId: string, importId: string) {
  const lines = ["date,operatingCost"];
  for (let day = 1; day <= 31; day += 1) {
    lines.push(`2026-10-${String(day).padStart(2, "0")},${day === 1 ? 90000 : 0}`);
  }
  const csvText = lines.join("\n");
  setActiveWorkspace(workspaceId);
  const parsed = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport({
    workspaceId,
    fileName: `${importId}.csv`,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-11-02T00:00:00.000Z",
    sourceContextId: `csv:operating-cost:${importId}`,
  }, confirmMapping(suggestCsvColumnMappings(parsed.columns, importId)));
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-11-02T00:00:00.000Z",
  });
  assert.equal(result.committed, true, result.reason);
  assert.ok(result.current);
  return result.current;
}

test("a confirmed monthly operating-cost import proposes Operating Cost and activation reuses one subject", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Operating Cost Co", kind: "BUSINESS" });
  const other = createManagerWorkspaceFromEntry({ name: "Other Operating Cost Co", kind: "BUSINESS" });
  assert.ok(company && other);
  const financeDeck = "finance-deck";
  const imported = octoberOperatingCost(company.workspaceId, "october-cost");
  assert.equal(proposeCapacityManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: financeDeck,
    source: imported,
  }), null);
  const proposal = proposeOperatingCostManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: financeDeck,
    source: imported,
  });
  assert.ok(proposal);
  assert.equal(proposal.displayName, "Operating Cost");
  assert.equal(proposal.kpiId, "kpi.cost.monthly-operating-cost");
  assert.equal(proposal.pending, true);
  assert.equal(proposeManagementSubjectActivation({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: financeDeck,
    source: imported,
  })?.displayName, "Operating Cost");
  const empty = createEmptyNexoraMVPObjectInteractionCatalog();
  assert.equal(catalogWithVisibleManagementSubjects(empty, company.workspaceId, financeDeck).objects.length, 0);

  const activated = activateCapacityManagementSubject(proposal, "2026-11-02T00:05:00.000Z");
  assert.equal(activated.ok, true);
  if (!activated.ok) return;
  const again = activateCapacityManagementSubject(proposal, "2026-11-02T00:06:00.000Z");
  assert.equal(again.ok && again.reused && again.subject.subjectId, activated.subject.subjectId);
  assert.equal(activated.subject.subjectId, `ms:${encodeURIComponent(company.workspaceId)}:kpi.cost.monthly-operating-cost`);
  assert.deepEqual(canonicalObjectIdsForManagementSubject(activated.subject.subjectId), [
    "obj-operating-cost",
    "nexora.executive-operations.object.cost",
  ]);
  assert.equal(catalogWithVisibleManagementSubjects(empty, company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).objects.length, 0);
  const visible = catalogWithVisibleManagementSubjects(empty, company.workspaceId, financeDeck);
  assert.deepEqual(visible.objects.map((object) => object.id), [activated.subject.subjectId]);
  assert.equal(resolveWorkspaceManagementSubject({
    workspaceId: other.workspaceId,
    subjectId: activated.subject.subjectId,
    deckId: financeDeck,
  }).ok, false);

  const subjects = projectManagerObjectConversationalSubjects(visible);
  const focused = executeNexoraConversationalExperience({
    utterance: "Operating Cost. Details.",
    conversationContext: Object.freeze({ currentSubjectId: null, previousSubjectIds: Object.freeze([]) }),
    executiveContext: null,
    executiveSubjects: subjects,
    runtimeState: createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog: visible,
    previousUtterance: null,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    scenarioSession: null,
    decisionSession: null,
    pendingTurnExpectation: null,
    messageIdSeed: "operating-cost-details",
  });
  assert.equal(focused.nextConversationContext.currentSubjectId, activated.subject.subjectId);
  const options = executeNexoraConversationalExperience({
    utterance: "Options.",
    conversationContext: focused.nextConversationContext,
    executiveContext: focused.nextExecutiveContext,
    executiveSubjects: subjects,
    runtimeState: focused.nextRuntimeState,
    catalog: visible,
    previousUtterance: "Operating Cost. Details.",
    previousManagerObjectSession: focused.managerObjectTurn.session,
    scenarioSession: focused.nextScenarioSession,
    decisionSession: focused.nextDecisionSession,
    pendingTurnExpectation: focused.nextPendingTurnExpectation,
    messageIdSeed: "operating-cost-options",
  });
  const evaluations = Object.values(options.nextScenarioSession?.evaluationsById ?? {});
  assert.equal(evaluations.filter((evaluation) => evaluation.status === "evaluated" || evaluation.status === "partial").length >= 2, true, options.response);
});
