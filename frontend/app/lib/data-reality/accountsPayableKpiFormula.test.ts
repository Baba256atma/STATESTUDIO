/**
 * Accounts Payable KPI formulas, approval, deck scope, and Advisor replies.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { adviseCanonicalObjectResponsibility, readWorkspaceProductionMetricEvidence } from "./canonicalObjectKpiGuidance.ts";
import {
  ACCOUNTS_PAYABLE_KPI_FORMULA_OWNER,
  ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
  OUTSTANDING_PAYABLES_KPI_ID,
  OVERDUE_PAYABLES_KPI_ID,
  calculateOnTimeInvoicePaymentRate,
  calculateOutstandingPayables,
  assessOverduePayablesReadiness,
  calculateOverduePayables,
  requestedAccountsPayableKpiId,
  resetOverduePayablesReportDatesForTests,
  type AccountsPayableInvoice,
} from "./accountsPayableKpiFormula.ts";
import {
  commitPreparedCsvRealDataImport,
  csvImportCandidateId,
  resetCsvRealDataImportStoreForTests,
  saveCsvImportCandidate,
} from "./csvRealDataImportStore.ts";
import { countExecutiveOperationsKpiDefinitions } from "./demo/executiveOperationsKPIDefinitions.ts";
import { interpretCsvSemantics } from "./csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "./csvRealDataVerticalSlice.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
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

const PERIOD = "during 2026-03-01 through 2026-03-31";
const RATE_QUESTION = `What is the on-time invoice payment rate for Accounts Payable ${PERIOD}?`;
const BALANCE_QUESTION = "What are the outstanding payables for Accounts Payable at 2026-03-31?";
const CSV = `Invoice Id,Payable Account,Due Date,Full Settlement Date,Invoice Amount,Amount Paid,Payment Date,Currency,Payable Balance,Payable Balance Date
INV-1,Payables,2026-03-10,2026-03-09,100,100,2026-03-09,CAD,0,2026-03-31
INV-2,Payables,2026-03-15,2026-03-15,80,80,2026-03-15,CAD,0,2026-03-31
INV-3,Payables,2026-03-12,2026-03-20,120,120,2026-03-20,CAD,0,2026-03-31
INV-4,Payables,2026-03-18,,400,100,2026-03-10,CAD,300,2026-03-31
INV-5,Payables,2026-03-31,,500,300,2026-03-20,CAD,200,2026-03-31
INV-0,Payables,2026-02-01,2026-02-05,40,40,2026-02-05,CAD,0,2026-03-31
INV-9,Other Ledger,2026-03-10,2026-03-10,999,999,2026-03-10,CAD,700,2026-03-31
`;
const OTHER_DECK = `Invoice Id,Payable Account,Due Date,Full Settlement Date,Invoice Amount,Amount Paid,Payment Date,Currency,Payable Balance,Payable Balance Date
INV-X,Payables,2026-03-01,2026-03-01,4242,4242,2026-03-01,CAD,0,2026-03-31
`;
const PENDING = "Invoice Id,Payable Account\nINV-P,Payables\n";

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
  resetOverduePayablesReportDatesForTests();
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

function invoice(overrides: Partial<AccountsPayableInvoice> & Pick<AccountsPayableInvoice, "invoiceId">): AccountsPayableInvoice {
  return {
    accountKey: "Payables",
    dueDate: "2026-03-10",
    settlementDate: null,
    invoiceAmount: null,
    amountPaid: null,
    paymentDate: null,
    currency: "CAD",
    payableBalance: null,
    balanceDate: null,
    recordId: `row-${overrides.invoiceId}`,
    ...overrides,
  };
}

function commitFile(workspaceId: string, csvText: string, fileName: string, importId: string) {
  const input = Object.freeze({ workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input, parse, structural: suggestCsvColumnMappings(parse.columns, fileName),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-03-31T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  return committed.current!;
}

function ask(workspaceId: string, utterance: string) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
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

test("the formula counts on-time settlements and separates currencies", () => {
  assert.equal(ACCOUNTS_PAYABLE_KPI_FORMULA_OWNER, "nexora.accounts-payable.kpi-formula");
  assert.equal(countExecutiveOperationsKpiDefinitions(), 11);
  assert.equal(requestedAccountsPayableKpiId(RATE_QUESTION), ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID);
  assert.equal(requestedAccountsPayableKpiId(BALANCE_QUESTION), OUTSTANDING_PAYABLES_KPI_ID);
  assert.equal(requestedAccountsPayableKpiId("What percent of its production plan did Producs achieve?"), null);
  const invoices = [
    invoice({ invoiceId: "INV-1", settlementDate: "2026-03-09", dueDate: "2026-03-10", invoiceAmount: 100, amountPaid: 100, payableBalance: 0, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-2", settlementDate: "2026-03-15", dueDate: "2026-03-15", invoiceAmount: 80, amountPaid: 80, payableBalance: 0, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-3", settlementDate: "2026-03-20", dueDate: "2026-03-12", invoiceAmount: 120, amountPaid: 120, payableBalance: 0, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-5", dueDate: "2026-03-25", invoiceAmount: 500, amountPaid: 300, payableBalance: 200, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-4", dueDate: "2026-03-18", payableBalance: 300, balanceDate: "2026-03-31" }),
  ];
  const rate = calculateOnTimeInvoicePaymentRate(invoices, { from: "2026-03-01", to: "2026-03-31" }, "Accounts Payable");
  assert.equal(rate.status, "rate");
  if (rate.status !== "rate") return;
  assert.equal(rate.onTime, 2);
  assert.equal(rate.settled, 3);
  assert.equal(Math.round((rate.percent + Number.EPSILON) * 100) / 100, 66.67);
  assert.deepEqual(rate.invoices, ["INV-1", "INV-2", "INV-3"]);
  const balances = calculateOutstandingPayables(invoices, "2026-03-31", "Accounts Payable");
  assert.equal(balances.status, "totals");
  if (balances.status !== "totals") return;
  assert.deepEqual(balances.totals, [{ currency: "CAD", amount: 500 }]);
  const historical = calculateOutstandingPayables(invoices, "2026-02-28", "Accounts Payable");
  assert.equal(historical.status, "unavailable");
  if (historical.status === "unavailable") {
    assert.match(historical.text, /2026-03-31/);
    assert.match(historical.text, /cannot establish the balance on an earlier date/);
  }
  const mixed = calculateOutstandingPayables([
    invoice({ invoiceId: "CAD-1", payableBalance: 300, balanceDate: "2026-03-31", currency: "CAD" }),
    invoice({ invoiceId: "USD-1", payableBalance: 40, balanceDate: "2026-03-31", currency: "USD" }),
  ], "2026-03-31", "Accounts Payable");
  assert.equal(mixed.status, "totals");
  if (mixed.status === "totals") assert.deepEqual(mixed.totals, [{ currency: "CAD", amount: 300 }, { currency: "USD", amount: 40 }]);
  const none = calculateOnTimeInvoicePaymentRate(invoices, { from: "2026-04-01", to: "2026-04-30" }, "Accounts Payable");
  assert.equal(none.status, "no-rate");
  const overdueInvoices = [
    invoice({ invoiceId: "INV-4", dueDate: "2026-03-18", invoiceAmount: 400, amountPaid: 100, paymentDate: "2026-03-10", payableBalance: 300, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-5", dueDate: "2026-03-31", invoiceAmount: 500, amountPaid: 300, paymentDate: "2026-03-20", payableBalance: 200, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-1", dueDate: "2026-03-10", settlementDate: "2026-03-09", invoiceAmount: 100, amountPaid: 100, payableBalance: 0, balanceDate: "2026-03-31" }),
  ];
  const overdue = calculateOverduePayables(overdueInvoices, "2026-03-31", "Accounts Payable");
  assert.equal(overdue.status, "totals");
  if (overdue.status === "totals") {
    assert.deepEqual(overdue.totals, [{ currency: "CAD", amount: 300 }]);
    assert.deepEqual(overdue.unpaid.map((entry) => entry.invoiceId), ["INV-4"]);
  }
  const notYetDue = calculateOverduePayables([
    invoice({ invoiceId: "INV-5", dueDate: "2026-03-31", payableBalance: 200, balanceDate: "2026-03-31" }),
  ], "2026-03-31", "Accounts Payable");
  assert.equal(notYetDue.status, "totals");
  if (notYetDue.status === "totals") assert.deepEqual(notYetDue.totals, [{ currency: "CAD", amount: 0 }]);
  const missingDue = calculateOverduePayables([
    invoice({ invoiceId: "INV-6", dueDate: null, payableBalance: 150, balanceDate: "2026-03-31" }),
    invoice({ invoiceId: "INV-4", dueDate: "2026-03-18", payableBalance: 300, balanceDate: "2026-03-31" }),
  ], "2026-03-31", "Accounts Payable");
  assert.equal(missingDue.status, "unavailable");
  if (missingDue.status === "unavailable") {
    assert.match(missingDue.text, /INV-6/);
    assert.match(missingDue.text, /no confirmed due date/);
    assert.match(missingDue.text, /partial total/);
  }
  assert.equal(
    requestedAccountsPayableKpiId("How much of Accounts Payable was overdue as of March 31, 2026?"),
    OVERDUE_PAYABLES_KPI_ID,
  );
});

test("Advisor uses the approved Object, Finance file, and linked rows", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "AP Pilot", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const finance = createManagerDeck({ workspaceId: company.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(finance.ok, true);
  if (!finance.ok) return;
  const payable = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Accounts Payable",
    responsibility: "Pays invoices on time and tracks outstanding payables",
    deckId: finance.value.deckId,
    now: "2026-03-31T00:00:00.000Z",
  });
  const treasury = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Treasury",
    responsibility: "Pays invoices on time and tracks outstanding payables",
    deckId: finance.value.deckId,
    now: "2026-03-31T00:00:00.000Z",
  });
  assert.equal(payable.ok && treasury.ok, true);
  if (!payable.ok || !treasury.ok) return;
  const file = commitFile(company.workspaceId, CSV, "accounts_payable.csv", "accounts-payable-csv");
  const other = commitFile(company.workspaceId, OTHER_DECK, "other_payables.csv", "other-payables-csv");
  assert.equal(assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: finance.value.deckId,
    datasetId: file.sourceContextId,
  }).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    datasetId: other.sourceContextId,
  }).ok, true);
  assert.equal(selectManagerDeck(company.workspaceId, finance.value.deckId).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
    datasetId: file.sourceContextId,
    sourceKey: "Payables",
  }).ok, true);
  assert.equal(saveCsvImportCandidate({
    workspaceId: company.workspaceId,
    candidateId: csvImportCandidateId(company.workspaceId, "unrelated_pending.csv"),
    fileName: "unrelated_pending.csv",
    status: "mapping",
    input: { workspaceId: company.workspaceId, fileName: "unrelated_pending.csv", fileSize: PENDING.length, csvText: PENDING, importId: "pending-ap", importedAt: "2026-03-31T00:00:00.000Z" },
    parse: null,
    mapping: null,
    prepared: null,
    error: null,
    replacementSourceContextId: null,
  }).saved, true);
  const beforeLinks = getCanonicalObject(company.workspaceId, payable.value.canonicalObjectId)?.sourceLinks;
  const unapproved = ask(company.workspaceId, RATE_QUESTION);
  assert.match(unapproved, /has not been reviewed/);
  assert.doesNotMatch(unapproved, /66\.67/);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
    kpiIds: [ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID, OUTSTANDING_PAYABLES_KPI_ID, OVERDUE_PAYABLES_KPI_ID],
  }).ok, true);
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: treasury.value.canonicalObjectId,
    kpiIds: [ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID, OUTSTANDING_PAYABLES_KPI_ID, OVERDUE_PAYABLES_KPI_ID],
  }).ok, true);
  const undated = assessOverduePayablesReadiness({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
  });
  assert.equal(undated.status, "report-date-required");
  assert.equal(undated.reportDate, null);
  assert.match(undated.text, /A report date is required before Overdue Payables can be checked for Accounts Payable/);
  assert.doesNotMatch(undated.text, /CAD 300|Ready to calculate/);
  const rate = ask(company.workspaceId, RATE_QUESTION);
  assert.match(rate, /Accounts Payable — On-Time Invoice Payment Rate/);
  assert.match(rate, /2026-03-01 through 2026-03-31/);
  assert.match(rate, /On-time invoices 2/);
  assert.match(rate, /Fully settled invoices 3/);
  assert.match(rate, /Rate 66\.67%/);
  assert.match(rate, /accounts_payable\.csv/);
  assert.match(rate, /row-2, row-3, row-4/);
  assert.match(rate, /INV-1, INV-2, INV-3/);
  assert.doesNotMatch(rate, /INV-5|INV-9|700|4242|unrelated_pending|other_payables/);
  const balances = ask(company.workspaceId, BALANCE_QUESTION);
  assert.match(balances, /Accounts Payable — Outstanding Payables/);
  assert.match(balances, /at 2026-03-31/);
  assert.match(balances, /CAD 500/);
  assert.match(balances, /INV-4 CAD 300 \(row-5\)/);
  assert.match(balances, /INV-5 CAD 200 \(row-6\)/);
  assert.match(balances, /accounts_payable\.csv/);
  assert.doesNotMatch(balances, /INV-9|700|4242|unrelated_pending|other_payables|66\.67/);
  const overdue = ask(company.workspaceId, "How much of Accounts Payable was overdue as of March 31, 2026? Show the invoices and CSV rows you used.");
  assert.match(overdue, /Overdue Payables/);
  assert.match(overdue, /2026-03-31/);
  assert.match(overdue, /CAD 300/);
  assert.match(overdue, /INV-4 CAD 300 \(row-5\)/);
  assert.match(overdue, /row-5/);
  assert.match(overdue, /accounts_payable\.csv/);
  assert.doesNotMatch(overdue, /INV-5|INV-9|CAD 500|CAD 200|700|row-6|row-8/);
  const ready = assessOverduePayablesReadiness({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
  });
  assert.equal(ready.status, "ready");
  assert.equal(ready.reportDate, "2026-03-31");
  assert.equal(ready.text, "Ready to calculate Overdue Payables for Accounts Payable at 2026-03-31.");
  assert.match(overdue, /Ready to calculate Overdue Payables for Accounts Payable at 2026-03-31/);
  const unlinked = assessOverduePayablesReadiness({
    workspaceId: company.workspaceId,
    canonicalObjectId: treasury.value.canonicalObjectId,
    reportDate: "2026-03-31",
  });
  assert.equal(unlinked.status, "incomplete");
  assert.match(unlinked.text, /no source record is linked to Treasury/);
  const overdueHistorical = ask(company.workspaceId, "How much of Accounts Payable was overdue as of February 28, 2026?");
  assert.match(overdueHistorical, /2026-02-28/);
  assert.match(overdueHistorical, /cannot establish the balance on an earlier date/);
  assert.doesNotMatch(overdueHistorical, /CAD 300/);
  const historicalReadiness = assessOverduePayablesReadiness({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
  });
  assert.equal(historicalReadiness.status, "incomplete");
  assert.equal(historicalReadiness.reportDate, "2026-02-28");
  assert.match(historicalReadiness.text, /payable balance dated 2026-03-31, not 2026-02-28/);
  assert.match(historicalReadiness.text, /cannot establish the balance on an earlier date/);
  assert.equal(overdueHistorical.includes(historicalReadiness.text), true);
  const historical = ask(company.workspaceId, "What are the outstanding payables for Accounts Payable at 2026-02-28?");
  assert.match(historical, /2026-02-28/);
  assert.match(historical, /cannot establish the balance on an earlier date/);
  assert.doesNotMatch(historical, /CAD 500/);
  const missingLink = ask(company.workspaceId, `What is the on-time invoice payment rate for Treasury ${PERIOD}?`);
  assert.match(missingLink, /no source record is linked to Treasury/);
  assert.doesNotMatch(missingLink, /66\.67|CAD 500/);
  assert.equal(selectManagerDeck(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).ok, true);
  const otherDeck = ask(company.workspaceId, RATE_QUESTION);
  assert.match(otherDeck, /no source record is linked to Accounts Payable/);
  assert.match(otherDeck, /other_payables\.csv/);
  assert.doesNotMatch(otherDeck, /66\.67|4242|accounts_payable\.csv/);
  assert.deepEqual(getCanonicalObject(company.workspaceId, payable.value.canonicalObjectId)?.sourceLinks, beforeLinks);
  assert.equal(selectManagerDeck(company.workspaceId, finance.value.deckId).ok, true);
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: payable.value.canonicalObjectId,
    displayName: "Accounts Payable",
    objectType: "ORGANIZATION_UNIT",
    responsibility: "Pays invoices on time and tracks outstanding payables",
    evidence: readWorkspaceProductionMetricEvidence(company.workspaceId),
  });
  assert.deepEqual(guidance.suggestions.map((entry) => entry.kpiId), [
    ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
    OUTSTANDING_PAYABLES_KPI_ID,
  ]);
  assert.equal(guidance.suggestions.every((entry) => entry.readiness === "ready"), true);
});

test("Overdue Payables readiness names a missing due date and does not publish a partial total", () => {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "AP Due Date", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const finance = createManagerDeck({ workspaceId: company.workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(finance.ok, true);
  if (!finance.ok) return;
  const payable = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Accounts Payable",
    responsibility: "Pays invoices on time and tracks outstanding payables",
    deckId: finance.value.deckId,
    now: "2026-03-31T00:00:00.000Z",
  });
  assert.equal(payable.ok, true);
  if (!payable.ok) return;
  const csv = `Invoice Id,Payable Account,Due Date,Full Settlement Date,Invoice Amount,Amount Paid,Payment Date,Currency,Payable Balance,Payable Balance Date
INV-6,Payables,,,150,0,,CAD,150,2026-03-31
INV-4,Payables,2026-03-18,,400,100,2026-03-10,CAD,300,2026-03-31
`;
  const file = commitFile(company.workspaceId, csv, "accounts_payable.csv", "missing-due-date");
  assert.equal(assignManagerDatasetReference({
    workspaceId: company.workspaceId,
    deckId: finance.value.deckId,
    datasetId: file.sourceContextId,
  }).ok, true);
  assert.equal(selectManagerDeck(company.workspaceId, finance.value.deckId).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
    datasetId: file.sourceContextId,
    sourceKey: "Payables",
  }).ok, true);
  const readiness = assessOverduePayablesReadiness({
    workspaceId: company.workspaceId,
    canonicalObjectId: payable.value.canonicalObjectId,
    reportDate: "2026-03-31",
  });
  assert.equal(readiness.status, "incomplete");
  assert.match(readiness.text, /INV-6/);
  assert.match(readiness.text, /no confirmed due date/);
  assert.match(readiness.text, /partial total/);
  assert.doesNotMatch(readiness.text, /CAD 300/);
});
