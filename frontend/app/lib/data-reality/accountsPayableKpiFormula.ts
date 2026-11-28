/**
 * Formula owner for the Accounts Payable KPIs.
 * Invoice eligibility lives here. The shared KPI computation owns the
 * arithmetic once the eligible counts or the confirmed balance are known.
 */
import { listCsvRealDataImports } from "./csvRealDataImportStore.ts";
import {
  CSV_MAPPING_TARGETS,
  type CsvColumnMapping,
  type CsvPreparedImport,
  type ParsedCsvRecord,
} from "./csvRealDataVerticalSlice.ts";
import {
  ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
  OUTSTANDING_PAYABLES_KPI_ID,
  OVERDUE_PAYABLES_KPI_ID,
  getExecutiveOperationsKpiDefinitions,
} from "./demo/executiveOperationsKPIDefinitions.ts";
import { computeNexoraKPI } from "./kpiComputation.ts";
import { listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { managerDeckWorkspaceEligible } from "../deck/nexoraDeckRegistryAuthority.ts";
import { readActiveDeckId } from "../deck/nexoraDeckRegistry.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import {
  getCanonicalObject,
  listCanonicalObjects,
  type CanonicalOrganizationalObject,
} from "../scene-org/canonicalObjectRegistry.ts";

export const ACCOUNTS_PAYABLE_KPI_FORMULA_OWNER = "nexora.accounts-payable.kpi-formula" as const;

export type OverduePayablesReadiness = Readonly<{
  status: "report-date-required" | "ready" | "incomplete";
  reportDate: string | null;
  text: string;
}>;

const overdueReportDates = new Map<string, string>();
let overdueReadinessRevision = 0;
const overdueReadinessListeners = new Set<() => void>();

function overdueReportDateKey(workspaceId: string, canonicalObjectId: string): string {
  return `${workspaceId}\n${canonicalObjectId}`;
}

export function noteOverduePayablesReportDate(workspaceId: string, canonicalObjectId: string, reportDate: string): void {
  const key = overdueReportDateKey(workspaceId, canonicalObjectId);
  if (overdueReportDates.get(key) === reportDate) return;
  overdueReportDates.set(key, reportDate);
  overdueReadinessRevision += 1;
  overdueReadinessListeners.forEach((listener) => listener());
}

export function readOverduePayablesReportDate(workspaceId: string, canonicalObjectId: string): string | null {
  return overdueReportDates.get(overdueReportDateKey(workspaceId, canonicalObjectId)) ?? null;
}

export function subscribeOverduePayablesReadiness(listener: () => void): () => void {
  overdueReadinessListeners.add(listener);
  return () => overdueReadinessListeners.delete(listener);
}

export function overduePayablesReadinessRevision(): number {
  return overdueReadinessRevision;
}

export function resetOverduePayablesReportDatesForTests(): void {
  overdueReportDates.clear();
  overdueReadinessRevision += 1;
}

export {
  ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
  OUTSTANDING_PAYABLES_KPI_ID,
  OVERDUE_PAYABLES_KPI_ID,
};

const FIELD = Object.freeze({
  invoiceId: "accounts-payable.invoice-id",
  account: "accounts-payable.account",
  dueDate: "accounts-payable.due-date",
  settlementDate: "accounts-payable.settlement-date",
  invoiceAmount: "accounts-payable.invoice-amount",
  amountPaid: "accounts-payable.amount-paid",
  paymentDate: "accounts-payable.payment-date",
  currency: "accounts-payable.currency",
  payableBalance: "accounts-payable.payable-balance",
  balanceDate: "accounts-payable.balance-date",
});

export type AccountsPayableInvoice = Readonly<{
  invoiceId: string;
  accountKey: string;
  dueDate: string | null;
  settlementDate: string | null;
  invoiceAmount: number | null;
  amountPaid: number | null;
  paymentDate: string | null;
  currency: string | null;
  payableBalance: number | null;
  balanceDate: string | null;
  recordId: string;
}>;

export type AccountsPayableMetricEvidence = Readonly<{
  metricKey: string;
  confirmation: "confirmed";
  scopeId: string;
  value: number | null;
  inputGap?: "ambiguous" | "incomplete" | null;
}>;

type DateRange = Readonly<{ from: string; to: string }>;

type RateResult =
  | { readonly status: "rate"; readonly onTime: number; readonly settled: number; readonly percent: number; readonly rows: readonly string[]; readonly invoices: readonly string[] }
  | { readonly status: "no-rate"; readonly text: string }
  | { readonly status: "withheld"; readonly text: string };

type BalanceResult =
  | {
      readonly status: "totals";
      readonly totals: readonly { readonly currency: string; readonly amount: number }[];
      readonly rows: readonly string[];
      readonly unpaid: readonly { readonly invoiceId: string; readonly currency: string; readonly amount: number; readonly recordId: string }[];
      readonly zeros: readonly string[];
    }
  | { readonly status: "unavailable"; readonly text: string };

function preparedUtterance(utterance: string): string {
  return utterance.trim().toLowerCase().replace(/\s+/g, " ");
}

export function requestedAccountsPayableKpiId(
  utterance: string,
): typeof ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID | typeof OUTSTANDING_PAYABLES_KPI_ID | typeof OVERDUE_PAYABLES_KPI_ID | "ambiguous" | null {
  const query = preparedUtterance(utterance);
  const rate = /\bon-time invoice payment\b/.test(query)
    || /\binvoice payment rate\b/.test(query)
    || /\bpaid on time\b/.test(query);
  const outstanding = /\boutstanding payables\b/.test(query) || /\bunpaid balances?\b/.test(query);
  const overdue = /\boverdue\b/.test(query);
  const hits = [rate, outstanding, overdue].filter(Boolean).length;
  if (hits > 1) return "ambiguous";
  if (rate) return ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID;
  if (outstanding) return OUTSTANDING_PAYABLES_KPI_ID;
  if (overdue) return OVERDUE_PAYABLES_KPI_ID;
  return null;
}

function definitionFor(kpiId: string) {
  return getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === kpiId) ?? null;
}

function formatMeasured(value: number): string {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function confirmedMapping(prepared: CsvPreparedImport, targetId: string): CsvColumnMapping | null {
  return prepared.mapping.mappings.find((entry) => entry.confirmed && !entry.ignored && entry.targetId === targetId) ?? null;
}

function fieldLabel(targetId: string): string {
  return CSV_MAPPING_TARGETS.find((target) => target.targetId === targetId)?.label ?? targetId;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] ?? null;
}

function numeric(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function inRange(date: string, range: DateRange): boolean {
  if (range.from.length > 0 && date < range.from) return false;
  if (range.to.length > 0 && date > range.to) return false;
  return true;
}

const MONTH_NUMBERS: Readonly<Record<string, string>> = Object.freeze({
  january: "01",
  february: "02",
  march: "03",
  april: "04",
  may: "05",
  june: "06",
  july: "07",
  august: "08",
  september: "09",
  october: "10",
  november: "11",
  december: "12",
});

function explicitDates(utterance: string): readonly string[] {
  const iso = utterance.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  const written = [...utterance.matchAll(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),\s*(\d{4})\b/gi)]
    .map((match) => {
      const month = MONTH_NUMBERS[match[1]!.toLowerCase()];
      const day = match[2]!.padStart(2, "0");
      return month && Number(day) >= 1 && Number(day) <= 31 ? `${match[3]}-${month}-${day}` : "";
    })
    .filter((date) => date.length > 0);
  return [...iso, ...written].sort();
}

function ratePeriod(utterance: string, selectedPeriod?: DateRange | null): DateRange | null {
  const dates = explicitDates(utterance);
  if (dates.length >= 2) return { from: dates[0]!, to: dates[dates.length - 1]! };
  if (dates.length === 1) return { from: dates[0]!, to: dates[0]! };
  const query = preparedUtterance(utterance);
  if (/\b(?:selected|current|this) (?:period|week)\b/.test(query) && selectedPeriod?.from && selectedPeriod.to) return selectedPeriod;
  return null;
}

function reportDate(utterance: string, selectedPeriod?: DateRange | null): string | null {
  const markedIso = utterance.match(/\b(?:as of|on|at)\s+(\d{4}-\d{2}-\d{2})\b/i)?.[1] ?? null;
  if (markedIso) return markedIso;
  const markedWritten = utterance.match(/\b(?:as of|on|at)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{1,2}),\s*(\d{4})\b/i);
  if (markedWritten) {
    const month = MONTH_NUMBERS[markedWritten[1]!.toLowerCase()];
    const day = markedWritten[2]!.padStart(2, "0");
    if (month) return `${markedWritten[3]}-${month}-${day}`;
  }
  const dates = explicitDates(utterance);
  if (dates.length > 0) return dates[dates.length - 1]!;
  const query = preparedUtterance(utterance);
  if (/\b(?:selected|current|this) (?:period|week)\b/.test(query) && selectedPeriod?.to) return selectedPeriod.to;
  return null;
}

function phrasePresent(utterance: string, phrase: string): boolean {
  const name = phrase.trim();
  if (name.length < 2) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:[^A-Za-z0-9]|$)`, "i").test(utterance);
}

function resolveObject(
  workspaceId: string,
  utterance: string,
  focusedObjectLabel?: string | null,
):
  | { readonly status: "ask" }
  | { readonly status: "missing"; readonly name: string }
  | { readonly status: "ambiguous"; readonly objects: readonly CanonicalOrganizationalObject[] }
  | { readonly status: "resolved"; readonly object: CanonicalOrganizationalObject } {
  const objects = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE");
  const hits = objects.filter((object) => phrasePresent(utterance, object.displayName));
  const matches = hits.filter((object) => !hits.some((other) =>
    other.canonicalObjectId !== object.canonicalObjectId &&
    other.displayName.length > object.displayName.length &&
    phrasePresent(other.displayName, object.displayName)));
  if (matches.length > 1) return { status: "ambiguous", objects: matches };
  if (matches.length === 1) return { status: "resolved", object: matches[0]! };
  if (focusedObjectLabel && /\b(?:it|its|this object|that object)\b/i.test(utterance)) {
    const focused = objects.filter((object) => object.displayName.trim().toLowerCase() === focusedObjectLabel.trim().toLowerCase());
    if (focused.length === 1) return { status: "resolved", object: focused[0]! };
  }
  const extracted = utterance.match(/\bfor\s+([A-Za-z0-9][^?.!]{0,80}?)(?=\s+during|\s+at|\s+on|\s+as of|[?.!]|$)/i)?.[1]?.trim() ?? "";
  if (!extracted || /^(?:this|that|it|its|the|a|an)$/i.test(extracted)) return { status: "ask" };
  return { status: "missing", name: extracted };
}

function deckDatasetIds(workspaceId: string): readonly string[] | null {
  if (!managerDeckWorkspaceEligible(workspaceId)) return null;
  const deckId = readActiveDeckId(workspaceId) ?? NEXORA_EXECUTIVE_DECK_ID;
  return listManagerDeckDatasetIds(workspaceId, deckId);
}

function readInvoice(prepared: CsvPreparedImport, record: ParsedCsvRecord): AccountsPayableInvoice | null {
  const invoiceMapping = confirmedMapping(prepared, FIELD.invoiceId);
  const accountMapping = confirmedMapping(prepared, FIELD.account);
  if (!invoiceMapping || !accountMapping) return null;
  const invoiceId = text(record.values[invoiceMapping.columnIndex]);
  const accountKey = text(record.values[accountMapping.columnIndex]);
  if (!invoiceId || !accountKey) return null;
  const value = (targetId: string) => {
    const mapping = confirmedMapping(prepared, targetId);
    return mapping ? record.values[mapping.columnIndex] : null;
  };
  return Object.freeze({
    invoiceId,
    accountKey,
    dueDate: isoDate(value(FIELD.dueDate)),
    settlementDate: isoDate(value(FIELD.settlementDate)),
    invoiceAmount: numeric(value(FIELD.invoiceAmount)),
    amountPaid: numeric(value(FIELD.amountPaid)),
    paymentDate: isoDate(value(FIELD.paymentDate)),
    currency: text(value(FIELD.currency)).toUpperCase() || null,
    payableBalance: numeric(value(FIELD.payableBalance)),
    balanceDate: isoDate(value(FIELD.balanceDate)),
    recordId: record.recordId,
  });
}

function missingLabels(prepared: CsvPreparedImport, targetIds: readonly string[]): string[] {
  return targetIds.filter((targetId) => !confirmedMapping(prepared, targetId)).map(fieldLabel);
}

type LoadedInvoices =
  | { readonly status: "invoices"; readonly fileName: string; readonly sourceContextId: string; readonly invoices: readonly AccountsPayableInvoice[] }
  | { readonly status: "explain"; readonly text: string };

function loadLinkedInvoices(
  workspaceId: string,
  object: CanonicalOrganizationalObject,
  datasetIds: readonly string[] | null,
  requiredFields: readonly string[],
): LoadedInvoices {
  const imports = listCsvRealDataImports(workspaceId).filter((item) =>
    item.prepared.ready && (datasetIds == null || datasetIds.includes(item.sourceContextId)));
  if (imports.length === 0) {
    return {
      status: "explain",
      text: datasetIds
        ? `This deck has no confirmed accounts payable dataset, so I will not use a dataset from another deck for ${object.displayName}.`
        : `I do not have a confirmed accounts payable dataset for ${object.displayName} in this Workspace.`,
    };
  }
  const usable: LoadedInvoices[] = [];
  const gaps: string[] = [];
  for (const item of imports) {
    const prepared = item.prepared;
    const missing = missingLabels(prepared, requiredFields);
    if (missing.length > 0) {
      if (confirmedMapping(prepared, FIELD.invoiceId) || confirmedMapping(prepared, FIELD.account)) {
        gaps.push(`${prepared.fileName} is missing a confirmed meaning for ${missing.join(", ")}.`);
      }
      continue;
    }
    const links = object.sourceLinks.filter((link) =>
      link.datasetId === item.sourceContextId || link.datasetId === prepared.handoff?.dataset.id);
    const linkedKeys = new Set(links.map((link) => link.sourceKey));
    if (linkedKeys.size === 0) {
      gaps.push(`${prepared.fileName} has confirmed accounts payable fields, but no source record is linked to ${object.displayName}. A shared deck does not establish that link.`);
      continue;
    }
    const invoices = prepared.parse.records
      .map((record) => readInvoice(prepared, record))
      .filter((invoice): invoice is AccountsPayableInvoice => invoice != null && linkedKeys.has(invoice.accountKey));
    if (invoices.length === 0) {
      gaps.push(`None of the confirmed rows in ${prepared.fileName} match a source key linked to ${object.displayName}.`);
      continue;
    }
    usable.push({
      status: "invoices",
      fileName: prepared.fileName,
      sourceContextId: item.sourceContextId,
      invoices,
    });
  }
  if (usable.length > 1) {
    const names = usable.map((entry) => entry.status === "invoices" ? entry.fileName : "").filter(Boolean);
    return { status: "explain", text: `${object.displayName} has linked accounts payable rows in more than one source. Which source should I use: ${names.join(", ")}?` };
  }
  if (usable.length === 1) return usable[0]!;
  if (gaps.length > 0) return { status: "explain", text: gaps[0]! };
  return {
    status: "explain",
    text: `I don't have confirmed accounts payable invoice fields for ${object.displayName}.`,
  };
}

function settlementState(invoice: AccountsPayableInvoice): "full" | "partial" | "open" | "unproven" {
  const partialByAmount = invoice.invoiceAmount != null && invoice.amountPaid != null && invoice.amountPaid < invoice.invoiceAmount;
  const fullByAmount = invoice.invoiceAmount != null && invoice.amountPaid != null && invoice.amountPaid >= invoice.invoiceAmount;
  const partialByBalance = invoice.payableBalance != null && invoice.payableBalance > 0;
  const fullByBalance = invoice.payableBalance === 0;
  if (!invoice.settlementDate) {
    if (partialByAmount || partialByBalance) return "partial";
    return "open";
  }
  if (partialByAmount || (partialByBalance && !fullByAmount)) return "partial";
  if (fullByAmount || fullByBalance) return "full";
  return "unproven";
}

export function calculateOnTimeInvoicePaymentRate(
  invoices: readonly AccountsPayableInvoice[],
  period: DateRange | null,
  objectName: string,
): RateResult {
  const ids = invoices.map((invoice) => invoice.invoiceId);
  if (new Set(ids).size !== ids.length) {
    return { status: "withheld", text: `More than one row uses the same invoice identifier for ${objectName}, so I did not calculate an on-time invoice payment rate.` };
  }
  const considered = invoices.filter((invoice) => !period || (invoice.settlementDate != null && inRange(invoice.settlementDate, period)));
  const unproven = considered.filter((invoice) => settlementState(invoice) === "unproven");
  if (unproven.length > 0) {
    return {
      status: "withheld",
      text: `${unproven.map((invoice) => invoice.invoiceId).join(", ")} ${unproven.length === 1 ? "has" : "have"} a full settlement date, but the amount paid and payable balance do not confirm that the invoice was fully settled. A partially paid invoice does not count.`,
    };
  }
  const settled = considered.filter((invoice) => settlementState(invoice) === "full");
  const missingDue = settled.filter((invoice) => !invoice.dueDate);
  if (missingDue.length > 0) {
    return {
      status: "withheld",
      text: `${missingDue.map((invoice) => invoice.invoiceId).join(", ")} ${missingDue.length === 1 ? "is" : "are"} fully settled, but ${missingDue.length === 1 ? "has" : "have"} no due date, so I cannot tell whether settlement was on time.`,
    };
  }
  if (settled.length === 0) {
    const range = period ? `${period.from} through ${period.to}` : "the available settlement dates";
    return { status: "no-rate", text: `No invoices linked to ${objectName} were fully settled during ${range}, so no on-time invoice payment rate is available.` };
  }
  const onTime = settled.filter((invoice) => invoice.settlementDate! <= invoice.dueDate!);
  const definition = definitionFor(ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID);
  if (!definition) return { status: "withheld", text: "On-Time Invoice Payment Rate is not in the KPI catalog." };
  const computed = computeNexoraKPI(definition, [
    { objectKey: definition.objectKey, metricKey: "onTimeFullySettledInvoices", value: onTime.length, sourceDatasetId: "accounts-payable-formula", nexoraObjectId: objectName },
    { objectKey: definition.objectKey, metricKey: "fullySettledInvoices", value: settled.length, sourceDatasetId: "accounts-payable-formula", nexoraObjectId: objectName },
  ], { calculatedAt: period?.to ?? settled[0]!.settlementDate ?? "1970-01-01" });
  const result = computed.kpis.find((entry) => entry.kpiId === definition.id);
  if (!result) {
    return { status: "withheld", text: computed.issues[0]?.message ?? `On-Time Invoice Payment Rate could not be computed for ${objectName}.` };
  }
  return {
    status: "rate",
    onTime: onTime.length,
    settled: settled.length,
    percent: result.value,
    rows: settled.map((invoice) => invoice.recordId),
    invoices: settled.map((invoice) => invoice.invoiceId),
  };
}

function balanceAt(invoice: AccountsPayableInvoice, reportDate: string):
  | { readonly ok: true; readonly amount: number }
  | { readonly ok: false; readonly text: string } {
  if (invoice.payableBalance != null && invoice.balanceDate === reportDate) {
    if (!invoice.currency) return { ok: false, text: `Invoice ${invoice.invoiceId} has a payable balance on ${reportDate} without a currency.` };
    return { ok: true, amount: invoice.payableBalance };
  }
  const datedPayment = invoice.paymentDate != null
    && invoice.paymentDate <= reportDate
    && invoice.amountPaid != null
    && invoice.invoiceAmount != null;
  if (datedPayment) {
    if (!invoice.currency) return { ok: false, text: `Invoice ${invoice.invoiceId} can be reconstructed from a dated payment, but it has no currency.` };
    return { ok: true, amount: invoice.invoiceAmount! - invoice.amountPaid! };
  }
  if (invoice.balanceDate && invoice.balanceDate !== reportDate) {
    const laterOrUndatedPaid = invoice.amountPaid != null && (invoice.paymentDate == null || invoice.paymentDate > reportDate);
    const paidClause = laterOrUndatedPaid
      ? " A current Amount Paid value alone cannot establish the balance on an earlier date."
      : "";
    return { ok: false, text: `Invoice ${invoice.invoiceId} has a payable balance dated ${invoice.balanceDate}, not ${reportDate}.${paidClause}` };
  }
  if (invoice.amountPaid != null && invoice.paymentDate == null) {
    return { ok: false, text: `Invoice ${invoice.invoiceId} has Amount Paid without a payment date. A current Amount Paid value alone cannot establish the balance on ${reportDate}.` };
  }
  return { ok: false, text: `Invoice ${invoice.invoiceId} has no payable balance confirmed for ${reportDate} and no dated payment that can reconstruct it.` };
}

export function calculateOutstandingPayables(
  invoices: readonly AccountsPayableInvoice[],
  reportDate: string,
  objectName: string,
): BalanceResult {
  const ids = invoices.map((invoice) => invoice.invoiceId);
  if (new Set(ids).size !== ids.length) {
    return { status: "unavailable", text: `More than one row uses the same invoice identifier for ${objectName}, so I did not sum outstanding payables.` };
  }
  const resolved: { invoice: AccountsPayableInvoice; amount: number }[] = [];
  for (const invoice of invoices) {
    const balance = balanceAt(invoice, reportDate);
    if (!balance.ok) return { status: "unavailable", text: `${balance.text} I did not publish a partial total for ${objectName}.` };
    resolved.push({ invoice, amount: balance.amount });
  }
  const byCurrency = new Map<string, number>();
  for (const entry of resolved) {
    const currency = entry.invoice.currency!;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + entry.amount);
  }
  const totals = [...byCurrency.entries()]
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([currency, amount]) => Object.freeze({ currency, amount }));
  return {
    status: "totals",
    totals,
    rows: resolved.map((entry) => entry.invoice.recordId),
    unpaid: resolved.filter((entry) => entry.amount !== 0).map((entry) => Object.freeze({
      invoiceId: entry.invoice.invoiceId,
      currency: entry.invoice.currency!,
      amount: entry.amount,
      recordId: entry.invoice.recordId,
    })),
    zeros: resolved.filter((entry) => entry.amount === 0).map((entry) => entry.invoice.invoiceId),
  };
}

export function calculateOverduePayables(
  invoices: readonly AccountsPayableInvoice[],
  reportDate: string,
  objectName: string,
): BalanceResult {
  const ids = invoices.map((invoice) => invoice.invoiceId);
  if (new Set(ids).size !== ids.length) {
    return { status: "unavailable", text: `More than one row uses the same invoice identifier for ${objectName}, so I did not sum overdue payables.` };
  }
  const resolved: { invoice: AccountsPayableInvoice; amount: number }[] = [];
  for (const invoice of invoices) {
    const balance = balanceAt(invoice, reportDate);
    if (!balance.ok) return { status: "unavailable", text: `${balance.text} I did not publish a partial total for ${objectName}.` };
    resolved.push({ invoice, amount: balance.amount });
  }
  const missingDue = resolved.filter((entry) => entry.amount > 0 && !entry.invoice.dueDate);
  if (missingDue.length > 0) {
    const names = missingDue.map((entry) => entry.invoice.invoiceId).join(", ");
    const verb = missingDue.length === 1 ? "has" : "have";
    return {
      status: "unavailable",
      text: `${names} ${verb} a positive unpaid balance on ${reportDate} but no confirmed due date. I did not publish a partial total for ${objectName}.`,
    };
  }
  const overdue = resolved.filter((entry) => entry.amount > 0 && entry.invoice.dueDate! < reportDate);
  const currencies = [...new Set((overdue.length > 0 ? overdue : resolved).map((entry) => entry.invoice.currency).filter((currency): currency is string => Boolean(currency)))].sort();
  const byCurrency = new Map<string, number>(currencies.map((currency) => [currency, 0]));
  for (const entry of overdue) byCurrency.set(entry.invoice.currency!, (byCurrency.get(entry.invoice.currency!) ?? 0) + entry.amount);
  const totals = [...byCurrency.entries()].map(([currency, amount]) => Object.freeze({ currency, amount }));
  return {
    status: "totals",
    totals: totals.length > 0 ? totals : Object.freeze([{ currency: "currency", amount: 0 }]),
    rows: overdue.map((entry) => entry.invoice.recordId),
    unpaid: overdue.map((entry) => Object.freeze({
      invoiceId: entry.invoice.invoiceId,
      currency: entry.invoice.currency!,
      amount: entry.amount,
      recordId: entry.invoice.recordId,
    })),
    zeros: resolved.filter((entry) => !overdue.includes(entry)).map((entry) => entry.invoice.invoiceId),
  };
}

function rateFields(): readonly string[] {
  return [FIELD.invoiceId, FIELD.account, FIELD.dueDate, FIELD.settlementDate, FIELD.invoiceAmount, FIELD.amountPaid, FIELD.payableBalance];
}

function balanceFields(): readonly string[] {
  return [FIELD.invoiceId, FIELD.account, FIELD.currency, FIELD.payableBalance, FIELD.balanceDate, FIELD.invoiceAmount, FIELD.amountPaid, FIELD.paymentDate];
}

function kpiName(kpiId: string): string {
  return definitionFor(kpiId)?.name ?? kpiId;
}

export function assessOverduePayablesReadiness(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly reportDate?: string | null;
}): OverduePayablesReadiness {
  const object = getCanonicalObject(input.workspaceId, input.canonicalObjectId);
  const name = object?.displayName ?? "this Object";
  const date = input.reportDate ?? readOverduePayablesReportDate(input.workspaceId, input.canonicalObjectId);
  if (!date) {
    return Object.freeze({
      status: "report-date-required",
      reportDate: null,
      text: `A report date is required before Overdue Payables can be checked for ${name}.`,
    });
  }
  if (!object) {
    return Object.freeze({
      status: "incomplete",
      reportDate: date,
      text: `I don't see that Object, so I cannot check Overdue Payables at ${date}.`,
    });
  }
  const loaded = loadLinkedInvoices(input.workspaceId, object, deckDatasetIds(input.workspaceId), [...balanceFields(), FIELD.dueDate]);
  if (loaded.status === "explain") {
    return Object.freeze({ status: "incomplete", reportDate: date, text: loaded.text });
  }
  const balances = calculateOverduePayables(loaded.invoices, date, object.displayName);
  if (balances.status !== "totals") {
    return Object.freeze({ status: "incomplete", reportDate: date, text: balances.text });
  }
  return Object.freeze({
    status: "ready",
    reportDate: date,
    text: `Ready to calculate Overdue Payables for ${object.displayName} at ${date}.`,
  });
}

export function answerAccountsPayableInquiry(input: Readonly<{
  workspaceId: string;
  utterance: string;
  selectedPeriod?: DateRange | null;
  focusedObjectLabel?: string | null;
}>): string | null {
  const requested = requestedAccountsPayableKpiId(input.utterance);
  if (!requested) return null;
  const named = resolveObject(input.workspaceId, input.utterance, input.focusedObjectLabel);
  if (named.status === "ask") return "Which Object should I calculate that Accounts Payable KPI for?";
  if (named.status === "missing") {
    return `I don't see an Object named "${named.name}" in this Workspace, so I will not use another subject or the current CSV in its place.`;
  }
  if (named.status === "ambiguous") {
    const labels = named.objects.map((object) => `${object.displayName} (${object.canonicalObjectId})`).join("; ");
    return `More than one Object in this Workspace matches that name. Which Object should I use: ${labels}?`;
  }
  const object = named.object;
  if (requested === "ambiguous") {
    return `More than one Accounts Payable KPI could answer that for ${object.displayName}. Which KPI should I calculate?`;
  }
  const selection = getCanonicalObjectKpiSelection(input.workspaceId, object.canonicalObjectId);
  const name = kpiName(requested);
  if (!selection) {
    return `KPI selection for ${object.displayName} has not been reviewed. ${name} is not an approved KPI, so I did not calculate it.`;
  }
  if (!selection.kpiIds.includes(requested)) {
    return `${name} is not in the approved KPI selection for ${object.displayName}. I did not calculate it.`;
  }
  const datasetIds = deckDatasetIds(input.workspaceId);
  if (requested === ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID) {
    const period = ratePeriod(input.utterance, input.selectedPeriod);
    if (!period) return `I need the reporting period before I can calculate ${name} for ${object.displayName}.`;
    const loaded = loadLinkedInvoices(input.workspaceId, object, datasetIds, rateFields());
    if (loaded.status === "explain") return loaded.text;
    const rate = calculateOnTimeInvoicePaymentRate(loaded.invoices, period, object.displayName);
    if (rate.status !== "rate") return `${object.displayName} — ${name} for ${period.from} through ${period.to}. ${rate.text} Source ${loaded.fileName}.`;
    return `${object.displayName} — ${name} (${ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID}) for ${period.from} through ${period.to}. On-time invoices ${rate.onTime}. Fully settled invoices ${rate.settled}. Rate ${formatMeasured(rate.percent)}%. Definition: on-time fully settled invoices / fully settled invoices × 100. A partially paid invoice does not count as fully settled. Source ${loaded.fileName}. CSV rows ${rate.rows.join(", ")}. Invoices ${rate.invoices.join(", ")}.`;
  }
  const date = reportDate(input.utterance, input.selectedPeriod);
  if (!date) return `I need the report date before I can calculate ${name} for ${object.displayName}.`;
  if (requested === OVERDUE_PAYABLES_KPI_ID) noteOverduePayablesReportDate(input.workspaceId, object.canonicalObjectId, date);
  const loaded = loadLinkedInvoices(
    input.workspaceId,
    object,
    datasetIds,
    requested === OVERDUE_PAYABLES_KPI_ID ? [...balanceFields(), FIELD.dueDate] : balanceFields(),
  );
  if (loaded.status === "explain") return loaded.text;
  const balances = requested === OVERDUE_PAYABLES_KPI_ID
    ? calculateOverduePayables(loaded.invoices, date, object.displayName)
    : calculateOutstandingPayables(loaded.invoices, date, object.displayName);
  if (balances.status !== "totals") return `${object.displayName} — ${name} at ${date}. ${balances.text} Source ${loaded.fileName}.`;
  const totals = balances.totals.map((entry) => `${entry.currency} ${formatMeasured(entry.amount)}`).join("; ");
  const unpaid = balances.unpaid.map((entry) => `${entry.invoiceId} ${entry.currency} ${formatMeasured(entry.amount)} (${entry.recordId})`).join(", ");
  if (requested === OVERDUE_PAYABLES_KPI_ID) {
    const readiness = assessOverduePayablesReadiness({
      workspaceId: input.workspaceId,
      canonicalObjectId: object.canonicalObjectId,
      reportDate: date,
    });
    const rows = balances.rows.length > 0 ? balances.rows.join(", ") : "none";
    return `${object.displayName} — ${name} (${OVERDUE_PAYABLES_KPI_ID}) at ${date}. ${readiness.text} ${totals}. Overdue invoices: ${unpaid || "none"}. Definition: unpaid balances at the report date whose due date is strictly before that date. A balance due on the report date is not overdue. The remaining balance of a partially paid invoice is included when that due date has passed. Currencies stay separate. Source ${loaded.fileName}. CSV rows ${rows}.`;
  }
  const zeros = balances.zeros.length > 0 ? ` Confirmed zero balances: ${balances.zeros.join(", ")}.` : "";
  return `${object.displayName} — ${name} (${OUTSTANDING_PAYABLES_KPI_ID}) at ${date}. ${totals}. Unpaid balances: ${unpaid || "none"}.${zeros} Definition: sum of unpaid balances at the report date. Open invoices are included whether or not they are overdue. Currencies stay separate. Source ${loaded.fileName}. CSV rows ${balances.rows.join(", ")}.`;
}

export function accountsPayableMetricEvidence(workspaceId: string): readonly AccountsPayableMetricEvidence[] {
  const evidence: AccountsPayableMetricEvidence[] = [];
  for (const object of listCanonicalObjects(workspaceId).filter((entry) => entry.lifecycleStatus === "ACTIVE")) {
    const rateLoad = loadLinkedInvoices(workspaceId, object, null, rateFields());
    if (rateLoad.status === "invoices") {
      const rate = calculateOnTimeInvoicePaymentRate(rateLoad.invoices, null, object.displayName);
      if (rate.status === "rate") {
        evidence.push(
          { metricKey: "onTimeFullySettledInvoices", confirmation: "confirmed", scopeId: object.canonicalObjectId, value: rate.onTime },
          { metricKey: "fullySettledInvoices", confirmation: "confirmed", scopeId: object.canonicalObjectId, value: rate.settled },
        );
      }
    }
    const balanceLoad = loadLinkedInvoices(workspaceId, object, null, balanceFields());
    if (balanceLoad.status === "invoices") {
      const dates = [...new Set(balanceLoad.invoices.map((invoice) => invoice.balanceDate).filter((date): date is string => Boolean(date)))];
      if (dates.length === 1) {
        const balances = calculateOutstandingPayables(balanceLoad.invoices, dates[0]!, object.displayName);
        if (balances.status === "totals" && balances.totals.length === 1) {
          evidence.push({
            metricKey: "outstandingPayableBalance",
            confirmation: "confirmed",
            scopeId: object.canonicalObjectId,
            value: balances.totals[0]!.amount,
          });
        }
        const overdue = calculateOverduePayables(balanceLoad.invoices, dates[0]!, object.displayName);
        if (overdue.status === "totals" && overdue.totals.length === 1) {
          evidence.push({
            metricKey: "overduePayableBalance",
            confirmation: "confirmed",
            scopeId: object.canonicalObjectId,
            value: overdue.totals[0]!.amount,
          });
        }
      }
    }
  }
  return Object.freeze(evidence);
}
