/**
 * NF-02 — Advisor path into the NF-01 admission boundary.
 * Recognizes an explicit analytical request after existing KPI and
 * NexoCause routes have already declined it. It does not execute an engine.
 */

import { listCsvRealDataImports } from "../data-reality/csvRealDataImportStore.ts";
import { readActiveDeckId } from "../deck/nexoraDeckRegistry.ts";
import type { NexoraMVPInteractionSubject } from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import {
  getCanonicalObject,
  listCanonicalObjectWorkspaceIds,
  listCanonicalObjects,
} from "../scene-org/canonicalObjectRegistry.ts";
import type { NexoraRuntimeSubjectReference } from "../manager-object/nexoraSubjectReference.ts";

type AdvisorDialogue = Readonly<{
  sourceContextId: string | null;
  fieldColumn: string | null;
  listedSourceContextIds?: readonly string[];
}>;
import {
  admitNexoFamilyAnalyticalRequest,
  listNexoFamilyCapabilities,
  type NexoFamilyAnalyticalResult,
  type NexoFamilyCapabilityId,
} from "./nexoFamilyBoundary.ts";
import { asksHighestDailyTotal, resolveNexoFamilyEvidence, type NexoFamilyEvidenceReadiness } from "./nexoFamilyEvidenceReadiness.ts";
import { calculateNexoPareto, formatAnalyticalPercent, NEXO_PARETO_ENGINE_IMPLEMENTED, type NexoParetoResult } from "./nexoParetoEngine.ts";
import { presentNexoPareto, type NexoParetoPresentation } from "./nexoParetoPresentation.ts";
import {
  executeNexoFamilyAnalyticalPath,
  presentNexoFamilyAnalyticalResult,
  recognizesNexoFamilyManagementQuestion,
} from "./nexoFamilyAnalyticalPath.ts";
import { presentNexoFamilyChart, type NexoFamilyChartPresentation } from "./nexoFamilyChartPresentation.ts";
import { rememberCompletedAnalysis } from "../scene-org/canonicalManagementAnalysis.ts";

export type NexoFamilyAdvisorRoutingContext = Readonly<{
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  previousObjectRejected: boolean;
  selectedPeriod: Readonly<{ from: string; to: string }> | null;
}>;

export type NexoFamilyAdvisorRouteRecord = Readonly<{
  requestId: string;
  capabilityId: NexoFamilyCapabilityId | null;
  workspaceId: string;
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  admissionCalled: boolean;
  executionStatus: NexoFamilyAnalyticalResult["executionStatus"] | "not-admitted";
  executionEligible: boolean;
  limitations: readonly string[];
  executionSucceeded: boolean;
  evidence: NexoFamilyEvidenceReadiness | null;
  paretoResult: NexoParetoResult | null;
  paretoPresentation: NexoParetoPresentation | null;
  analyticalChartPresentation: NexoFamilyChartPresentation | null;
}>;

export type NexoFamilyAdvisorRouteAnswer = Readonly<{
  text: string;
  dialogue: AdvisorDialogue;
  clarification: null;
  mutatesStage: false;
  mutatesDataReality: false;
  nexoFamilyRoute: NexoFamilyAdvisorRouteRecord;
}>;

const EXPLICIT: readonly { capabilityId: NexoFamilyCapabilityId; pattern: RegExp }[] = [
  { capabilityId: "NexoSync", pattern: /\bnexosync\b|\b(?:synchroniz\w*|sync)\b[\s\S]{0,40}\b(?:external|google drive|data source|dataset)\b|\b(?:external|google drive)\b[\s\S]{0,40}\b(?:synchroniz\w*|sync)\b/ },
  { capabilityId: "NexoPareto", pattern: /\bnexopareto\b|\bpareto (?:analysis|chart)\b|\bcontribut\w*(?:\s+most)?\b[\s\S]{0,80}\b(?:defect|operating costs?)|\b(?:which|what) products?\b[\s\S]{0,50}\b(?:cause|causes|causing|responsible)\b[\s\S]{0,40}\bdefect|\blargest contributors?\b[\s\S]{0,40}\bdefect|\bmain contributors?\b|\bcumulative contribution\b[\s\S]{0,40}\bdefect|\baccount for\b[\s\S]{0,60}\b(?:defect|percent|%)|\bexamine first\b[\s\S]{0,50}\bdefect|\bcompare\b[\s\S]{0,70}\b(?:operating costs?|defective units?)\b|\b(?:highest|maximum)\b[\s\S]{0,80}\boperating costs?\b[\s\S]{0,80}\b(?:day|daily|date)\b|\bhighest daily operating costs?\b|\btotal\b[\s\S]{0,48}\boperating costs?\b|\boperating costs?\b[\s\S]{0,48}\btotal\b/ },
  { capabilityId: "NexoLoop", pattern: /\bnexoloop\b|\brecurring\b[\s\S]{0,40}\bpatterns?\b/ },
  { capabilityId: "NexoTime", pattern: /\bnexotime\b|\bperformance trend\b|\b(?:last|past) six months\b/ },
  { capabilityId: "NexoImpact", pattern: /\bnexoimpact\b|\bconsequences of\b[\s\S]{0,40}\b(?:proposed|change)\b/ },
  { capabilityId: "NexoRisk", pattern: /\bnexorisk\b|\bidentify operational risks\b/ },
  { capabilityId: "NexoExecution", pattern: /\bnexoexecution\b|\banalyze execution performance\b/ },
  { capabilityId: "NexoOutcome", pattern: /\bnexooutcome\b|\bevaluate achieved results\b/ },
  { capabilityId: "NexoFlow", pattern: /\bnexoflow\b|\banalyze process relationships\b/ },
  { capabilityId: "NexoBubble", pattern: /\bnexobubble\b|\bmultidimensional relationships\b/ },
  { capabilityId: "NexoChart", pattern: /\bnexochart\b|\bpresent analytical information graphically\b/ },
  { capabilityId: "NexoBars", pattern: /\bnexobars\b|\bcompare performance between products\b/ },
  { capabilityId: "NexoCause", pattern: /\bnexocause engine\b|\brun a nexocause analysis\b/ },
];

function prepared(utterance: string): string {
  return utterance.trim().toLowerCase().replace(/[.?!]+$/g, "").replace(/\s+/g, " ");
}

function existingAuthoritativeRoute(query: string): boolean {
  if (/\bplan attainment\b|\bproduction variance\b|\bproduction plan\b/.test(query)) return true;
  if (/\bwhy did production\b|\bwhat caused the production\b|\bcause of the production\b/.test(query)) return true;
  if (/\b(?:why|cause|caused)\b/.test(query) && /\b(?:evidence|fell below|shortfall)\b/.test(query)) return true;
  if (/\bshow\b/.test(query) && /\b(?:nexocause|investigation)\b/.test(query)) return true;
  if (/\bexplain\b/.test(query) && /\b(?:data source|this source|csv|file)\b/.test(query)) return true;
  if (/\bscenario analysis\b|\brun a scenario\b/.test(query)) return false;
  if (/\bwhat if\b|\bscenario\b|\bchoose scenario\b|\bdemand surge\b/.test(query)) return true;
  return false;
}

function matchedCapabilities(query: string): readonly NexoFamilyCapabilityId[] {
  return EXPLICIT.filter((entry) => entry.pattern.test(query)).map((entry) => entry.capabilityId);
}

export function buildNexoFamilyAdvisorContext(input: Readonly<{
  workspaceId: string;
  focusedSubject?: NexoraMVPInteractionSubject | null;
  subjectReference?: NexoraRuntimeSubjectReference | null;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
}>): NexoFamilyAdvisorRoutingContext {
  const workspaceId = input.workspaceId.trim();
  const reference = input.subjectReference && input.subjectReference.workspaceId === workspaceId
    ? input.subjectReference
    : null;
  const focused = input.focusedSubject ?? null;
  const dataObjectId = reference?.kind === "data-source"
    ? reference.sourceId ?? null
    : focused?.id.startsWith("csv:")
      ? focused.id
      : null;
  const focusedObjectId = focused && !focused.id.startsWith("csv:") ? focused.id : null;
  const candidate = reference?.canonicalObjectId ?? focusedObjectId;
  const object = candidate ? getCanonicalObject(workspaceId, candidate) : null;
  const canonicalObjectId = object?.lifecycleStatus === "ACTIVE" || object?.lifecycleStatus === "DELETED"
    ? object.canonicalObjectId
    : null;
  return Object.freeze({
    deckId: readActiveDeckId(workspaceId),
    canonicalObjectId,
    dataObjectId,
    previousObjectRejected: canonicalObjectId == null && focusedObjectId != null && reference == null,
    selectedPeriod: input.selectedPeriod ?? null,
  });
}

function namedFileSource(workspaceId: string, utterance: string):
  | { kind: "absent" }
  | { kind: "resolved"; sourceId: string }
  | { kind: "missing"; fileName: string }
  | { kind: "ambiguous"; fileName: string } {
  if ((utterance.match(/csv:[^\s,;]+/g) ?? []).length > 0) return { kind: "absent" };
  const fileName = utterance.match(/([^\s\\/]+\.csv)/i)?.[1] ?? null;
  if (!fileName) return { kind: "absent" };
  const matches = listCsvRealDataImports(workspaceId).filter((source) =>
    source.prepared.fileName.toLowerCase() === fileName.toLowerCase());
  if (matches.length === 1) return { kind: "resolved", sourceId: matches[0]!.sourceContextId };
  if (matches.length === 0) return { kind: "missing", fileName };
  return { kind: "ambiguous", fileName };
}

function deletedNamedObject(workspaceId: string, utterance: string) {
  const text = utterance.toLowerCase();
  const named = listCanonicalObjects(workspaceId).filter((object) =>
    object.lifecycleStatus === "DELETED" && text.includes(object.displayName.trim().toLowerCase()));
  return named.length === 1 ? named[0]! : null;
}

function explicitObjectIds(workspaceId: string, utterance: string): readonly string[] {
  const written = utterance.match(/org:[^\s,;]+/g) ?? [];
  if (written.length > 0) return written;
  const active = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE");
  const named = active.filter((object) => utterance.toLowerCase().includes(object.displayName.trim().toLowerCase()));
  if (named.length === 1) return [named[0]!.canonicalObjectId];
  if (named.length > 1) return [];
  for (const other of listCanonicalObjectWorkspaceIds()) {
    if (other === workspaceId) continue;
    const foreign = listCanonicalObjects(other).filter((object) =>
      object.lifecycleStatus === "ACTIVE" && utterance.toLowerCase().includes(object.displayName.trim().toLowerCase()));
    if (foreign.length === 1) return [foreign[0]!.canonicalObjectId];
  }
  return [];
}

function speak(
  result: NexoFamilyAnalyticalResult,
  dataObjectId: string | null,
  droppedFocus: boolean,
  evidence: NexoFamilyEvidenceReadiness | null,
): string {
  const capability = result.capabilityId;
  const labels = evidence?.confirmedInputs.filter((entry) => entry.role !== "kpi").map((entry) => entry.label) ?? [];
  const ready = evidence?.evidenceStatus === "sufficient";
  const paretoAvailable = capability === "NexoPareto" && NEXO_PARETO_ENGINE_IMPLEMENTED;
  const missingMeasure = evidence?.limitations.includes("missing-confirmed-measure") === true;
  const missingDimension = evidence?.limitations.includes("missing-confirmed-dimension") === true;
  const lines = [
    paretoAvailable
      ? missingMeasure
        ? "The selected dataset does not contain confirmed defective-unit evidence."
        : missingDimension
          ? "Product categories are required to group defective units."
          : "Select a confirmed measure to identify the largest contributors."
      : ready
      ? `The confirmed meanings ${labels.join(" and ")} are available on the authorized Dataset. That analysis is not operational in this workflow.`
      : "That analysis is not operational in this workflow.",
    "No ranking or percentage was calculated from missing evidence.",
    evidence?.requestedTimeScope === "relative-unresolved"
      ? "The requested time scope is not a confirmed date range, and dated source rows are not a historical KPI series."
      : "",
    evidence?.availableDateRange
      ? `The source dates run from ${evidence.availableDateRange.from} to ${evidence.availableDateRange.to}.`
      : "",
    droppedFocus ? "The previous Object is not in this Workspace, so I did not reuse it." : "",
    dataObjectId ? "The selected Dataset stays a Dataset. It was not treated as an Object." : "",
    ...[...new Set([...result.limitations, ...(evidence?.limitations ?? [])])].map((limitation) => {
      if (limitation === "missing-evidence") return ready ? "" : "The required evidence is not available.";
      if (limitation === "missing-confirmed-dimension") return "Product categories are required to group defective units.";
      if (limitation === "ambiguous-grouping") return "More than one grouping dimension is confirmed, so I did not choose one.";
      if (limitation === "ambiguous-measure") return "More than one measure could apply, so I did not choose one.";
      if (limitation === "missing-dimension-value") return "A grouping value is missing, so I did not invent one.";
      if (limitation === "missing-confirmed-measure") return "The selected dataset does not contain confirmed defective-unit evidence.";
      if (limitation === "nonadditive-measure") return "A ratio or non-sum measure cannot satisfy an additive requirement.";
      if (limitation === "incompatible-units") return "The confirmed measures do not share a unit.";
      if (limitation === "missing-values") return "At least one required value is missing.";
      if (limitation === "invalid-number") return "At least one measure is not a valid number.";
      if (limitation === "invalid-date") return "At least one date is not valid.";
      if (limitation === "ambiguous-dataset") return "More than one dataset could apply, so I did not combine them.";
      if (limitation === "ambiguous-kpi") return "More than one approved KPI is saved, so I did not choose one.";
      if (limitation === "historical-series-authority-missing") return "No historical KPI series exists for this request.";
      if (limitation === "cross-workspace-object") return "That Object belongs to another Workspace.";
      if (limitation === "unauthorized-dataset") return "That dataset is not authorized for this Deck.";
      if (limitation === "unapproved-kpi") return "That KPI is not an approved selection.";
      if (limitation === "meaning-authority") return "Confirmed meanings stay with semantic review. I did not reinterpret them.";
      if (limitation === "kpi-formula-authority") return "The existing KPI formula remains authoritative.";
      if (limitation === "stale-object") return "That Object is no longer active.";
      if (limitation === "synchronization-not-enabled") return "NexoSync did not synchronize an external source.";
      if (limitation === "deck-context-required") return "A Deck is required before a dataset reference can be used.";
      if (limitation === "missing-dataset") return "No authorized dataset is selected for this request.";
      if (limitation === "unit-unknown") return "";
      if (limitation === "engine-not-implemented") return paretoAvailable ? "" : "Execution remains unavailable.";
      if (/^[a-z0-9-]+$/.test(limitation)) return "";
      return limitation;
    }),
  ];
  return lines.filter((line) => line.length > 0).join(" ");
}

export function recognizesNexoFamilyAdvisorInquiry(utterance: string): boolean {
  const query = prepared(utterance);
  return query.length > 0 && !existingAuthoritativeRoute(query) && (matchedCapabilities(query).length === 1 || recognizesNexoFamilyManagementQuestion(utterance));
}

export function routeNexoFamilyAdvisorInquiry(input: Readonly<{
  workspaceId: string;
  utterance: string;
  dialogue: AdvisorDialogue;
  routingContext?: NexoFamilyAdvisorRoutingContext | null;
  bypassAuthoritativeRoute?: boolean;
}>): NexoFamilyAdvisorRouteAnswer | null {
  const query = prepared(input.utterance);
  if (!query || (!input.bypassAuthoritativeRoute && existingAuthoritativeRoute(query))) return null;
  if (/\b(?:can|could|does)\b/.test(query) && /\bpareto\b/.test(query) && !/\bcontribute most\b/.test(query)) {
    return Object.freeze({
      text: "A contribution ranking can be calculated when confirmed evidence is available. It does not run for every question, and it does not approve a decision.",
      dialogue: input.dialogue,
      clarification: null,
      mutatesStage: false as const,
      mutatesDataReality: false as const,
      nexoFamilyRoute: Object.freeze({
        requestId: `nf02-capability-NexoPareto-${input.workspaceId}`,
        capabilityId: "NexoPareto" as const,
        workspaceId: input.workspaceId,
        deckId: input.routingContext?.deckId ?? null,
        canonicalObjectId: null,
        dataObjectId: input.routingContext?.dataObjectId ?? null,
        admissionCalled: false,
        executionStatus: "not-admitted" as const,
        executionEligible: false,
        limitations: Object.freeze(["capability-description"]),
        executionSucceeded: false,
        evidence: null,
        paretoResult: null,
        paretoPresentation: null,
        analyticalChartPresentation: null,
      }),
    });
  }
  const matches = matchedCapabilities(query);
  if (matches.length === 0) {
    if (!recognizesNexoFamilyManagementQuestion(input.utterance)) return null;
    const routing = input.routingContext ?? buildNexoFamilyAdvisorContext({ workspaceId: input.workspaceId });
    const analytical = executeNexoFamilyAnalyticalPath({
      workspaceId: input.workspaceId,
      utterance: input.utterance,
      deckId: routing.deckId,
      canonicalObjectId: routing.canonicalObjectId,
      dataObjectId: routing.dataObjectId,
    });
    if (!analytical) return null;
    rememberCompletedAnalysis(analytical);
    const paretoResult = analytical.paretoResult;
    const executionSucceeded = analytical.status === "SUCCESS";
    return Object.freeze({
      text: presentNexoFamilyAnalyticalResult(analytical),
      dialogue: input.dialogue,
      clarification: null,
      mutatesStage: false as const,
      mutatesDataReality: false as const,
      nexoFamilyRoute: Object.freeze({
        requestId: analytical.analysisId,
        capabilityId: (analytical.capabilityId === "NexoPareto" || analytical.capabilityId === "NexoTime" || analytical.capabilityId === "NexoBubble" || analytical.capabilityId === "NexoBars")
          ? analytical.capabilityId
          : "NexoBars",
        workspaceId: input.workspaceId,
        deckId: routing.deckId,
        canonicalObjectId: routing.canonicalObjectId,
        dataObjectId: analytical.datasetId,
        admissionCalled: true,
        executionStatus: executionSucceeded ? "admitted" as const : "limited" as const,
        executionEligible: executionSucceeded,
        limitations: analytical.limitations,
        executionSucceeded,
        evidence: null,
        paretoResult,
        analyticalChartPresentation: analytical.visualization === "pareto" ? null : presentNexoFamilyChart(analytical),
        paretoPresentation: analytical.visualization === "pareto" && paretoResult ? presentNexoPareto(paretoResult, {
          workspaceId: input.workspaceId,
          deckId: routing.deckId,
          datasetId: analytical.datasetId,
          importId: analytical.importId,
          canonicalObjectId: routing.canonicalObjectId,
        }) : null,
      }),
    });
  }
  const routing = input.routingContext ?? buildNexoFamilyAdvisorContext({ workspaceId: input.workspaceId });
  if (matches.length > 1) {
    return Object.freeze({
      text: `That request matches ${matches.join(" and ")}. I will not choose a capability.`,
      dialogue: input.dialogue,
      clarification: null,
      mutatesStage: false as const,
      mutatesDataReality: false as const,
      nexoFamilyRoute: Object.freeze({
        requestId: `nf02-ambiguous-${input.workspaceId}`,
        capabilityId: null,
        workspaceId: input.workspaceId,
        deckId: routing.deckId,
        canonicalObjectId: null,
        dataObjectId: routing.dataObjectId,
        admissionCalled: false,
        executionStatus: "not-admitted" as const,
        executionEligible: false,
        limitations: Object.freeze(["ambiguous-capability"]),
        executionSucceeded: false,
        evidence: null,
        paretoResult: null,
        paretoPresentation: null,
        analyticalChartPresentation: null,
      }),
    });
  }
  const capabilityId = matches[0]!;
  const removed = deletedNamedObject(input.workspaceId, input.utterance);
  if (removed) {
    return Object.freeze({
      text: `${removed.displayName} is no longer an active Object, so I did not analyze another subject or dataset in its place.`,
      dialogue: input.dialogue,
      clarification: null,
      mutatesStage: false as const,
      mutatesDataReality: false as const,
      nexoFamilyRoute: Object.freeze({
        requestId: `nf02-deleted-object-${input.workspaceId}`,
        capabilityId,
        workspaceId: input.workspaceId,
        deckId: routing.deckId,
        canonicalObjectId: removed.canonicalObjectId,
        dataObjectId: null,
        admissionCalled: false,
        executionStatus: "not-admitted" as const,
        executionEligible: false,
        limitations: Object.freeze(["deleted-object"]),
        executionSucceeded: false,
        evidence: null,
        paretoResult: null,
        paretoPresentation: null,
        analyticalChartPresentation: null,
      }),
    });
  }
  const namedFile = namedFileSource(input.workspaceId, input.utterance);
  if (namedFile.kind === "missing" || namedFile.kind === "ambiguous") {
    const text = namedFile.kind === "missing"
      ? `I don't have ${namedFile.fileName} in this Workspace. I did not use another file.`
      : `${namedFile.fileName} matches more than one source in this Workspace. I did not choose one.`;
    return Object.freeze({
      text,
      dialogue: input.dialogue,
      clarification: null,
      mutatesStage: false as const,
      mutatesDataReality: false as const,
      nexoFamilyRoute: Object.freeze({
        requestId: `nf02-named-source-${input.workspaceId}`,
        capabilityId,
        workspaceId: input.workspaceId,
        deckId: routing.deckId,
        canonicalObjectId: null,
        dataObjectId: null,
        admissionCalled: false,
        executionStatus: "not-admitted" as const,
        executionEligible: false,
        limitations: Object.freeze([namedFile.kind === "missing" ? "missing-named-source" : "ambiguous-named-source"]),
        executionSucceeded: false,
        evidence: null,
        paretoResult: null,
        paretoPresentation: null,
        analyticalChartPresentation: null,
      }),
    });
  }
  const requestRouting = namedFile.kind === "resolved"
    ? Object.freeze({ ...routing, canonicalObjectId: null, dataObjectId: namedFile.sourceId })
    : routing;
  const explicit = namedFile.kind === "resolved"
    ? []
    : explicitObjectIds(input.workspaceId, input.utterance);
  const canonicalObjectIds = explicit.length > 0
    ? explicit
    : requestRouting.canonicalObjectId
      ? [requestRouting.canonicalObjectId]
      : [];
  const datasetIds = namedFile.kind === "resolved"
    ? [namedFile.sourceId]
    : input.utterance.match(/csv:[^\s,;]+/g) ?? [];
  const explicitKpiIds = input.utterance.match(/kpi\.[a-z0-9.-]+/gi) ?? [];
  const droppedFocus = explicit.length === 0 && routing.previousObjectRejected;
  const evidence = resolveNexoFamilyEvidence({
    capabilityId,
    workspaceId: input.workspaceId,
    deckId: routing.deckId,
    canonicalObjectId: canonicalObjectIds[0] ?? null,
    dataObjectId: requestRouting.dataObjectId,
    explicitDatasetIds: datasetIds,
    explicitKpiIds,
    utterance: input.utterance,
    selectedPeriod: routing.selectedPeriod,
  });
  const analyticalEvidence = capabilityId === "NexoPareto"
    && evidence.evidenceStatus === "sufficient"
    && evidence.datasetId
    && evidence.importId
    && evidence.analyticalDimension
    && evidence.analyticalMeasure?.additive === true
    && evidence.analyticalObservations
    ? Object.freeze({
      evidenceStatus: "sufficient" as const,
      datasetId: evidence.datasetId,
      importId: evidence.importId,
      dimensionTargetId: evidence.analyticalDimension.targetId,
      measureTargetId: evidence.analyticalMeasure.targetId,
      additive: true as const,
      observations: evidence.analyticalObservations,
    })
    : null;
  const admitted = admitNexoFamilyAnalyticalRequest({
    requestId: `nf02-${capabilityId}-${input.workspaceId}`,
    capabilityId,
    workspaceId: input.workspaceId,
    deckId: routing.deckId,
    canonicalObjectIds,
    datasetIds: datasetIds.length > 0 ? datasetIds : evidence.datasetId ? [evidence.datasetId] : [],
    approvedKpiIds: explicitKpiIds.length > 0 ? explicitKpiIds : evidence.kpiResolution === "saved" ? evidence.approvedKpiIds : [],
    evidenceRefs: evidence.evidenceStatus === "sufficient" && evidence.provenance ? [evidence.provenance] : [],
    reinterpretConfirmedMeanings: /\breinterpret\b/.test(query) && /\bmeaning\b/.test(query),
    alternateKpiFormula: /\b(?:alternate|different) formula\b/.test(query),
    analyticalEvidence,
  });
  const paretoResult = admitted.executionEligible && analyticalEvidence && evidence.analyticalDimension && evidence.analyticalMeasure
    ? calculateNexoPareto({
      dimensionTargetId: evidence.analyticalDimension.targetId,
      dimensionLabel: evidence.analyticalDimension.label,
      measureTargetId: evidence.analyticalMeasure.targetId,
      measureLabel: evidence.analyticalMeasure.label,
      unit: evidence.analyticalMeasure.unit,
      observations: analyticalEvidence.observations,
    })
    : null;
  const executionSucceeded = paretoResult?.status === "calculated" || paretoResult?.status === "no-contribution";
  return Object.freeze({
    text: paretoResult && executionSucceeded
      ? asksHighestDailyTotal(input.utterance)
        ? explainHighestDay(paretoResult, evidence)
        : explainPareto(paretoResult, evidence)
      : speak(admitted, requestRouting.dataObjectId, droppedFocus, evidence),
    dialogue: input.dialogue,
    clarification: null,
    mutatesStage: false as const,
    mutatesDataReality: false as const,
    nexoFamilyRoute: Object.freeze({
      requestId: admitted.requestId,
      capabilityId,
      workspaceId: input.workspaceId,
      deckId: routing.deckId,
      canonicalObjectId: canonicalObjectIds[0] ?? null,
      dataObjectId: requestRouting.dataObjectId,
      admissionCalled: true,
      executionStatus: admitted.executionStatus,
      executionEligible: admitted.executionEligible,
      limitations: admitted.limitations,
      executionSucceeded,
      evidence,
      paretoResult,
      analyticalChartPresentation: null,
      paretoPresentation: paretoResult ? presentNexoPareto(paretoResult, {
        workspaceId: input.workspaceId,
        deckId: routing.deckId,
        datasetId: evidence.datasetId,
        importId: evidence.importId,
        canonicalObjectId: canonicalObjectIds[0] ?? null,
        timeScope: evidence.requestedTimeScope == null
          ? null
          : evidence.requestedTimeScope === "relative-unresolved"
            ? "relative-unresolved"
            : evidence.requestedTimeScope.from === evidence.requestedTimeScope.to
              ? evidence.requestedTimeScope.from
              : `${evidence.requestedTimeScope.from} through ${evidence.requestedTimeScope.to}`,
      }) : null,
    }),
  });
}

function explainHighestDay(result: NexoParetoResult, evidence: NexoFamilyEvidenceReadiness): string {
  const top = result.groups[0];
  if (!top || result.total == null) return explainPareto(result, evidence);
  const tied = result.groups.filter((group) => group.contribution === top.contribution);
  const days = tied.map((group) => group.displayValue).join(" and ");
  const totals = [...result.groups]
    .sort((left, right) => left.displayValue.localeCompare(right.displayValue))
    .map((group) => `${group.displayValue}: ${group.contribution}`)
    .join(", ");
  const unit = result.unit ? ` ${result.unit}` : "";
  return `Across ${evidence.recordIds.length} records in dataset ${evidence.datasetId} revision ${evidence.importId}, daily ${result.measureLabel} is ${totals}${unit}. The highest is ${top.contribution}${unit} on ${days}.`;
}

function explainPareto(result: NexoParetoResult, evidence: NexoFamilyEvidenceReadiness): string {
  const scope = `dataset ${evidence.datasetId} revision ${evidence.importId}`;
  if (result.status === "no-contribution") {
    return `No positive contribution was found in ${scope}. No contribution percentage was calculated.`;
  }
  const top = result.groups[0];
  const groups = result.groups.map((group) =>
    `${group.displayValue} contributes ${group.contribution} (${formatAnalyticalPercent(group.contributionPercent ?? 0)}), and the cumulative contribution is ${formatAnalyticalPercent(group.cumulativePercent ?? 0)}.`);
  const threshold = result.groups.filter((group) => group.reachesThreshold).map((group) => group.displayValue);
  const notes = [
    result.limitations.includes("single-group") ? "One group accounts for the entire analytical total, so this is not a comparison across groups." : "",
    result.limitations.includes("tied-contribution") ? "Equal contributions are ordered by name. That order is not a judgment of importance." : "",
  ].filter((line) => line.length > 0);
  return [
    top ? `Finding: ${top.displayValue} accounts for ${formatAnalyticalPercent(top.contributionPercent ?? 0)} of recorded ${result.measureLabel}.` : "",
    "A contribution ranking is appropriate because the question asks where the largest share sits.",
    "Method: grouped contribution ranking.",
    `Evidence: authorized Dataset revision ${evidence.importId}.`,
    `Across ${evidence.recordIds.length} records, the analytical total is ${result.total} ${result.measureLabel}.`,
    ...groups,
    `The ${result.thresholdPercent}% reference threshold is reached by ${threshold.join(" and ")}.`,
    ...notes,
    "This is descriptive contribution evidence, not a confirmed cause.",
    top ? `Recommended next step: Review ${top.displayValue} first.` : "",
    "This is a recommendation for review. It does not approve a KPI or a decision.",
  ].filter((line) => line.length > 0).join(" ");
}

export function nexoFamilyExecutionRemainsClosed(): boolean {
  return listNexoFamilyCapabilities().every((record) => record.executionEligible === false && record.engineImplemented === false);
}

function unavailableAnalyticalRequest(utterance: string): boolean {
  const query = prepared(utterance);
  return /\b(forecast|predict|probability|likelihood|simulat\w*|financial return|return on|roi)\b/.test(query)
    || /\b(root cause|proven cause|causal investigation|confirmed cause)\b/.test(query)
    || /\b(how much will we save|savings)\b/.test(query)
    || (/\beliminat\w*\b/.test(query) && /\b(problem|cause|defect)\b/.test(query));
}

export function answerUnsupportedAnalyticalRequest(utterance: string): string | null {
  const query = prepared(utterance);
  if (/\b(forecast|predict)\b/.test(query) && !recognizesNexoFamilyManagementQuestion(utterance)) {
    return "I don't have a validated forecasting model for an exact prediction.";
  }
  if (/\b(probability|likelihood)\b/.test(query)) {
    return "I cannot calculate a probability. No probability model is available.";
  }
  if (/\b(financial return|return on|roi)\b/.test(query)) {
    return "I cannot calculate a financial return. No return model is available.";
  }
  if (/\bsimulat\w*\b/.test(query)) {
    return "I cannot simulate that change. No simulation engine is available.";
  }
  if (/\b(root cause|proven cause|causal investigation|confirmed cause)\b/.test(query)) {
    return "I cannot identify a proven cause. The available evidence does not establish one.";
  }
  if (/\b(how much will we save|savings)\b/.test(query) || (/\beliminat\w*\b/.test(query) && /\b(problem|cause|defect)\b/.test(query))) {
    return "I cannot calculate a saving or claim that a change will remove the issue. A contribution ranking does not establish a financial result or a cause.";
  }
  return null;
}

function requestedMeasureKind(utterance: string): "cost" | "defect" | null {
  const query = prepared(utterance);
  const cost = /\boperating costs?\b/.test(query);
  const defect = /\bdefect/.test(query);
  if (cost === defect) return null;
  return cost ? "cost" : "defect";
}

function presentationMeasureKind(label: string): "cost" | "defect" | "other" {
  if (/operating cost/i.test(label)) return "cost";
  if (/defect/i.test(label)) return "defect";
  return "other";
}

function analyticalFollowUp(utterance: string): boolean {
  const query = prepared(utterance);
  if (/\.csv\b/.test(query) || unavailableAnalyticalRequest(utterance)) return false;
  if (/\b(create|confirm|approve|dismiss|close) a problem\b/.test(query)) return false;
  if (/\b(reporting period|related goal|this indicator|this kpi|on-time|delivery rate)\b/.test(query)) return false;
  if (/\bwhy\b/.test(query) && !/\b(this|that|result|analysis|happen)\b/.test(query)) return false;
  return /\b(total|amount|largest|biggest|percentage|percent|chart|graph|stage|visuali[sz]e|file|records?|rows|measurement|measure|mean|why|threshold|80)\b/.test(query)
    || /\b(previous|that|this) (result|analysis)\b/.test(query)
    || (/\bmost\b/.test(query) && /\b(product|contributor|contributed)\b/.test(query));
}

export function answerExistingAnalyticalFollowUp(input: Readonly<{
  presentation: NexoParetoPresentation | null;
  utterance: string;
  workspaceId: string;
  deckId: string | null;
}>): Readonly<{ text: string; restoreChart: boolean }> | null {
  if (!analyticalFollowUp(input.utterance)) return null;
  const presentation = input.presentation;
  const chart = /\b(chart|graph|stage|visuali[sz]e)\b/i.test(input.utterance);
  if (!presentation) {
    return { text: "I do not have an analytical result in this conversation to continue.", restoreChart: false };
  }
  if (presentation.workspaceId !== input.workspaceId || (presentation.deckId != null && input.deckId != null && presentation.deckId !== input.deckId)) {
    return {
      text: "The previous analysis is not authorized for this Deck or Workspace, so I did not reuse it.",
      restoreChart: false,
    };
  }
  const file = presentation.datasetId
    ? listCsvRealDataImports(input.workspaceId).find((source) => source.sourceContextId === presentation.datasetId)?.prepared.fileName ?? null
    : null;
  const ranked = [...presentation.bars].sort((left, right) => left.rank - right.rank);
  const top = ranked[0] ?? null;
  const threshold = ranked.filter((bar) => bar.reachesThreshold);
  const query = prepared(input.utterance);
  const askedMeasure = requestedMeasureKind(input.utterance);
  const heldMeasure = presentationMeasureKind(presentation.measureLabel);
  if (askedMeasure && heldMeasure !== "other" && askedMeasure !== heldMeasure) return null;
  if (/\bwhy\b/.test(query) || /\bcause\b/.test(query) || /\broot\b/.test(query) || /\beliminat\w*\b/.test(query)) {
    return {
      text: `This ranking describes contribution of ${presentation.measureLabel}. It does not establish a cause, a forecast, or a financial result.`,
      restoreChart: false,
    };
  }
  if (chart) {
    return {
      text: file
        ? `The existing ${presentation.measureLabel} chart for ${file} is available. I did not run a new analysis.`
        : `The existing ${presentation.measureLabel} chart is available. I did not run a new analysis.`,
      restoreChart: true,
    };
  }
  if (/\bamount\b/.test(query) && top) {
    const unit = presentation.unit ? ` ${presentation.unit}` : "";
    return { text: `The highest ${presentation.measureLabel} is ${top.contribution}${unit} for ${top.label}.`, restoreChart: false };
  }
  if (/\btotal\b/.test(query)) {
    const unit = presentation.unit ? ` ${presentation.unit}` : "";
    return { text: `The analytical total is ${presentation.total ?? "Unknown"}${unit} ${presentation.measureLabel}.`, restoreChart: false };
  }
  if (/\b(largest|biggest|most)\b/.test(query) && top) {
    return { text: `${top.label} is the largest contributor, with ${top.contribution} ${presentation.measureLabel}.`, restoreChart: false };
  }
  if (/\b(those|they|two|together)\b/.test(query) && threshold.length > 0) {
    const last = threshold[threshold.length - 1]!;
    return {
      text: `${threshold.map((bar) => bar.label).join(" and ")} together account for ${formatAnalyticalPercent(last.cumulativePercent ?? 0)}.`,
      restoreChart: false,
    };
  }
  if (/\b(percentage|percent)\b/.test(query)) {
    const named = ranked.find((bar) => query.includes(bar.label.toLowerCase()));
    const subject = named ?? top;
    if (!subject || subject.contributionPercent == null) return { text: "The previous result does not have that percentage.", restoreChart: false };
    return { text: `${subject.label} contributes ${formatAnalyticalPercent(subject.contributionPercent)}.`, restoreChart: false };
  }
  if (/\b80\b/.test(query) || /\bthreshold\b/.test(query)) {
    return {
      text: threshold.length > 0
        ? `${threshold.map((bar) => bar.label).join(" and ")} reach the ${presentation.thresholdPercent}% threshold.`
        : "No category reaches the threshold in the previous result.",
      restoreChart: false,
    };
  }
  if (/\b(file|source)\b/.test(query)) {
    return { text: file ? `The analysis used ${file}.` : "The previous analysis did not keep a source filename.", restoreChart: false };
  }
  if (/\b(records?|rows)\b/.test(query)) {
    const count = new Set(ranked.flatMap((bar) => bar.recordIds)).size;
    return { text: `The analysis used ${count} source records.`, restoreChart: false };
  }
  if (/\b(measurement|measure)\b/.test(query)) {
    return { text: `The measurement was ${presentation.measureLabel}.`, restoreChart: false };
  }
  if (/\bmean\b/.test(query) || /\b(result|analysis)\b/.test(query)) {
    return {
      text: `The result ranks ${presentation.measureLabel} by ${presentation.dimensionLabel}. It is descriptive contribution evidence, not a confirmed cause.`,
      restoreChart: false,
    };
  }
  return null;
}
