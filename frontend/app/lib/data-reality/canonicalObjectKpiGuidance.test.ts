import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getKpiObjectBindings } from "../kpi/workspaceKpiObjectBinding.ts";
import { adviseCanonicalObjectResponsibility, preselectResponsibilityKpis } from "./canonicalObjectKpiGuidance.ts";
import {
  ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
  OUTSTANDING_PAYABLES_KPI_ID,
  OVERDUE_PAYABLES_KPI_ID,
} from "./demo/executiveOperationsKPIDefinitions.ts";

const LINE = "org:company-a:o1";
const COMPANY = "nexora.executive-operations.object.production";

test("packaging responsibility matches plan attainment and leaves material waste uncovered", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan and reduce material waste",
    evidence: [
      { metricKey: "plannedProduction", confirmation: "confirmed", scopeId: COMPANY, value: 100 },
      { metricKey: "actualProduction", confirmation: "confirmed", scopeId: COMPANY, value: 80 },
    ],
  });
  assert.equal(guidance.question, null);
  assert.equal(guidance.suggestions.length, 1);
  assert.equal(guidance.suggestions[0]?.kpiId, "kpi.production.plan-attainment");
  assert.equal(guidance.suggestions[0]?.name, "Production Plan Attainment");
  assert.match(guidance.suggestions[0]?.explanation ?? "", /Plan attainment fits this responsibility/);
  assert.match(guidance.suggestions[0]?.explanation ?? "", /mapped for the company/);
  assert.match(guidance.suggestions[0]?.explanation ?? "", /Packaging Line A/);
  assert.equal(guidance.suggestions[0]?.readiness, "broader-scope");
  assert.doesNotMatch(guidance.suggestions[0]?.explanation ?? "", /Ready to calculate/);
  assert.doesNotMatch(JSON.stringify(guidance), /defective/i);
  assert.equal(guidance.uncovered[0]?.explanation, "The current catalog has no material-waste KPI.");
});

test("a differently worded plan responsibility matches the same catalog KPI", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Reach the scheduled output target",
  });
  assert.equal(guidance.suggestions[0]?.kpiId, "kpi.production.plan-attainment");
  assert.equal(guidance.uncovered.length, 0);
  assert.match(guidance.suggestions[0]?.explanation ?? "", /not mapped for Packaging Line A/);
});

test("planned production responsibility suggests plan attainment", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Production Cell A",
    objectType: "ORGANIZATION_UNIT",
    responsibility: "Meet the planned production quantity for Product A, monitor actual production output, and identify production performance deviations.",
  });
  assert.equal(guidance.suggestions[0]?.kpiId, "kpi.production.plan-attainment");
  assert.equal(guidance.suggestions.length, 1);
});

test("a production line without an outcome asks one question", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Manage packaging",
  });
  assert.deepEqual(guidance.suggestions, []);
  assert.equal(guidance.question, "Which result should this line be accountable for?");
  const refined = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan",
  });
  assert.equal(refined.suggestions[0]?.kpiId, "kpi.production.plan-attainment");
  assert.equal(refined.question, null);
});

test("company data and another object's data do not make this object ready", () => {
  const company = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan",
    evidence: [
      { metricKey: "plannedProduction", confirmation: "confirmed", scopeId: COMPANY, value: 100 },
      { metricKey: "actualProduction", confirmation: "confirmed", scopeId: COMPANY, value: 90 },
    ],
  });
  const other = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan",
    evidence: [
      { metricKey: "plannedProduction", confirmation: "confirmed", scopeId: "org:company-a:o9", value: 100 },
      { metricKey: "actualProduction", confirmation: "confirmed", scopeId: "org:company-a:o9", value: 90 },
    ],
  });
  assert.notEqual(company.suggestions[0]?.readiness, "ready");
  assert.notEqual(other.suggestions[0]?.readiness, "ready");
  assert.match(other.suggestions[0]?.explanation ?? "", /another object/);
});

test("object-scoped inputs can be ready only when the existing calculation accepts them", () => {
  const ready = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan",
    evidence: [
      { metricKey: "plannedProduction", confirmation: "confirmed", scopeId: LINE, value: 100 },
      { metricKey: "actualProduction", confirmation: "confirmed", scopeId: LINE, value: 80 },
    ],
  });
  assert.equal(ready.suggestions[0]?.readiness, "ready");
  assert.match(ready.suggestions[0]?.explanation ?? "", /Ready to calculate/);
  const refused = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan",
    evidence: [
      { metricKey: "plannedProduction", confirmation: "confirmed", scopeId: LINE, value: 0 },
      { metricKey: "actualProduction", confirmation: "confirmed", scopeId: LINE, value: 80 },
    ],
  });
  assert.notEqual(refused.suggestions[0]?.readiness, "ready");
});

test("suggestion guidance does not write KPI links", () => {
  const before = JSON.stringify(getKpiObjectBindings("company-a"));
  adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Packaging Line A",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan and reduce material waste",
  });
  assert.equal(JSON.stringify(getKpiObjectBindings("company-a")), before);
  const source = readFileSync(new URL("./canonicalObjectKpiGuidance.ts", import.meta.url), "utf8");
  const controls = readFileSync(new URL("../../executive/nex-mvp/stage/NexoraOrganizationalObjectControls.tsx", import.meta.url), "utf8");
  assert.equal(source.includes("suggestKpiObjectBindings"), false);
  assert.equal(source.includes("saveCanonicalObjectKpiSelection"), false);
  assert.equal(controls.includes("suggestKpiObjectBindings"), false);
  assert.equal(controls.includes("Save KPI selection"), true);
});

test("a responsibility can match plan attainment and production variance together", () => {
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: LINE,
    displayName: "Output Cell",
    objectType: "MACHINE",
    responsibility: "Meet the daily packaging plan and report production variance",
  });
  assert.deepEqual(guidance.suggestions.map((entry) => entry.kpiId), [
    "kpi.production.plan-attainment",
    "kpi.production.variance",
  ]);
  assert.equal(guidance.uncovered.length, 0);
});

test("a payable responsibility preselects three relevant KPIs without treating missing evidence as irrelevant", () => {
  const responsibility = "Pay approved supplier invoices on time, track outstanding balances, and follow up on overdue invoices.";
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: "org:finance:ap",
    displayName: "Accounts Payable",
    objectType: "ORGANIZATION_UNIT",
    responsibility,
  });
  assert.equal(guidance.question, null);
  assert.deepEqual(guidance.suggestions.map((entry) => entry.kpiId), [
    ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
    OUTSTANDING_PAYABLES_KPI_ID,
    OVERDUE_PAYABLES_KPI_ID,
  ]);
  assert.match(guidance.suggestions[0]?.reason ?? "", /On-time invoice payment fits/);
  assert.match(guidance.suggestions[1]?.reason ?? "", /Outstanding payables fits/);
  assert.match(guidance.suggestions[2]?.reason ?? "", /Overdue payables fits/);
  assert.equal(guidance.suggestions.every((entry) => !/Ready to calculate|report date|Evidence/.test(entry.reason)), true);
  const vague = adviseCanonicalObjectResponsibility({
    canonicalObjectId: "org:finance:ap",
    displayName: "Accounts Payable",
    objectType: "ORGANIZATION_UNIT",
    responsibility: "Look after suppliers",
  });
  assert.deepEqual(vague.suggestions, []);
  assert.equal(vague.question, "Which result should Accounts Payable be accountable for?");
  const draft = preselectResponsibilityKpis({
    reviewed: false,
    ambiguous: false,
    suggestionIds: guidance.suggestions.map((entry) => entry.kpiId),
    draft: null,
    dismissedKpiIds: [],
  });
  assert.deepEqual(draft, [
    ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
    OUTSTANDING_PAYABLES_KPI_ID,
    OVERDUE_PAYABLES_KPI_ID,
  ]);
  const unchecked = preselectResponsibilityKpis({
    reviewed: false,
    ambiguous: false,
    suggestionIds: guidance.suggestions.map((entry) => entry.kpiId),
    draft: [ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID, OVERDUE_PAYABLES_KPI_ID],
    dismissedKpiIds: [OUTSTANDING_PAYABLES_KPI_ID],
  });
  assert.deepEqual(unchecked, [ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID, OVERDUE_PAYABLES_KPI_ID]);
  assert.equal(preselectResponsibilityKpis({
    reviewed: true,
    ambiguous: false,
    suggestionIds: guidance.suggestions.map((entry) => entry.kpiId),
    draft: null,
    dismissedKpiIds: [],
  }), null);
  assert.deepEqual(preselectResponsibilityKpis({
    reviewed: true,
    ambiguous: false,
    suggestionIds: guidance.suggestions.map((entry) => entry.kpiId),
    draft: [],
    dismissedKpiIds: [],
  }), []);
  assert.deepEqual(preselectResponsibilityKpis({
    reviewed: false,
    ambiguous: true,
    suggestionIds: [],
    draft: null,
    dismissedKpiIds: [],
  }), []);
});
