/**
 * A complete mapped month publishes one operating-cost actual.
 * The reporting month stays independent of the import time.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildCsvMappingReview,
  csvRealDataVerticalSliceIdentity,
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  type CsvColumnMapping,
  type CsvMappingReview,
} from "./csvRealDataVerticalSlice.ts";
import {
  commitPreparedCsvRealDataImport,
  readCsvPublishedMonthlyOperatingCost,
  resetCsvRealDataImportStoreForTests,
} from "./csvRealDataImportStore.ts";
import { MONTHLY_OPERATING_COST_KPI_ID } from "./demo/executiveOperationsKPIDefinitions.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace, upsertWorkspace } from "../workspace/workspaceRegistryStore.ts";

const IMPORTED_AT = "2026-12-15T00:00:00.000Z";

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthCsv(year: number, month: number, daily: readonly number[]): string {
  const lines = ["date,operatingCost"];
  daily.forEach((amount, index) => {
    const day = `${year}-${String(month).padStart(2, "0")}-${String(index + 1).padStart(2, "0")}`;
    lines.push(`${day},${amount}`);
  });
  return lines.join("\n");
}

function fullMonth(year: number, month: number, total: number): string {
  const days = daysInMonth(year, month);
  const daily = Array.from({ length: days }, () => 0);
  daily[0] = total;
  return monthCsv(year, month, daily);
}

function confirmMapping(review: CsvMappingReview): CsvMappingReview {
  return review.mappings.reduce((current, entry) => {
    if (entry.confirmed || !entry.targetId) return current;
    return updateCsvColumnMapping(current, entry.columnIndex, entry.targetId);
  }, review);
}

function withCurrency(review: CsvMappingReview, workspaceId: string, unit: string): CsvMappingReview {
  const mappings = review.mappings.map((entry): CsvColumnMapping => {
    if (entry.targetId !== "cost.operating") return entry;
    return {
      ...entry,
      semantic: {
        fieldId: "cost.operating",
        workspaceId,
        sourceContextId: `csv:${workspaceId}:currency`,
        sourceColumn: entry.sourceColumn,
        structuralType: "number",
        representativeValues: [],
        state: "UNDERSTOOD",
        proposedMeaning: "Operating Cost",
        confirmedMeaning: "Operating Cost",
        confirmedTargetId: "cost.operating",
        confirmationSource: "manager",
        unit,
        material: true,
        unresolvedReason: null,
        interpretationBasis: [],
        priorMeaning: null,
        schemaCompatibility: "new",
        authority: csvRealDataVerticalSliceIdentity,
      },
    };
  });
  return buildCsvMappingReview(review.mappingId, mappings);
}

function useWorkspace(workspaceId: string): void {
  upsertWorkspace({
    workspaceId,
    workspaceName: workspaceId,
    status: "active",
    createdAt: IMPORTED_AT,
    updatedAt: IMPORTED_AT,
    lastOpenedAt: IMPORTED_AT,
    metadata: { authorityGeneration: 1 },
  });
  setActiveWorkspace(workspaceId);
}

function publish(workspaceId: string, importId: string, csvText: string, currency?: string) {
  const parsed = parseCsvDeterministically(csvText);
  const suggested = suggestCsvColumnMappings(parsed.columns, importId);
  const mapping = currency ? withCurrency(confirmMapping(suggested), workspaceId, currency) : confirmMapping(suggested);
  const prepared = prepareCsvRealDataImport({
    workspaceId,
    fileName: `${importId}.csv`,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: IMPORTED_AT,
    sourceContextId: `csv:${workspaceId}:${importId}`,
  }, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: IMPORTED_AT,
  });
  assert.equal(committed.committed, true, committed.reason);
  return { prepared, committed };
}

test("a complete November operating-cost file imported in December publishes November USD 108,000", () => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
  useWorkspace("finance-a");
  useWorkspace("finance-b");
  setActiveWorkspace("finance-a");
  const november = fullMonth(2026, 11, 108_000);
  const first = publish("finance-a", "november-usd", november);
  const replaced = commitPreparedCsvRealDataImport({
    prepared: first.prepared,
    expectedWorkspaceId: "finance-a",
    mode: "replace",
    committedAt: IMPORTED_AT,
  });
  assert.equal(replaced.committed, true, replaced.reason);
  const actual = readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-a",
    reportingMonth: "2026-11",
    currency: "USD",
  });
  assert.ok(actual);
  assert.equal(actual.kpiId, MONTHLY_OPERATING_COST_KPI_ID);
  assert.equal(actual.value, 108_000);
  assert.equal(actual.unit, "USD");
  assert.equal(actual.reportingMonth, "2026-11");
  assert.equal(actual.observedAt, IMPORTED_AT);
  assert.notEqual(actual.reportingMonth, actual.observedAt.slice(0, 7));
  assert.equal(actual.workspaceId, "finance-a");
  assert.equal(actual.sourceContextId, "csv:finance-a:november-usd");
  assert.equal(actual.mappingId, first.prepared.mapping.mappingId);
  assert.equal(
    readCsvPublishedMonthlyOperatingCost({ workspaceId: "finance-a", reportingMonth: "2026-11", currency: "USD" })?.value,
    108_000,
  );

  const partial = monthCsv(2026, 11, Array.from({ length: 15 }, () => 7_200));
  const partialPrepared = prepareCsvRealDataImport({
    workspaceId: "finance-a",
    fileName: "partial-november.csv",
    fileSize: partial.length,
    csvText: partial,
    importId: "partial-november",
    importedAt: IMPORTED_AT,
    sourceContextId: "csv:finance-a:partial-november",
  }, confirmMapping(suggestCsvColumnMappings(parseCsvDeterministically(partial).columns, "partial-november")));
  assert.equal(partialPrepared.ready, true, partialPrepared.errors.join("; "));
  assert.equal(partialPrepared.dataReality?.kpis.some((kpi) => kpi.kpiId === MONTHLY_OPERATING_COST_KPI_ID), false);
  const partialCommit = commitPreparedCsvRealDataImport({
    prepared: partialPrepared,
    expectedWorkspaceId: "finance-a",
    mode: "new",
    committedAt: IMPORTED_AT,
  });
  assert.equal(partialCommit.committed, true, partialCommit.reason);
  assert.equal(
    readCsvPublishedMonthlyOperatingCost({ workspaceId: "finance-a", reportingMonth: "2026-11", currency: "USD" })?.sourceContextId,
    "csv:finance-a:november-usd",
  );

  setActiveWorkspace("finance-b");
  publish("finance-b", "october-usd", fullMonth(2026, 10, 108_000));
  publish("finance-b", "november-cad", fullMonth(2026, 11, 108_000), "CAD");
  assert.equal(readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-b",
    reportingMonth: "2026-11",
    currency: "USD",
  }), null);
  assert.equal(readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-b",
    reportingMonth: "2026-10",
    currency: "USD",
  })?.value, 108_000);
  assert.equal(readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-b",
    reportingMonth: "2026-11",
    currency: "CAD",
  })?.unit, "CAD");
  assert.equal(readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-a",
    reportingMonth: "2026-11",
    currency: "USD",
  })?.value, 108_000);
  assert.equal(readCsvPublishedMonthlyOperatingCost({
    workspaceId: "finance-a",
    reportingMonth: "2026-10",
    currency: "USD",
  }), null);
});
