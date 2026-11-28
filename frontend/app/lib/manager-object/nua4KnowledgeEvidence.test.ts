/**
 * NUA-4 — a confirmed Object-source link feeds KPI evidence readiness,
 * and an invalid source record is refused by the existing association owner.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { ensureManagerExecutiveDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "../data-reality/csvRealDataVerticalSlice.ts";
import { projectManagerObjectConversationalSubjects } from "./managerObjectCatalog.ts";
import { createEmptyManagerObjectSession } from "./managerObjectActive.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  focusSuppliedInteractionSubject,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { approveSourceAssociation, previewSourceAssociation } from "../scene-org/canonicalDatasetEntityPipeline.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  detachCanonicalDatasetSource,
  createCanonicalObject,
  getCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const CSV = `Date,Product,Planned_Production,Actual_Production
2026-11-02,Producs,200,140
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

function ask(workspaceId: string, utterance: string, focusedId: string) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = focusSuppliedInteractionSubject(createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  }), { id: focusedId, kind: "object", label: "Producs" });
  return executeNexoraConversationalExperience({
    utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: runtime,
    catalog,
    advisorDataWorkspaceId: workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: utterance,
  }).response;
}

test("a confirmed Producs link makes Production Plan Attainment ready and keeps the calculation", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NUA Knowledge", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const created = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "PRODUCT",
    displayName: "Producs",
    responsibility: "Meets the production plan",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  });
  assert.equal(saved.ok, true);
  const input = Object.freeze({
    workspaceId: company.workspaceId,
    fileName: "production.csv",
    fileSize: CSV.length,
    csvText: CSV,
    importId: "production-csv",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(CSV);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: company.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  assert.equal(assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: committed.current!.sourceContextId,
  }).ok, true);
  const invalid = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    canonicalObjectId: created.value.canonicalObjectId,
    sourceContextId: committed.current!.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Missing Product",
  });
  assert.equal(invalid.ok, true);
  if (!invalid.ok) return;
  assert.equal(invalid.value.status, "INVALID_SOURCE");
  const refused = approveSourceAssociation({
    plan: invalid.value,
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  });
  assert.equal(refused.ok, false);
  if (refused.ok) return;
  assert.equal(refused.reason, "invalid-attribute");
  assert.equal(getCanonicalObject(company.workspaceId, created.value.canonicalObjectId)?.sourceLinks.length, 0);
  const unrelated = associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: committed.current!.sourceContextId,
    sourceKey: "NotInFile",
  });
  assert.equal(unrelated.ok, true);
  const unrelatedReady = ask(company.workspaceId, "Is this KPI ready to calculate?", created.value.canonicalObjectId);
  assert.match(unrelatedReady, /did not produce a calculation|incomplete or ambiguous/);
  assert.equal(unrelatedReady.includes("70"), false);
  assert.equal(detachCanonicalDatasetSource({
    workspaceId: company.workspaceId,
    datasetId: committed.current!.sourceContextId,
    now: "2026-11-16T00:00:00.000Z",
  }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    canonicalObjectId: created.value.canonicalObjectId,
    sourceContextId: committed.current!.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Producs",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) return;
  const approved = approveSourceAssociation({
    plan: preview.value,
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  });
  assert.equal(approved.ok, true, approved.ok ? "" : approved.reason);
  const stored = getCanonicalObject(company.workspaceId, created.value.canonicalObjectId);
  assert.ok(stored?.sourceLinks.some((link) => link.sourceKey === "Producs"));
  const id = created.value.canonicalObjectId;
  assert.match(ask(company.workspaceId, "What is this Object responsible for?", id), /Meets the production plan/);
  assert.match(ask(company.workspaceId, "Which KPIs has the manager approved?", id), /Production Plan Attainment/);
  assert.match(ask(company.workspaceId, "Why is Production Plan Attainment relevant to this responsibility?", id), /Plan attainment fits/);
  assert.match(ask(company.workspaceId, "Which data sources support this KPI?", id), /production\.csv/);
  assert.match(ask(company.workspaceId, "Which required data fields are available?", id), /Planned Production/);
  assert.match(ask(company.workspaceId, "Which required data fields are available?", id), /Actual Production/);
  assert.match(ask(company.workspaceId, "Is this KPI ready to calculate?", id), /ready for calculation from confirmed evidence/);
  assert.match(ask(company.workspaceId, "Which source records belong to this Object?", id), /Producs/);
  const calculated = ask(company.workspaceId, "What percent of its production plan did Producs achieve?", id);
  assert.match(calculated, /70/);
  assert.match(calculated, /Planned quantity 200/);
  assert.match(calculated, /Actual quantity 140/);
});
