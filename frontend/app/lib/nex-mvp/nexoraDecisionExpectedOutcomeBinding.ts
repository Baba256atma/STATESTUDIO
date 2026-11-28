/**
 * MVP-OUT:1-R2 — Decision → measurable Expected Outcome binding.
 *
 * Connects an existing canonical expectation to a Decision.
 * Copies a manager-approved numeric bound from the decision when one exists.
 * Does not invent targets, metrics, units, or evaluation rules.
 */

import type { ApprovedKpiNumericTarget } from "../conversational-control/approvedKpiNumericTarget.ts";
import { describeApprovedKpiTargetTerms } from "../conversational-control/approvedKpiNumericTarget.ts";
import type { NexoraExecutiveEvidenceReference } from "../conversational-control/executiveRecommendation.ts";
import { EXECUTIVE_OPERATIONS_KPI_DEFINITIONS } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { EXECUTIVE_OPERATIONS_OBJECT_IDENTITY_MAP } from "../data-reality/demo/executiveOperationsObjectBindings.ts";
import { canonicalObjectIdsForManagementSubject } from "../managed-subject-identity/workspaceManagementSubject.ts";
import {
  MANAGER_APPROVED_NUMERIC_BOUND_PROVENANCE,
  type ExecutiveOutcomeExpectation,
  type OutcomeNumericComparator,
  type OutcomeDirectionExpected,
} from "../executive-intelligence/nexoraLiveOutcomeIntelligence.ts";
import {
  canonicalExpectedOutcomeId,
  outcomeComparisonDimension,
} from "../executive-intelligence/nexoraLiveOutcomeObservationCapture.ts";

export const nexoraDecisionExpectedOutcomeBindingIdentity =
  "MVP-OUT:1-R2/DecisionExpectedOutcomeBinding" as const;
export const nexoraDecisionExpectedOutcomeBindingVersion = "1.0.0" as const;

export const DECISION_EXPECTED_OUTCOME_BINDING_BOUNDARY = Object.freeze({
  role: "expected-outcome-binding" as const,
  ownsOutcomeSemantics: false as const,
  inventsTargets: false as const,
  inventsMetrics: false as const,
  usesAdvisorProse: false as const,
  usesStageLabels: false as const,
  usesScenarioSummaryAlone: false as const,
  usesCurrentKpiTargetAsDecisionExpectation: false as const,
  usesLlm: false as const,
});

export type DecisionExpectedOutcomeBindingStatus =
  | "bound"
  | "incomplete"
  | "missing";

export type DecisionExpectedOutcomeBinding = Readonly<{
  readonly bindingId: string;
  readonly decisionId: string | null;
  readonly expectedOutcomeId: string | null;
  readonly subjectId: string | null;
  readonly metricId: string | null;
  readonly dimension: string | null;
  readonly unit: string | null;
  readonly target: number | null;
  readonly direction: OutcomeDirectionExpected | null;
  readonly evaluationRule: OutcomeNumericComparator | null;
  readonly sourceRef: string | null;
  readonly evidenceRefs: readonly NexoraExecutiveEvidenceReference[];
  readonly provenanceRefs: readonly string[];
  readonly effectiveAt: string | null;
  readonly status: DecisionExpectedOutcomeBindingStatus;
  readonly unsupportedReasons: readonly string[];
  readonly expectation: ExecutiveOutcomeExpectation | null;
}>;

function freezeList<T>(values: readonly T[]): readonly T[] {
  return Object.freeze([...values]);
}

export type LiveScenarioImpactHint = Readonly<{
  readonly subjectId: string;
  readonly direction: string;
  /** Modeled effect label. Not consulted as a KPI id. */
  readonly metricKey?: string;
  /** Canonical KPI id. Absent means the impact stays unbound. */
  readonly kpiId?: string;
  /**
   * Evaluator direction for this KPI. Pressure words on `direction` are not
   * this field and are not translated into improve, reduce, or maintain.
   */
  readonly expectedDirection?: OutcomeDirectionExpected | null;
  readonly unit?: string;
  readonly evidenceRefs?: readonly NexoraExecutiveEvidenceReference[];
}>;

function objectIdentityForSubject(subjectId: string | null): (typeof EXECUTIVE_OPERATIONS_OBJECT_IDENTITY_MAP)[number] | null {
  if (!subjectId) return null;
  const bound = canonicalObjectIdsForManagementSubject(subjectId);
  return (
    EXECUTIVE_OPERATIONS_OBJECT_IDENTITY_MAP.find(
      (item) =>
        item.mvpStageObjectId === subjectId ||
        item.nexoraObjectId === subjectId ||
        item.objectKey === subjectId ||
        bound.includes(item.mvpStageObjectId ?? "") ||
        bound.includes(item.nexoraObjectId) ||
        bound.includes(item.objectKey),
    ) ?? null
  );
}

function subjectsAlias(subjectId: string | null): readonly string[] {
  const identity = objectIdentityForSubject(subjectId);
  return freezeList(
    [...new Set([subjectId, identity?.mvpStageObjectId, identity?.nexoraObjectId, identity?.objectKey].filter(
      (item): item is string => Boolean(item),
    ))],
  );
}

function explicitExpectedDirection(
  impact: LiveScenarioImpactHint,
): OutcomeDirectionExpected | null {
  if (
    impact.expectedDirection === "improve" ||
    impact.expectedDirection === "reduce" ||
    impact.expectedDirection === "maintain"
  ) {
    return impact.expectedDirection;
  }
  return null;
}

type ExpectedImpactResolution = Readonly<{
  readonly impact: LiveScenarioImpactHint;
  readonly kpi: (typeof EXECUTIVE_OPERATIONS_KPI_DEFINITIONS)[number];
  readonly expectedDirection: OutcomeDirectionExpected | null;
}>;

/**
 * One expectation per impact whose kpiId is exactly one canonical definition
 * for this subject. metricKey, display name, registry order, and "the only
 * KPI on the object" are not selectors. Duplicate kpiId values on one subject
 * stay unbound.
 */
export function resolveLiveSubjectExpectedOutcomes(input: {
  readonly decisionId?: string | null;
  readonly subjectId?: string | null;
  readonly scenarioId?: string | null;
  readonly impacts?: readonly LiveScenarioImpactHint[];
  readonly capturedAt?: string | null;
  readonly approvedTarget?: ApprovedKpiNumericTarget | null;
}): readonly ExecutiveOutcomeExpectation[] {
  const subjectId = input.subjectId ?? null;
  const identity = objectIdentityForSubject(subjectId);
  if (!identity) return Object.freeze([]);
  const aliases = subjectsAlias(subjectId);
  const selected: ExpectedImpactResolution[] = [];
  for (const impact of input.impacts ?? []) {
    if (!aliases.includes(impact.subjectId)) continue;
    const reference = impact.kpiId?.trim() ?? "";
    if (!reference) continue;
    const matches = EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.filter((item) => item.id === reference);
    if (matches.length !== 1) continue;
    const kpi = matches[0]!;
    if (kpi.objectKey !== identity.objectKey) continue;
    if (!kpi.unit) continue;
    selected.push(Object.freeze({
      impact,
      kpi,
      expectedDirection: explicitExpectedDirection(impact),
    }));
  }
  if (selected.length === 0 && input.approvedTarget && subjectId) {
    const approved = input.approvedTarget;
    const matches = EXECUTIVE_OPERATIONS_KPI_DEFINITIONS.filter((item) => item.id === approved.kpiId);
    const kpi = matches.length === 1 ? matches[0]! : null;
    if (
      kpi?.unit &&
      kpi.objectKey === identity.objectKey &&
      approved.unit === kpi.unit &&
      approved.scenarioId === (input.scenarioId ?? null)
    ) {
      selected.push(Object.freeze({
        impact: Object.freeze({
          subjectId,
          kpiId: kpi.id,
          direction: "stable",
        }),
        kpi,
        expectedDirection: null,
      }));
    }
  }
  const counts = new Map<string, number>();
  for (const item of selected) counts.set(item.kpi.id, (counts.get(item.kpi.id) ?? 0) + 1);
  return Object.freeze(
    selected.flatMap((item) => {
      if ((counts.get(item.kpi.id) ?? 0) !== 1) return [];
      const verb =
        item.expectedDirection === "improve"
          ? "improve"
          : item.expectedDirection === "reduce"
            ? "reduce"
            : item.expectedDirection === "maintain"
              ? "hold"
              : null;
      const approved =
        input.approvedTarget &&
        input.approvedTarget.kpiId === item.kpi.id &&
        input.approvedTarget.unit === item.kpi.unit &&
        input.approvedTarget.scenarioId === (input.scenarioId ?? null)
          ? input.approvedTarget
          : null;
      return [
        Object.freeze({
          expectationId: canonicalExpectedOutcomeId(
            `${input.decisionId ?? subjectId ?? "none"}:${input.scenarioId ?? "none"}:${item.kpi.id}`,
          ),
          statement: approved
            ? describeApprovedKpiTargetTerms(approved)
            : verb
              ? `${identity.caption} ${item.kpi.name} is expected to ${verb}.`
              : `${identity.caption} ${item.kpi.name} is tracked. No directional expectation is established.`,
          claimKind: "PREDICTION" as const,
          dimension: outcomeComparisonDimension(item.kpi.id),
          source: input.decisionId ? ("decision" as const) : ("scenario" as const),
          numericTarget: approved?.numericTarget ?? null,
          comparator: approved?.comparator ?? null,
          unit: item.kpi.unit,
          ...(approved?.reportingMonth ? { reportingMonth: approved.reportingMonth } : {}),
          expectedDirection: item.expectedDirection,
          capturedAt: input.capturedAt ?? null,
          evidenceRefs: freezeList([
            ...(item.impact.evidenceRefs ?? []),
            Object.freeze({
              sourceKind: "kpi" as const,
              sourceId: item.kpi.id,
              subjectId: subjectId ?? undefined,
              factKey: outcomeComparisonDimension(item.kpi.id),
            }),
          ]),
          provenanceRefs: freezeList([
            `data-reality-kpi:${item.kpi.id}`,
            ...(input.scenarioId ? [`scenario:${input.scenarioId}`] : []),
            ...(input.decisionId ? [`decision:${input.decisionId}`] : []),
            ...(approved ? [MANAGER_APPROVED_NUMERIC_BOUND_PROVENANCE] : []),
          ]),
        }),
      ];
    }),
  );
}

/**
 * The subject's single explicit KPI expectation.
 * Zero or several eligible impacts return null. Does not invent numeric targets.
 */
export function resolveLiveSubjectExpectedOutcome(input: {
  readonly decisionId?: string | null;
  readonly subjectId?: string | null;
  readonly scenarioId?: string | null;
  readonly impacts?: readonly LiveScenarioImpactHint[];
  readonly capturedAt?: string | null;
}): ExecutiveOutcomeExpectation | null {
  const resolved = resolveLiveSubjectExpectedOutcomes(input);
  return resolved.length === 1 ? resolved[0]! : null;
}

function isMeasurable(expected: ExecutiveOutcomeExpectation): boolean {
  return (
    typeof expected.dimension === "string" &&
    expected.dimension.length > 0 &&
    (expected.numericTarget != null ||
      expected.expectedDirection != null ||
      expected.comparator != null) &&
    expected.unit != null &&
    expected.unit.length > 0
  );
}

export function resolveDecisionExpectedOutcomeBinding(input: {
  readonly decisionId?: string | null;
  readonly subjectId?: string | null;
  readonly explicitExpected?: ExecutiveOutcomeExpectation | null;
  readonly advisorProse?: string | null;
  readonly currentKpiTarget?: string | null;
}): DecisionExpectedOutcomeBinding {
  const reasons: string[] = [];
  if (input.advisorProse != null && input.advisorProse.trim().length > 0) {
    reasons.push("advisor-prose-is-not-expected-outcome");
  }
  if (input.currentKpiTarget != null) {
    reasons.push("current-kpi-target-is-not-decision-expectation");
  }

  const expected = input.explicitExpected ?? null;
  if (expected == null) {
    return Object.freeze({
      bindingId: `bind:${input.decisionId ?? "none"}:missing`,
      decisionId: input.decisionId ?? null,
      expectedOutcomeId: null,
      subjectId: input.subjectId ?? null,
      metricId: null,
      dimension: null,
      unit: null,
      target: null,
      direction: null,
      evaluationRule: null,
      sourceRef: null,
      evidenceRefs: Object.freeze([]),
      provenanceRefs: Object.freeze([]),
      effectiveAt: null,
      status: "missing",
      unsupportedReasons: freezeList([
        ...reasons,
        "no-canonical-measurable-expectation",
      ]),
      expectation: null,
    });
  }

  const measurable = isMeasurable(expected);
  const status: DecisionExpectedOutcomeBindingStatus = measurable
    ? "bound"
    : "incomplete";
  if (!measurable) reasons.push("expectation-missing-metric-unit-or-rule");

  return Object.freeze({
    bindingId: `bind:${input.decisionId ?? "none"}:${expected.expectationId}`,
    decisionId: input.decisionId ?? null,
    expectedOutcomeId: expected.expectationId,
    subjectId: input.subjectId ?? null,
    metricId: expected.dimension,
    dimension: expected.dimension,
    unit: expected.unit,
    target: expected.numericTarget,
    direction: expected.expectedDirection,
    evaluationRule: expected.comparator,
    sourceRef: expected.source,
    evidenceRefs: freezeList(expected.evidenceRefs),
    provenanceRefs: freezeList(expected.provenanceRefs),
    effectiveAt: expected.capturedAt,
    status,
    unsupportedReasons: freezeList(reasons),
    expectation: measurable ? expected : null,
  });
}
