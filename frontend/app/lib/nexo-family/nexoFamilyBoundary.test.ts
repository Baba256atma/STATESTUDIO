/**
 * NF-01 — admission boundary. Recipes, presentations, and unsupported names
 * cannot report a successful analytical execution.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  installAuthoritativeWorkspaceCsv,
  resetCsvRealDataImportStoreForTests,
  type CsvCommittedImport,
} from "../data-reality/csvRealDataImportStore.ts";
import { countExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  ACCOUNTS_PAYABLE_KPI_FORMULA_OWNER,
  OUTSTANDING_PAYABLES_KPI_ID,
  calculateOutstandingPayables,
  type AccountsPayableInvoice,
} from "../data-reality/accountsPayableKpiFormula.ts";
import { DTH_EXP_NEXO_FAMILY_BOUNDARY } from "../dth-exp/dthExpNexoFamilyBoundary.ts";
import { defineNexoBarsRecipe, resolveNexoFamilyRecipe } from "../dth-exp/dthExpNexoFamilyRecipes.ts";
import { DTH_EXP_NEXO_FAMILY_IMPLEMENTATION, DTH_EXP_NEXO_TIME_BOUNDARY } from "../dth-exp/dthExpVisualRole.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  createCanonicalObject,
  deleteCanonicalObject,
  getCanonicalObject,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import {
  admitNexoFamilyAnalyticalRequest,
  listNexoFamilyCapabilities,
  verifyNexoFamilyBoundary,
} from "./nexoFamilyBoundary.ts";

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

function workspace(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  if (created == null) throw new Error(`workspace ${name} was not created`);
  return created;
}

function object(workspaceId: string, displayName: string, deckId?: string) {
  const created = createCanonicalObject({ workspaceId, objectType: "ORGANIZATION_UNIT", displayName, deckId });
  assert.equal(created.ok, true);
  return created.ok ? created.value : null;
}

function installDataset(workspaceId: string): CsvCommittedImport {
  const dataset = {
    workspaceId,
    sourceContextId: `csv:${workspaceId}:payables`,
    importId: `import-${workspaceId}`,
    committedAt: "2026-03-31T00:00:00.000Z",
    prepared: {
      fileName: "payables.csv",
      mapping: { mappingId: "map-payables" },
      handoff: { dataset: { capturedAt: "2026-03-31T00:00:00.000Z", rows: [{ invoice: "INV-1" }] } },
    },
  } as unknown as CsvCommittedImport;
  installAuthoritativeWorkspaceCsv([dataset]);
  return dataset;
}

test("NF01-T01 registered recipes do not imply implemented engines", () => {
  assert.equal(verifyNexoFamilyBoundary().ok, true);
  assert.equal(DTH_EXP_NEXO_FAMILY_BOUNDARY.calculatesKpi, false);
  for (const record of listNexoFamilyCapabilities()) {
    assert.equal(record.nexoFamilyRecipeImplemented, false);
    assert.equal(record.engineImplemented, false);
    assert.equal(record.executionEligible, false);
    if (record.recipeRegistered) {
      assert.equal(DTH_EXP_NEXO_FAMILY_IMPLEMENTATION[record.capabilityId as keyof typeof DTH_EXP_NEXO_FAMILY_IMPLEMENTATION], false);
    }
  }
  const recipe = defineNexoBarsRecipe({
    recipeId: "nf01-bars",
    comparable: [{ canonicalObjectId: "object-a" }],
  });
  assert.equal(recipe.recipe.nexoFamilyRecipeImplemented, false);
  const resolved = resolveNexoFamilyRecipe({
    definition: recipe,
    context: { objects: [{ id: "object-a", kind: "object", label: "A", authority: "MO:1" }] },
  });
  const admission = admitNexoFamilyAnalyticalRequest({
    requestId: "t01",
    capabilityId: "NexoBars",
    workspaceId: "workspace-a",
    canonicalObjectIds: [],
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(admission.executionSucceeded, false);
  assert.notEqual(resolved.projectionStatus, "failed");
  assert.equal(admission.executionStatus, "limited");
});

test("NF01-T02 unsupported capabilities cannot report successful execution", () => {
  for (const capabilityId of ["NexoChart", "NexoPareto", "NexoLoop", "NexoSync", "NexoUnknown"]) {
    const result = admitNexoFamilyAnalyticalRequest({
      requestId: `t02-${capabilityId}`,
      capabilityId,
      workspaceId: "workspace-a",
      evidenceRefs: ["evidence-1"],
    });
    assert.equal(result.executionSucceeded, false);
    assert.equal(result.executionStatus, "unsupported");
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.recommendations, []);
  }
});

test("NF01-T03 and T04 existing KPI and meaning authority stay outside Nexo admission", () => {
  const before = countExecutiveOperationsKpiDefinitions();
  const invoice: AccountsPayableInvoice = {
    invoiceId: "INV-1",
    accountKey: "Payables",
    dueDate: "2026-03-10",
    settlementDate: null,
    invoiceAmount: 100,
    amountPaid: 40,
    paymentDate: null,
    currency: "CAD",
    payableBalance: 60,
    balanceDate: "2026-03-31",
    recordId: "row-INV-1",
  };
  const measured = calculateOutstandingPayables([invoice], "2026-03-31", "Accounts Payable");
  const result = admitNexoFamilyAnalyticalRequest({
    requestId: "t03",
    capabilityId: "NexoBars",
    workspaceId: "workspace-a",
    reinterpretConfirmedMeanings: true,
    alternateKpiFormula: true,
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(result.executionSucceeded, false);
  assert.equal(result.approvesKpi, false);
  assert.equal(result.changesMeaning, false);
  assert.ok(result.limitations.includes("meaning-authority"));
  assert.ok(result.limitations.includes("kpi-formula-authority"));
  assert.equal(countExecutiveOperationsKpiDefinitions(), before);
  assert.equal(ACCOUNTS_PAYABLE_KPI_FORMULA_OWNER, "nexora.accounts-payable.kpi-formula");
  assert.deepEqual(calculateOutstandingPayables([invoice], "2026-03-31", "Accounts Payable"), measured);
});

test("NF01-T05 and T06 workspace and deck references are rejected when unauthorized", () => {
  isolate();
  const left = workspace("NF01 Left");
  const right = workspace("NF01 Right");
  const finance = createManagerDeck({ workspaceId: left.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(finance.ok, true);
  const deckId = finance.ok ? finance.value.deckId : "";
  const home = object(left.workspaceId, "Accounts Payable", deckId);
  const foreign = object(right.workspaceId, "Foreign Object");
  assert.ok(home && foreign);
  const dataset = installDataset(left.workspaceId);
  const assigned = assignManagerDatasetReference({
    workspaceId: left.workspaceId,
    deckId,
    datasetId: dataset.sourceContextId,
  });
  assert.equal(assigned.ok, true);

  const crossed = admitNexoFamilyAnalyticalRequest({
    requestId: "t05",
    capabilityId: "NexoFlow",
    workspaceId: left.workspaceId,
    deckId,
    canonicalObjectIds: [foreign!.canonicalObjectId],
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(crossed.executionStatus, "refused");
  assert.ok(crossed.limitations.includes("cross-workspace-object"));
  assert.equal(crossed.executionSucceeded, false);

  const removed = deleteCanonicalObject({ workspaceId: left.workspaceId, canonicalObjectId: home!.canonicalObjectId });
  assert.equal(removed.ok, true);
  const stale = admitNexoFamilyAnalyticalRequest({
    requestId: "t05-stale",
    capabilityId: "NexoFlow",
    workspaceId: left.workspaceId,
    deckId,
    canonicalObjectIds: [home!.canonicalObjectId],
    evidenceRefs: ["evidence-1"],
  });
  assert.ok(stale.limitations.includes("stale-object"));

  const restored = object(left.workspaceId, "Accounts Payable", deckId);
  const unauthorized = admitNexoFamilyAnalyticalRequest({
    requestId: "t06-denied",
    capabilityId: "NexoBars",
    workspaceId: left.workspaceId,
    deckId,
    canonicalObjectIds: [restored!.canonicalObjectId],
    datasetIds: ["dataset-from-elsewhere"],
    evidenceRefs: ["evidence-1"],
  });
  assert.ok(unauthorized.limitations.includes("unauthorized-dataset"));
  const authorized = admitNexoFamilyAnalyticalRequest({
    requestId: "t06-allowed",
    capabilityId: "NexoBars",
    workspaceId: left.workspaceId,
    deckId,
    canonicalObjectIds: [restored!.canonicalObjectId],
    datasetIds: [dataset.sourceContextId],
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(authorized.limitations.includes("unauthorized-dataset"), false);
  assert.equal(authorized.limitations.includes("cross-workspace-object"), false);
  assert.equal(authorized.executionSucceeded, false);
  assert.equal(getCanonicalObject(right.workspaceId, foreign!.canonicalObjectId)?.displayName, "Foreign Object");
});

test("NF01-T07 missing evidence is a limitation and not a finding", () => {
  const result = admitNexoFamilyAnalyticalRequest({
    requestId: "t07",
    capabilityId: "NexoRisk",
    workspaceId: "workspace-a",
  });
  assert.ok(result.limitations.includes("missing-evidence"));
  assert.ok(result.missingDependencies.includes("evidence"));
  assert.deepEqual(result.findings, []);
  assert.equal(result.executionSucceeded, false);
});

test("NF01-T11 admission does not approve a KPI or mutate the object", () => {
  isolate();
  const company = workspace("NF01 Approval");
  const created = object(company.workspaceId, "Accounts Payable");
  assert.ok(created);
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: created!.canonicalObjectId,
    kpiIds: [OUTSTANDING_PAYABLES_KPI_ID],
  });
  assert.equal(saved.ok, true);
  const unapproved = admitNexoFamilyAnalyticalRequest({
    requestId: "t11",
    capabilityId: "NexoOutcome",
    workspaceId: company.workspaceId,
    canonicalObjectIds: [created!.canonicalObjectId],
    approvedKpiIds: ["kpi-not-saved"],
    evidenceRefs: ["evidence-1"],
  });
  assert.ok(unapproved.limitations.includes("unapproved-kpi"));
  assert.equal(unapproved.approvesKpi, false);
  assert.equal(unapproved.approvesDecision, false);
  assert.equal(unapproved.authorizesExecution, false);
  assert.equal(unapproved.mutatesAuthoritativeDomain, false);
  const kept = admitNexoFamilyAnalyticalRequest({
    requestId: "t11-kept",
    capabilityId: "NexoOutcome",
    workspaceId: company.workspaceId,
    canonicalObjectIds: [created!.canonicalObjectId],
    approvedKpiIds: [OUTSTANDING_PAYABLES_KPI_ID],
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(kept.limitations.includes("unapproved-kpi"), false);
  assert.equal(kept.executionSucceeded, false);
  assert.deepEqual(getCanonicalObjectKpiSelection(company.workspaceId, created!.canonicalObjectId)?.kpiIds, [OUTSTANDING_PAYABLES_KPI_ID]);
  assert.equal(getCanonicalObject(company.workspaceId, created!.canonicalObjectId)?.displayName, "Accounts Payable");
});

test("NF01-T12 presentation capabilities are not calculation engines", () => {
  for (const capabilityId of ["NexoBars", "NexoTime", "NexoBubble", "NexoChart"] as const) {
    const record = listNexoFamilyCapabilities().find((item) => item.capabilityId === capabilityId);
    assert.equal(record?.calculatesKpi, false);
    assert.equal(record?.engineImplemented, false);
    const result = admitNexoFamilyAnalyticalRequest({
      requestId: `t12-${capabilityId}`,
      capabilityId,
      workspaceId: "workspace-a",
      evidenceRefs: ["evidence-1"],
    });
    assert.equal(result.executionSucceeded, false);
    assert.deepEqual(result.findings, []);
  }
  assert.equal(DTH_EXP_NEXO_TIME_BOUNDARY.nexoTimeImplemented, false);
});

test("NF01-T13 protected Demo and Executive Deck keep the existing NexoCause notices", () => {
  const demo = admitNexoFamilyAnalyticalRequest({
    requestId: "t13-demo",
    capabilityId: "NexoCause",
    workspaceId: DEMO_WORKSPACE_ID,
    deckId: "production",
    evidenceRefs: ["evidence-1"],
  });
  assert.match(demo.limitations.join("\n"), /protected Demo/);
  assert.equal(demo.executionSucceeded, false);
  assert.equal(demo.mutatesAuthoritativeDomain, false);
  const executive = admitNexoFamilyAnalyticalRequest({
    requestId: "t13-executive",
    capabilityId: "NexoCause",
    workspaceId: "workspace-a",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    evidenceRefs: ["evidence-1"],
  });
  assert.match(executive.limitations.join("\n"), /Executive deck/);
  assert.equal(executive.executionSucceeded, false);
});

test("NF01-T16 NexoSync stays unclassified as an engine and performs no synchronization", () => {
  const record = listNexoFamilyCapabilities().find((item) => item.capabilityId === "NexoSync");
  assert.equal(record?.classification, "NOT IMPLEMENTED");
  assert.equal(record?.category, "data-integration");
  assert.equal(record?.synchronizationEnabled, false);
  assert.equal(record?.recipeRegistered, false);
  const result = admitNexoFamilyAnalyticalRequest({
    requestId: "t16",
    capabilityId: "NexoSync",
    workspaceId: "workspace-a",
    datasetIds: ["external-feed"],
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(result.executionStatus, "unsupported");
  assert.equal(result.synchronizationPerformed, false);
  assert.equal(result.executionSucceeded, false);
  assert.ok(result.limitations.includes("synchronization-not-enabled"));
  assert.ok(result.limitations.includes("deck-context-required"));
});
