/**
 * Explicit scenario-to-KPI impact binding.
 * A KPI link is separate from a directional expectation.
 * Published RDI owns the observed direction.
 */

import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";

import {
  createNexoraScenarioBaselineSnapshot,
  evaluateNexoraExecutiveScenario,
} from "../conversational-control/executiveScenarioEvaluation.ts";
import {
  createEmptyNexoraExecutiveScenarioSession,
} from "../conversational-control/executiveScenarioResolver.ts";
import {
  createEmptyNexoraExecutiveContextSnapshot,
  freezeExecutiveContextReference,
} from "../conversational-control/executiveContextSnapshot.ts";
import { defineNexoraExecutiveScenario } from "../conversational-control/executiveScenarioDefinition.ts";
import type { NexoraKPIResult } from "../data-reality/dataRealityContracts.ts";
import {
  commitPreparedCsvRealDataImport,
  listCsvPublishedKpiObservations,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport } from "../data-reality/csvRealDataVerticalSlice.ts";
import { projectPublishedKpiObservedDirection } from "../data-reality/publishedKpiObservedDirection.ts";
import { projectLiveOutcomeIntelligence } from "../executive-intelligence/nexoraLiveOutcomeIntelligence.ts";
import {
  deckAccessAllowed,
  executiveDeckIdentity,
  NEXORA_EXECUTIVE_DECK_ID,
  recordVisibleToDeck,
} from "../deck/nexoraDeckIdentityContract.ts";
import {
  listCapturedObservations,
  resetOutcomeObservationCaptureForTests,
  toEvaluatorObservation,
} from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";
import {
  ingestDataRealityKpisForOutcomeCapture,
  listLiveExecutionCaptureContextsForTests,
  resetPostDecisionCaptureForTests,
  syncLiveExecutionCaptureContexts,
} from "./nexoraPostDecisionObservationCapture.ts";
import {
  resolveDecisionExpectedOutcomeBinding,
  resolveLiveSubjectExpectedOutcome,
  resolveLiveSubjectExpectedOutcomes,
} from "./nexoraDecisionExpectedOutcomeBinding.ts";
import { synchronizeLiveExecutionOutcomeEvaluation } from "./nexoraOutcomeLearningRuntimeIntegration.ts";
import { refuseCrossWorkspaceCsvTarget } from "../workspace/liveManagerDataWorkspaceGuard.ts";
import {
  resetWorkspaceRegistryForTests,
  setActiveWorkspace,
  upsertWorkspace,
} from "../workspace/workspaceRegistryStore.ts";

const CAPACITY_KPI = "kpi.production.capacity-utilization";
const PLAN_KPI = "kpi.production.plan-attainment";
const VARIANCE_KPI = "kpi.production.variance";

function ctx() {
  return createEmptyNexoraExecutiveContextSnapshot({
    currentSubject: freezeExecutiveContextReference({
      subjectId: "obj-capacity",
      subjectKind: "object",
      canonicalName: "Capacity",
      source: "explicit",
      turnIndex: 1,
    }),
    currentWorkspaceId: "overview",
    turnIndex: 1,
  });
}

function baseline() {
  return createNexoraScenarioBaselineSnapshot({
    attentionBySubject: { "obj-capacity": "important" },
  });
}

function defineCapacity(actionKind: "increase-by" | "decrease-by", name: string) {
  const defined = defineNexoraExecutiveScenario({
    executiveContext: ctx(),
    requestKind: "intervention",
    primarySubjectId: "obj-capacity",
    interventions: [
      Object.freeze({ subjectId: "obj-capacity", actionKind, value: 15, unit: "%" }),
    ],
    nameHint: name,
  });
  assert.ok(defined.scenario);
  return evaluateNexoraExecutiveScenario({
    scenario: defined.scenario,
    baseline: baseline(),
  });
}

function kpi(kpiId: string, value: number): NexoraKPIResult {
  return Object.freeze({
    kpiId,
    objectKey: "production",
    nexoraObjectId: "obj-capacity",
    value,
    unit: kpiId === VARIANCE_KPI ? "unspecified" : "%",
    calculatedAt: "2026-02-01T00:00:00.000Z",
  });
}

afterEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetPostDecisionCaptureForTests();
  resetOutcomeObservationCaptureForTests();
  resetWorkspaceRegistryForTests();
});

describe("scenario KPI impact binding", () => {
  test("capacity pressure keeps its label and names capacity utilization", () => {
    const evaluated = defineCapacity("increase-by", "Capacity +15%");
    const impact = evaluated.evaluation?.impacts.find((item) => item.subjectId === "obj-capacity");
    assert.equal(impact?.metricKey, "capacity-pressure");
    assert.equal(impact?.kpiId, CAPACITY_KPI);
    assert.equal(impact?.direction, "decrease");
    const continued = evaluateNexoraExecutiveScenario({
      scenario: defineNexoraExecutiveScenario({
        executiveContext: ctx(),
        requestKind: "do-nothing",
        primarySubjectId: "obj-capacity",
        subjectIds: ["obj-capacity"],
        horizon: { amount: 1, unit: "quarter" },
        requireHorizon: true,
      }).scenario!,
      baseline: baseline(),
    });
    const continuation = continued.evaluation?.impacts.find((item) => item.subjectId === "obj-capacity");
    assert.equal(continuation?.metricKey, "executive-pressure");
    assert.equal(continuation?.kpiId, CAPACITY_KPI);
    assert.equal(continuation?.direction, "stable");
    const tracked = resolveLiveSubjectExpectedOutcomes({
      subjectId: "obj-capacity",
      scenarioId: "cc9:scenario:do-nothing:do-nothing:v1",
      impacts: [continuation!],
    });
    assert.equal(tracked.length, 1);
    assert.equal(tracked[0]?.expectedDirection, null);
    assert.equal(tracked[0]?.provenanceRefs.includes(`data-reality-kpi:${CAPACITY_KPI}`), true);
    const pressured = resolveLiveSubjectExpectedOutcomes({
      subjectId: "obj-capacity",
      impacts: [impact!],
    });
    assert.equal(pressured[0]?.expectedDirection, null);
    assert.equal(impact?.direction, "decrease");
  });

  test("legacy, unknown, ineligible, and ambiguous references stay unbound", () => {
    const shared = {
      decisionId: "dec-legacy",
      subjectId: "obj-capacity",
      scenarioId: "scenario-legacy",
    };
    assert.deepEqual(
      resolveLiveSubjectExpectedOutcomes({
        ...shared,
        impacts: [{ subjectId: "obj-capacity", metricKey: "capacity-pressure", direction: "decrease" }],
      }),
      [],
    );
    assert.equal(
      resolveLiveSubjectExpectedOutcome({
        ...shared,
        impacts: [{ subjectId: "obj-capacity", metricKey: "capacity-pressure", direction: "decrease" }],
      }),
      null,
    );
    assert.deepEqual(
      resolveLiveSubjectExpectedOutcomes({
        ...shared,
        impacts: [{ subjectId: "obj-capacity", kpiId: "kpi.not-registered", direction: "increase" }],
      }),
      [],
    );
    assert.deepEqual(
      resolveLiveSubjectExpectedOutcomes({
        ...shared,
        impacts: [{ subjectId: "obj-capacity", kpiId: "kpi.revenue.growth", direction: "increase" }],
      }),
      [],
    );
    assert.deepEqual(
      resolveLiveSubjectExpectedOutcomes({
        ...shared,
        impacts: [
          { subjectId: "obj-capacity", kpiId: CAPACITY_KPI, direction: "increase" },
          { subjectId: "obj-capacity", kpiId: CAPACITY_KPI, direction: "decrease" },
        ],
      }),
      [],
    );
    const prose = resolveDecisionExpectedOutcomeBinding({
      decisionId: "dec-legacy",
      subjectId: "obj-capacity",
      advisorProse: "Capacity should improve.",
      currentKpiTarget: "87",
    });
    assert.equal(prose.status, "missing");
    assert.ok(prose.unsupportedReasons.includes("advisor-prose-is-not-expected-outcome"));
    assert.ok(prose.unsupportedReasons.includes("current-kpi-target-is-not-decision-expectation"));
  });

  test("one subject can carry two KPI effects and a second scenario keeps its own direction", () => {
    const evaluatedA = defineCapacity("increase-by", "Scenario A");
    const evaluatedB = defineCapacity("decrease-by", "Scenario B");
    const scenarioA = "cc9:scenario:intervention:obj-capacity:a";
    const scenarioB = "cc9:scenario:intervention:obj-capacity:b";
    const planImpact = Object.freeze({
      subjectId: "obj-capacity",
      metricKey: "plan-attainment-effect",
      kpiId: PLAN_KPI,
      direction: "increase" as const,
      confidence: 0.6,
      evidenceRefs: Object.freeze([]),
    });
    const evaluationA = Object.freeze({
      ...evaluatedA.evaluation!,
      scenarioId: scenarioA,
      impacts: Object.freeze([...evaluatedA.evaluation!.impacts, planImpact]),
    });
    const evaluationB = Object.freeze({ ...evaluatedB.evaluation!, scenarioId: scenarioB });
    const empty = createEmptyNexoraExecutiveScenarioSession({
      baselineAttentionBySubject: baseline().attentionBySubject,
    });
    const session = Object.freeze({
      ...empty,
      evaluationsById: Object.freeze({
        [scenarioA]: evaluationA,
        [scenarioB]: evaluationB,
      }),
    });
    const readA = session.evaluationsById[scenarioA]!.impacts.filter((item) => item.kpiId);
    const readB = session.evaluationsById[scenarioB]!.impacts.filter((item) => item.kpiId);
    assert.deepEqual(readA.map((item) => [item.kpiId, item.direction]), [
      [CAPACITY_KPI, "decrease"],
      [PLAN_KPI, "increase"],
    ]);
    assert.deepEqual(readB.map((item) => [item.kpiId, item.direction]), [[CAPACITY_KPI, "increase"]]);
    const shared = [readA, readB].flat().filter((item) => item.kpiId === CAPACITY_KPI);
    assert.equal(shared.length, 2);
    assert.equal(new Set(shared.map((item) => item.kpiId)).size, 1);
    assert.notEqual(shared[0]!.direction, shared[1]!.direction);
    assert.equal(session.evaluationsById[scenarioA]!.impacts.some((item) => item.kpiId === VARIANCE_KPI), false);

    syncLiveExecutionCaptureContexts({
      executions: [
        { executionId: "exec-a", decisionId: "dec-a", title: "A", status: "in-progress" },
        { executionId: "exec-b", decisionId: "dec-b", title: "B", status: "in-progress" },
      ],
      decisions: [
        { decisionId: "dec-a", subjectIds: ["obj-capacity"], scenarioId: scenarioA, committedAt: "2026-01-01T00:00:00.000Z" },
        { decisionId: "dec-b", subjectIds: ["obj-capacity"], scenarioId: scenarioB, committedAt: "2026-01-01T00:00:00.000Z" },
      ],
      scenarioSourceById: { [scenarioA]: "obj-capacity", [scenarioB]: "obj-capacity" },
      scenarioImpactsById: {
        [scenarioA]: session.evaluationsById[scenarioA]!.impacts,
        [scenarioB]: session.evaluationsById[scenarioB]!.impacts,
      },
    });
    ingestDataRealityKpisForOutcomeCapture({
      kpis: [kpi(CAPACITY_KPI, 90), kpi(PLAN_KPI, 84), kpi(VARIANCE_KPI, -10)],
      sourceId: "sim:shared-production",
      datasetId: "ds-shared",
      observedAt: "2026-02-01T00:00:00.000Z",
      capturedAt: "2026-02-01T00:00:00.000Z",
      provenanceRefs: ["sim:shared-production"],
      validationState: "valid",
    });

    const contexts = listLiveExecutionCaptureContextsForTests();
    const contextA = contexts.find((item) => item.executionId === "exec-a")!;
    const contextB = contexts.find((item) => item.executionId === "exec-b")!;
    const named = (context: typeof contextA, kpiId: string) =>
      context.expectations?.find((item) => item.provenanceRefs.includes(`data-reality-kpi:${kpiId}`)) ?? null;
    assert.equal(named(contextA, CAPACITY_KPI)?.expectedDirection, null);
    assert.equal(named(contextA, PLAN_KPI)?.expectedDirection, null);
    assert.equal(named(contextA, VARIANCE_KPI), null);
    assert.equal(named(contextB, CAPACITY_KPI)?.expectedDirection, null);
    assert.equal(named(contextB, PLAN_KPI), null);
    assert.notEqual(named(contextA, CAPACITY_KPI)?.expectationId, named(contextB, CAPACITY_KPI)?.expectationId);

    const captures = listCapturedObservations();
    const linked = (executionId: string, kpiId: string) =>
      captures.find((item) => item.executionId === executionId && item.metricId === kpiId && item.outcomeLink) ?? null;
    const capacityA = linked("exec-a", CAPACITY_KPI);
    const capacityB = linked("exec-b", CAPACITY_KPI);
    assert.equal(capacityA?.outcomeLink?.expectedOutcomeId, named(contextA, CAPACITY_KPI)?.expectationId);
    assert.equal(capacityB?.outcomeLink?.expectedOutcomeId, named(contextB, CAPACITY_KPI)?.expectationId);
    assert.notEqual(capacityA?.outcomeLink?.expectedOutcomeId, capacityB?.outcomeLink?.expectedOutcomeId);
    assert.ok(linked("exec-a", PLAN_KPI));
    assert.equal(linked("exec-b", PLAN_KPI), null);
    assert.equal(captures.some((item) => item.metricId === VARIANCE_KPI && item.outcomeLink), false);

    const evaluatorA = toEvaluatorObservation(capacityA!);
    const evaluatorB = toEvaluatorObservation(capacityB!);
    assert.equal(named(contextA, CAPACITY_KPI)?.expectedDirection, null);
    assert.equal(evaluatorA?.observedDirection, null);
    assert.equal(evaluatorB?.observedDirection, null);
    assert.equal(evaluatorA?.observedDirection, evaluatorB?.observedDirection);
  });

  test("host registration keeps every KPI link and does not invent a direction", () => {
    const scenarioA = "cc9:scenario:intervention:obj-capacity:host-a";
    const scenarioB = "cc9:scenario:intervention:obj-capacity:host-b";
    const sourceContextId = "csv:overview:kpi-host";
    const planImpact = Object.freeze({
      subjectId: "obj-capacity",
      metricKey: "plan-attainment-effect",
      kpiId: PLAN_KPI,
      direction: "increase" as const,
      expectedDirection: "improve" as const,
      confidence: 0.6,
      evidenceRefs: Object.freeze([]),
    });
    const impactsFor = (scenarioId: string) => {
      const kind = scenarioId === scenarioA ? "increase-by" : "decrease-by";
      const label = scenarioId === scenarioA ? "Scenario A" : "Scenario B";
      const written = defineCapacity(kind, label).evaluation!.impacts.filter((item) => item.kpiId);
      return scenarioId === scenarioA ? [...written, planImpact] : written;
    };
    const publish = (importId: string, observedAt: string, used: number, actual: number) => {
      const csvText = `Date,usedCapacity,totalCapacity,plannedProduction,actualProduction\n${observedAt.slice(0, 10)},${used},100,100,${actual}\n`;
      const prepared = prepareCsvRealDataImport({
        workspaceId: "overview",
        fileName: "production.csv",
        fileSize: csvText.length,
        csvText,
        importId,
        importedAt: observedAt,
        observedAt,
        sourceContextId,
      });
      assert.equal(prepared.ready, true, prepared.errors.join("; "));
      const prior = listCsvPublishedKpiObservations().some((entry) => entry.sourceContextId === prepared.sourceContextId);
      const result = commitPreparedCsvRealDataImport({
        prepared,
        expectedWorkspaceId: "overview",
        mode: prior ? "replace" : "new",
        committedAt: observedAt,
      });
      assert.equal(result.committed, true, result.reason);
      return result.current!;
    };
    const run = (order: "ab" | "ba") => {
      resetCsvRealDataImportStoreForTests();
      resetPostDecisionCaptureForTests();
      resetOutcomeObservationCaptureForTests();
      publish("host-point-1", "2026-02-01T00:00:00.000Z", 80, 80);
      const executions = [
        { executionId: "exec-a", decisionId: "dec-a", title: "A", status: "in-progress" },
        { executionId: "exec-b", decisionId: "dec-b", title: "B", status: "in-progress" },
      ];
      const input = {
        executions: order === "ab" ? executions : [...executions].reverse(),
        decisions: [
          { decisionId: "dec-a", subjectIds: ["obj-capacity"], scenarioId: scenarioA, committedAt: "2026-03-01T00:00:00.000Z" },
          { decisionId: "dec-b", subjectIds: ["obj-capacity"], scenarioId: scenarioB, committedAt: "2026-03-01T00:00:00.000Z" },
        ],
        scenarioSourceById: { [scenarioA]: "obj-capacity", [scenarioB]: "obj-capacity" },
        scenarioImpactsById: {
          [scenarioA]: impactsFor(scenarioA),
          [scenarioB]: impactsFor(scenarioB),
        },
        workspaceId: "overview",
      };
      synchronizeLiveExecutionOutcomeEvaluation(input);
      const second = publish("host-point-2", "2026-04-01T00:00:00.000Z", 90, 95);
      const repeated = synchronizeLiveExecutionOutcomeEvaluation(input);
      return { second, repeated };
    };
    const linkedRows = () => {
      const contexts = listLiveExecutionCaptureContextsForTests();
      const captures = listCapturedObservations();
      const named = (executionId: string, kpiId: string) =>
        contexts
          .find((item) => item.executionId === executionId)
          ?.expectations?.find((item) => item.provenanceRefs.includes(`data-reality-kpi:${kpiId}`)) ?? null;
      const linked = (executionId: string, kpiId: string) =>
        captures.find((item) => item.executionId === executionId && item.metricId === kpiId && item.outcomeLink) ?? null;
      return { contexts, captures, named, linked };
    };
    const judge = (executionId: string, kpiId: string) => {
      const { named, linked } = linkedRows();
      const expected = named(executionId, kpiId);
      const evaluator = linked(executionId, kpiId) ? toEvaluatorObservation(linked(executionId, kpiId)!) : null;
      const assessment = projectLiveOutcomeIntelligence({
        subjectId: "obj-capacity",
        decisionId: executionId === "exec-a" ? "dec-a" : "dec-b",
        executionId,
        expected,
        actuals: evaluator ? [evaluator] : [],
        baseline: {
          measured: "published-kpi",
          measuredAt: "2026-02-01T00:00:00.000Z",
          source: sourceContextId,
          numericValue: kpiId === PLAN_KPI ? 80 : 80,
          unit: "%",
          confidence: "medium",
          provenanceRefs: [sourceContextId],
        },
        window: {
          decisionAt: "2026-03-01T00:00:00.000Z",
          executionAt: "2026-03-01T00:00:00.000Z",
          observedAt: "2026-04-01T00:00:00.000Z",
          timingComplete: true,
        },
      });
      return { expected, evaluator, assessment };
    };

    const forward = run("ab");
    const forwardRows = linkedRows();
    const contextA = forwardRows.contexts.find((item) => item.executionId === "exec-a")!;
    const contextB = forwardRows.contexts.find((item) => item.executionId === "exec-b")!;
    assert.equal(contextA.expected, null);
    assert.equal(contextA.expectations?.length, 2);
    assert.equal(contextB.expectations?.length, 1);
    assert.equal(contextB.expected?.provenanceRefs.includes(`data-reality-kpi:${CAPACITY_KPI}`), true);
    assert.equal(forward.repeated.assessments.length >= 2, true);
    const capacityA = judge("exec-a", CAPACITY_KPI);
    const planA = judge("exec-a", PLAN_KPI);
    const capacityB = judge("exec-b", CAPACITY_KPI);
    assert.equal(capacityA.expected?.expectedDirection, null);
    assert.equal(planA.expected?.expectedDirection, "improve");
    assert.equal(capacityB.expected?.expectedDirection, null);
    assert.equal(capacityA.evaluator?.observedDirection, "increase");
    assert.equal(planA.evaluator?.observedDirection, "increase");
    assert.equal(capacityB.evaluator?.observedDirection, "increase");
    assert.equal(capacityA.evaluator?.numericValue != null, true);
    assert.equal(planA.evaluator?.numericValue != null, true);
    assert.equal(capacityA.assessment.comparison.result, "insufficient-comparable-evidence");
    assert.equal(planA.assessment.comparison.result, "insufficient-comparable-evidence");
    assert.equal(planA.assessment.comparison.comparable, false);
    assert.equal(planA.assessment.comparison.incompatibilityReason, "incompatible-evidence-shape");
    assert.equal(capacityB.assessment.comparison.result, "insufficient-comparable-evidence");
    assert.equal(forwardRows.named("exec-a", VARIANCE_KPI), null);
    assert.equal(forwardRows.named("exec-b", VARIANCE_KPI), null);
    assert.equal(forwardRows.captures.some((item) => item.metricId === VARIANCE_KPI && item.outcomeLink), false);
    assert.equal(
      projectPublishedKpiObservedDirection({ kpiId: CAPACITY_KPI, subjectId: "obj-capacity" }).observedDirection,
      "increase",
    );
    assert.equal(
      projectPublishedKpiObservedDirection({ kpiId: PLAN_KPI, subjectId: "obj-capacity" }).observedDirection,
      "increase",
    );
    const beforeReplay = forwardRows.captures.filter((item) => item.outcomeLink).length;
    assert.equal(beforeReplay, 3);
    ingestDataRealityKpisForOutcomeCapture({
      kpis: forward.second.prepared.dataReality?.kpis ?? [],
      sourceId: forward.second.sourceContextId,
      datasetId: forward.second.prepared.handoff?.dataset.id ?? forward.second.importId,
      observedAt: forward.second.prepared.handoff?.dataset.capturedAt ?? "2026-04-01T00:00:00.000Z",
      capturedAt: forward.second.committedAt,
      provenanceRefs: [forward.second.sourceContextId],
      validationState: "valid",
    });
    synchronizeLiveExecutionOutcomeEvaluation({
      executions: [
        { executionId: "exec-b", decisionId: "dec-b", title: "B", status: "in-progress" },
        { executionId: "exec-a", decisionId: "dec-a", title: "A", status: "in-progress" },
      ],
      decisions: [
        { decisionId: "dec-a", subjectIds: ["obj-capacity"], scenarioId: scenarioA, committedAt: "2026-03-01T00:00:00.000Z" },
        { decisionId: "dec-b", subjectIds: ["obj-capacity"], scenarioId: scenarioB, committedAt: "2026-03-01T00:00:00.000Z" },
      ],
      scenarioSourceById: { [scenarioA]: "obj-capacity", [scenarioB]: "obj-capacity" },
      scenarioImpactsById: {
        [scenarioA]: impactsFor(scenarioA),
        [scenarioB]: impactsFor(scenarioB),
      },
      workspaceId: "overview",
    });
    const replayed = linkedRows();
    assert.equal(replayed.captures.filter((item) => item.outcomeLink).length, 3);
    assert.equal(replayed.linked("exec-a", CAPACITY_KPI)?.outcomeLink?.expectedOutcomeId, capacityA.expected?.expectationId);
    assert.equal(replayed.linked("exec-a", PLAN_KPI)?.outcomeLink?.expectedOutcomeId, planA.expected?.expectationId);
    assert.equal(replayed.linked("exec-b", CAPACITY_KPI)?.outcomeLink?.expectedOutcomeId, capacityB.expected?.expectationId);

    const forwardIds = ["exec-a", "exec-b"].flatMap((executionId) =>
      [CAPACITY_KPI, PLAN_KPI].flatMap((kpiId) => {
        const row = forwardRows.linked(executionId, kpiId);
        return row?.outcomeLink ? [`${executionId}:${kpiId}:${row.outcomeLink.expectedOutcomeId}`] : [];
      }),
    );
    run("ba");
    const reverseRows = linkedRows();
    const reverseIds = ["exec-a", "exec-b"].flatMap((executionId) =>
      [CAPACITY_KPI, PLAN_KPI].flatMap((kpiId) => {
        const row = reverseRows.linked(executionId, kpiId);
        return row?.outcomeLink ? [`${executionId}:${kpiId}:${row.outcomeLink.expectedOutcomeId}`] : [];
      }),
    );
    assert.deepEqual(reverseIds.sort(), forwardIds.sort());
    assert.equal(reverseRows.captures.filter((item) => item.outcomeLink).length, 3);
  });

  test("host judges an explicit direction and leaves a tracked KPI unevaluated", () => {
    resetCsvRealDataImportStoreForTests();
    resetPostDecisionCaptureForTests();
    resetOutcomeObservationCaptureForTests();
    const sourceContextId = "csv:overview:kpi-direction";
    const publish = (importId: string, observedAt: string, used: number) => {
      const csvText = `usedCapacity,totalCapacity\n${used},100\n`;
      const prepared = prepareCsvRealDataImport({
        workspaceId: "overview",
        fileName: "production.csv",
        fileSize: csvText.length,
        csvText,
        importId,
        importedAt: observedAt,
        observedAt,
        sourceContextId,
      });
      assert.equal(prepared.ready, true, prepared.errors.join("; "));
      const prior = listCsvPublishedKpiObservations().some((entry) => entry.sourceContextId === sourceContextId);
      const result = commitPreparedCsvRealDataImport({
        prepared,
        expectedWorkspaceId: "overview",
        mode: prior ? "replace" : "new",
        committedAt: observedAt,
      });
      assert.equal(result.committed, true, result.reason);
    };
    publish("dir-1", "2026-02-01T00:00:00.000Z", 80);
    const explicit = defineCapacity("increase-by", "Explicit").evaluation!.impacts.find((item) => item.kpiId === CAPACITY_KPI)!;
    const tracked = defineCapacity("decrease-by", "Tracked").evaluation!.impacts.find((item) => item.kpiId === CAPACITY_KPI)!;
    const input = {
      executions: [
        { executionId: "exec-explicit", decisionId: "dec-explicit", title: "Explicit", status: "in-progress" },
        { executionId: "exec-tracked", decisionId: "dec-tracked", title: "Tracked", status: "in-progress" },
      ],
      decisions: [
        { decisionId: "dec-explicit", subjectIds: ["obj-capacity"], scenarioId: "scenario-explicit", committedAt: "2026-03-01T00:00:00.000Z" },
        { decisionId: "dec-tracked", subjectIds: ["obj-capacity"], scenarioId: "scenario-tracked", committedAt: "2026-03-01T00:00:00.000Z" },
      ],
      scenarioSourceById: { "scenario-explicit": "obj-capacity", "scenario-tracked": "obj-capacity" },
      scenarioImpactsById: {
        "scenario-explicit": [{ ...explicit, expectedDirection: "improve" as const }],
        "scenario-tracked": [tracked],
      },
      workspaceId: "overview",
    };
    synchronizeLiveExecutionOutcomeEvaluation(input);
    publish("dir-2", "2026-04-01T00:00:00.000Z", 90);
    const evaluated = synchronizeLiveExecutionOutcomeEvaluation(input);
    const byExecution = (executionId: string) =>
      evaluated.assessments.find((item) => item.executionId === executionId) ?? null;
    const explicitAssessment = byExecution("exec-explicit");
    const trackedAssessment = byExecution("exec-tracked");
    assert.equal(explicitAssessment?.expectedOutcome?.expectedDirection, "improve");
    assert.equal(explicitAssessment?.actualOutcome?.observedDirection, "increase");
    assert.equal(explicitAssessment?.actualOutcome?.numericValue != null, true);
    assert.equal(explicitAssessment?.comparison.result, "insufficient-comparable-evidence");
    assert.equal(explicitAssessment?.comparison.comparable, false);
    assert.equal(explicitAssessment?.comparison.incompatibilityReason, "incompatible-evidence-shape");
    assert.equal(trackedAssessment?.expectedOutcome?.expectedDirection, null);
    assert.equal(trackedAssessment?.actualOutcome?.observedDirection, "increase");
    assert.equal(trackedAssessment?.actualOutcome?.numericValue != null, true);
    assert.equal(trackedAssessment?.comparison.result, "insufficient-comparable-evidence");
    assert.equal(trackedAssessment?.comparison.comparable, false);
  });

  test("workspace and deck boundaries stay at their owners", () => {
    upsertWorkspace({
      workspaceId: "ws-kpi-live",
      workspaceName: "Live",
      kind: "BUSINESS",
      status: "active",
      createdAt: "2026-08-16T12:00:00.000Z",
      updatedAt: "2026-08-16T12:00:00.000Z",
      lastOpenedAt: "2026-08-16T12:00:00.000Z",
      metadata: { authorityGeneration: 1 },
    });
    setActiveWorkspace("ws-kpi-live");
    assert.equal(refuseCrossWorkspaceCsvTarget("ws-kpi-other"), "wrong_workspace");
    assert.equal(refuseCrossWorkspaceCsvTarget(NEXORA_EXECUTIVE_DECK_ID), "wrong_workspace");
    const liveDeck = executiveDeckIdentity("ws-kpi-live");
    const otherDeck = executiveDeckIdentity("ws-kpi-other");
    assert.ok(liveDeck && otherDeck);
    assert.equal(deckAccessAllowed({ authorizedWorkspaceId: "ws-kpi-other", deck: liveDeck }), false);
    assert.equal(
      recordVisibleToDeck(
        {
          workspaceId: "ws-kpi-live",
          deckId: NEXORA_EXECUTIVE_DECK_ID,
          ownership: "deck-owned",
        },
        { workspaceId: "ws-kpi-live", deckId: "operations" },
      ),
      false,
    );
    assert.equal(
      recordVisibleToDeck(
        { workspaceId: "ws-kpi-other", deckId: NEXORA_EXECUTIVE_DECK_ID, ownership: "deck-owned" },
        liveDeck,
      ),
      false,
    );
  });
});
