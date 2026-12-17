import assert from "node:assert/strict";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { resetDecisionDomainForTests } from "../scene-org/canonicalDecisionDomain.ts";
import { approveSourceAssociation, previewSourceAssociation } from "../scene-org/canonicalDatasetEntityPipeline.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import { saveCanonicalObjectKpiSelection, resetCanonicalObjectKpiSelectionsForTests } from "../scene-org/canonicalObjectKpiSelection.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "../scene-org/canonicalObjectRegistry.ts";
import { resetDeckGoalKpiRelationshipsForTests, approveDeckGoalKpiRelationship } from "../scene-org/deckGoalKpiRelationship.ts";
import { resetDecisionGoalKeyResultsForTests } from "../scene-org/decisionGoalKeyResult.ts";
import { resetProblemProposalsForTests } from "../scene-org/problemManagement.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { projectAdvisorManagementSubject, readAdvisorObjectBrief } from "./nexoraAdvisorManagementContext.ts";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function commitCsv(workspaceId: string, fileName: string, csvText: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(product);
  const mapping = updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  assert.equal(result.committed, true);
  assert.ok(result.current);
  return result.current;
}

test("delivery fixture shows 80 percent from the existing calculation and ignores the other file", () => {
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalMutationJournalForTests(new MemoryStorage());
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  resetDecisionGoalKeyResultsForTests(new MemoryStorage());
  setDeckDatasetReferenceStorageForTests(new MemoryStorage());
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
  resetProblemProposalsForTests(new MemoryStorage());
  const company = createManagerWorkspaceFromEntry({ name: "Delivery Evidence", kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Project 1", goal: "Complete deliveries on time." });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Schedule",
    responsibility: "Track on-time delivery and follow up on late deliveries.",
    deckId: deck.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  const before = readAdvisorObjectBrief({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    object: {
      id: object.value.canonicalObjectId,
      name: "Schedule",
      objectType: "ACTIVITY",
      responsibility: "Track on-time delivery and follow up on late deliveries.",
      deckIds: [deck.deckId],
      lifecycleStatus: "ACTIVE",
    },
    sources: [],
  });
  assert.equal(before.indicators.length, 0);
  assert.ok(before.suggestions.some((entry) => entry.kpiId === "kpi.shipping.on-time-rate" && entry.approved === false));
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: ["kpi.shipping.on-time-rate", "kpi.cost.monthly-operating-cost"],
  }).ok, true);
  const source = commitCsv(company.workspaceId, "deliveries.csv", "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,8,10\n2026-03-01,Other,1,1\n", "deliveries");
  const ignored = commitCsv(company.workspaceId, "other-source.csv", "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,1,100\n", "other");
  assert.equal(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: deck.deckId, datasetId: source.sourceContextId }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
    sourceContextId: source.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Schedule",
  });
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: deck.deckId }).ok, true);
  const sources = [
    { sourceId: source.sourceContextId, fileName: "deliveries.csv" },
    { sourceId: ignored.sourceContextId, fileName: "other-source.csv" },
  ];
  const brief = readAdvisorObjectBrief({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    object: {
      id: object.value.canonicalObjectId,
      name: "Schedule",
      objectType: "ACTIVITY",
      responsibility: "Track on-time delivery and follow up on late deliveries.",
      deckIds: [deck.deckId],
      lifecycleStatus: "ACTIVE",
    },
    sources,
  });
  const delivery = brief.indicators.find((entry) => entry.kpiId === "kpi.shipping.on-time-rate");
  const cost = brief.indicators.find((entry) => entry.kpiId === "kpi.cost.monthly-operating-cost");
  assert.equal(delivery?.value, 80);
  assert.equal(delivery?.unit, "%");
  assert.equal(delivery?.reportingMonth, "2026-03");
  assert.equal(delivery?.sourceName, "deliveries.csv");
  assert.notEqual(delivery?.sourceId, ignored.sourceContextId);
  assert.equal(cost?.value, null);
  const subject = projectAdvisorManagementSubject({
    kind: "overview",
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    deckName: "Project 1",
    navigation: "objects",
    object: {
      id: object.value.canonicalObjectId,
      name: "Schedule",
      objectType: "ACTIVITY",
      responsibility: "Track on-time delivery and follow up on late deliveries.",
      deckIds: [deck.deckId],
      lifecycleStatus: "ACTIVE",
    },
    objectBrief: brief,
  });
  assert.match(subject?.summary ?? "", /80%/);
  assert.match(subject?.summary ?? "", /deliveries\.csv/);
  assert.doesNotMatch(subject?.summary ?? "", /other-source\.csv/);
  assert.ok(deck.goalId);
  assert.equal(approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    goalId: deck.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    reason: "The approved delivery indicator measures this goal.",
  }).ok, true);
  const linked = readAdvisorObjectBrief({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    object: {
      id: object.value.canonicalObjectId,
      name: "Schedule",
      objectType: "ACTIVITY",
      responsibility: "Track on-time delivery and follow up on late deliveries.",
      deckIds: [deck.deckId],
      lifecycleStatus: "ACTIVE",
    },
    sources,
  });
  assert.equal(linked.goals.length, 1);
  assert.equal(linked.goals[0]?.deckId, deck.deckId);
});
