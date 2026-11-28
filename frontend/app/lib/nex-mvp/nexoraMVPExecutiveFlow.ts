/**
 * NEX-MVP:8 — Executive Flow Integration coordinator.
 *
 * Thin product-level composition over existing MVP Stage / interaction /
 * presentation / intelligence surfaces. Declares upstream surface identities.
 * Does not import private engines or Node-bound certification indexes.
 * Does not invent a workflow/runtime engine.
 */

import type {
  NexoraMVPPresentationState,
  NexoraMVPWorkspaceKind,
} from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import type { NexoraMVPInteractionSubject } from "@/app/lib/nex-mvp/nexoraMVPObjectInteraction";
import {
  NEXORA_MVP_CONTEXT_SUBJECT_FIXTURES,
} from "@/app/lib/nex-mvp/nexoraMVPObjectInteractionFixtures";
import type { NexoraMVPPresentationAvailableAction } from "@/app/lib/nex-mvp/nexoraMVPPresentationState";
import { NEXORA_MVP_STAGE_OBJECT_FIXTURES } from "@/app/lib/nex-mvp/nexoraMVPStageFixtures";
import {
  createInitialNexoraMVPFlowDecisionRecords,
  createInitialNexoraMVPFlowExecutionRecords,
  getNexoraMVPFlowEdgeFixtures,
  NEXORA_MVP_FLOW_JOURNAL_SEED,
  NEXORA_MVP_FLOW_TIMELINE_SEED,
  type NexoraMVPFlowDecisionRecord,
  type NexoraMVPFlowDecisionStatus,
  type NexoraMVPFlowExecutionRecord,
  type NexoraMVPFlowExecutionStatus,
  type NexoraMVPFlowJournalPackFixture,
  type NexoraMVPFlowTimelineEventFixture,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveFlowFixtures";
import type { NexoraDecisionRuntimeAdapter } from "@/app/lib/conversational-control/executiveDecisionRuntimeAdapter";
import {
  projectCanonicalDecisionToFlowRecord,
  serializeCanonicalDecisionStatus,
} from "@/app/lib/conversational-control/executiveDecisionStatusProjection";
import { resolveNexoraExecutiveExecutionFollowUp } from "@/app/lib/conversational-control/executiveExecutionFollowUp";
import type {
  NexoraCanonicalExecution,
  NexoraExecutionRuntimeAdapter,
} from "@/app/lib/conversational-control/executiveExecutionRuntimeAdapter";

// ─── Identity ───────────────────────────────────────────────────────────────

export const nexoraMVPExecutiveFlowIntegrationIdentity =
  "NEX-MVP:8/NexoraExecutiveFlowIntegration" as const;

export const nexoraMVPExecutiveFlowIntegrationVersion = "1.8.0" as const;

export const nexoraMVPExecutiveFlowIntegrationNamespace =
  "nexora.mvp.executive-flow-integration" as const;

export const nexoraMVPExecutiveFlowIntegrationPhase =
  "ExecutiveFlowIntegration" as const;

export const nexoraMVPExecutiveFlowIntegrationArchitecturalRole =
  "MVPEndToEndExecutiveJourneyCoordinator" as const;

export const nexoraMVPExecutiveFlowIntegrationReadiness =
  "ReadyForMVPCertificationAndRelease" as const;

export const NEXORA_MVP_FLOW_UPSTREAM_SURFACES = Object.freeze({
  nexMvp7: "NEX-MVP:7/NexoraAdvisorInsightExperience" as const,
  nexMvp6: "NEX-MVP:6/NexoraPresentationStates" as const,
  nexMvp5: "NEX-MVP:5/NexoraWorkspaceDialSceneState" as const,
  nexMvp4: "NEX-MVP:4/NexoraObjectInteraction" as const,
  nexCiPublicIndex:
    "NEX-CI:9/ExecutiveCockpitIntegrationPublicIndex" as const,
  rexWorkspace:
    "REX-2/RuntimeExecutiveWorkspaceExperience" as const,
});

export type NexoraMVPExecutiveFlowIntegrationIdentity = {
  readonly id: typeof nexoraMVPExecutiveFlowIntegrationIdentity;
  readonly version: typeof nexoraMVPExecutiveFlowIntegrationVersion;
  readonly namespace: typeof nexoraMVPExecutiveFlowIntegrationNamespace;
  readonly phase: typeof nexoraMVPExecutiveFlowIntegrationPhase;
  readonly architecturalRole: typeof nexoraMVPExecutiveFlowIntegrationArchitecturalRole;
};

const IDENTITY: NexoraMVPExecutiveFlowIntegrationIdentity = Object.freeze({
  id: nexoraMVPExecutiveFlowIntegrationIdentity,
  version: nexoraMVPExecutiveFlowIntegrationVersion,
  namespace: nexoraMVPExecutiveFlowIntegrationNamespace,
  phase: nexoraMVPExecutiveFlowIntegrationPhase,
  architecturalRole: nexoraMVPExecutiveFlowIntegrationArchitecturalRole,
});

export function getNexoraMVPExecutiveFlowIntegrationIdentity(): NexoraMVPExecutiveFlowIntegrationIdentity {
  return IDENTITY;
}

export const NEXORA_MVP_FLOW_BOUNDARY = Object.freeze({
  architecturalRole: nexoraMVPExecutiveFlowIntegrationArchitecturalRole,
  ownsWorkflowEngine: false as const,
  inventsScenarioEngine: false as const,
  inventsDecisionEngine: false as const,
  inventsExecutionEngine: false as const,
  ownsExecutionStatus: false as const,
  executionStatusAuthority: "CC:11/NexoraCanonicalExecution" as const,
  inventsTimelineEngine: false as const,
  inventsJournalEngine: false as const,
  ownsWorkflowProgression: false as const,
  ownsRecommendationTruth: false as const,
  ownsOutcomeTruth: false as const,
  ownsLearningTruth: false as const,
  nextActionAuthority: "Professional Advisor / NBA" as const,
  outcomeAuthority: "EI:6 + RDI / Data Reality" as const,
  learningAuthority: "EI:6 + APP-4" as const,
  importsPrivateUpstreamImplementation: false as const,
  uiSafe: true as const,
  fixturesReplaceable: true as const,
});

// ─── Domain fixture state (projection surface; Execution status is CC:11) ──

export type NexoraMVPFlowDomainState = {
  readonly decisions: readonly NexoraMVPFlowDecisionRecord[];
  readonly executions: readonly NexoraMVPFlowExecutionRecord[];
  readonly timelineEvents: readonly NexoraMVPFlowTimelineEventFixture[];
  readonly journalPacks: readonly NexoraMVPFlowJournalPackFixture[];
  readonly pendingActionId: string | null;
  readonly lastError: string | null;
  readonly lastActionMessage: string | null;
};

export function createInitialNexoraMVPFlowDomainState(): NexoraMVPFlowDomainState {
  return Object.freeze({
    decisions: createInitialNexoraMVPFlowDecisionRecords(),
    executions: createInitialNexoraMVPFlowExecutionRecords(),
    timelineEvents: NEXORA_MVP_FLOW_TIMELINE_SEED,
    journalPacks: NEXORA_MVP_FLOW_JOURNAL_SEED,
    pendingActionId: null,
    lastError: null,
    lastActionMessage: null,
  });
}

/** Real Manager Workspace flow. Product fixtures stay on the demo composition. */
export function createEmptyNexoraMVPFlowDomainState(): NexoraMVPFlowDomainState {
  return Object.freeze({
    decisions: Object.freeze([]),
    executions: Object.freeze([]),
    timelineEvents: Object.freeze([]),
    journalPacks: Object.freeze([]),
    pendingActionId: null,
    lastError: null,
    lastActionMessage: null,
  });
}

const PRODUCT_FIXTURE_DECISION_IDS = new Set(
  createInitialNexoraMVPFlowDecisionRecords().map((record) => record.id),
);
const PRODUCT_FIXTURE_EXECUTION_IDS = new Set(
  createInitialNexoraMVPFlowExecutionRecords().map((record) => record.id),
);

export function isNexoraMVPProductFixtureDecisionId(decisionId: string): boolean {
  return PRODUCT_FIXTURE_DECISION_IDS.has(decisionId);
}

export function isNexoraMVPProductFixtureExecutionId(executionId: string): boolean {
  return PRODUCT_FIXTURE_EXECUTION_IDS.has(executionId);
}

/**
 * A real Manager Workspace shows only records it owns.
 * Fixture ids are excluded even if a caller stamped the active workspace on them.
 */
export function containNexoraMVPFlowDomainForManagerWorkspace(
  state: NexoraMVPFlowDomainState,
  input: {
    readonly workspaceId: string;
    readonly decisions: readonly { readonly decisionId: string; readonly workspaceId?: string | null }[];
    readonly executions: readonly { readonly executionId: string; readonly workspaceId?: string | null }[];
  },
): NexoraMVPFlowDomainState {
  const ownedDecisions = new Set(
    input.decisions
      .filter((record) => record.workspaceId === input.workspaceId && !PRODUCT_FIXTURE_DECISION_IDS.has(record.decisionId))
      .map((record) => record.decisionId),
  );
  const ownedExecutions = new Set(
    input.executions
      .filter((record) => record.workspaceId === input.workspaceId)
      .map((record) => record.executionId),
  );
  return Object.freeze({
    ...state,
    decisions: Object.freeze(state.decisions.filter((record) => ownedDecisions.has(record.id))),
    executions: Object.freeze(
      state.executions.filter((record) => {
        if (PRODUCT_FIXTURE_EXECUTION_IDS.has(record.id)) return false;
        if (record.sourceDecisionId && PRODUCT_FIXTURE_DECISION_IDS.has(record.sourceDecisionId)) return false;
        const canonicalId = record.canonicalExecutionId ?? record.id;
        return ownedExecutions.has(canonicalId) || ownedExecutions.has(record.id);
      }),
    ),
    timelineEvents: Object.freeze([]),
    journalPacks: Object.freeze([]),
  });
}

// ─── Flow context & chain ───────────────────────────────────────────────────

export type NexoraMVPFlowChainLink = {
  readonly id: string;
  readonly label: string;
  readonly kind: "object" | "problem" | "scenario" | "decision" | "execution";
};

export type NexoraMVPExecutiveFlowChain = {
  readonly object: NexoraMVPFlowChainLink | null;
  readonly problem: NexoraMVPFlowChainLink | null;
  readonly scenario: NexoraMVPFlowChainLink | null;
  readonly decision: NexoraMVPFlowChainLink | null;
  readonly execution: NexoraMVPFlowChainLink | null;
  readonly links: readonly NexoraMVPFlowChainLink[];
  readonly summaryLine: string;
};

export type NexoraMVPExecutiveFlowContext = {
  readonly workspace: NexoraMVPWorkspaceKind;
  readonly presentationState: NexoraMVPPresentationState;
  readonly focusedSubject: NexoraMVPInteractionSubject | null;
  readonly selectedSubject: NexoraMVPInteractionSubject | null;
  readonly sourceObject: NexoraMVPFlowChainLink | null;
  readonly problem: NexoraMVPFlowChainLink | null;
  readonly scenario: NexoraMVPFlowChainLink | null;
  readonly decision: NexoraMVPFlowChainLink | null;
  readonly execution: NexoraMVPFlowChainLink | null;
  readonly chain: NexoraMVPExecutiveFlowChain;
  readonly linkedScenarios: readonly NexoraMVPFlowChainLink[];
  readonly linkedDecisions: readonly NexoraMVPFlowChainLink[];
  readonly linkedExecutions: readonly NexoraMVPFlowChainLink[];
};

export type NexoraMVPExecutiveWorkflowPhase =
  | "overview"
  | "attention"
  | "investigate"
  | "understand"
  | "scenario"
  | "decision"
  | "execution"
  | "outcome"
  | "learning";

export type NexoraMVPExecutiveWorkflowReadiness =
  | "choose-attention"
  | "needs-investigation"
  | "evidence-limited"
  | "ready-to-evaluate"
  | "scenario-projection"
  | "decision-required"
  | "decision-complete"
  | "execution-planned"
  | "in-execution"
  | "execution-blocked"
  | "outcome-evidence-required"
  | "outcome-available"
  | "learning-available"
  | "no-current-workflow";

export type NexoraMVPExecutiveWorkflowEvidenceReadiness =
  | "supported"
  | "limited"
  | "unknown";

/** UX:5 read-only manager journey projection; never a workflow state machine. */
export type NexoraMVPExecutiveWorkflowPresentation = {
  readonly phase: NexoraMVPExecutiveWorkflowPhase;
  readonly phaseLabel: string;
  readonly readiness: NexoraMVPExecutiveWorkflowReadiness;
  readonly readinessLabel: string;
  readonly reason: string;
  readonly currentSubjectId: string | null;
  readonly attentionSubject: NexoraMVPFlowChainLink | null;
  readonly nextAvailableSubject: NexoraMVPFlowChainLink | null;
  readonly outcomeAvailability: "available" | "unavailable";
  readonly outcomeMessage: string;
  readonly learningAvailability: "available" | "unavailable";
  readonly learningMessage: string;
};

export type NexoraMVPTimelinePackView = {
  readonly id: string;
  readonly title: string;
  readonly risk: "warning" | "risk" | "success";
  readonly subjectId: string;
  readonly kind: NexoraMVPFlowTimelineEventFixture["kind"];
  readonly occurredAt: string;
};

export type NexoraMVPJournalEntryView = {
  readonly id: string;
  readonly packKind: NexoraMVPFlowJournalPackFixture["packKind"];
  readonly title: string;
  readonly subjectId: string;
  readonly summary: string;
  readonly occurredAt: string;
  readonly relatedObjectIds: readonly string[];
};

export type NexoraMVPFlowActionKind =
  | "approve-decision"
  | "reject-decision"
  | "start-execution"
  | "pause-execution"
  | "resume-execution"
  | "complete-execution";

export type NexoraMVPFlowDomainActionRequest = {
  readonly actionId: string;
  readonly subjectId: string;
  readonly kind: NexoraMVPFlowActionKind;
};

export type NexoraMVPFlowDomainActionResult =
  | {
      readonly ok: true;
      readonly state: NexoraMVPFlowDomainState;
      readonly message: string;
    }
  | {
      readonly ok: false;
      readonly state: NexoraMVPFlowDomainState;
      readonly reason:
        | "pending"
        | "unavailable"
        | "invalid-subject"
        | "invalid-transition"
        | "duplicate"
        | "canonical-runtime-required"
        | "canonical-status-unsupported";
      readonly message: string;
    };

/**
 * Active Stage catalog view used to admit a flow link.
 * Fixture edges are orientation only. An id that is not in this catalog
 * is not part of the active object context.
 */
export type ExecutiveFlowCatalogView = {
  readonly objects: readonly { readonly id: string; readonly label: string }[];
  readonly contextSubjects: readonly {
    readonly id: string;
    readonly label: string;
    readonly kind: string;
  }[];
};

function defaultExecutiveFlowCatalog(): ExecutiveFlowCatalogView {
  return {
    objects: NEXORA_MVP_STAGE_OBJECT_FIXTURES,
    contextSubjects: NEXORA_MVP_CONTEXT_SUBJECT_FIXTURES,
  };
}

function subjectLabel(id: string): string {
  const catalog = defaultExecutiveFlowCatalog();
  return labelInCatalog(catalog, id) ?? id;
}

function labelInCatalog(
  catalog: ExecutiveFlowCatalogView,
  id: string,
): string | null {
  return catalog.objects.find((entry) => entry.id === id)?.label
    ?? catalog.contextSubjects.find((entry) => entry.id === id)?.label
    ?? null;
}

function admitted(
  catalog: ExecutiveFlowCatalogView,
  id: string,
): boolean {
  return labelInCatalog(catalog, id) != null;
}

function subjectKind(
  id: string,
  catalog: ExecutiveFlowCatalogView = defaultExecutiveFlowCatalog(),
): NexoraMVPFlowChainLink["kind"] | null {
  if (!admitted(catalog, id)) return null;
  if (catalog.objects.some((entry) => entry.id === id)) return "object";
  const context = catalog.contextSubjects.find((entry) => entry.id === id);
  if (
    context?.kind === "problem" ||
    context?.kind === "scenario" ||
    context?.kind === "decision" ||
    context?.kind === "execution"
  ) {
    return context.kind;
  }
  return null;
}

function asLink(
  id: string | null | undefined,
  catalog: ExecutiveFlowCatalogView = defaultExecutiveFlowCatalog(),
): NexoraMVPFlowChainLink | null {
  if (id == null) return null;
  const kind = subjectKind(id, catalog);
  const label = labelInCatalog(catalog, id);
  if (kind == null || label == null) return null;
  return Object.freeze({ id, label, kind });
}

function outgoing(
  fromId: string,
  catalog: ExecutiveFlowCatalogView = defaultExecutiveFlowCatalog(),
): readonly string[] {
  return getNexoraMVPFlowEdgeFixtures()
    .filter((edge) => edge.fromId === fromId && admitted(catalog, edge.toId))
    .map((edge) => edge.toId);
}

function incoming(
  toId: string,
  catalog: ExecutiveFlowCatalogView = defaultExecutiveFlowCatalog(),
): readonly string[] {
  return getNexoraMVPFlowEdgeFixtures()
    .filter((edge) => edge.toId === toId && admitted(catalog, edge.fromId))
    .map((edge) => edge.fromId);
}

function firstOfKind(
  ids: readonly string[],
  kind: NexoraMVPFlowChainLink["kind"],
  catalog: ExecutiveFlowCatalogView,
): NexoraMVPFlowChainLink | null {
  for (const id of ids) {
    const link = asLink(id, catalog);
    if (link?.kind === kind) return link;
  }
  return null;
}

function allOfKind(
  ids: readonly string[],
  kind: NexoraMVPFlowChainLink["kind"],
  catalog: ExecutiveFlowCatalogView,
): readonly NexoraMVPFlowChainLink[] {
  return Object.freeze(
    ids
      .map((id) => asLink(id, catalog))
      .filter((link): link is NexoraMVPFlowChainLink => link?.kind === kind),
  );
}

function walkUpstream(
  startId: string,
  kind: NexoraMVPFlowChainLink["kind"],
  catalog: ExecutiveFlowCatalogView,
): NexoraMVPFlowChainLink | null {
  const visited = new Set<string>();
  const queue = [startId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const link = asLink(current, catalog);
    if (link?.kind === kind) return link;
    for (const parent of incoming(current, catalog)) {
      queue.push(parent);
    }
  }
  return null;
}

function walkDownstream(
  startId: string,
  kind: NexoraMVPFlowChainLink["kind"],
  catalog: ExecutiveFlowCatalogView,
): NexoraMVPFlowChainLink | null {
  const visited = new Set<string>();
  const queue = [startId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    const link = asLink(current, catalog);
    if (link?.kind === kind && current !== startId) return link;
    for (const child of outgoing(current, catalog)) {
      queue.push(child);
    }
  }
  return null;
}

/**
 * Derive a read-only flow chain for orientation. Incomplete chains are valid.
 */
export function deriveNexoraMVPExecutiveFlowChain(input: {
  readonly focusedSubjectId: string | null;
  readonly selectedSubjectId?: string | null;
  readonly preferredScenarioId?: string | null;
  readonly preferredDecisionId?: string | null;
  readonly preferredExecutionId?: string | null;
  /** Active Stage catalog. Omitted only for the product-fixture catalog. */
  readonly catalog?: ExecutiveFlowCatalogView;
}): NexoraMVPExecutiveFlowChain {
  const catalog = input.catalog ?? defaultExecutiveFlowCatalog();
  const anchor =
    input.focusedSubjectId ?? input.selectedSubjectId ?? null;
  if (anchor == null) {
    return Object.freeze({
      object: null,
      problem: null,
      scenario: null,
      decision: null,
      execution: null,
      links: Object.freeze([]),
      summaryLine: "Overview",
    });
  }

  const kind = subjectKind(anchor, catalog);
  if (kind == null) {
    return Object.freeze({
      object: null,
      problem: null,
      scenario: null,
      decision: null,
      execution: null,
      links: Object.freeze([]),
      summaryLine: "Overview",
    });
  }
  const problem =
    (kind === "problem" ? asLink(anchor, catalog) : null) ??
    walkUpstream(anchor, "problem", catalog) ??
    walkDownstream(anchor, "problem", catalog);
  const scenario =
    (input.preferredScenarioId
      ? asLink(input.preferredScenarioId, catalog)
      : null) ??
    (kind === "scenario" ? asLink(anchor, catalog) : null) ??
    walkUpstream(anchor, "scenario", catalog) ??
    walkDownstream(anchor, "scenario", catalog);
  const decision =
    (input.preferredDecisionId
      ? asLink(input.preferredDecisionId, catalog)
      : null) ??
    (kind === "decision" ? asLink(anchor, catalog) : null) ??
    walkUpstream(anchor, "decision", catalog) ??
    walkDownstream(anchor, "decision", catalog);
  const execution =
    (input.preferredExecutionId
      ? asLink(input.preferredExecutionId, catalog)
      : null) ??
    (kind === "execution" ? asLink(anchor, catalog) : null) ??
    walkDownstream(anchor, "execution", catalog) ??
    walkUpstream(anchor, "execution", catalog);
  const object =
    (kind === "object" ? asLink(anchor, catalog) : null) ??
    walkUpstream(anchor, "object", catalog) ??
    walkDownstream(anchor, "object", catalog) ??
    (problem != null ? firstOfKind(incoming(problem.id, catalog), "object", catalog) : null);

  const links = Object.freeze(
    [object, problem, scenario, decision, execution].filter(
      (entry): entry is NexoraMVPFlowChainLink => entry != null,
    ),
  );

  return Object.freeze({
    object,
    problem,
    scenario,
    decision,
    execution,
    links,
    summaryLine:
      links.length === 0
        ? "Overview"
        : links.map((entry) => entry.label).join(" → "),
  });
}

export function deriveNexoraMVPExecutiveFlowContext(input: {
  readonly workspace: NexoraMVPWorkspaceKind;
  readonly presentationState: NexoraMVPPresentationState;
  readonly focusedSubject: NexoraMVPInteractionSubject | null;
  readonly selectedSubject: NexoraMVPInteractionSubject | null;
  readonly catalog?: ExecutiveFlowCatalogView;
}): NexoraMVPExecutiveFlowContext {
  const catalog = input.catalog ?? defaultExecutiveFlowCatalog();
  const focusedId = input.focusedSubject?.id ?? null;
  const chain = deriveNexoraMVPExecutiveFlowChain({
    focusedSubjectId: focusedId,
    selectedSubjectId: input.selectedSubject?.id ?? null,
    catalog,
  });

  const anchor = focusedId ?? input.selectedSubject?.id ?? null;
  const downstream = anchor ? outgoing(anchor, catalog) : [];
  const fromProblem = chain.problem ? outgoing(chain.problem.id, catalog) : [];

  return Object.freeze({
    workspace: input.workspace,
    presentationState: input.presentationState,
    focusedSubject: input.focusedSubject,
    selectedSubject: input.selectedSubject,
    sourceObject: chain.object,
    problem: chain.problem,
    scenario: chain.scenario,
    decision: chain.decision,
    execution: chain.execution,
    chain,
    linkedScenarios: Object.freeze(
      uniqueLinks([
        ...allOfKind(downstream, "scenario", catalog),
        ...allOfKind(fromProblem, "scenario", catalog),
      ]),
    ),
    linkedDecisions: Object.freeze(
      uniqueLinks([
        ...allOfKind(downstream, "decision", catalog),
        ...(chain.scenario
          ? allOfKind(outgoing(chain.scenario.id, catalog), "decision", catalog)
          : []),
      ]),
    ),
    linkedExecutions: Object.freeze(
      uniqueLinks([
        ...allOfKind(downstream, "execution", catalog),
        ...(chain.decision
          ? allOfKind(outgoing(chain.decision.id, catalog), "execution", catalog)
          : []),
      ]),
    ),
  });
}

export function deriveNexoraMVPExecutiveWorkflowPresentation(input: {
  readonly context: NexoraMVPExecutiveFlowContext;
  readonly flowState: NexoraMVPFlowDomainState;
  readonly evidenceReadiness: NexoraMVPExecutiveWorkflowEvidenceReadiness;
  readonly attentionSubjectId?: string | null;
  /** Supplied only by an existing EI:6 evaluation projection. */
  readonly outcomeAvailable?: boolean;
  /** Supplied only by an existing EI:6 / APP-4 learning projection. */
  readonly learningAvailable?: boolean;
}): NexoraMVPExecutiveWorkflowPresentation {
  const current = input.context.focusedSubject ?? input.context.selectedSubject;
  const attentionSubject = asLink(input.attentionSubjectId ?? null);
  const currentSubjectId = current?.id ?? null;
  const currentKind = current?.kind ?? null;
  const decision = input.context.decision
    ? decisionOf(input.flowState, input.context.decision.id)
    : null;
  const execution = input.context.execution
    ? executionOf(input.flowState, input.context.execution.id)
    : null;
  const outcomeAvailable = input.outcomeAvailable === true;
  const learningAvailable =
    outcomeAvailable && input.learningAvailable === true;

  let phase: NexoraMVPExecutiveWorkflowPhase;
  let phaseLabel: string;
  let readiness: NexoraMVPExecutiveWorkflowReadiness;
  let readinessLabel: string;
  let reason: string;

  if (current == null) {
    if (attentionSubject) {
      phase = "attention";
      phaseLabel = "Attention";
      readiness = "choose-attention";
      readinessLabel = `${attentionSubject.label} needs attention`;
      reason = "No explicit subject is selected. Choose what to investigate.";
    } else {
      phase = "overview";
      phaseLabel = "Overview";
      readiness = "no-current-workflow";
      readinessLabel = "Executive overview";
      reason = "No explicit workflow subject is selected.";
    }
  } else if (currentKind === "object") {
    phase = "investigate";
    phaseLabel = "Investigating";
    readiness = "needs-investigation";
    readinessLabel = "Review the situation and evidence";
    reason = `${current.label} is the current executive subject.`;
  } else if (currentKind === "problem") {
    phase = "understand";
    phaseLabel = "Understanding";
    if (input.evidenceReadiness === "supported") {
      readiness = "ready-to-evaluate";
      readinessLabel =
        input.context.linkedScenarios.length > 0
          ? "Ready to evaluate options"
          : "Evidence available; no scenario linked";
    } else {
      readiness = "evidence-limited";
      readinessLabel = "More investigation recommended";
    }
    reason = "Understand the problem, evidence, and uncertainty before deciding.";
  } else if (currentKind === "scenario") {
    phase = "scenario";
    phaseLabel = "Scenario";
    readiness = "scenario-projection";
    readinessLabel =
      input.context.linkedDecisions.length > 0
        ? "Decision available for review"
        : "Scenario projection; no decision linked";
    reason = "Scenario results are projections, not observed reality.";
  } else if (currentKind === "decision") {
    phase = "decision";
    phaseLabel = "Decision";
    if (decision?.status === "approved") {
      readiness = "decision-complete";
      readinessLabel =
        input.context.linkedExecutions.length > 0
          ? "Decision approved; execution available"
          : "Decision approved; no execution linked";
    } else {
      readiness = "decision-required";
      readinessLabel = "Decision required";
    }
    reason =
      "Nexora may recommend an option, but only the manager can commit the Decision.";
  } else {
    phase = "execution";
    phaseLabel = "Execution";
    if (execution?.status === "blocked") {
      readiness = "execution-blocked";
      readinessLabel = "Execution blocked · outcome not yet available";
    } else if (execution?.status === "planned") {
      readiness = "execution-planned";
      readinessLabel = "Execution planned · outcome not yet available";
    } else if (
      execution?.status === "in-progress" ||
      execution?.status === "paused"
    ) {
      readiness = "in-execution";
      readinessLabel =
        execution.status === "paused"
          ? "Execution paused · outcome not yet available"
          : "In execution · outcome not yet available";
    } else if (execution?.status === "complete" && outcomeAvailable) {
      readiness = "outcome-available";
      readinessLabel = "Outcome available";
    } else if (execution?.status === "complete") {
      readiness = "outcome-evidence-required";
      readinessLabel = "Outcome evidence required";
    } else {
      readiness = "in-execution";
      readinessLabel = "Review execution";
    }
    reason =
      execution?.blocker != null
        ? `Blocker: ${execution.blocker}`
        : "Review the recorded Execution state. Reviewing does not change it.";
  }

  const currentChainIndex = currentSubjectId
    ? input.context.chain.links.findIndex(
        (link) => link.id === currentSubjectId,
      )
    : -1;
  const nextAvailableSubject =
    currentChainIndex >= 0
      ? (input.context.chain.links[currentChainIndex + 1] ?? null)
      : current == null
        ? attentionSubject
        : null;

  return Object.freeze({
    phase,
    phaseLabel,
    readiness,
    readinessLabel,
    reason,
    currentSubjectId,
    attentionSubject,
    nextAvailableSubject,
    outcomeAvailability: outcomeAvailable ? "available" : "unavailable",
    outcomeMessage: outcomeAvailable
      ? "Validated expected-versus-actual outcome evidence is available."
      : execution?.status === "complete"
        ? "Execution is complete, but no validated actual outcome is available."
        : "No validated outcome is currently available for this workflow.",
    learningAvailability: learningAvailable ? "available" : "unavailable",
    learningMessage: learningAvailable
      ? "Validated learning is available through the existing memory authority."
      : "No validated learning is currently available for this workflow.",
  });
}

function uniqueLinks(
  links: readonly NexoraMVPFlowChainLink[],
): readonly NexoraMVPFlowChainLink[] {
  const seen = new Set<string>();
  const result: NexoraMVPFlowChainLink[] = [];
  for (const link of links) {
    if (seen.has(link.id)) continue;
    seen.add(link.id);
    result.push(link);
  }
  return Object.freeze(result);
}

/**
 * Recommended workspace for a subject kind — advisory only; does not force.
 */
export function recommendNexoraMVPWorkspaceForSubjectKind(
  kind: string | null | undefined,
): NexoraMVPWorkspaceKind | null {
  switch (kind) {
    case "problem":
      return "problem";
    case "scenario":
      return "scenario";
    case "decision":
      return "decision";
    case "execution":
      return "execution";
    default:
      return null;
  }
}

/**
 * Presentation fallback when Operation unsupported.
 */
export function resolveNexoraMVPFlowPresentationFallback(input: {
  readonly requested: NexoraMVPPresentationState;
  readonly supportsReport: boolean;
  readonly supportsOperation: boolean;
}): NexoraMVPPresentationState {
  if (input.requested === "operation" && !input.supportsOperation) {
    if (input.supportsReport) return "report";
    return "minimum";
  }
  if (input.requested === "report" && !input.supportsReport) {
    return "minimum";
  }
  return input.requested;
}

export function mapNexoraMVPTimelinePacks(
  state: NexoraMVPFlowDomainState,
): readonly NexoraMVPTimelinePackView[] {
  const ordered = [...state.timelineEvents].sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt),
  );
  return Object.freeze(
    ordered.map((event) =>
      Object.freeze({
        id: event.id,
        title: event.label,
        risk: event.risk,
        subjectId: event.subjectId,
        kind: event.kind,
        occurredAt: event.occurredAt,
      }),
    ),
  );
}

export function mapNexoraMVPJournalEntries(
  state: NexoraMVPFlowDomainState,
): readonly NexoraMVPJournalEntryView[] {
  const ordered = [...state.journalPacks].sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt),
  );
  return Object.freeze(
    ordered.map((pack) =>
      Object.freeze({
        id: pack.id,
        packKind: pack.packKind,
        title: pack.title,
        subjectId: pack.subjectId,
        summary: pack.summary,
        occurredAt: pack.occurredAt,
        relatedObjectIds: pack.relatedObjectIds,
      }),
    ),
  );
}

export function resolveNexoraMVPTimelinePackSubjectId(
  state: NexoraMVPFlowDomainState,
  packId: string | null,
): string | null {
  if (packId == null) return null;
  return (
    state.timelineEvents.find((event) => event.id === packId)?.subjectId ??
    state.journalPacks.find((pack) => pack.id === packId)?.subjectId ??
    null
  );
}

function decisionOf(
  state: NexoraMVPFlowDomainState,
  id: string,
): NexoraMVPFlowDecisionRecord | null {
  return state.decisions.find((entry) => entry.id === id) ?? null;
}

function executionOf(
  state: NexoraMVPFlowDomainState,
  id: string,
): NexoraMVPFlowExecutionRecord | null {
  return state.executions.find((entry) => entry.id === id) ?? null;
}

export function getNexoraMVPFlowDecisionStatus(
  state: NexoraMVPFlowDomainState,
  decisionId: string,
): NexoraMVPFlowDecisionStatus | null {
  return decisionOf(state, decisionId)?.status ?? null;
}

/**
 * Overlay presentation actions with flowDomain Decision *projection* availability.
 * Final transition legality still belongs to canonical Decision Runtime.
 */
export function resolveNexoraMVPFlowPresentationActions(
  base: readonly NexoraMVPPresentationAvailableAction[],
  state: NexoraMVPFlowDomainState,
  subjectId: string | null,
): readonly NexoraMVPPresentationAvailableAction[] {
  return Object.freeze(
    base.map((action) => {
      if (action.id.includes("approve") && subjectId != null) {
        const decision = decisionOf(state, subjectId);
        if (decision == null) {
          return Object.freeze({
            ...action,
            available: false,
            disabledReason: "No decision record for current subject.",
          });
        }
        const available =
          decision.status === "under-review" && decision.locked !== true;
        return Object.freeze({
          ...action,
          available,
          disabledReason: available
            ? undefined
            : `Decision is ${decision.status}; approve unavailable.`,
        });
      }
      if (action.id.includes("reject") && subjectId != null) {
        const decision = decisionOf(state, subjectId);
        const available =
          decision?.status === "under-review" && decision.locked !== true;
        return Object.freeze({
          ...action,
          available: Boolean(available),
          disabledReason: available
            ? undefined
            : "Reject available only while under review.",
        });
      }
      if (action.id.includes("pause") && subjectId != null) {
        return Object.freeze({
          ...action,
          available: false,
          disabledReason: "Pause is not a CC:11 Execution status.",
        });
      }
      if (action.id.includes("resume") && subjectId != null) {
        const execution = executionOf(state, subjectId);
        const available = execution?.status === "blocked";
        return Object.freeze({
          ...action,
          available: Boolean(available),
          disabledReason: available
            ? undefined
            : "Resume requires a blocked canonical Execution.",
        });
      }
      if (action.id.includes("start-exec") && subjectId != null) {
        const execution = executionOf(state, subjectId);
        const decisionId = execution?.sourceDecisionId;
        const decision = decisionId ? decisionOf(state, decisionId) : null;
        const available =
          execution?.status === "planned" && decision?.status === "approved";
        return Object.freeze({
          ...action,
          available: Boolean(available),
          disabledReason: available
            ? undefined
            : "Start requires an approved Decision and planned Execution.",
        });
      }
      return action;
    }),
  );
}

export function classifyNexoraMVPFlowDomainAction(
  action: NexoraMVPPresentationAvailableAction,
  focusedSubjectId: string | null,
): NexoraMVPFlowDomainActionRequest | null {
  if (!action.available) return null;
  const subjectId = focusedSubjectId ?? action.targetSubjectId ?? "";
  if (action.id.includes("approve")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "approve-decision",
    });
  }
  if (action.id.includes("reject")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "reject-decision",
    });
  }
  if (action.id.includes("pause")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "pause-execution",
    });
  }
  if (action.id.includes("resume")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "resume-execution",
    });
  }
  if (action.id.includes("start-exec")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "start-execution",
    });
  }
  if (action.id.includes("complete-exec") || action.id.endsWith("-complete")) {
    return Object.freeze({
      actionId: action.id,
      subjectId,
      kind: "complete-execution",
    });
  }
  return null;
}

function withClearedPending(
  state: NexoraMVPFlowDomainState,
  patch: Partial<NexoraMVPFlowDomainState>,
): NexoraMVPFlowDomainState {
  return Object.freeze({
    ...state,
    pendingActionId: null,
    lastError: null,
    ...patch,
  });
}

/**
 * Project canonical Runtime Decision status/lock onto flowDomain Decision records.
 * flowDomain remains a fixture/projection surface — not product transition authority.
 */
export function projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
  state: NexoraMVPFlowDomainState,
  runtime: NexoraDecisionRuntimeAdapter,
): NexoraMVPFlowDomainState {
  const projectedIds = new Set<string>();
  const existing = state.decisions.map((entry) => {
      projectedIds.add(entry.id);
      const canonical = runtime.getDecision(entry.id);
      if (canonical == null) return entry;
      const projected = projectCanonicalDecisionToFlowRecord(canonical, {
        label: entry.label,
        sourceScenarioId: entry.sourceScenarioId,
        sourceProblemId: entry.sourceProblemId,
        objectId: entry.objectId,
      });
      return Object.freeze({
        id: projected.id,
        status: projected.status as NexoraMVPFlowDecisionStatus,
        locked: projected.locked,
        sourceScenarioId: projected.sourceScenarioId,
        sourceProblemId: projected.sourceProblemId,
        objectId: projected.objectId,
        label: projected.label,
      });
    });
  const runtimeOnly = runtime
    .listDecisions()
    .filter((decision) => !projectedIds.has(decision.decisionId))
    .map((decision) => {
      const projected = projectCanonicalDecisionToFlowRecord(decision);
      return Object.freeze({
        id: projected.id,
        status: projected.status as NexoraMVPFlowDecisionStatus,
        locked: projected.locked,
        sourceScenarioId: projected.sourceScenarioId,
        sourceProblemId: projected.sourceProblemId,
        objectId: projected.objectId,
        label: projected.label,
      });
    });
  const nextDecisions = Object.freeze([...existing, ...runtimeOnly]);
  return Object.freeze({
    ...state,
    decisions: nextDecisions,
  });
}

/**
 * Stage/catalog Decision subject status derive — consumer only.
 * Overlays flowDomain projection (itself from canonical Runtime) onto fixture status.
 * Does not write Stage focus, camera, or topology.
 */
export function projectNexoraMVPCatalogDecisionStatusesFromFlowDomain<
  TCatalog extends {
    readonly contextSubjects: readonly {
      readonly id: string;
      readonly kind: string;
      readonly status: string;
      readonly label: string;
      readonly attention: string;
    }[];
  },
>(
  catalog: TCatalog,
  state: NexoraMVPFlowDomainState,
): TCatalog {
  const byId = new Map(state.decisions.map((d) => [d.id, d]));
  const projectedIds = new Set<string>();
  const existing = catalog.contextSubjects.map((subject) => {
      if (subject.kind !== "decision") return subject;
      projectedIds.add(subject.id);
      const decision = byId.get(subject.id);
      if (decision == null) return subject;
      return Object.freeze({
        ...subject,
        status: decision.status,
      });
    });
  const runtimeOnly = state.decisions
    .filter((decision) => !projectedIds.has(decision.id))
    .map((decision) =>
      Object.freeze({
        id: decision.id,
        kind: "decision",
        status: decision.status,
        label: decision.label,
        attention: decision.status === "approved" ? "elevated" : "normal",
      }),
    );
  const contextSubjects = Object.freeze([...existing, ...runtimeOnly]);
  return Object.freeze({
    ...catalog,
    contextSubjects,
  }) as TCatalog;
}

export type NexoraMVPFlowDomainActionOptions = {
  /**
   * Required for Decision approve/reject and Execution start/complete/resume.
   * Routes into CC:10 / CC:11. Does not own those statuses.
   */
  readonly decisionRuntime?: NexoraDecisionRuntimeAdapter | null;
  /** Required for Execution status changes. CC:11 is the only writer. */
  readonly executionRuntime?: NexoraExecutionRuntimeAdapter | null;
  /**
   * Presentation journal stamp, and the existing Decision recording time.
   * Never copied onto NexoraCanonicalExecution as startedAt/completedAt/createdAt.
   */
  readonly occurredAt?: string;
  /**
   * Stamped onto a Decision only when that Decision has no record yet.
   * An existing workspace id, including a legacy workflow key, is preserved.
   */
  readonly managerWorkspaceId?: string | null;
};

/**
 * Fixture Execution ids stay presentation keys. Canonical identity is the
 * CC:11 record found by sourceDecisionId. The two ids are not interchangeable.
 */
export function flowExecutionCanonicalId(
  executionRuntime: NexoraExecutionRuntimeAdapter,
  sourceDecisionId: string | null,
): string | null {
  if (sourceDecisionId == null || sourceDecisionId.length === 0) return null;
  return executionRuntime.findExecutionByDecisionId(sourceDecisionId)?.executionId ?? null;
}

function flowStatusFromCanonical(
  status: NexoraCanonicalExecution["status"],
): NexoraMVPFlowExecutionStatus {
  switch (status) {
    case "completed":
      return "complete";
    case "in-progress":
    case "at-risk":
      return "in-progress";
    case "blocked":
      return "blocked";
    case "cancelled":
      return "cancelled";
    case "planned":
    case "ready":
      return "planned";
  }
}

function flowHealthFromCanonical(
  status: NexoraCanonicalExecution["status"],
): NexoraMVPFlowExecutionRecord["health"] {
  if (status === "completed") return "complete";
  if (status === "blocked") return "blocked";
  if (status === "at-risk") return "at-risk";
  return "on-track";
}

/**
 * Mirror CC:11 onto flow Execution rows. Rows with no canonical Execution
 * cannot keep a live in-progress, paused, blocked, or complete status.
 */
export function projectNexoraMVPFlowExecutionsFromCanonicalRuntime(
  state: NexoraMVPFlowDomainState,
  executionRuntime: NexoraExecutionRuntimeAdapter,
): NexoraMVPFlowDomainState {
  const claimedDecisionIds = new Set<string>();
  const projected = state.executions.map((entry) => {
    if (entry.sourceDecisionId) claimedDecisionIds.add(entry.sourceDecisionId);
    const canonical = entry.sourceDecisionId
      ? executionRuntime.findExecutionByDecisionId(entry.sourceDecisionId)
      : null;
    if (canonical == null) {
      if (
        entry.status === "in-progress" ||
        entry.status === "paused" ||
        entry.status === "blocked" ||
        entry.status === "complete"
      ) {
        return Object.freeze({
          ...entry,
          canonicalExecutionId: null,
          status: "planned" as const,
          health: "on-track" as const,
          progress: "0%",
        });
      }
      return Object.freeze({
        ...entry,
        canonicalExecutionId: null,
      });
    }
    return Object.freeze({
      ...entry,
      canonicalExecutionId: canonical.executionId,
      status: flowStatusFromCanonical(canonical.status),
      health: flowHealthFromCanonical(canonical.status),
      progress: canonical.status === "completed" ? "100%" : entry.progress,
    });
  });
  const added = executionRuntime
    .listExecutions()
    .filter((execution) => !claimedDecisionIds.has(execution.decisionId))
    .map((execution) =>
      Object.freeze({
        id: execution.executionId,
        canonicalExecutionId: execution.executionId,
        status: flowStatusFromCanonical(execution.status),
        health: flowHealthFromCanonical(execution.status),
        progress: execution.status === "completed" ? "100%" : "0%",
        sourceDecisionId: execution.decisionId,
        objectId: null,
        label: execution.title,
      }),
    );
  return Object.freeze({
    ...state,
    executions: Object.freeze([...projected, ...added]),
  });
}

function executionActionFailure(
  state: NexoraMVPFlowDomainState,
  reason: Extract<NexoraMVPFlowDomainActionResult, { ok: false }>["reason"],
  message: string,
): NexoraMVPFlowDomainActionResult {
  return Object.freeze({
    ok: false,
    state: withClearedPending(state, {}),
    reason,
    message,
  });
}

/**
 * Legacy dock/journal row. Written only after CC:11 accepts the transition.
 * occurredAt here is presentation chronology, not Execution occurrence time.
 */
function withExecutionPresentationJournal(
  state: NexoraMVPFlowDomainState,
  input: {
    readonly fixtureId: string;
    readonly label: string;
    readonly objectId: string | null;
    readonly decisionLabel: string | null;
    readonly occurredAt: string;
    readonly phase: "started" | "completed";
  },
): NexoraMVPFlowDomainState {
  const eventId =
    input.phase === "started"
      ? `tl-${input.fixtureId}-started`
      : `tl-${input.fixtureId}-complete`;
  if (state.timelineEvents.some((event) => event.id === eventId)) return state;
  const kind = input.phase === "started" ? "execution-started" : "execution-completed";
  const summary =
    input.phase === "started"
      ? `Nexora recorded ${input.label} as in progress from ${
          input.decisionLabel ?? "the approved Decision"
        }.`
      : `Nexora recorded ${input.label} as complete. Outcome evidence is not available yet.`;
  return Object.freeze({
    ...state,
    timelineEvents: Object.freeze([
      ...state.timelineEvents,
      Object.freeze({
        id: eventId,
        kind: kind as "execution-started" | "execution-completed",
        subjectId: input.fixtureId,
        label: `${input.label} ${input.phase === "started" ? "started" : "completed"}`,
        occurredAt: input.occurredAt,
        objectId: input.objectId ?? undefined,
        risk: "success" as const,
      }),
    ]),
    journalPacks: Object.freeze([
      ...state.journalPacks,
      Object.freeze({
        id: `pack-${input.fixtureId}-${input.phase === "started" ? "started" : "complete"}`,
        packKind: "execution" as const,
        title: input.label,
        subjectId: input.fixtureId,
        summary,
        occurredAt: input.occurredAt,
        relatedObjectIds: Object.freeze(input.objectId ? [input.objectId] : []),
        timelineEventId: eventId,
      }),
    ]),
  });
}

/**
 * Apply consequential Decision/Execution action.
 * Decision status mutations must go through decisionRuntime (canonical authority).
 * flowDomain Decision slice is updated only as a projection afterward.
 */
export function applyNexoraMVPFlowDomainAction(
  state: NexoraMVPFlowDomainState,
  request: NexoraMVPFlowDomainActionRequest,
  options?: NexoraMVPFlowDomainActionOptions,
): NexoraMVPFlowDomainActionResult {
  if (
    state.pendingActionId != null &&
    state.pendingActionId !== request.actionId
  ) {
    return Object.freeze({
      ok: false,
      state,
      reason: "pending",
      message: "Another executive action is already pending.",
    });
  }
  if (!request.subjectId) {
    return Object.freeze({
      ok: false,
      state,
      reason: "invalid-subject",
      message: "Action subject is missing.",
    });
  }

  const now = options?.occurredAt ?? "2026-08-15T12:00:00.000Z";

  if (
    request.kind === "approve-decision" ||
    request.kind === "reject-decision"
  ) {
    const decision = decisionOf(state, request.subjectId);
    if (decision == null) {
      return Object.freeze({
        ok: false,
        state,
        reason: "invalid-subject",
        message: "No current Decision linked for this action.",
      });
    }

    const runtime = options?.decisionRuntime ?? null;
    if (runtime == null) {
      return Object.freeze({
        ok: false,
        state,
        reason: "canonical-runtime-required",
        message:
          "Decision transitions require canonical Decision Runtime authority.",
      });
    }

    const action =
      request.kind === "approve-decision"
        ? ("approve" as const)
        : ("reject" as const);
    const existingDecision = runtime.getDecision(decision.id);
    const transition = runtime.transitionDecision({
      decisionId: decision.id,
      action,
      title: decision.label,
      scenarioId: decision.sourceScenarioId ?? undefined,
      committedAt: options?.occurredAt,
      ...(existingDecision ? {} : { workspaceId: options?.managerWorkspaceId ?? null }),
    });

    if (
      transition.status === "transition-not-allowed" ||
      transition.status === "failed"
    ) {
      return Object.freeze({
        ok: false,
        state,
        reason: "invalid-transition",
        message:
          transition.reasons.join("; ") ||
          `Cannot ${request.kind} while Decision is ${decision.status}.`,
      });
    }

    if (transition.status === "already-committed") {
      const projected = projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
        state,
        runtime,
      );
      return Object.freeze({
        ok: false,
        state: withClearedPending(projected, {
          lastActionMessage: `${decision.label} already ${serializeCanonicalDecisionStatus(
            transition.decision?.status ?? "Approved",
          )}.`,
        }),
        reason: "duplicate",
        message: "This Decision transition was already recorded.",
      });
    }

    const nextStatus: NexoraMVPFlowDecisionStatus =
      request.kind === "approve-decision" ? "approved" : "rejected";
    const eventId = `tl-${request.subjectId}-${nextStatus}`;
    const packId = `pack-${request.subjectId}-${nextStatus}`;

    if (state.timelineEvents.some((event) => event.id === eventId)) {
      const projected = projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
        state,
        runtime,
      );
      return Object.freeze({
        ok: false,
        state: withClearedPending(projected, {}),
        reason: "duplicate",
        message: "This Decision transition was already recorded.",
      });
    }

    const projectedBase = projectNexoraMVPFlowDecisionsFromCanonicalRuntime(
      state,
      runtime,
    );

    const timelineEvent = Object.freeze({
      id: eventId,
      kind:
        nextStatus === "approved"
          ? ("decision-approved" as const)
          : ("decision-rejected" as const),
      subjectId: decision.id,
      label: `${decision.label} ${nextStatus}`,
      occurredAt: now,
      objectId: decision.objectId ?? undefined,
      risk: nextStatus === "approved" ? ("success" as const) : ("risk" as const),
    });

    const journalPack = Object.freeze({
      id: packId,
      packKind: "decision" as const,
      title: decision.label,
      subjectId: decision.id,
      summary: `Decision ${nextStatus}${
        decision.sourceScenarioId
          ? ` from ${subjectLabel(decision.sourceScenarioId)}`
          : ""
      }.`,
      occurredAt: now,
      relatedObjectIds: Object.freeze(
        decision.objectId ? [decision.objectId] : [],
      ),
      timelineEventId: eventId,
    });

    const next = withClearedPending(projectedBase, {
      timelineEvents: Object.freeze([
        ...projectedBase.timelineEvents,
        timelineEvent,
      ]),
      journalPacks: Object.freeze([
        ...projectedBase.journalPacks,
        journalPack,
      ]),
      lastActionMessage: `${decision.label} ${nextStatus}.`,
    });

    return Object.freeze({
      ok: true,
      state: next,
      message: next.lastActionMessage ?? "Decision updated.",
    });
  }

  if (request.kind === "pause-execution") {
    return executionActionFailure(
      state,
      "canonical-status-unsupported",
      "Pause cannot change Execution status. CC:11 has no paused status.",
    );
  }

  const executionRuntime = options?.executionRuntime ?? null;
  const decisionRuntimeForExecution = options?.decisionRuntime ?? null;
  if (executionRuntime == null || decisionRuntimeForExecution == null) {
    return executionActionFailure(
      state,
      "canonical-runtime-required",
      "Execution transitions require canonical CC:11 Execution Runtime authority.",
    );
  }

  const execution = executionOf(state, request.subjectId);
  if (execution == null) {
    return executionActionFailure(
      state,
      "invalid-subject",
      "No current Execution linked for this action.",
    );
  }
  const decisionId = execution.sourceDecisionId;
  if (decisionId == null) {
    return executionActionFailure(
      state,
      "invalid-subject",
      "Execution has no canonical Decision link.",
    );
  }
  const decision = decisionOf(state, decisionId);

  if (request.kind === "start-execution") {
    const before = executionRuntime.findExecutionByDecisionId(decisionId);
    if (before?.status === "in-progress") {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "duplicate",
        "Execution start already recorded.",
      );
    }
    resolveNexoraExecutiveExecutionFollowUp({
      action: "start",
      decisionId,
      executionRuntime,
      decisionRuntime: decisionRuntimeForExecution,
    });
    let canonical = executionRuntime.findExecutionByDecisionId(decisionId);
    if (canonical?.status === "planned") {
      const ready = executionRuntime.transitionExecution({
        executionId: canonical.executionId,
        action: "prepare",
      });
      canonical = ready.execution;
    }
    if (canonical?.status === "ready") {
      const started = executionRuntime.transitionExecution({
        executionId: canonical.executionId,
        action: "start",
      });
      canonical = started.execution;
    }
    if (canonical == null || canonical.status !== "in-progress") {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "invalid-transition",
        "Start requires an approved Decision. CC:11 did not start this Execution.",
      );
    }
    const projected = projectNexoraMVPFlowExecutionsFromCanonicalRuntime(
      state,
      executionRuntime,
    );
    const next = withClearedPending(
      withExecutionPresentationJournal(projected, {
        fixtureId: execution.id,
        label: execution.label,
        objectId: execution.objectId,
        decisionLabel: decision?.label ?? null,
        occurredAt: now,
        phase: "started",
      }),
      {
        lastActionMessage: `Nexora recorded ${execution.label} as in progress.`,
      },
    );
    return Object.freeze({
      ok: true,
      state: next,
      message: next.lastActionMessage ?? "Execution updated.",
    });
  }

  if (request.kind === "resume-execution") {
    const canonical = executionRuntime.findExecutionByDecisionId(decisionId);
    if (canonical == null || (canonical.status !== "blocked" && canonical.status !== "at-risk")) {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "invalid-transition",
        "Resume requires a blocked or at-risk canonical Execution. CC:11 has no paused status.",
      );
    }
    const resumed = executionRuntime.transitionExecution({
      executionId: canonical.executionId,
      action: "resume",
    });
    if (resumed.execution?.status !== "in-progress") {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "invalid-transition",
        resumed.reasons.join("; ") || "CC:11 rejected Execution resume.",
      );
    }
    const next = withClearedPending(
      projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
      { lastActionMessage: `Nexora recorded ${execution.label} as in progress.` },
    );
    return Object.freeze({
      ok: true,
      state: next,
      message: next.lastActionMessage ?? "Execution updated.",
    });
  }

  if (request.kind === "complete-execution") {
    const canonical = executionRuntime.findExecutionByDecisionId(decisionId);
    if (canonical == null) {
      return executionActionFailure(
        state,
        "invalid-transition",
        "Complete requires a canonical CC:11 Execution.",
      );
    }
    if (canonical.status === "completed") {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "duplicate",
        "Execution completion already recorded.",
      );
    }
    const followUp = resolveNexoraExecutiveExecutionFollowUp({
      action: "transition",
      transitionAction: "complete",
      decisionId,
      executionId: canonical.executionId,
      confirmed: true,
      executionRuntime,
      decisionRuntime: decisionRuntimeForExecution,
    });
    const after = executionRuntime.getExecution(canonical.executionId);
    if (followUp.status !== "available" || after?.status !== "completed") {
      return executionActionFailure(
        projectNexoraMVPFlowExecutionsFromCanonicalRuntime(state, executionRuntime),
        "invalid-transition",
        "CC:11 rejected Execution completion.",
      );
    }
    const projected = projectNexoraMVPFlowExecutionsFromCanonicalRuntime(
      state,
      executionRuntime,
    );
    const next = withClearedPending(
      withExecutionPresentationJournal(projected, {
        fixtureId: execution.id,
        label: execution.label,
        objectId: execution.objectId,
        decisionLabel: decision?.label ?? null,
        occurredAt: now,
        phase: "completed",
      }),
      {
        lastActionMessage: `Nexora recorded ${execution.label} as complete. Outcome evidence is not available yet.`,
      },
    );
    return Object.freeze({
      ok: true,
      state: next,
      message: next.lastActionMessage ?? "Execution updated.",
    });
  }

  return Object.freeze({
    ok: false,
    state,
    reason: "unavailable",
    message: "Unsupported flow action.",
  });
}

/**
 * Begin pending marker (for UI duplicate-submit prevention). Cleared by apply.
 */
export function beginNexoraMVPFlowPendingAction(
  state: NexoraMVPFlowDomainState,
  actionId: string,
): NexoraMVPFlowDomainState {
  if (state.pendingActionId != null) return state;
  return Object.freeze({
    ...state,
    pendingActionId: actionId,
    lastError: null,
  });
}

export function failNexoraMVPFlowPendingAction(
  state: NexoraMVPFlowDomainState,
  message: string,
): NexoraMVPFlowDomainState {
  return Object.freeze({
    ...state,
    pendingActionId: null,
    lastError: message,
    lastActionMessage: null,
  });
}

export function overlayNexoraMVPPresentationStatus(
  essentialStatus: string | null,
  state: NexoraMVPFlowDomainState,
  subjectId: string | null,
): string | null {
  if (subjectId == null) return essentialStatus;
  const decision = decisionOf(state, subjectId);
  if (decision) {
    switch (decision.status) {
      case "under-review":
        return "Under Review";
      case "approved":
        return "Approved";
      case "rejected":
        return "Rejected";
      case "archived":
        return "Archived";
      case "locked":
        return "Locked";
      default:
        return "Draft";
    }
  }
  const execution = executionOf(state, subjectId);
  if (execution) {
    switch (execution.status) {
      case "in-progress":
        return `In Progress · ${execution.progress}`;
      case "paused":
        return `Paused · ${execution.progress}`;
      case "blocked":
        return "Blocked";
      case "complete":
        return "Complete";
      case "cancelled":
        return "Cancelled";
      default:
        return "Planned";
    }
  }
  return essentialStatus;
}

export function verifyNexoraMVPExecutiveFlowIntegration(options?: {
  readonly forceFailure?: boolean;
}): Readonly<{
  readonly ok: boolean;
  readonly identityValid: boolean;
  readonly boundaryValid: boolean;
  readonly chainValid: boolean;
  readonly noEngineDuplicationValid: boolean;
}> {
  if (options?.forceFailure) {
    return Object.freeze({
      ok: false,
      identityValid: false,
      boundaryValid: false,
      chainValid: false,
      noEngineDuplicationValid: false,
    });
  }
  const identity = getNexoraMVPExecutiveFlowIntegrationIdentity();
  const identityValid =
    identity.id === "NEX-MVP:8/NexoraExecutiveFlowIntegration" &&
    identity.version === "1.8.0" &&
    identity.namespace === "nexora.mvp.executive-flow-integration";
  const boundaryValid =
    NEXORA_MVP_FLOW_BOUNDARY.ownsWorkflowEngine === false &&
    NEXORA_MVP_FLOW_BOUNDARY.importsPrivateUpstreamImplementation === false;
  const chain = deriveNexoraMVPExecutiveFlowChain({
    focusedSubjectId: "ctx-decision-reprice",
  });
  const chainValid =
    chain.object?.id === "obj-revenue" &&
    chain.problem?.id === "ctx-problem-margin" &&
    chain.scenario?.id === "ctx-scenario-pricing" &&
    chain.decision?.id === "ctx-decision-reprice" &&
    chain.execution?.id === "ctx-execution-rollout";
  const noEngineDuplicationValid =
    NEXORA_MVP_FLOW_BOUNDARY.inventsDecisionEngine === false &&
    NEXORA_MVP_FLOW_BOUNDARY.inventsTimelineEngine === false;

  return Object.freeze({
    ok:
      identityValid &&
      boundaryValid &&
      chainValid &&
      noEngineDuplicationValid,
    identityValid,
    boundaryValid,
    chainValid,
    noEngineDuplicationValid,
  });
}
