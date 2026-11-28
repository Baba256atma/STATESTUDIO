/** NPA-T — one manager-approved numeric KPI target, through the live conversation. */

import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";

import { parseManagerKpiTargetUtterance } from "../conversational-control/approvedKpiNumericTarget.ts";
import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { projectDefaultNexoraMvpConversationalSubjects } from "../conversational-control/conversationalSubjectRegistry.ts";
import {
  createNexoraCanonicalDecisionRuntime,
  hydrateNexoraCanonicalDecisionRuntimeRecords,
  serializeNexoraCanonicalDecisionRuntimeState,
} from "../conversational-control/executiveDecisionRuntimeAdapter.ts";
import { createNexoraCanonicalExecutionRuntime } from "../conversational-control/executiveExecutionRuntimeAdapter.ts";
import {
  commitPreparedCsvRealDataImport,
  listCsvPublishedKpiObservations,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport } from "../data-reality/csvRealDataVerticalSlice.ts";
import { resetLiveDataConnectionStoreForTests } from "../data-reality/liveDataConnectionStore.ts";
import {
  listSupportedGroundedLearningForSubject,
  resetGroundedLearningForTests,
} from "../executive-intelligence/nexoraGroundedLearningIntelligence.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "./nexoraMVPObjectInteraction.ts";
import { projectLiveOutcomeIntelligence } from "../executive-intelligence/nexoraLiveOutcomeIntelligence.ts";
import {
  listCapturedObservations,
  projectOutcomeObservationCapture,
  resetOutcomeObservationCaptureForTests,
} from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import { resetDecisionOutcomeCommitmentForTests } from "./nexoraDecisionOutcomeCommitment.ts";
import {
  listLiveExecutionCaptureContextsForTests,
  resetPostDecisionCaptureForTests,
} from "./nexoraPostDecisionObservationCapture.ts";
import type { RmsCc5Turn } from "../rms/rmsManagerCc5Adapter.ts";
import { setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const KPI = "kpi.production.capacity-utilization";

function resetAll(): void {
  resetCsvRealDataImportStoreForTests();
  resetLiveDataConnectionStoreForTests();
  resetOutcomeObservationCaptureForTests();
  resetPostDecisionCaptureForTests();
  resetDecisionOutcomeCommitmentForTests();
  resetGroundedLearningForTests();
  setActiveWorkspace("overview");
}

function speak(
  previous: RmsCc5Turn | null,
  utterance: string,
  seed: string,
  startedAt = "2026-03-15T00:00:00.000Z",
): RmsCc5Turn {
  const decisionRuntime = previous?.decisionRuntime ?? createNexoraCanonicalDecisionRuntime().adapter;
  const executionRuntime =
    previous?.executionRuntime ??
    createNexoraCanonicalExecutionRuntime({
      decisionRuntime,
      now: () => startedAt,
    });
  return executeNexoraConversationalExperience({
    utterance,
    conversationContext: previous?.nextConversationContext ?? Object.freeze({
      currentSubjectId: null,
      previousSubjectIds: Object.freeze([]),
    }),
    executiveContext: previous?.nextExecutiveContext ?? null,
    executiveSubjects: projectDefaultNexoraMvpConversationalSubjects(),
    runtimeState: previous?.nextRuntimeState ?? createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog: getDefaultNexoraMVPObjectInteractionCatalog(),
    previousUtterance: previous?.managerMessage.text ?? null,
    previousManagerObjectSession: previous?.managerObjectTurn.session ?? createEmptyManagerObjectSession(),
    scenarioSession: previous?.nextScenarioSession ?? null,
    decisionSession: previous?.nextDecisionSession ?? null,
    decisionRuntime,
    executionRuntime,
    pendingTurnExpectation: previous?.nextPendingTurnExpectation ?? null,
    decisionCommittedAt: startedAt,
    messageIdSeed: `npa-t-target-${seed}`,
  }) as RmsCc5Turn;
}

function publishCapacity(input: {
  readonly id: string;
  readonly observedAt: string;
  readonly used: number;
  readonly total: number;
}) {
  const csvText = `usedCapacity,totalCapacity\n${input.used},${input.total}\n`;
  const prepared = prepareCsvRealDataImport({
    workspaceId: "overview",
    fileName: `${input.id}.csv`,
    fileSize: csvText.length,
    csvText,
    importId: input.id,
    importedAt: input.observedAt,
    observedAt: input.observedAt,
    sourceContextId: `csv:npa-t-target:${input.id}`,
  });
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: "overview",
    mode: "new",
    committedAt: input.observedAt,
  });
  assert.equal(result.committed, true, result.reason);
}

function selectCapacity(seed: string): RmsCc5Turn {
  const focused = speak(null, "Capacity. Details.", `${seed}-focus`);
  return speak(focused, "Options.", `${seed}-options`);
}

function propose(previous: RmsCc5Turn, letter: "A" | "B", limit: number, seed: string): RmsCc5Turn {
  return speak(
    previous,
    `Go with ${letter}, capacity utilization at most ${limit}%.`,
    seed,
  );
}

function assessmentFor(decisionId: string) {
  const context = listLiveExecutionCaptureContextsForTests().find((item) => item.decisionId === decisionId);
  const expectation =
    context?.expectations?.find((entry) => entry.provenanceRefs.includes(`data-reality-kpi:${KPI}`)) ??
    context?.expected ??
    null;
  const captured = listCapturedObservations().filter(
    (item) =>
      item.executionId === context?.executionId &&
      item.metricId === KPI &&
      item.eligibleAsActualOutcome,
  );
  const assessment = projectLiveOutcomeIntelligence({
    subjectId: "obj-capacity",
    decisionId,
    executionId: context?.executionId ?? null,
    expected: expectation,
    capture: projectOutcomeObservationCapture({
      subjectId: "obj-capacity",
      expected: expectation,
      window: context?.window ?? null,
    }),
  });
  return { context, expectation, captured, assessment };
}

function supportedLearningCount(): number {
  return (
    listSupportedGroundedLearningForSubject({ workspaceId: "overview", subjectId: "obj-capacity" }).length +
    listSupportedGroundedLearningForSubject({ workspaceId: "nexora-mvp", subjectId: "obj-capacity" }).length
  );
}

describe("manager-approved numeric KPI target", () => {
  beforeEach(() => {
    resetAll();
  });

  test("plain Go with B approves the scenario and stores no numeric target", () => {
    let turn = selectCapacity("plain");
    turn = speak(turn, "Go with B.", "plain-commit");
    const decision = turn.decisionRuntime!.listDecisions().find((item) => item.status === "Approved");
    assert.equal(decision?.scenarioId, "cc9:scenario:do-nothing:do-nothing:v1");
    assert.equal(decision?.approvedKpiTarget ?? null, null);
    assert.equal(decision?.committedBy, "manager");
  });

  test("an unconfirmed proposal and an incompatible unit produce no numeric judgment", () => {
    const proposed = propose(selectCapacity("pending"), "B", 95, "pending-propose");
    assert.match(proposed.response, /Capacity Utilization must be at most 95%/);
    assert.match(
      proposed.response,
      /We’ll evaluate the first valid reading we receive that was measured after this execution starts\. Confirm\?/,
    );
    assert.equal(
      proposed.decisionRuntime!.listDecisions().some((item) => item.approvedKpiTarget != null),
      false,
    );
    const asked = speak(proposed, "Did it work?", "pending-ask");
    assert.doesNotMatch(asked.response, /not-met|was not met|Approved target/i);

    const rejected = speak(
      selectCapacity("unit"),
      "Go with B, capacity utilization at most 95 usd.",
      "unit-propose",
    );
    assert.match(rejected.response, /unit does not match/i);
    assert.equal(
      rejected.decisionRuntime!.listDecisions().some((item) => item.approvedKpiTarget != null),
      false,
    );
    assert.equal(parseManagerKpiTargetUtterance("go with b capacity utilization at most 95 usd")?.kind, "incompatible-unit");
  });

  test("approved maximum 95 and observation 100 is not met by 5 points and stays the next eligible observation", () => {
    publishCapacity({ id: "base-100", observedAt: "2026-03-01T00:00:00.000Z", used: 80, total: 100 });
    let turn = propose(selectCapacity("miss"), "B", 95, "miss-propose");
    assert.match(
      turn.response,
      /Capacity Utilization must be at most 95%\. We’ll evaluate the first valid reading we receive that was measured after this execution starts\. Confirm\?/,
    );
    const before = turn.decisionRuntime!.listDecisions().filter((item) => item.approvedKpiTarget != null);
    assert.equal(before.length, 0);
    turn = speak(turn, "Confirm this target.", "miss-confirm");
    const decision = turn.decisionRuntime!.listDecisions().find((item) => item.approvedKpiTarget != null);
    assert.ok(decision?.approvedKpiTarget);
    assert.equal(decision.approvedKpiTarget.kpiId, KPI);
    assert.equal(decision.approvedKpiTarget.comparator, "lte");
    assert.equal(decision.approvedKpiTarget.numericTarget, 95);
    assert.equal(decision.approvedKpiTarget.unit, "%");
    assert.equal(decision.approvedKpiTarget.observationCondition, "next-eligible-post-start");
    assert.equal(decision.approvedKpiTarget.scenarioId, decision.scenarioId);
    assert.equal(decision.committedBy, "manager");
    assert.equal(decision.status, "Approved");
    turn = speak(turn, "Start it.", "miss-start");
    publishCapacity({ id: "obs-100", observedAt: "2026-04-01T00:00:00.000Z", used: 100, total: 100 });
    const worked = speak(turn, "Did it work?", "miss-worked");
    const first = assessmentFor(decision.decisionId);
    assert.equal(first.expectation?.numericTarget, 95);
    assert.equal(first.expectation?.comparator, "lte");
    assert.equal(first.expectation?.unit, "%");
    assert.equal(first.assessment.comparison.result, "not-met");
    assert.equal(first.assessment.comparison.comparable, true);
    assert.equal(first.assessment.comparison.numericDelta, 5);
    assert.equal(first.assessment.actualOutcome?.numericValue, 100);
    const judgedId = first.assessment.actualOutcome?.observationId ?? null;
    assert.ok(judgedId);
    assert.match(worked.response, /The expected Outcome was not met/);
    assert.match(worked.response, /Approved target at most 95%/);
    assert.match(worked.response, /Observed 100%/);
    assert.match(worked.response, /5 percentage points above the limit/);
    const reassess = speak(worked, "Is this still a problem?", "miss-reassess");
    assert.equal(reassess.ecaLearningClosureJudgment?.consumedSupportedLearning, true);
    assert.match(reassess.response, /not-met/);
    assert.match(reassess.response, /Approved target at most 95%/);
    assert.match(reassess.response, /Observed 100%/);
    assert.match(reassess.response, /5 percentage points above the limit/);

    publishCapacity({ id: "obs-later", observedAt: "2026-05-01T00:00:00.000Z", used: 80, total: 100 });
    const replay = speak(reassess, "Did it work?", "miss-replay");
    const after = assessmentFor(decision.decisionId);
    assert.equal(after.assessment.actualOutcome?.observationId, judgedId);
    assert.equal(after.assessment.actualOutcome?.numericValue, 100);
    assert.equal(after.assessment.comparison.result, "not-met");
    assert.match(replay.response, /Observed 100%/);
    assert.equal(
      listCsvPublishedKpiObservations().some((item) => item.observationId.includes("obs-later") || item.value === 80),
      true,
    );
  });

  test("approved maximum 95 and observation 95 is met", () => {
    publishCapacity({ id: "base-95", observedAt: "2026-03-01T00:00:00.000Z", used: 80, total: 100 });
    let turn = propose(selectCapacity("met"), "B", 95, "met-propose");
    turn = speak(turn, "Confirm this target.", "met-confirm");
    const decision = turn.decisionRuntime!.listDecisions().find((item) => item.approvedKpiTarget?.numericTarget === 95);
    assert.ok(decision);
    turn = speak(turn, "Start it.", "met-start");
    publishCapacity({ id: "obs-95", observedAt: "2026-04-01T00:00:00.000Z", used: 95, total: 100 });
    const worked = speak(turn, "Did it work?", "met-worked");
    const result = assessmentFor(decision.decisionId);
    assert.equal(result.assessment.comparison.result, "met");
    assert.equal(result.assessment.comparison.numericDelta, 0);
    assert.equal(result.assessment.actualOutcome?.numericValue, 95);
    assert.match(worked.response, /The expected Outcome was met/);
    assert.match(worked.response, /0 percentage points from the limit/);
  });

  test("a missing baseline stays on the existing baseline-missing result", () => {
    let turn = propose(selectCapacity("baseline"), "B", 95, "baseline-propose");
    turn = speak(turn, "Confirm this target.", "baseline-confirm");
    const decision = turn.decisionRuntime!.listDecisions().find((item) => item.approvedKpiTarget != null);
    assert.ok(decision);
    turn = speak(turn, "Start it.", "baseline-start");
    publishCapacity({ id: "obs-only", observedAt: "2026-04-01T00:00:00.000Z", used: 100, total: 100 });
    speak(turn, "Did it work?", "baseline-worked");
    const result = assessmentFor(decision.decisionId);
    assert.equal(result.assessment.comparison.result, "unknown");
    assert.equal(result.assessment.comparison.incompatibilityReason, "baseline-missing");
    assert.equal(result.assessment.comparison.comparable, false);
    assert.equal(
      listSupportedGroundedLearningForSubject({ workspaceId: "overview", subjectId: "obj-capacity" }).length +
        listSupportedGroundedLearningForSubject({ workspaceId: "nexora-mvp", subjectId: "obj-capacity" }).length,
      0,
    );
  });

  test("two decisions keep different limits for the same KPI and the same observation", () => {
    publishCapacity({ id: "base-two", observedAt: "2026-03-01T00:00:00.000Z", used: 80, total: 100 });
    let turn = propose(selectCapacity("two"), "B", 95, "two-b-propose");
    turn = speak(turn, "Confirm this target.", "two-b-confirm");
    const first = turn.decisionRuntime!.listDecisions().find((item) => item.approvedKpiTarget?.numericTarget === 95);
    assert.ok(first);
    turn = speak(turn, "Start it.", "two-b-start");
    turn = speak(turn, "What if capacity increases 10%.", "two-what-if");
    const secondScenario = Object.values(turn.nextScenarioSession?.scenariosById ?? {}).find((scenario) => {
      if (scenario.scenarioId === first.scenarioId) return false;
      const impacts = turn.nextScenarioSession?.evaluationsById[scenario.scenarioId]?.impacts ?? [];
      return impacts.some((impact) => impact.kpiId === KPI);
    });
    assert.ok(secondScenario, "a second capacity scenario must track the same KPI");
    turn = speak(
      turn,
      "Go with 10, capacity utilization at most 98%.",
      "two-a-propose",
    );
    assert.match(turn.response, /at most 98%/);
    turn = speak(turn, "Confirm this target.", "two-a-confirm");
    const second = turn.decisionRuntime!.listDecisions().find((item) => item.approvedKpiTarget?.numericTarget === 98);
    assert.ok(second);
    assert.notEqual(second.decisionId, first.decisionId);
    assert.equal(turn.decisionRuntime!.getDecision(first.decisionId)?.approvedKpiTarget?.numericTarget, 95);
    turn = speak(turn, "Start it.", "two-a-start");
    publishCapacity({ id: "obs-97", observedAt: "2026-04-01T00:00:00.000Z", used: 97, total: 100 });
    const worked = speak(turn, "Did it work?", "two-worked");
    const firstResult = assessmentFor(first.decisionId);
    const secondResult = assessmentFor(second.decisionId);
    assert.notEqual(firstResult.context?.executionId, secondResult.context?.executionId);
    assert.equal(firstResult.assessment.actualOutcome?.numericValue, 97);
    assert.ok((firstResult.expectation?.numericTarget ?? 0) < 97);
    assert.equal(firstResult.assessment.comparison.result, "not-met");
    assert.equal(firstResult.assessment.comparison.numericDelta, 2);
    assert.equal(secondResult.assessment.comparison.result, "met");
    assert.equal(secondResult.assessment.comparison.numericDelta, -1);
    assert.equal(firstResult.assessment.actualOutcome?.numericValue, 97);
    assert.equal(secondResult.assessment.actualOutcome?.numericValue, 97);
    assert.equal(firstResult.expectation?.numericTarget, 95);
    assert.equal(secondResult.expectation?.numericTarget, 98);
    assert.match(worked.response, /97%/);
  });

  test("first received post-start reading stays selected when an earlier measurement arrives later", () => {
    const start = "2026-11-20T09:00:00.000Z";
    const speakAt = (previous: RmsCc5Turn | null, utterance: string, seed: string) =>
      speak(previous, utterance, seed, start);
    publishCapacity({ id: "arrival-base", observedAt: "2026-11-20T08:00:00.000Z", used: 70, total: 100 });
    let turn = speakAt(speakAt(null, "Capacity. Details.", "focus"), "Options.", "options") as RmsCc5Turn;
    turn = speakAt(turn, "Go with B, capacity utilization at most 95%.", "propose") as RmsCc5Turn;
    assert.match(turn.response, /first valid reading we receive that was measured after this execution starts/);
    turn = speakAt(turn, "Confirm this target.", "confirm") as RmsCc5Turn;
    turn = speakAt(turn, "Start it.", "start") as RmsCc5Turn;
    const execution = turn.executionRuntime!.listExecutions().find((item) => item.startedAt === start);
    assert.ok(execution);
    publishCapacity({ id: "arrival-early", observedAt: "2026-11-20T08:55:00.000Z", used: 80, total: 100 });
    const pending = speakAt(turn, "Did it work?", "pending") as RmsCc5Turn;
    const pendingResult = assessmentFor(execution.decisionId);
    assert.equal(pendingResult.assessment.comparison.incompatibilityReason, "actual-unavailable");
    assert.equal(pendingResult.captured.filter((item) => item.eligibleAsActualOutcome).length, 0);
    publishCapacity({ id: "arrival-097", observedAt: "2026-11-20T09:20:00.000Z", used: 97, total: 100 });
    const missed = speakAt(pending, "Did it work?", "miss") as RmsCc5Turn;
    const selected = assessmentFor(execution.decisionId);
    assert.equal(selected.assessment.comparison.result, "not-met");
    assert.equal(selected.assessment.comparison.numericDelta, 2);
    assert.equal(selected.assessment.actualOutcome?.observedAt, "2026-11-20T09:20:00.000Z");
    assert.match(missed.response, /2 percentage points above the limit/);
    const judgedId = selected.assessment.actualOutcome?.observationId;
    publishCapacity({ id: "arrival-090", observedAt: "2026-11-20T09:10:00.000Z", used: 90, total: 100 });
    const retained = speakAt(missed, "Did it work?", "retain") as RmsCc5Turn;
    const afterLate = assessmentFor(execution.decisionId);
    assert.equal(afterLate.assessment.actualOutcome?.observationId, judgedId);
    assert.equal(afterLate.assessment.actualOutcome?.observedAt, "2026-11-20T09:20:00.000Z");
    assert.equal(afterLate.assessment.comparison.result, "not-met");
    assert.equal(
      listCsvPublishedKpiObservations().some(
        (item) => item.kpiId === KPI && item.observedAt === "2026-11-20T09:10:00.000Z" && item.value === 90,
      ),
      true,
    );
    const linksBefore = listCapturedObservations().filter(
      (item) => item.executionId === execution.executionId && item.eligibleAsActualOutcome && item.outcomeLink != null,
    ).length;
    const learningBefore = supportedLearningCount();
    publishCapacity({ id: "arrival-097-replay", observedAt: "2026-11-20T09:20:00.000Z", used: 97, total: 100 });
    publishCapacity({ id: "arrival-090-replay", observedAt: "2026-11-20T09:10:00.000Z", used: 90, total: 100 });
    const replay = speakAt(retained, "Is this still a problem?", "replay") as RmsCc5Turn;
    assert.equal(
      listCapturedObservations().filter(
        (item) => item.executionId === execution.executionId && item.eligibleAsActualOutcome && item.outcomeLink != null,
      ).length,
      linksBefore,
    );
    assert.equal(supportedLearningCount(), learningBefore);
    assert.match(replay.response, /2 percentage points above the limit/);
    assert.equal(assessmentFor(execution.decisionId).assessment.actualOutcome?.observationId, judgedId);
  });

  test("a fresh execution selects the first eligible reading it receives, and an exact-start reading stays ineligible", () => {
    const start = "2026-11-20T09:00:00.000Z";
    const speakAt = (previous: RmsCc5Turn | null, utterance: string, seed: string) =>
      speak(previous, utterance, seed, start);
    publishCapacity({ id: "reverse-base", observedAt: "2026-11-20T08:00:00.000Z", used: 70, total: 100 });
    let turn = speakAt(speakAt(null, "Capacity. Details.", "focus"), "Options.", "options") as RmsCc5Turn;
    turn = speakAt(turn, "Go with B, capacity utilization at most 95%.", "propose") as RmsCc5Turn;
    turn = speakAt(turn, "Confirm this target.", "confirm") as RmsCc5Turn;
    turn = speakAt(turn, "Start it.", "start") as RmsCc5Turn;
    const execution = turn.executionRuntime!.listExecutions().at(-1);
    assert.equal(execution?.startedAt, start);
    publishCapacity({ id: "reverse-exact", observedAt: start, used: 95, total: 100 });
    speakAt(turn, "Did it work?", "exact");
    assert.equal(assessmentFor(execution!.decisionId).assessment.comparison.incompatibilityReason, "actual-unavailable");
    publishCapacity({ id: "reverse-090", observedAt: "2026-11-20T09:10:00.000Z", used: 90, total: 100 });
    const met = speakAt(turn, "Did it work?", "met") as RmsCc5Turn;
    const selected = assessmentFor(execution!.decisionId);
    assert.equal(selected.assessment.actualOutcome?.observedAt, "2026-11-20T09:10:00.000Z");
    assert.equal(selected.assessment.comparison.result, "met");
    assert.equal(selected.assessment.comparison.numericDelta, -5);
    publishCapacity({ id: "reverse-097", observedAt: "2026-11-20T09:20:00.000Z", used: 97, total: 100 });
    speakAt(met, "Did it work?", "later");
    const retained = assessmentFor(execution!.decisionId);
    assert.equal(retained.assessment.actualOutcome?.observedAt, "2026-11-20T09:10:00.000Z");
    assert.equal(retained.assessment.comparison.result, "met");
  });

  test("older decisions hydrate and a later approval does not rewrite an earlier target", () => {
    const runtime = createNexoraCanonicalDecisionRuntime();
    const first = runtime.adapter.transitionDecision({
      decisionId: "cc10:decision:earlier",
      action: "approve",
      title: "Earlier",
      subjectIds: ["obj-capacity"],
      scenarioId: "scenario-earlier",
      scenarioRevision: 1,
      approvedKpiTarget: {
        kpiId: KPI,
        comparator: "lte",
        numericTarget: 95,
        unit: "%",
        observationCondition: "next-eligible-post-start",
        scenarioId: "scenario-earlier",
        scenarioRevision: 1,
      },
    });
    assert.equal(first.status, "applied");
    runtime.adapter.transitionDecision({
      decisionId: "cc10:decision:later",
      action: "approve",
      title: "Later",
      subjectIds: ["obj-capacity"],
      scenarioId: "scenario-later",
      scenarioRevision: 1,
      approvedKpiTarget: {
        kpiId: KPI,
        comparator: "lte",
        numericTarget: 98,
        unit: "%",
        observationCondition: "next-eligible-post-start",
        scenarioId: "scenario-later",
        scenarioRevision: 1,
      },
    });
    assert.equal(runtime.adapter.getDecision("cc10:decision:earlier")?.approvedKpiTarget?.numericTarget, 95);
    const serialized = serializeNexoraCanonicalDecisionRuntimeState(runtime.getState());
    const hydrated = hydrateNexoraCanonicalDecisionRuntimeRecords(serialized, []);
    assert.equal(hydrated.find((item) => item.decisionId === "cc10:decision:earlier")?.approvedKpiTarget?.numericTarget, 95);
    assert.equal(hydrated.find((item) => item.decisionId === "cc10:decision:later")?.approvedKpiTarget?.numericTarget, 98);
    const legacy = JSON.stringify({
      version: 1,
      decisions: [
        {
          decisionId: "cc10:decision:legacy",
          title: "Legacy",
          status: "Approved",
          locked: true,
          subjectIds: ["obj-capacity"],
          evidenceRefs: [],
          uncertaintyRefs: [],
          committedBy: "manager",
          source: "conversation",
        },
      ],
    });
    const loaded = hydrateNexoraCanonicalDecisionRuntimeRecords(legacy, []);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0]?.approvedKpiTarget ?? null, null);
    const again = createNexoraCanonicalDecisionRuntime({ initialDecisions: hydrated });
    again.adapter.transitionDecision({
      decisionId: "cc10:decision:earlier",
      action: "approve",
      title: "Earlier",
      approvedKpiTarget: {
        kpiId: KPI,
        comparator: "lte",
        numericTarget: 70,
        unit: "%",
        observationCondition: "next-eligible-post-start",
        scenarioId: "scenario-earlier",
        scenarioRevision: 2,
      },
    });
    assert.equal(again.adapter.getDecision("cc10:decision:earlier")?.approvedKpiTarget?.numericTarget, 95);
    assert.equal(again.adapter.getDecision("cc10:decision:earlier")?.approvedKpiTarget?.scenarioRevision, 1);
  });
});
