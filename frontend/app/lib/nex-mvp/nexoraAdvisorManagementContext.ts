import { adviseCanonicalObjectResponsibility, assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { getManagerDecision, listDecisionGoals } from "../scene-org/canonicalDecisionDomain.ts";
import { getCanonicalObject } from "../scene-org/canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { listDecisionGoalKeyResults, presentDecisionGoalKeyResult } from "../scene-org/decisionGoalKeyResult.ts";
import { listActiveDeckGoalKpiRelationships } from "../scene-org/deckGoalKpiRelationship.ts";
import { resolveIndicatorAssignment, evaluateIndicatorPerformance } from "../scene-org/indicatorAssignmentResolution.ts";
import { classificationLabel } from "../scene-org/indicatorAssignmentContract.ts";
import { suggestIndicatorClassification } from "../data-reality/indicatorClassificationGuidance.ts";
import { getCanonicalProblem, getProblemRelationships, listProblemsForObject } from "../scene-org/problemManagement.ts";
import { resolveManagementContext } from "../scene-org/managementContextResolution.ts";
import { resolveManagementEntity, type ManagementEntityType } from "../scene-org/managementEntityReference.ts";
import { listContextualIndicatorCards, resolveExecutiveManagementSubject } from "../scene-org/executiveManagementSubject.ts";
import { evaluateActionSchedule, executionProgress, listManagementActions } from "../scene-org/canonicalManagementAction.ts";
import { compareResultOutcome, listManagementResults } from "../scene-org/canonicalManagementResult.ts";
import { explainDecisionMemory, projectDecisionMemory } from "../scene-org/decisionMemoryProjection.ts";
import { evaluateNexoLoop } from "../scene-org/nexoLoopProjection.ts";
import { presentDecisionApprover } from "../scene-org/managementApprovalActor.ts";
import { presentDecisionTimeEvidence } from "../scene-org/decisionApprovalEvidence.ts";
import { getManagementAnalysis, listManagementAnalyses } from "../scene-org/canonicalManagementAnalysis.ts";

export type AdvisorNavigationSurface =
  | "home"
  | "goals"
  | "data"
  | "objects"
  | "timeline"
  | "other";

export type AdvisorObjectFact = {
  readonly id: string;
  readonly name: string;
  readonly objectType: string;
  readonly responsibility: string | null;
  readonly deckIds: readonly string[];
  readonly lifecycleStatus: string;
};

export type AdvisorDataSourceFact = {
  readonly sourceId: string;
  readonly fileName: string;
  readonly workspaceId: string;
};

export type AdvisorGoalFact = {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly status: string;
  readonly deckId: string;
};

export type AdvisorNamedRecord = {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly deckId: string;
  readonly description?: string;
};

/**
 * Read-only facts already owned by Workspace, Deck, Object, Problem,
 * and Decision records. This is not a second store.
 */
export type AdvisorManagementSurface = {
  readonly kind: "overview" | "problem" | "scenario" | "decision" | "execution";
  readonly workspaceId?: string | null;
  readonly deckId?: string | null;
  readonly deckName?: string | null;
  readonly navigation?: AdvisorNavigationSurface;
  readonly object?: AdvisorObjectFact | null;
  readonly dataSource?: AdvisorDataSourceFact | null;
  readonly goal?: AdvisorGoalFact | null;
  readonly goalsOnDeck?: readonly { readonly id: string; readonly name: string; readonly deckId: string }[];
  readonly scopeWorkspaceId?: string | null;
  readonly scopeDeckId?: string | null;
  readonly pending?: number;
  readonly active?: number;
  readonly history?: number;
  readonly selected?: {
    readonly id: string;
    readonly title: string;
    readonly status: string;
  } | null;
  readonly scenario?: AdvisorNamedRecord | null;
  readonly decision?: AdvisorNamedRecord | null;
  readonly plan?: AdvisorNamedRecord | null;
  readonly objectBrief?: {
    readonly indicators: readonly AdvisorIndicatorFact[];
    readonly suggestions: readonly AdvisorIndicatorFact[];
    readonly goals: readonly AdvisorNamedLink[];
    readonly problems: readonly AdvisorNamedLink[];
    readonly keyResults: readonly AdvisorKeyResultFact[];
  } | null;
  readonly goalBrief?: {
    readonly indicators: readonly AdvisorIndicatorFact[];
    readonly keyResults: readonly AdvisorKeyResultFact[];
  } | null;
  readonly sourceProfile?: AdvisorSourceProfile | null;
  readonly problemLinks?: {
    readonly objects: readonly string[];
    readonly goals: readonly string[];
    readonly kpis: readonly string[];
  } | null;
};

const EMPTY_LISTS = {
  indicators: Object.freeze([]),
  suggestions: Object.freeze([]),
  goals: Object.freeze([]),
  problems: Object.freeze([]),
  keyResults: Object.freeze([]),
} as const;

export function formatAdvisorObservation(value: number | null, unit: string | null): string {
  if (value == null || !Number.isFinite(value)) return "Unknown";
  if (unit === "%") return `${value}%`;
  if (unit && unit.trim().length > 0) return `${value} ${unit}`;
  return String(value);
}

function evidencePhrase(indicator: AdvisorIndicatorFact): string {
  if (indicator.readiness === "ready" && indicator.value != null && Number.isFinite(indicator.value)) {
    const period = indicator.reportingMonth ? `Period ${indicator.reportingMonth}. ` : "";
    const source = indicator.sourceName ? `Source ${indicator.sourceName}.` : "The calculation did not name a source.";
    return `${period}${source}`;
  }
  if (indicator.readiness === "missing" || indicator.missing.length > 0) {
    return `Evidence missing. ${indicator.missing.join("; ")}`.trim();
  }
  if (indicator.readiness === "awaiting-confirmation") return "A required meaning is not confirmed.";
  if (indicator.readiness === "broader-scope") return "The available evidence is broader than this object.";
  return "No observation is available for this indicator.";
}

function classificationPhrase(indicator: AdvisorIndicatorFact): string {
  const approved = indicator.approvedClassification
    ? `Approved classification ${classificationLabel(indicator.approvedClassification)}.`
    : indicator.approved
      ? "Approved classification Unclassified."
      : "Classification is not approved.";
  const suggested = indicator.suggestedClassification
    ? ` Suggested classification ${classificationLabel(indicator.suggestedClassification)}.`
    : "";
  const rationale = indicator.classificationRationale ? ` ${indicator.classificationRationale}` : "";
  const performance = indicator.performanceStatus
    ? ` Performance status ${indicator.performanceStatus.replaceAll("_", " ").toLowerCase()}.`
    : "";
  return `${approved}${suggested}${rationale}${performance}`.trim();
}

function indicatorSentence(indicators: readonly AdvisorIndicatorFact[]): string {
  if (indicators.length === 0) return "No KPI has been approved yet.";
  return indicators.map((indicator) =>
    `${indicator.name}: ${formatAdvisorObservation(indicator.value, indicator.unit)}. ${evidencePhrase(indicator)} ${classificationPhrase(indicator)}`,
  ).join(" ");
}

export function explainAdvisorIndicatorClassification(input: {
  readonly indicator: AdvisorIndicatorFact;
  readonly goalName?: string | null;
}): string {
  const goal = input.goalName?.trim();
  const identity = `${input.indicator.name} (${input.indicator.kpiId})`;
  const context = goal ? ` for Goal “${goal}”` : "";
  const approved = input.indicator.approvedClassification
    ? `The approved classification${context} is ${classificationLabel(input.indicator.approvedClassification)}.`
    : `No classification is approved${context}.`;
  const suggestion = input.indicator.suggestedClassification
    ? ` Nexora suggested ${classificationLabel(input.indicator.suggestedClassification)}.`
    : "";
  const rationale = input.indicator.classificationRationale ? ` ${input.indicator.classificationRationale}` : "";
  const evidence = evidencePhrase(input.indicator);
  const performance = input.indicator.performanceExplanation ? ` ${input.indicator.performanceExplanation}` : "";
  return `${identity}${context} measures the approved indicator definition. ${approved}${suggestion}${rationale} ${evidence}${performance} This does not establish a cause.`.replace(/\s+/g, " ").trim();
}

function actionsFor(kind: string, recordId: string | null): readonly AdvisorManagementAction[] {
  if (kind === "object") {
    return Object.freeze([
      { id: "open-object", label: "Open Object", recordId },
      { id: "review-kpis", label: "Review KPIs", recordId },
      { id: "open-data", label: "Open Data", recordId: null },
      { id: "open-problems", label: "Review Problems", recordId: null },
    ]);
  }
  if (kind === "data-source" || kind === "data") {
    return Object.freeze([
      { id: "open-data", label: "Open Data", recordId },
      { id: "open-objects", label: "Open Objects", recordId: null },
    ]);
  }
  if (kind === "goal" || kind === "goals") {
    return Object.freeze([
      { id: "open-goals", label: "Open Goals", recordId },
      { id: "open-objects", label: "Open Objects", recordId: null },
    ]);
  }
  if (kind === "problem" || kind === "problem-management") {
    return Object.freeze([{ id: "open-problems", label: "Open Problem Management", recordId }]);
  }
  return Object.freeze([]);
}

function finish(
  input: Omit<AdvisorManagementSubject, "indicators" | "suggestions" | "goals" | "problems" | "keyResults" | "actionItems"> & Partial<AdvisorManagementSubject>,
): AdvisorManagementSubject {
  return {
    ...EMPTY_LISTS,
    ...input,
    indicators: input.indicators ?? EMPTY_LISTS.indicators,
    suggestions: input.suggestions ?? EMPTY_LISTS.suggestions,
    goals: input.goals ?? EMPTY_LISTS.goals,
    problems: input.problems ?? EMPTY_LISTS.problems,
    keyResults: input.keyResults ?? EMPTY_LISTS.keyResults,
    actionItems: input.actionItems ?? actionsFor(input.subjectKind, null),
  };
}

export type AdvisorIndicatorFact = {
  readonly kpiId: string;
  readonly name: string;
  readonly approved: boolean;
  readonly readiness: string;
  readonly value: number | null;
  readonly unit: string | null;
  readonly reportingMonth: string | null;
  readonly sourceId: string | null;
  readonly sourceName: string | null;
  readonly missing: readonly string[];
  readonly objectId?: string;
  readonly objectName?: string;
  readonly approvedClassification?: "KRI" | "RI" | "PI" | "KPI" | null;
  readonly suggestedClassification?: "KRI" | "RI" | "PI" | "KPI" | null;
  readonly classificationRationale?: string | null;
  readonly criticality?: string | null;
  readonly target?: number | null;
  readonly threshold?: number | null;
  readonly evaluationFrequency?: string | null;
  readonly performanceStatus?: string | null;
  readonly performanceExplanation?: string | null;
};

export type AdvisorNamedLink = {
  readonly id: string;
  readonly name: string;
  readonly deckId?: string;
  readonly status?: string;
  readonly active?: boolean;
};

export type AdvisorKeyResultFact = {
  readonly id: string;
  readonly target: number | null;
  readonly baseline: number | null;
  readonly unit: string | null;
  readonly current: number | null;
  readonly progress: number | null;
  readonly state: string;
};

export type AdvisorManagementAction = {
  readonly id: string;
  readonly label: string;
  readonly recordId: string | null;
};

export type AdvisorManagementSubject = {
  readonly subjectId: string;
  readonly subjectKind: string;
  readonly title: string;
  readonly support: string;
  readonly summary: string;
  readonly evidence: string;
  readonly actions: string;
  readonly indicators?: readonly AdvisorIndicatorFact[];
  readonly suggestions?: readonly AdvisorIndicatorFact[];
  readonly goals?: readonly AdvisorNamedLink[];
  readonly problems?: readonly AdvisorNamedLink[];
  readonly keyResults?: readonly AdvisorKeyResultFact[];
  readonly actionItems?: readonly AdvisorManagementAction[];
};

export type AdvisorSourceProfile = {
  readonly recordCount: number | null;
  readonly confirmed: readonly string[];
  readonly unconfirmed: readonly string[];
};

const OBJECT_TYPE_LABEL: Readonly<Record<string, string>> = {
  ORGANIZATION_UNIT: "Organizational Unit",
  MACHINE: "Business Object",
  PERSON_ROLE: "Role",
  ACTIVITY: "Activity",
  RESOURCE: "Resource",
  PROJECT: "Project",
  PRODUCT: "Product",
};

function deckLine(surface: AdvisorManagementSurface): string {
  return surface.deckName ? `Deck ${surface.deckName}` : "Current deck";
}

function objectOnDeck(surface: AdvisorManagementSurface): AdvisorObjectFact | null {
  const object = surface.object;
  if (!object || object.lifecycleStatus !== "ACTIVE") return null;
  if (surface.deckId && !object.deckIds.includes(surface.deckId)) return null;
  return object;
}

function sourceInWorkspace(surface: AdvisorManagementSurface): AdvisorDataSourceFact | null {
  const source = surface.dataSource;
  if (!source) return null;
  if (surface.workspaceId && source.workspaceId !== surface.workspaceId) return null;
  if (!source.fileName.trim() || !source.sourceId.trim()) return null;
  return source;
}

function goalOnDeck(surface: AdvisorManagementSurface): AdvisorGoalFact | null {
  const goal = surface.goal;
  if (!goal) return null;
  if (surface.deckId && goal.deckId !== surface.deckId) return null;
  if (goal.status === "ARCHIVED" || goal.status === "DELETED") return null;
  return goal;
}

function recordOnDeck(record: AdvisorNamedRecord | null | undefined, deckId: string | null | undefined): AdvisorNamedRecord | null {
  if (!record) return null;
  if (deckId && record.deckId !== deckId) return null;
  if (record.status === "ARCHIVED" || record.status === "DELETED") return null;
  return record;
}

function deckGoals(surface: AdvisorManagementSurface, goals: readonly AdvisorNamedLink[]): readonly AdvisorNamedLink[] {
  return goals.filter((goal) => !surface.deckId || !goal.deckId || goal.deckId === surface.deckId);
}

function objectSubject(surface: AdvisorManagementSurface, object: AdvisorObjectFact): AdvisorManagementSubject {
  const typeLabel = OBJECT_TYPE_LABEL[object.objectType] ?? "Organizational object";
  const responsibility = object.responsibility?.trim();
  const brief = surface.objectBrief;
  const indicators = (brief?.indicators ?? []).filter((indicator) => indicator.approved && indicator.kpiId.trim().length > 0);
  const seen = new Set<string>();
  const unique = indicators.filter((indicator) => {
    if (seen.has(indicator.kpiId)) return false;
    seen.add(indicator.kpiId);
    return true;
  });
  const suggestions = (brief?.suggestions ?? []).filter((indicator) => !indicator.approved && !seen.has(indicator.kpiId));
  const goals = deckGoals(surface, brief?.goals ?? []);
  const problems = (brief?.problems ?? []).filter((problem) => problem.active !== false);
  const goalLine = goals.length > 0 ? ` Related goals: ${goals.map((goal) => goal.name).join("; ")}.` : "";
  const suggestionLine = suggestions.length > 0
    ? ` Suggested indicators: ${suggestions.map((indicator) => indicator.name).join("; ")}. These are not approved.`
    : "";
  const problemLine = problems.length > 0
    ? ` Related problems: ${problems.map((problem) => problem.name).join("; ")}.`
    : "";
  return finish({
    subjectId: `object:${object.id}`,
    subjectKind: "object",
    title: object.name,
    support: `${typeLabel} · ${deckLine(surface)}`,
    summary: `${responsibility ? `Responsibility: ${responsibility}` : "No responsibility is recorded for this object."}${goalLine} ${indicatorSentence(unique)}${suggestionLine}${problemLine}`,
    evidence: unique.length === 0
      ? "No approved KPI evidence is available for this object."
      : unique.map((indicator) => `${indicator.name}. ${evidencePhrase(indicator)}`).join(" "),
    actions: "Review stays with the existing object controls. Advisor does not approve the object, a KPI, or a goal relationship.",
    indicators: unique,
    suggestions,
    goals,
    problems,
    keyResults: brief?.keyResults ?? [],
    actionItems: actionsFor("object", object.id).map((action) => {
      if (action.id !== "open-data") return action;
      const sourceIds = [...new Set(unique.map((indicator) => indicator.sourceId).filter((sourceId): sourceId is string => Boolean(sourceId)))];
      return sourceIds.length === 1 ? { ...action, recordId: sourceIds[0] } : action;
    }),
  });
}

function dataSourceSubject(surface: AdvisorManagementSurface, source: AdvisorDataSourceFact): AdvisorManagementSubject {
  const profile = surface.sourceProfile;
  const rows = profile?.recordCount == null ? "Row count is not available." : `Rows: ${profile.recordCount}.`;
  const confirmed = profile?.confirmed.length ? `Confirmed meanings: ${profile.confirmed.join("; ")}.` : "No confirmed meaning is listed.";
  const unconfirmed = profile?.unconfirmed.length ? `Unconfirmed columns: ${profile.unconfirmed.join("; ")}.` : "";
  return finish({
    subjectId: `source:${source.sourceId}`,
    subjectKind: "data-source",
    title: source.fileName,
    support: `Data source · ${deckLine(surface)}`,
    summary: `This is the selected data source. ${rows} A similar filename is a different source when its identity differs.`,
    evidence: `${confirmed} ${unconfirmed} Advisor does not confirm meanings or choose another file.`.trim(),
    actions: "Review stays in Data. Advisor does not commit this file or confirm its meanings.",
    actionItems: actionsFor("data-source", source.sourceId),
  });
}

function goalSubject(surface: AdvisorManagementSurface, goal: AdvisorGoalFact): AdvisorManagementSubject {
  const description = goal.description.trim();
  const indicators = (surface.goalBrief?.indicators ?? []).filter((indicator) => indicator.approved);
  const keyResults = surface.goalBrief?.keyResults ?? [];
  const resultLine = keyResults.length === 0
    ? ""
    : ` Key results: ${keyResults.map((result) => {
        const target = result.target == null ? "no target" : formatAdvisorObservation(result.target, result.unit);
        const current = result.current == null ? "no observation" : formatAdvisorObservation(result.current, result.unit);
        return `target ${target}, current ${current}`;
      }).join("; ")}.`;
  return finish({
    subjectId: `goal:${goal.id}`,
    subjectKind: "goal",
    title: goal.name,
    support: `${goal.status} · ${deckLine(surface)}`,
    summary: `${description || "No description is stored for this goal."} ${indicatorSentence(indicators)}${resultLine}`,
    evidence: indicators.length === 0
      ? "No approved goal relationship is available on this deck."
      : indicators.map((indicator) => `${indicator.name}. ${evidencePhrase(indicator)}`).join(" "),
    actions: "Advisor does not approve this goal or its KPI relationships.",
    indicators,
    keyResults,
    actionItems: actionsFor("goal", goal.id),
  });
}

function goalsSurface(surface: AdvisorManagementSurface): AdvisorManagementSubject {
  const goals = (surface.goalsOnDeck ?? []).filter((goal) => !surface.deckId || goal.deckId === surface.deckId);
  return {
    subjectId: `goals:${surface.deckId ?? "none"}`,
    subjectKind: "goals",
    title: "Goals & OKRs",
    support: deckLine(surface),
    summary: goals.length === 0
      ? "This deck has no active decision goal."
      : `Active goals: ${goals.map((goal) => goal.name).join("; ")}.`,
    evidence: "No single goal is selected, so no goal evidence is shown.",
    actions: "Select a goal in the existing goal surface. Advisor does not approve a relationship.",
  };
}

function problemScopeMatches(surface: AdvisorManagementSurface): boolean {
  if (surface.scopeWorkspaceId && surface.workspaceId && surface.scopeWorkspaceId !== surface.workspaceId) return false;
  if (surface.scopeDeckId && surface.deckId && surface.scopeDeckId !== surface.deckId) return false;
  return true;
}

function problemSubject(surface: AdvisorManagementSurface): AdvisorManagementSubject {
  const deck = deckLine(surface);
  if (!problemScopeMatches(surface)) {
    return {
      subjectId: `problem-management:${surface.deckId ?? "none"}`,
      subjectKind: "problem-management",
      title: "Problem Management",
      support: deck,
      summary: "Problem counts belong to the current deck. A problem from another deck is not the current subject.",
      evidence: "No individual problem from another deck is shown.",
      actions: "Select a problem in this deck. Advisor does not confirm, dismiss, close, or reopen it.",
    };
  }
  if (surface.selected) {
    const links = surface.problemLinks;
    const objects = links?.objects.length ? ` Related objects: ${links.objects.join("; ")}.` : "";
    const goals = links?.goals.length ? ` Related goals: ${links.goals.join("; ")}.` : "";
    const kpis = links?.kpis.length ? ` Related indicators: ${links.kpis.join("; ")}.` : "";
    return finish({
      subjectId: `problem:${surface.selected.id}`,
      subjectKind: "problem",
      title: surface.selected.title,
      support: `${surface.selected.status} · ${deck}`,
      summary: `This is the problem currently shown in Problem Management.${objects}${goals}${kpis} Opening Advisor leaves its lifecycle unchanged.`,
      evidence: links && (links.objects.length > 0 || links.goals.length > 0 || links.kpis.length > 0)
        ? "Only active relationships already stored on this problem are listed. Archived links stay out of this summary."
        : "No active relationship is stored on this problem. Missing links stay missing.",
      actions: "Review the problem in the list. Advisor does not confirm, dismiss, close, or reopen it.",
      actionItems: actionsFor("problem", surface.selected.id),
    });
  }
  return {
    subjectId: `problem-management:${surface.deckId ?? "none"}`,
    subjectKind: "problem-management",
    title: "Problem Management",
    support: deck,
    summary: `Pending review ${surface.pending ?? 0}. Active ${surface.active ?? 0}. History ${surface.history ?? 0}.`,
    evidence: "No individual problem is selected, so no problem evidence is shown.",
    actions: "Select a problem to review it. Creating a problem is not available from Advisor yet.",
  };
}

export function projectAdvisorManagementSubject(
  surface: AdvisorManagementSurface,
): AdvisorManagementSubject | null {
  if (surface.kind === "problem") return problemSubject(surface);
  if (surface.kind === "scenario") {
    const scenario = recordOnDeck(surface.scenario, surface.deckId);
    if (scenario) {
      return {
        subjectId: `scenario:${scenario.id}`,
        subjectKind: "scenario",
        title: scenario.name,
        support: `${scenario.status} · ${deckLine(surface)}`,
        summary: scenario.description?.trim() || "No description is stored for this scenario.",
        evidence: "This panel does not calculate a new impact.",
        actions: "Advisor does not approve this scenario.",
      };
    }
    return {
      subjectId: `scenario-workspace:${surface.deckId ?? "none"}`,
      subjectKind: "scenario-workspace",
      title: "Scenario",
      support: deckLine(surface),
      summary: "No scenario is selected. This panel does not calculate a new impact.",
      evidence: "Only evidence already attached to a selected scenario would be in scope.",
      actions: "Opening a scenario form does not approve a scenario.",
    };
  }
  if (surface.kind === "decision") {
    const decision = recordOnDeck(surface.decision, surface.deckId);
    if (decision) {
      const management = surface.workspaceId && surface.deckId
        ? explainAdvisorManagementContext({
          workspaceId: surface.workspaceId,
          deckId: surface.deckId,
          entityType: "DECISION",
          canonicalId: decision.id,
        })
        : null;
      return {
        subjectId: `decision:${decision.id}`,
        subjectKind: "decision",
        title: decision.name,
        support: `${decision.status} · ${deckLine(surface)}`,
        summary: management && !management.startsWith("The selected management record could not be resolved")
          ? management
          : "This is the manager decision currently in focus. It is separate from a decision goal.",
        evidence: "Approval state is the stored status. Advisor does not change it.",
        actions: "Advisor does not approve this decision.",
      };
    }
    return {
      subjectId: `decision-workspace:${surface.deckId ?? "none"}`,
      subjectKind: "decision-workspace",
      title: "Decision",
      support: deckLine(surface),
      summary: "No manager decision is selected. This panel does not approve a decision.",
      evidence: "Evidence stays with the current Workspace and Deck.",
      actions: "Review remains a manager action.",
    };
  }
  if (surface.kind === "execution") {
    const plan = recordOnDeck(surface.plan, surface.deckId);
    if (plan) {
      return {
        subjectId: `plan:${plan.id}`,
        subjectKind: "execution",
        title: plan.name,
        support: `${plan.status} · ${deckLine(surface)}`,
        summary: plan.description?.trim() || "No description is stored for this execution plan.",
        evidence: "No progress percentage is invented from this status.",
        actions: "Advisor does not create a plan or mark an action complete.",
      };
    }
    return {
      subjectId: `execution-workspace:${surface.deckId ?? "none"}`,
      subjectKind: "execution-workspace",
      title: "Execution",
      support: deckLine(surface),
      summary: "No execution plan is selected. This panel does not create a plan.",
      evidence: "No progress percentage is invented here.",
      actions: "Plan creation and verification stay with the existing manager workflow.",
    };
  }

  const navigation = surface.navigation ?? "home";
  if (navigation === "goals") {
    const goal = goalOnDeck(surface);
    return goal ? goalSubject(surface, goal) : goalsSurface(surface);
  }
  if (navigation === "data") {
    const source = sourceInWorkspace(surface);
    return source
      ? dataSourceSubject(surface, source)
      : {
          subjectId: `data:${surface.deckId ?? "none"}`,
          subjectKind: "data",
          title: "Data",
          support: deckLine(surface),
          summary: "No data source is selected.",
          evidence: "A dataset warning is not shown until a source is selected.",
          actions: "Select a data source in Data. Advisor does not commit a file.",
        };
  }
  if (navigation === "objects") {
    const listed = surface.object;
    if (listed && listed.lifecycleStatus === "ACTIVE" && surface.deckId && !listed.deckIds.includes(surface.deckId)) {
      return {
        subjectId: `object:${listed.id}`,
        subjectKind: "object",
        title: listed.name,
        support: `Not on ${deckLine(surface)}`,
        summary: "This object belongs to the workspace, but it is not on the current deck.",
        evidence: "Deck evidence for this object is not shown.",
        actions: "Advisor does not place the object on the deck.",
      };
    }
    const object = objectOnDeck(surface);
    return object
      ? objectSubject(surface, object)
      : {
          subjectId: `objects:${surface.deckId ?? "none"}`,
          subjectKind: "objects",
          title: "Objects",
          support: deckLine(surface),
          summary: "No organizational object is selected.",
          evidence: "Object evidence is not shown until an object is selected.",
          actions: "Select an object in the existing object surface. Advisor does not create one.",
        };
  }
  if (navigation === "timeline") {
    return {
      subjectId: `timeline:${surface.deckId ?? "none"}`,
      subjectKind: "timeline",
      title: "Timeline",
      support: deckLine(surface),
      summary: "Timeline shows the supported history for the current period.",
      evidence: "This is not a complete decision audit history.",
      actions: "Period changes stay on the existing timeline control.",
    };
  }

  const source = sourceInWorkspace(surface);
  if (source) return dataSourceSubject(surface, source);
  const object = objectOnDeck(surface);
  if (object) return objectSubject(surface, object);
  const goal = goalOnDeck(surface);
  if (goal) return goalSubject(surface, goal);
  return null;
}

function namedSource(sources: readonly { readonly sourceId: string; readonly fileName: string }[], sourceId: string | null): string | null {
  if (!sourceId) return null;
  return sources.find((source) => source.sourceId === sourceId)?.fileName ?? null;
}

function indicatorFromAssessment(
  assessed: NonNullable<ReturnType<typeof assessCanonicalObjectKpi>>,
  sources: readonly { readonly sourceId: string; readonly fileName: string }[],
  approved: boolean,
  objectId: string,
  objectName: string,
  context?: {
    readonly workspaceId: string;
    readonly deckId?: string | null;
    readonly goalId?: string | null;
    readonly goalName?: string | null;
    readonly responsibility?: string | null;
  },
): AdvisorIndicatorFact {
  const resolved = context
    ? resolveIndicatorAssignment({
        workspaceId: context.workspaceId,
        canonicalObjectId: objectId,
        kpiId: assessed.kpiId,
        deckId: context.deckId,
        goalId: context.goalId,
      })
    : null;
  const suggestion = suggestIndicatorClassification({
    kpiId: assessed.kpiId,
    kpiName: assessed.name,
    objectResponsibility: context?.responsibility,
    goalName: context?.goalName,
    goalRelated: Boolean(context?.goalId),
  });
  const evaluation = resolved
    ? evaluateIndicatorPerformance({
        value: assessed.value,
        unit: assessed.unit,
        readiness: assessed.readiness,
        assignment: resolved.assignment,
        approved: resolved.approved,
      })
    : null;
  return {
    kpiId: assessed.kpiId,
    name: assessed.name,
    approved,
    readiness: assessed.readiness,
    value: assessed.value,
    unit: assessed.unit,
    reportingMonth: assessed.reportingMonth,
    sourceId: assessed.contributingDatasetId,
    sourceName: namedSource(sources, assessed.contributingDatasetId),
    missing: [...assessed.missing, ...assessed.gaps],
    approvedClassification: resolved?.assignment.classification ?? null,
    suggestedClassification: suggestion.suggestedClassification,
    classificationRationale: resolved?.assignment.classificationRationale ?? suggestion.rationale,
    criticality: resolved?.assignment.criticality ?? suggestion.suggestedCriticality,
    target: resolved?.assignment.target ?? null,
    threshold: resolved?.assignment.threshold ?? null,
    evaluationFrequency: resolved?.assignment.evaluationFrequency ?? null,
    performanceStatus: evaluation?.status ?? null,
    performanceExplanation: evaluation?.explanation ?? null,
    objectId,
    objectName,
  };
}

/** Reads approved selections, assessments, and relationships. It does not save them. */
export function readAdvisorObjectBrief(input: {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly object: AdvisorObjectFact;
  readonly sources: readonly { readonly sourceId: string; readonly fileName: string }[];
}): NonNullable<AdvisorManagementSurface["objectBrief"]> {
  const evidence = readWorkspaceProductionMetricEvidence(input.workspaceId);
  const approvedIds = getCanonicalObjectKpiSelection(input.workspaceId, input.object.id)?.kpiIds ?? [];
  const indicators = approvedIds.flatMap((kpiId) => {
    const assessed = assessCanonicalObjectKpi({ canonicalObjectId: input.object.id, kpiId, evidence });
    return assessed ? [indicatorFromAssessment(assessed, input.sources, true, input.object.id, input.object.name, {
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      responsibility: input.object.responsibility,
    })] : [];
  });
  const advice = input.object.responsibility?.trim()
    ? adviseCanonicalObjectResponsibility({
        canonicalObjectId: input.object.id,
        displayName: input.object.name,
        objectType: input.object.objectType,
        responsibility: input.object.responsibility,
        evidence,
      })
    : null;
  const suggestions = (advice?.suggestions ?? [])
    .filter((suggestion) => !approvedIds.includes(suggestion.kpiId))
    .map((suggestion): AdvisorIndicatorFact => ({
      kpiId: suggestion.kpiId,
      name: suggestion.name,
      approved: false,
      readiness: suggestion.readiness,
      value: null,
      unit: null,
      reportingMonth: null,
      sourceId: null,
      sourceName: null,
      missing: [],
      objectId: input.object.id,
      objectName: input.object.name,
    }));
  const goalLinks = input.deckId
    ? listActiveDeckGoalKpiRelationships({
        workspaceId: input.workspaceId,
        deckId: input.deckId,
        canonicalObjectId: input.object.id,
      })
    : [];
  const goals = goalLinks.flatMap((link) => {
    const goal = input.deckId ? listDecisionGoals(input.workspaceId, input.deckId).find((entry) => entry.goalId === link.goalId) : null;
    return goal ? [{ id: goal.goalId, name: goal.name, deckId: goal.deckId }] : [];
  });
  const problemResult = input.deckId
    ? listProblemsForObject(input.workspaceId, input.deckId, input.object.id)
    : null;
  const problems = problemResult?.ok
    ? problemResult.value.flatMap((hit) => {
        if (hit.validity !== "active" || !input.deckId) return [];
        const problem = getCanonicalProblem(input.workspaceId, input.deckId, hit.problemId);
        if (!problem.ok) return [];
        return [{
          id: problem.value.problemId,
          name: problem.value.title?.trim() || problem.value.statement,
          status: problem.value.status,
          active: true,
        }];
      })
    : [];
  const keyResults = input.deckId
    ? listDecisionGoalKeyResults({ workspaceId: input.workspaceId, deckId: input.deckId }).flatMap((result) => {
        if (result.canonicalObjectId !== input.object.id) return [];
        const indicator = indicators.find((entry) => entry.kpiId === result.kpiId);
        const presented = presentDecisionGoalKeyResult({
          result,
          relationshipActive: goalLinks.some((link) => link.goalId === result.goalId && link.kpiId === result.kpiId),
          current: indicator?.value ?? null,
          reportingMonth: indicator?.reportingMonth ?? null,
        });
        return presented ? [{
          id: presented.resultId,
          target: presented.target,
          baseline: presented.baseline,
          unit: presented.unit,
          current: presented.current,
          progress: presented.progress,
          state: presented.state,
        }] : [];
      })
    : [];
  return {
    indicators,
    suggestions,
    goals,
    problems,
    keyResults,
  };
}

export function readAdvisorGoalBrief(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly goalId: string;
  readonly sources: readonly { readonly sourceId: string; readonly fileName: string }[];
}): NonNullable<AdvisorManagementSurface["goalBrief"]> {
  const evidence = readWorkspaceProductionMetricEvidence(input.workspaceId);
  const links = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })
    .filter((link) => link.goalId === input.goalId);
  const indicators = links.flatMap((link) => {
    const object = getCanonicalObject(input.workspaceId, link.canonicalObjectId);
    const assessed = assessCanonicalObjectKpi({ canonicalObjectId: link.canonicalObjectId, kpiId: link.kpiId, evidence });
    if (!object || !assessed) return [];
    const goal = listDecisionGoals(input.workspaceId, input.deckId).find((entry) => entry.goalId === input.goalId);
    return [indicatorFromAssessment(assessed, input.sources, true, object.canonicalObjectId, object.displayName, {
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      goalId: input.goalId,
      goalName: goal?.name ?? null,
      responsibility: object.responsibility,
    })];
  });
  const keyResults = listDecisionGoalKeyResults({ workspaceId: input.workspaceId, deckId: input.deckId, goalId: input.goalId })
    .flatMap((result) => {
      const indicator = indicators.find((entry) => entry.kpiId === result.kpiId && entry.objectId === result.canonicalObjectId);
      const presented = presentDecisionGoalKeyResult({
        result,
        relationshipActive: links.some((link) => link.kpiId === result.kpiId && link.canonicalObjectId === result.canonicalObjectId),
        current: indicator?.value ?? null,
        reportingMonth: indicator?.reportingMonth ?? null,
      });
      return presented ? [{
        id: presented.resultId,
        target: presented.target,
        baseline: presented.baseline,
        unit: presented.unit,
        current: presented.current,
        progress: presented.progress,
        state: presented.state,
      }] : [];
    });
  return { indicators, keyResults };
}

export function explainAdvisorManagementContext(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly entityType: ManagementEntityType;
  readonly canonicalId: string;
}): string {
  const context = resolveManagementContext(input);
  if (context.subject.status !== "resolved") {
    return `The selected management record could not be resolved. ${context.subject.reason}`.trim();
  }
  const problems = managerFacingLabels(input.workspaceId, input.deckId, context.problems);
  const goals = managerFacingLabels(input.workspaceId, input.deckId, context.goals);
  const missing = context.trace.missing;
  const parts = [
    `${context.subject.label} is a verified ${input.entityType} record.`,
    problems.length > 0 ? `Related Problems: ${problems.join(", ")}.` : "No related Problem is stored.",
    goals.length > 0 ? `Related Goals: ${goals.join(", ")}.` : "No related Goal is stored.",
    missing.length > 0 ? `Missing information: ${missing.join(" ")}` : "Available relationships are taken from authoritative records.",
    "Approved relationships are not treated as proof of cause.",
  ];
  return parts.join(" ");
}

function managerFacingLabels(
  workspaceId: string,
  deckId: string,
  refs: readonly { entityType: ManagementEntityType; canonicalId: string }[],
): readonly string[] {
  return refs.map((entry) => {
    const resolved = resolveManagementEntity({
      entityType: entry.entityType,
      canonicalId: entry.canonicalId,
      workspaceId,
      deckId,
    });
    return resolved.status === "resolved" ? resolved.label : "Referenced record is unavailable.";
  });
}

export function recognizesAdvisorManagementQuestion(utterance: string): boolean {
  return /classified as|which indicators|which problems|why was this scenario|which goal does this decision|what evidence supports|alternative scenarios|require attention|related to this decision|remain incomplete|overdue|execution plan progress|expected outcome|similar problem|previous decision|what did we learn|review next|why is this goal below|who approved|which analysis|evidence was available|original indicator|actual result|achieve the approved target/i.test(utterance);
}

export function answerAdvisorManagementQuestion(input: {
  readonly utterance: string;
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly entityType: ManagementEntityType | null;
  readonly canonicalId: string | null;
}): string | null {
  if (!recognizesAdvisorManagementQuestion(input.utterance)) return null;
  if (!input.deckId || !input.entityType || !input.canonicalId) {
    return "Select a management subject before asking this question. Nexora does not invent a Goal, Problem, or Decision context.";
  }
  const context = resolveManagementContext({
    entityType: input.entityType,
    canonicalId: input.canonicalId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  if (context.subject.status !== "resolved") {
    return `The selected management record could not be resolved. ${context.subject.reason}`;
  }
  const utterance = input.utterance.toLowerCase();
  if (/classified as|why is/.test(utterance) && /kpi|kri|classified/.test(utterance)) {
    const subject = resolveExecutiveManagementSubject({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      entityType: input.entityType,
      canonicalId: input.canonicalId,
    });
    const cards = listContextualIndicatorCards({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      subject,
    });
    const named = cards.find((card) => utterance.includes(card.name.toLowerCase())) ?? cards[0];
    if (!named) return `${context.subject.label} has no related Indicator Assignment in this context. Classification is not inferred.`;
    return `${named.name} is classified as ${named.classification} for ${named.relatedGoalName ?? context.subject.label}. ${named.rationale ? `Rationale: ${named.rationale}` : "Classification rationale is not stored."} This uses the contextual assignment for the selected subject. It does not reclassify the canonical indicator definition. Approved relationships are not treated as proof of cause.`;
  }
  if (/which indicators/.test(utterance)) {
    return context.indicatorAssignments.length > 0
      ? `${context.subject.label} is measured by ${context.indicatorAssignments.length} contextual Indicator Assignment${context.indicatorAssignments.length === 1 ? "" : "s"}.`
      : `${context.subject.label} has no related Indicator Assignment in this context.`;
  }
  if (/which problems/.test(utterance)) {
    const problems = managerFacingLabels(input.workspaceId, input.deckId, context.problems);
    return problems.length > 0
      ? `Related Problems: ${problems.join(", ")}.`
      : "No related Problem is stored for this subject.";
  }
  if (/which goal does this decision|related to this decision/.test(utterance)) {
    const goals = managerFacingLabels(input.workspaceId, input.deckId, context.goals);
    const problems = managerFacingLabels(input.workspaceId, input.deckId, context.problems);
    return [
      goals.length > 0 ? `Related Goals: ${goals.join(", ")}.` : "No related Goal is stored.",
      problems.length > 0 ? `Related Problems: ${problems.join(", ")}.` : "No related Problem is stored.",
      "These relationships come from the authoritative management foundation.",
    ].join(" ");
  }
  if (/who approved/.test(utterance)) {
    const decisionId = input.entityType === "DECISION" ? input.canonicalId : context.decisions[0]?.canonicalId;
    const decision = decisionId ? getManagerDecision(input.workspaceId, decisionId) : null;
    if (!decision) return "Select a Decision to inspect the approving actor. Nexora does not invent an approver.";
    if (decision.lifecycleStatus !== "APPROVED") return `${decision.name} is not approved.`;
    return `${decision.name} was approved at ${decision.approvedAt ?? "an unrecorded time"} by ${presentDecisionApprover(decision.approvedBy)}. Creator, proposer, and execution responsibility remain distinct from the approver.`;
  }
  if (/which analysis/.test(utterance)) {
    const decisionId = input.entityType === "DECISION" ? input.canonicalId : context.decisions[0]?.canonicalId;
    const decision = decisionId ? getManagerDecision(input.workspaceId, decisionId) : null;
    const analysisId = decision?.approvalEvidence?.analysisId ?? context.analysis.find((entry) => entry.canonicalId.startsWith("anl:"))?.canonicalId ?? null;
    const analysis = analysisId ? getManagementAnalysis(input.workspaceId, analysisId) : listManagementAnalyses(input.workspaceId, input.deckId)[0] ?? null;
    if (!analysis) return "No saved Analysis is linked to this Decision. An unsaved Advisor calculation is not a persistent Analysis record.";
    return `Saved Analysis ${analysis.title} used ${analysis.method} on Dataset ${analysis.datasetId ?? "unavailable"}. ${analysis.interpretation} Saving an Analysis does not approve a Decision.`;
  }
  if (/evidence was available|original indicator/.test(utterance)) {
    const decisionId = input.entityType === "DECISION" ? input.canonicalId : context.decisions[0]?.canonicalId;
    const decision = decisionId ? getManagerDecision(input.workspaceId, decisionId) : null;
    if (!decision) return "Select a Decision to inspect Decision-time evidence.";
    return presentDecisionTimeEvidence(decision.approvalEvidence);
  }
  if (/actual result|achieve the approved target/.test(utterance)) {
    const result = listManagementResults(input.workspaceId, input.deckId).find((entry) =>
      input.entityType === "DECISION" ? entry.decisionId === input.canonicalId : true) ?? null;
    if (!result) return "No recorded Result is available for this management subject.";
    const comparison = compareResultOutcome(result);
    return `Actual Result: ${result.actualValue ?? "unavailable"}${result.unit ?? ""}. ${comparison.explanation} Result status: ${result.status.replaceAll("_", " ").toLowerCase()}. Completing execution does not mark the Goal as achieved.`;
  }
  if (/what evidence supports/.test(utterance)) {
    const evidence = managerFacingLabels(input.workspaceId, input.deckId, context.evidence);
    return evidence.length > 0
      ? `Linked evidence records: ${evidence.join(", ")}.`
      : "Supporting evidence is missing or not linked. Current evidence is not substituted for unavailable historical evidence.";
  }
  if (/alternative scenarios/.test(utterance)) {
    const scenarios = managerFacingLabels(input.workspaceId, input.deckId, context.scenarios);
    return scenarios.length > 0
      ? `Related Scenarios: ${scenarios.join(", ")}.`
      : "No alternative Scenario is stored.";
  }
  if (/remain incomplete|overdue|execution plan progress/.test(utterance)) {
    const today = new Date().toISOString().slice(0, 10);
    const actions = listManagementActions(input.workspaceId, input.deckId);
    const incomplete = actions.filter((entry) => entry.lifecycleStatus !== "COMPLETED" && entry.lifecycleStatus !== "CANCELLED");
    const overdue = incomplete.filter((entry) => evaluateActionSchedule(entry, today) === "OVERDUE");
    const planId = input.entityType === "EXECUTION_PLAN" ? input.canonicalId : context.executionPlans[0]?.canonicalId;
    const progress = planId ? executionProgress({ workspaceId: input.workspaceId, deckId: input.deckId, planId }) : null;
    return [
      incomplete.length > 0 ? `Incomplete Actions: ${incomplete.map((entry) => entry.title).join(", ")}.` : "No incomplete Action is stored.",
      overdue.length > 0 ? `Overdue Actions: ${overdue.map((entry) => entry.title).join(", ")}.` : "No overdue Action is stored.",
      progress?.label ?? "Execution progress is unavailable because no Execution Plan is selected.",
      "Nexora does not change Action status from this answer.",
    ].join(" ");
  }
  if (/expected outcome|did the decision achieve/.test(utterance)) {
    const result = listManagementResults(input.workspaceId, input.deckId).find((entry) =>
      input.entityType === "DECISION" ? entry.decisionId === input.canonicalId : true) ?? null;
    if (!result) return "No recorded Result is available for this management subject.";
    const comparison = compareResultOutcome(result);
    return `${comparison.explanation} Result status: ${result.status.replaceAll("_", " ").toLowerCase()}. Completing execution does not mark the Goal as achieved.`;
  }
  if (/similar problem|previous decision|what did we learn/.test(utterance)) {
    const memory = projectDecisionMemory({ workspaceId: input.workspaceId, deckId: input.deckId });
    if (memory.length === 0) return "No previous Decision is stored for this Deck.";
    return memory.map((record) => explainDecisionMemory(record)).join(" ");
  }
  if (/review next|why is this goal below/.test(utterance)) {
    const loop = evaluateNexoLoop({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      entityType: input.entityType,
      canonicalId: input.canonicalId,
    });
    return loop.explanation;
  }
  if (/why was this scenario/.test(utterance)) {
    const rationale = context.trace.facts.find((fact) => fact.source === "decision-scenario");
    return rationale?.statement ?? "Scenario rationale is not stored.";
  }
  if (/require attention/.test(utterance)) {
    return explainAdvisorManagementContext({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      entityType: input.entityType,
      canonicalId: input.canonicalId,
    });
  }
  return explainAdvisorManagementContext({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    entityType: input.entityType,
    canonicalId: input.canonicalId,
  });
}

export function readAdvisorProblemLinks(workspaceId: string, deckId: string, problemId: string): NonNullable<AdvisorManagementSurface["problemLinks"]> {
  const context = getProblemRelationships(workspaceId, deckId, problemId);
  if (!context.ok) return { objects: [], goals: [], kpis: [] };
  const objects = [...context.value.explicitObjects, ...context.value.derivedObjects]
    .filter((entry) => entry.validity === "active")
    .map((entry) => getCanonicalObject(workspaceId, entry.relationship.canonicalObjectId)?.displayName ?? entry.relationship.canonicalObjectId);
  const goals = [...context.value.explicitGoals, ...context.value.derivedGoals]
    .filter((entry) => entry.validity === "active")
    .map((entry) => listDecisionGoals(workspaceId, deckId).find((goal) => goal.goalId === entry.relationship.goalId)?.name ?? entry.relationship.goalId);
  const kpis = context.value.kpiContexts
    .filter((entry) => entry.validity === "active")
    .map((entry) => entry.relationship.kpiId);
  return { objects, goals, kpis };
}

export function stampAdvisorTurnMessages<T extends {
  readonly id: string;
  readonly aboutSubjectId?: string;
  readonly aboutSubjectTitle?: string;
}>(
  previous: readonly T[],
  next: readonly T[],
  subject: { readonly id: string; readonly title: string } | null,
): readonly T[] {
  if (!subject) return next;
  const known = new Set(previous.map((message) => message.id));
  return next.map((message) =>
    known.has(message.id) || message.aboutSubjectId
      ? message
      : { ...message, aboutSubjectId: subject.id, aboutSubjectTitle: subject.title },
  );
}
