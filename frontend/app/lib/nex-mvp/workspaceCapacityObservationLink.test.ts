/**
 * A workspace Capacity subject must link a post-start capacity-utilization
 * publication to the approved execution. The KPI object id stays the
 * production object. The subject id stays the workspace subject.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { createNexoraCanonicalDecisionRuntime } from "../conversational-control/executiveDecisionRuntimeAdapter.ts";
import { createNexoraCanonicalExecutionRuntime } from "../conversational-control/executiveExecutionRuntimeAdapter.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport } from "../data-reality/csvRealDataVerticalSlice.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import {
  activateCapacityManagementSubject,
  proposeCapacityManagementSubject,
  resetWorkspaceManagementSubjectsForTests,
} from "../managed-subject-identity/workspaceManagementSubject.ts";
import { listCapturedObservations } from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import { resetOutcomeObservationCaptureForTests } from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import {
  registerPostDecisionCaptureContext,
  resetPostDecisionCaptureForTests,
} from "./nexoraPostDecisionObservationCapture.ts";
import { synchronizeLiveExecutionOutcomeEvaluation } from "./nexoraOutcomeLearningRuntimeIntegration.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const KPI = "kpi.production.capacity-utilization";
const SCENARIO = "cc9:scenario:do-nothing:do-nothing:v1";
const START = "2026-11-20T23:48:34.360Z";
const BASELINE_AT = "2026-11-20T22:45:02.059Z";
const MEASURED_AT = "2026-11-20T23:48:59.648Z";

function commitReading(workspaceId: string, importId: string, at: string, used: number) {
  const csvText = `usedCapacity,totalCapacity\n${used},100\n`;
  const prepared = prepareCsvRealDataImport({
    workspaceId,
    fileName: `${importId}.csv`,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: at,
    observedAt: at,
    sourceContextId: `csv:workspace-link:${importId}`,
  });
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: at,
  });
  assert.equal(result.committed, true, result.reason);
  assert.ok(result.current);
  return result.current;
}

test("a workspace Capacity subject links the first post-start 97% reading to the approved 95% execution", () => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceManagementSubjectsForTests();
  resetOutcomeObservationCaptureForTests();
  resetPostDecisionCaptureForTests();
  const company = createManagerWorkspaceFromEntry({ name: "Capacity Link Co", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  const baseline = commitReading(company.workspaceId, "baseline", BASELINE_AT, 80);
  const proposal = proposeCapacityManagementSubject({
    workspaceId: company.workspaceId,
    workspaceName: company.name,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    source: baseline,
  });
  assert.ok(proposal);
  const activated = activateCapacityManagementSubject(proposal, BASELINE_AT);
  assert.equal(activated.ok, true);
  if (!activated.ok) return;

  const decisionRuntime = createNexoraCanonicalDecisionRuntime();
  const decisionId = `cc10:decision:${SCENARIO}`;
  const approved = decisionRuntime.adapter.transitionDecision({
    decisionId,
    action: "approve",
    title: "No Action on Capacity",
    subjectIds: [activated.subject.subjectId],
    scenarioId: SCENARIO,
    scenarioRevision: 1,
    workspaceId: company.workspaceId,
    committedAt: BASELINE_AT,
    approvedKpiTarget: {
      kpiId: KPI,
      comparator: "lte",
      numericTarget: 95,
      unit: "%",
      observationCondition: "next-eligible-post-start",
      scenarioId: SCENARIO,
      scenarioRevision: 1,
    },
  });
  assert.equal(approved.status, "applied");
  const executionRuntime = createNexoraCanonicalExecutionRuntime({
    decisionRuntime: decisionRuntime.adapter,
    now: () => START,
  });
  const created = executionRuntime.createExecution({ decisionId, title: "Implement No Action on Capacity" });
  assert.ok(created.execution);
  const prepared = executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "prepare" });
  assert.equal(prepared.status, "applied");
  const started = executionRuntime.transitionExecution({ executionId: created.execution.executionId, action: "start" });
  assert.equal(started.execution?.status, "in-progress");
  assert.equal(started.execution?.startedAt, START);

  const syncInput = {
    executions: executionRuntime.listExecutions(),
    decisions: decisionRuntime.adapter.listDecisions(),
    scenarioSourceById: { [SCENARIO]: activated.subject.subjectId },
    scenarioImpactsById: {
      [SCENARIO]: [Object.freeze({
        subjectId: activated.subject.subjectId,
        kpiId: KPI,
        metricKey: "capacity-pressure",
        direction: "decrease",
      })],
    },
    focusedSubjectId: activated.subject.subjectId,
    workspaceId: company.workspaceId,
  };
  commitReading(company.workspaceId, "already-arrived", "2026-11-20T23:48:40.000Z", 97);
  const withoutLiveImpacts = synchronizeLiveExecutionOutcomeEvaluation({ ...syncInput, scenarioImpactsById: {} });
  assert.equal(withoutLiveImpacts.assessments[0]?.expectedOutcome?.numericTarget, 95);
  synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  registerPostDecisionCaptureContext({
    decisionId: null,
    executionId: null,
    subjectId: activated.subject.subjectId,
    expected: null,
    expectations: [],
    window: null,
    binding: null,
    linkBasis: null,
  });
  commitReading(company.workspaceId, "after-start", MEASURED_AT, 97);
  const judged = synchronizeLiveExecutionOutcomeEvaluation(syncInput);
  const assessment = judged.assessments.find((item) => item.decisionId === decisionId);
  assert.ok(assessment);
  assert.equal(assessment.comparison.result, "not-met");
  assert.equal(assessment.comparison.numericDelta, 2);
  assert.equal(assessment.actualOutcome?.numericValue, 97);
  assert.equal(assessment.expectedOutcome?.numericTarget, 95);
  const linked = listCapturedObservations().filter((item) => item.executionId === started.execution?.executionId && item.eligibleAsActualOutcome);
  assert.equal(linked.length, 1);
  assert.equal(linked[0]?.metricId, KPI);
  assert.equal(linked[0]?.observedAt, "2026-11-20T23:48:40.000Z");
  const baselineObservation = listCapturedObservations().find((item) => item.observedAt === BASELINE_AT);
  assert.equal(baselineObservation?.value, 80);
  assert.ok(MEASURED_AT > START);
});
