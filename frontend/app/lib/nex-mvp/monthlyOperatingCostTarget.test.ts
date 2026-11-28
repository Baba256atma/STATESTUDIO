/**
 * A confirmed monthly operating-cost limit is judged against that month.
 * The baseline remains a prior published actual. The target is not a baseline.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  describeApprovedKpiTargetTerms,
  parseManagerKpiTargetUtterance,
  presentManagerKpiTargetConfirmation,
} from "../conversational-control/approvedKpiNumericTarget.ts";
import { normalizeNexoraConversationalUtterance } from "../conversational-control/conversationalIntentNormalization.ts";
import { createNexoraCanonicalDecisionRuntime } from "../conversational-control/executiveDecisionRuntimeAdapter.ts";
import { createNexoraCanonicalExecutionRuntime } from "../conversational-control/executiveExecutionRuntimeAdapter.ts";
import {
  buildCsvMappingReview,
  csvRealDataVerticalSliceIdentity,
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
  type CsvColumnMapping,
  type CsvMappingReview,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import {
  commitPreparedCsvRealDataImport,
  listCsvRealDataImports,
  readCsvPublishedMonthlyOperatingCost,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { MONTHLY_OPERATING_COST_KPI_ID } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  activateCapacityManagementSubject,
  proposeOperatingCostManagementSubject,
  resetWorkspaceManagementSubjectsForTests,
} from "../managed-subject-identity/workspaceManagementSubject.ts";
import { describeNumericTargetJudgment } from "../executive-intelligence/nexoraLiveOutcomeIntelligence.ts";
import {
  projectGroundedLearningIntelligence,
  resetGroundedLearningForTests,
} from "../executive-intelligence/nexoraGroundedLearningIntelligence.ts";
import {
  listCapturedObservations,
  resetOutcomeObservationCaptureForTests,
} from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import {
  listLiveExecutionCaptureContextsForTests,
  resetPostDecisionCaptureForTests,
  syncLiveExecutionCaptureContexts,
} from "./nexoraPostDecisionObservationCapture.ts";
import { synchronizeLiveExecutionOutcomeEvaluation } from "./nexoraOutcomeLearningRuntimeIntegration.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const KPI = MONTHLY_OPERATING_COST_KPI_ID;
const SUBJECT = "nexora.executive-operations.object.cost";
const SCENARIO = "finance:scenario:november-operating-cost";
const START = "2026-11-20T00:00:00.000Z";
const OCTOBER_AT = "2026-11-02T00:00:00.000Z";
const DECEMBER_AT = "2026-12-15T00:00:00.000Z";
const BASELINE_TOTAL = 90_000;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthCsv(year: number, month: number, total: number): string {
  const days = daysInMonth(year, month);
  const lines = ["date,operatingCost"];
  for (let day = 1; day <= days; day += 1) {
    const key = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    lines.push(`${key},${day === 1 ? total : 0}`);
  }
  return lines.join("\n");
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

function publishMonth(input: {
  readonly workspaceId: string;
  readonly importId: string;
  readonly year: number;
  readonly month: number;
  readonly total: number;
  readonly importedAt: string;
  readonly currency?: string;
  readonly mode?: "new" | "replace";
}) {
  const csvText = monthCsv(input.year, input.month, input.total);
  const parsed = parseCsvDeterministically(csvText);
  const suggested = suggestCsvColumnMappings(parsed.columns, input.importId);
  const confirmed = confirmMapping(suggested);
  const mapping = input.currency ? withCurrency(confirmed, input.workspaceId, input.currency) : confirmed;
  const prepared = prepareCsvRealDataImport({
    workspaceId: input.workspaceId,
    fileName: `${input.importId}.csv`,
    fileSize: csvText.length,
    csvText,
    importId: input.importId,
    importedAt: input.importedAt,
    sourceContextId: `csv:${input.workspaceId}:${input.importId}`,
  }, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: input.workspaceId,
    mode: input.mode ?? "new",
    committedAt: input.importedAt,
  });
  assert.equal(committed.committed, true, committed.reason);
  return prepared;
}

function reset(): void {
  resetCsvRealDataImportStoreForTests();
  resetOutcomeObservationCaptureForTests();
  resetPostDecisionCaptureForTests();
}

test("the November proposal names the KPI, limit, currency, and month, and is stored only when the decision is confirmed", () => {
  const parsed = parseManagerKpiTargetUtterance(normalizeNexoraConversationalUtterance(
    "Go with B, monthly operating cost at most USD 100,000 for November 2026.",
  ));
  assert.equal(parsed?.kind, "proposal");
  if (parsed?.kind !== "proposal") return;
  assert.equal(parsed.scenarioHint, "b");
  assert.equal(parsed.proposal.kpiId, KPI);
  assert.equal(parsed.proposal.comparator, "lte");
  assert.equal(parsed.proposal.numericTarget, 100_000);
  assert.equal(parsed.proposal.unit, "USD");
  assert.equal(parsed.proposal.reportingMonth, "2026-11");
  assert.equal(parsed.proposal.observationCondition, "reporting-month");
  const confirmation = presentManagerKpiTargetConfirmation(parsed.proposal);
  assert.match(confirmation, /Monthly Operating Cost/);
  assert.match(confirmation, /at most/);
  assert.match(confirmation, /100000 USD/);
  assert.match(confirmation, /November 2026/);
  assert.match(confirmation, /Confirm\?$/);
  assert.equal(describeApprovedKpiTargetTerms(parsed.proposal).includes("first valid reading"), false);
  assert.equal(parseManagerKpiTargetUtterance(
    "go with b monthly operating cost at most 100000 usd",
  ), null);
  assert.equal(
    parseManagerKpiTargetUtterance("go with b capacity utilization at most 95")?.kind,
    "proposal",
  );

  const runtime = createNexoraCanonicalDecisionRuntime();
  assert.equal(runtime.adapter.listDecisions().length, 0);
  const approved = runtime.adapter.transitionDecision({
    decisionId: "cc10:decision:finance-november",
    action: "approve",
    title: "November operating cost limit",
    subjectIds: [SUBJECT],
    scenarioId: SCENARIO,
    scenarioRevision: 1,
    workspaceId: "finance-target",
    committedAt: START,
    approvedKpiTarget: { ...parsed.proposal, scenarioId: SCENARIO, scenarioRevision: 1 },
  });
  assert.equal(approved.status, "applied");
  assert.equal(approved.decision?.approvedKpiTarget?.reportingMonth, "2026-11");
  assert.equal(approved.decision?.approvedKpiTarget?.numericTarget, 100_000);
});

function judge(input: { readonly actual: number; readonly result: "not-met" | "met"; readonly delta: number }) {
  reset();
  const company = createManagerWorkspaceFromEntry({ name: `Finance ${input.actual}`, kind: "BUSINESS" });
  const other = createManagerWorkspaceFromEntry({ name: `Finance other ${input.actual}`, kind: "BUSINESS" });
  assert.ok(company && other);
  setActiveWorkspace(company.workspaceId);
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "october-baseline",
    year: 2026,
    month: 10,
    total: BASELINE_TOTAL,
    importedAt: OCTOBER_AT,
  });
  const decisionRuntime = createNexoraCanonicalDecisionRuntime();
  const proposal = parseManagerKpiTargetUtterance(
    "go with b monthly operating cost at most usd 100 000 for november 2026",
  );
  assert.equal(proposal?.kind, "proposal");
  if (proposal?.kind !== "proposal") return;
  const decisionId = `cc10:decision:finance:${input.actual}`;
  const approved = decisionRuntime.adapter.transitionDecision({
    decisionId,
    action: "approve",
    title: "November operating cost limit",
    subjectIds: [SUBJECT],
    scenarioId: SCENARIO,
    scenarioRevision: 1,
    workspaceId: company.workspaceId,
    committedAt: START,
    approvedKpiTarget: { ...proposal.proposal, scenarioId: SCENARIO, scenarioRevision: 1 },
  });
  assert.equal(approved.status, "applied");
  const executionRuntime = createNexoraCanonicalExecutionRuntime({
    decisionRuntime: decisionRuntime.adapter,
    now: () => START,
  });
  const created = executionRuntime.createExecution({ decisionId, title: "November operating cost limit" });
  assert.ok(created.execution);
  assert.equal(executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "prepare" }).status, "applied");
  const started = executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "start" });
  assert.equal(started.execution?.startedAt, START);
  const syncInput = {
    executions: executionRuntime.listExecutions(),
    decisions: decisionRuntime.adapter.listDecisions(),
    scenarioImpactsById: { [SCENARIO]: [] },
    workspaceId: company.workspaceId,
  };
  const opened = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const openedAssessment = opened.assessments.find((item) => item.decisionId === decisionId);
  assert.equal(openedAssessment?.expectedOutcome?.numericTarget, 100_000);
  assert.equal(openedAssessment?.expectedOutcome?.reportingMonth, "2026-11");
  assert.equal(listLiveExecutionCaptureContextsForTests()[0]?.workspaceId, company.workspaceId);
  assert.equal(openedAssessment?.baseline?.numericValue, BASELINE_TOTAL);
  assert.notEqual(openedAssessment?.baseline?.numericValue, 100_000);
  assert.match(openedAssessment?.baseline?.source ?? "", /october-baseline/);

  publishMonth({
    workspaceId: company.workspaceId,
    importId: "october-after-start",
    year: 2026,
    month: 10,
    total: 108_000,
    importedAt: "2026-12-01T00:00:00.000Z",
  });
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "november-cad",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: "2026-12-02T00:00:00.000Z",
    currency: "CAD",
  });
  setActiveWorkspace(other.workspaceId);
  publishMonth({
    workspaceId: other.workspaceId,
    importId: "november-other",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: "2026-12-03T00:00:00.000Z",
  });
  setActiveWorkspace(company.workspaceId);
  const pending = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const pendingAssessment = pending.assessments.find((item) => item.decisionId === decisionId);
  assert.equal(pendingAssessment?.actualOutcome ?? null, null);
  assert.equal(pendingAssessment?.comparison.incompatibilityReason, "actual-unavailable");
  assert.equal(listCapturedObservations().filter((item) => item.executionId === created.execution?.executionId && item.eligibleAsActualOutcome).length, 0);

  const prepared = publishMonth({
    workspaceId: company.workspaceId,
    importId: "november-usd",
    year: 2026,
    month: 11,
    total: input.actual,
    importedAt: DECEMBER_AT,
  });
  const judged = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const assessment = judged.assessments.find((item) => item.decisionId === decisionId);
  assert.ok(assessment);
  assert.equal(assessment.comparison.result, input.result);
  assert.equal(assessment.comparison.numericDelta, input.delta);
  assert.equal(assessment.actualOutcome?.numericValue, input.actual);
  assert.equal(assessment.actualOutcome?.unit, "USD");
  assert.equal(assessment.baseline?.numericValue, BASELINE_TOTAL);
  assert.match(describeNumericTargetJudgment(assessment) ?? "", input.delta === 0
    ? /0 USD from the limit/
    : /8000 USD above the limit/);
  const published = readCsvPublishedMonthlyOperatingCost({
    workspaceId: company.workspaceId,
    reportingMonth: "2026-11",
    currency: "USD",
  });
  assert.equal(published?.value, input.actual);
  assert.equal(published?.reportingMonth, "2026-11");
  assert.equal(published?.observedAt, DECEMBER_AT);
  assert.equal(published?.mappingId, prepared.mapping.mappingId);
  assert.match(assessment.actualOutcome?.provenanceRefs.join(" ") ?? "", new RegExp(published?.sourceContextId ?? "missing"));
  assert.match(assessment.actualOutcome?.provenanceRefs.join(" ") ?? "", /mapping:/);
  assert.match(assessment.actualOutcome?.provenanceRefs.join(" ") ?? "", /reporting-month:2026-11/);

  publishMonth({
    workspaceId: company.workspaceId,
    importId: "november-usd",
    year: 2026,
    month: 11,
    total: input.actual,
    importedAt: "2026-12-20T00:00:00.000Z",
    mode: "replace",
  });
  const replayed = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const replay = replayed.assessments.find((item) => item.decisionId === decisionId);
  const linked = listCapturedObservations().filter((item) => item.executionId === created.execution?.executionId && item.eligibleAsActualOutcome);
  assert.equal(linked.length, 1);
  assert.equal(linked[0]?.value, input.actual);
  assert.equal(replay?.actualOutcome?.observationId, assessment.actualOutcome?.observationId);
  assert.equal(replay?.comparison.result, input.result);
  assert.equal(decisionRuntime.adapter.getDecision(decisionId)?.approvedKpiTarget?.numericTarget, 100_000);
  assert.equal(started.execution?.decisionId, decisionId);
}

test("November USD 108,000 is not met by 8,000 and a December import stays November", () => {
  judge({ actual: 108_000, result: "not-met", delta: 8_000 });
});

test("a decision stored as overview uses the activated subject's workspace", () => {
  reset();
  resetWorkspaceManagementSubjectsForTests();
  const company = createManagerWorkspaceFromEntry({ name: "Finance overview handoff", kind: "BUSINESS" });
  const other = createManagerWorkspaceFromEntry({ name: "Finance overview other", kind: "BUSINESS" });
  assert.ok(company && other);
  setActiveWorkspace(company.workspaceId);
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "october-baseline",
    year: 2026,
    month: 10,
    total: BASELINE_TOTAL,
    importedAt: OCTOBER_AT,
  });
  const source = listCsvRealDataImports(company.workspaceId).find((item) => item.sourceContextId.includes("october-baseline"));
  assert.ok(source);
  const proposal = proposeOperatingCostManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: "finance",
    source,
  });
  assert.ok(proposal);
  const activated = activateCapacityManagementSubject(proposal, OCTOBER_AT);
  assert.equal(activated.ok, true);
  if (!activated.ok) return;
  const parsed = parseManagerKpiTargetUtterance(
    "go with b monthly operating cost at most usd 100 000 for november 2026",
  );
  assert.equal(parsed?.kind, "proposal");
  if (parsed?.kind !== "proposal") return;
  const decisionRuntime = createNexoraCanonicalDecisionRuntime();
  const decisionId = "cc10:decision:finance:overview";
  const approved = decisionRuntime.adapter.transitionDecision({
    decisionId,
    action: "approve",
    title: "November operating cost limit",
    subjectIds: [activated.subject.subjectId],
    scenarioId: SCENARIO,
    scenarioRevision: 1,
    workspaceId: "overview",
    committedAt: START,
    approvedKpiTarget: { ...parsed.proposal, scenarioId: SCENARIO, scenarioRevision: 1 },
  });
  assert.equal(approved.status, "applied");
  const executionRuntime = createNexoraCanonicalExecutionRuntime({
    decisionRuntime: decisionRuntime.adapter,
    now: () => START,
  });
  const created = executionRuntime.createExecution({ decisionId, title: "November operating cost limit" });
  assert.ok(created.execution);
  assert.equal(executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "prepare" }).status, "applied");
  assert.equal(executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "start" }).status, "applied");
  const syncInput = {
    executions: executionRuntime.listExecutions(),
    decisions: decisionRuntime.adapter.listDecisions(),
    scenarioImpactsById: { [SCENARIO]: [] },
    workspaceId: company.workspaceId,
  };
  const opened = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const openedAssessment = opened.assessments.find((item) => item.decisionId === decisionId);
  assert.equal(listLiveExecutionCaptureContextsForTests()[0]?.workspaceId, company.workspaceId);
  assert.equal(openedAssessment?.baseline?.numericValue, BASELINE_TOTAL);
  assert.match(openedAssessment?.baseline?.source ?? "", /october-baseline/);
  setActiveWorkspace(other.workspaceId);
  publishMonth({
    workspaceId: other.workspaceId,
    importId: "november-other",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: "2026-12-03T00:00:00.000Z",
  });
  setActiveWorkspace(company.workspaceId);
  const pending = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  assert.equal(pending.assessments.find((item) => item.decisionId === decisionId)?.comparison.incompatibilityReason, "actual-unavailable");
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "november-usd",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: DECEMBER_AT,
  });
  const judged = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const assessment = judged.assessments.find((item) => item.decisionId === decisionId);
  assert.equal(assessment?.comparison.result, "not-met");
  assert.equal(assessment?.comparison.numericDelta, 8_000);
  assert.equal(assessment?.actualOutcome?.numericValue, 108_000);
  assert.match(assessment?.actualOutcome?.provenanceRefs.join(" ") ?? "", /reporting-month:2026-11/);
  resetWorkspaceManagementSubjectsForTests();
});

test("an explicit conflicting workspace is refused for an activated subject", () => {
  reset();
  resetWorkspaceManagementSubjectsForTests();
  const company = createManagerWorkspaceFromEntry({ name: "Finance subject home", kind: "BUSINESS" });
  const other = createManagerWorkspaceFromEntry({ name: "Finance conflicting caller", kind: "BUSINESS" });
  assert.ok(company && other);
  setActiveWorkspace(company.workspaceId);
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "october-baseline",
    year: 2026,
    month: 10,
    total: BASELINE_TOTAL,
    importedAt: OCTOBER_AT,
  });
  publishMonth({
    workspaceId: company.workspaceId,
    importId: "november-usd",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: DECEMBER_AT,
  });
  setActiveWorkspace(other.workspaceId);
  publishMonth({
    workspaceId: other.workspaceId,
    importId: "november-other",
    year: 2026,
    month: 11,
    total: 108_000,
    importedAt: DECEMBER_AT,
  });
  setActiveWorkspace(company.workspaceId);
  const source = listCsvRealDataImports(company.workspaceId).find((item) => item.sourceContextId.includes("october-baseline"));
  assert.ok(source);
  const proposal = proposeOperatingCostManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: "finance",
    source,
  });
  assert.ok(proposal);
  const activated = activateCapacityManagementSubject(proposal, OCTOBER_AT);
  assert.equal(activated.ok, true);
  if (!activated.ok) return;
  const parsed = parseManagerKpiTargetUtterance(
    "go with b monthly operating cost at most usd 100 000 for november 2026",
  );
  assert.equal(parsed?.kind, "proposal");
  if (parsed?.kind !== "proposal") return;
  const decisionRuntime = createNexoraCanonicalDecisionRuntime();
  const decisionId = "cc10:decision:finance:conflict";
  assert.equal(decisionRuntime.adapter.transitionDecision({
    decisionId,
    action: "approve",
    title: "November operating cost limit",
    subjectIds: [activated.subject.subjectId],
    scenarioId: SCENARIO,
    scenarioRevision: 1,
    workspaceId: other.workspaceId,
    committedAt: START,
    approvedKpiTarget: { ...parsed.proposal, scenarioId: SCENARIO, scenarioRevision: 1 },
  }).status, "applied");
  const executionRuntime = createNexoraCanonicalExecutionRuntime({
    decisionRuntime: decisionRuntime.adapter,
    now: () => START,
  });
  const created = executionRuntime.createExecution({ decisionId, title: "November operating cost limit" });
  assert.ok(created.execution);
  assert.equal(executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "prepare" }).status, "applied");
  assert.equal(executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "start" }).status, "applied");
  const shared = {
    executions: executionRuntime.listExecutions(),
    decisions: decisionRuntime.adapter.listDecisions(),
    scenarioImpactsById: { [SCENARIO]: [] },
  };
  syncLiveExecutionCaptureContexts({ ...shared, workspaceId: other.workspaceId });
  assert.equal(listLiveExecutionCaptureContextsForTests().some((item) => item.executionId === created.execution?.executionId), false);
  const refused = synchronizeLiveExecutionOutcomeEvaluation({ ...shared, workspaceId: company.workspaceId });
  assert.equal(refused.assessments.some((item) => item.decisionId === decisionId), false);
  assert.equal(listCapturedObservations().some((item) => item.executionId === created.execution?.executionId), false);
  resetWorkspaceManagementSubjectsForTests();
});

test("reopen keeps one outcome when two workspaces share the execution id", () => {
  reset();
  resetWorkspaceManagementSubjectsForTests();
  resetGroundedLearningForTests();
  const home = createManagerWorkspaceFromEntry({ name: "Finance shared home", kind: "BUSINESS" });
  const other = createManagerWorkspaceFromEntry({ name: "Finance shared other", kind: "BUSINESS" });
  assert.ok(home && other);
  const decisionId = "cc10:decision:cc9:scenario:do-nothing:do-nothing:v1";
  const executionId = `execution-${decisionId}`;
  const parsed = parseManagerKpiTargetUtterance(
    "go with b monthly operating cost at most usd 100 000 for november 2026",
  );
  assert.equal(parsed?.kind, "proposal");
  if (parsed?.kind !== "proposal") return;
  const storedTarget = { ...parsed.proposal, scenarioId: SCENARIO, scenarioRevision: 1 };
  function activate(company: NonNullable<typeof home>, total: number) {
    setActiveWorkspace(company.workspaceId);
    publishMonth({
      workspaceId: company.workspaceId,
      importId: "october-baseline",
      year: 2026,
      month: 10,
      total: BASELINE_TOTAL,
      importedAt: OCTOBER_AT,
    });
    publishMonth({
      workspaceId: company.workspaceId,
      importId: "november-usd",
      year: 2026,
      month: 11,
      total,
      importedAt: DECEMBER_AT,
    });
    const source = listCsvRealDataImports(company.workspaceId).find((item) => item.sourceContextId.includes("october-baseline"));
    assert.ok(source);
    const proposal = proposeOperatingCostManagementSubject({
      workspaceId: company.workspaceId,
      workspaceName: company.name,
      deckId: "finance",
      source,
    });
    assert.ok(proposal);
    const activated = activateCapacityManagementSubject(proposal, OCTOBER_AT);
    assert.equal(activated.ok, true);
    if (!activated.ok) throw new Error("activation failed");
    const decisionRuntime = createNexoraCanonicalDecisionRuntime();
    assert.equal(decisionRuntime.adapter.transitionDecision({
      decisionId,
      action: "approve",
      title: "November operating cost limit",
      subjectIds: [activated.subject.subjectId],
      scenarioId: SCENARIO,
      scenarioRevision: 1,
      workspaceId: "overview",
      committedAt: START,
      approvedKpiTarget: storedTarget,
    }).status, "applied");
    const executionRuntime = createNexoraCanonicalExecutionRuntime({
      decisionRuntime: decisionRuntime.adapter,
      now: () => START,
    });
    const created = executionRuntime.createExecution({ decisionId, title: "November operating cost limit" });
    assert.equal(created.execution?.executionId, executionId);
    assert.equal(executionRuntime.transitionExecution({ executionId, action: "prepare" }).status, "applied");
    assert.equal(executionRuntime.transitionExecution({ executionId, action: "start" }).status, "applied");
    return {
      subjectId: activated.subject.subjectId,
      decision: decisionRuntime.adapter.getDecision(decisionId)!,
      execution: executionRuntime.listExecutions()[0]!,
    };
  }
  const first = activate(home, 108_000);
  const second = activate(other, 100_000);
  assert.equal(first.execution.executionId, second.execution.executionId);
  assert.equal(first.decision.decisionId, second.decision.decisionId);
  function sync(companyId: string, pair: typeof first) {
    setActiveWorkspace(companyId);
    return synchronizeLiveExecutionOutcomeEvaluation({
      executions: [pair.execution],
      decisions: [pair.decision],
      scenarioImpactsById: { [SCENARIO]: [] },
      workspaceId: companyId,
    });
  }
  const homeJudged = sync(home.workspaceId, first);
  const homeAssessment = homeJudged.assessments.find((item) => item.subjectId === first.subjectId);
  assert.equal(homeAssessment?.comparison.numericDelta, 8_000);
  assert.equal(homeAssessment?.actualOutcome?.numericValue, 108_000);
  const homeObservation = homeAssessment?.actualOutcome?.observationId;
  assert.ok(homeObservation);
  const homeLearning = projectGroundedLearningIntelligence({
    workspaceId: home.workspaceId,
    subjectId: first.subjectId,
    createdAt: DECEMBER_AT,
    assessment: homeAssessment,
    decisionId,
    executionId,
  });
  const otherJudged = sync(other.workspaceId, second);
  const otherAssessment = otherJudged.assessments.find((item) => item.subjectId === second.subjectId);
  assert.equal(otherAssessment?.actualOutcome?.numericValue, 100_000);
  assert.equal(otherAssessment?.comparison.numericDelta, 0);
  assert.notEqual(otherAssessment?.actualOutcome?.observationId, homeObservation);
  const replayed = sync(home.workspaceId, first);
  const replay = replayed.assessments.find((item) => item.subjectId === first.subjectId);
  assert.equal(replay?.actualOutcome?.observationId, homeObservation);
  assert.equal(replay?.comparison.numericDelta, 8_000);
  const homeLinks = listCapturedObservations().filter((item) =>
    item.executionId === executionId && item.subjectId === first.subjectId && item.eligibleAsActualOutcome);
  const otherLinks = listCapturedObservations().filter((item) =>
    item.executionId === executionId && item.subjectId === second.subjectId && item.eligibleAsActualOutcome);
  assert.equal(homeLinks.length, 1);
  assert.equal(otherLinks.length, 1);
  assert.equal(homeLinks[0]?.value, 108_000);
  assert.equal(otherLinks[0]?.value, 100_000);
  const replayLearning = projectGroundedLearningIntelligence({
    workspaceId: home.workspaceId,
    subjectId: first.subjectId,
    createdAt: DECEMBER_AT,
    assessment: replay,
    decisionId,
    executionId,
  });
  assert.deepEqual(replayLearning.candidates.map((item) => item.learningId), homeLearning.candidates.map((item) => item.learningId));
  assert.equal(replayLearning.candidates.length, homeLearning.candidates.length);
  resetWorkspaceManagementSubjectsForTests();
  resetGroundedLearningForTests();
});

test("November USD 100,000 meets the limit with deviation zero", () => {
  judge({ actual: 100_000, result: "met", delta: 0 });
});
