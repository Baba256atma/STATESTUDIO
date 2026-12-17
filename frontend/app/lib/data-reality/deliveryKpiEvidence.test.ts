import assert from "node:assert/strict";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  resetDeckDatasetReferencesForTests,
  setDeckDatasetReferenceStorageForTests,
} from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { resetDecisionDomainForTests } from "../scene-org/canonicalDecisionDomain.ts";
import { approveSourceAssociation, previewSourceAssociation } from "../scene-org/canonicalDatasetEntityPipeline.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "../scene-org/canonicalObjectRegistry.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "./canonicalObjectKpiGuidance.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "./csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "./csvRealDataVerticalSlice.ts";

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
  const input = {
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-03-31T00:00:00.000Z",
  };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  assert.ok(product);
  const mapping = updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-03-31T00:00:01.000Z",
  });
  assert.equal(result.committed, true);
  assert.ok(result.current);
  return result.current;
}

test("on-time delivery uses only the linked object's March rows and names that source", () => {
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(new MemoryStorage());
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(new MemoryStorage());
  resetCanonicalObjectsForTests(new MemoryStorage());
  resetCanonicalMutationJournalForTests(new MemoryStorage());
  setDeckDatasetReferenceStorageForTests(new MemoryStorage());
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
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
  const source = commitCsv(
    company.workspaceId,
    "deliveries.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,8,10\n2026-03-01,Other,1,1\n",
    "deliveries",
  );
  const ignored = commitCsv(
    company.workspaceId,
    "other-source.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,1,100\n",
    "other",
  );
  const assigned = assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: deck.deckId, datasetId: source.sourceContextId });
  assert.equal(assigned.ok, true);
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
    sourceContextId: source.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Schedule",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) return;
  const linked = approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: deck.deckId });
  assert.equal(linked.ok, true, linked.ok ? "" : linked.reason);
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    evidence: readWorkspaceProductionMetricEvidence(company.workspaceId),
  });
  assert.equal(assessed?.readiness, "ready");
  assert.equal(assessed?.value, 80);
  assert.equal(assessed?.unit, "%");
  assert.equal(assessed?.reportingMonth, "2026-03");
  assert.equal(assessed?.contributingDatasetId, source.sourceContextId);
  assert.notEqual(assessed?.contributingDatasetId, ignored.sourceContextId);

  const zeroAssessed = assessCanonicalObjectKpi({
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: object.value.canonicalObjectId, value: 8, reportingMonth: "2026-03", sourceDatasetId: source.sourceContextId },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: object.value.canonicalObjectId, value: 0, reportingMonth: "2026-03", sourceDatasetId: source.sourceContextId },
    ],
  });
  assert.equal(zeroAssessed?.value, null);
  assert.match(zeroAssessed?.gaps.join(" ") ?? "", /zero/);

  resetCsvRealDataImportStoreForTests();
  const split = commitCsv(
    company.workspaceId,
    "split.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Schedule,8,10\n2026-04-01,Schedule,8,10\n",
    "split",
  );
  assert.equal(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: deck.deckId, datasetId: split.sourceContextId }).ok, true);
  const splitPreview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
    sourceContextId: split.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Schedule",
  });
  assert.equal(splitPreview.ok, true);
  if (!splitPreview.ok) return;
  assert.equal(approveSourceAssociation({ plan: splitPreview.value, workspaceId: company.workspaceId, deckId: deck.deckId }).ok, true);
  const splitAssessed = assessCanonicalObjectKpi({
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: "kpi.shipping.on-time-rate",
    evidence: readWorkspaceProductionMetricEvidence(company.workspaceId),
  });
  assert.equal(splitAssessed?.value, null);
  assert.equal(splitAssessed?.readiness, "not-calculated");
});

test("zero on-time deliveries stay zero and a zero total stays uncalculated", () => {
  const zero = assessCanonicalObjectKpi({
    canonicalObjectId: "object-zero",
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "object-zero", value: 0, reportingMonth: "2026-03", sourceDatasetId: "csv:zero" },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "object-zero", value: 10, reportingMonth: "2026-03", sourceDatasetId: "csv:zero" },
    ],
  });
  assert.equal(zero?.readiness, "ready");
  assert.equal(zero?.value, 0);
  assert.equal(zero?.unit, "%");
  assert.equal(zero?.reportingMonth, "2026-03");
  assert.equal(zero?.contributingDatasetId, "csv:zero");

  const denominator = assessCanonicalObjectKpi({
    canonicalObjectId: "object-empty",
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "object-empty", value: 0, reportingMonth: "2026-03", sourceDatasetId: "csv:empty" },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "object-empty", value: 0, reportingMonth: "2026-03", sourceDatasetId: "csv:empty" },
    ],
  });
  assert.equal(denominator?.value, null);
  assert.equal(denominator?.readiness, "not-calculated");
  assert.match(denominator?.gaps.join(" ") ?? "", /zero/);

  const missing = assessCanonicalObjectKpi({
    canonicalObjectId: "object-missing",
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [],
  });
  assert.equal(missing?.value, null);
  assert.equal(missing?.readiness, "missing");

  const unconfirmed = assessCanonicalObjectKpi({
    canonicalObjectId: "object-unconfirmed",
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "awaiting-confirmation", scopeId: "object-unconfirmed", value: null },
      { metricKey: "totalDeliveries", confirmation: "awaiting-confirmation", scopeId: "object-unconfirmed", value: null },
    ],
  });
  assert.equal(unconfirmed?.value, null);
  assert.equal(unconfirmed?.readiness, "awaiting-confirmation");
});
