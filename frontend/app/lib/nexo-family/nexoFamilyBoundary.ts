/**
 * NF-01 — Nexo Family admission boundary.
 * Classifies capabilities and refuses fabricated analytical success.
 * It does not calculate KPIs, approve decisions, or synchronize data.
 */

import { listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { DTH_EXP_NEXO_FAMILY_BOUNDARY } from "../dth-exp/dthExpNexoFamilyBoundary.ts";
import { DTH_EXP_NEXO_FAMILY_IMPLEMENTATION, DTH_EXP_NEXO_TIME_BOUNDARY } from "../dth-exp/dthExpVisualRole.ts";
import {
  CAUSAL_INVESTIGATION_DEMO_NOTICE,
  CAUSAL_INVESTIGATION_EXECUTIVE_NOTICE,
} from "../scene-org/causalInvestigationStageContract.ts";
import {
  getCanonicalObject,
  listCanonicalObjectWorkspaceIds,
  listDeckCanonicalObjects,
} from "../scene-org/canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { NEXO_PARETO_ENGINE_IMPLEMENTED, type NexoParetoObservation } from "./nexoParetoEngine.ts";

export const NEXO_FAMILY_BOUNDARY_IDENTITY = "NF-01/NexoFamilyBoundary" as const;

export const NEXO_FAMILY_CAPABILITY_IDS = Object.freeze([
  "NexoCause",
  "NexoBars",
  "NexoTime",
  "NexoBubble",
  "NexoFlow",
  "NexoImpact",
  "NexoRisk",
  "NexoExecution",
  "NexoOutcome",
  "NexoChart",
  "NexoPareto",
  "NexoLoop",
  "NexoSync",
] as const);

export type NexoFamilyCapabilityId = (typeof NEXO_FAMILY_CAPABILITY_IDS)[number];

export type NexoFamilyClassification =
  | "IMPLEMENTED"
  | "PARTIALLY IMPLEMENTED"
  | "PRESENTATION ONLY"
  | "RECIPE ONLY"
  | "NOT IMPLEMENTED"
  | "CONFLICTING OWNERSHIP";

export type NexoFamilyCategory = "analytical" | "presentation" | "orchestration" | "data-integration";

export type NexoFamilyCapabilityRecord = Readonly<{
  capabilityId: NexoFamilyCapabilityId;
  category: NexoFamilyCategory;
  classification: NexoFamilyClassification;
  recipeRegistered: boolean;
  engineImplemented: false;
  presentationConnected: boolean;
  calculationImplemented: boolean;
  directorPresentationAvailable: boolean;
  investigationDomainConnected: boolean;
  synchronizationEnabled: false;
  executionEligible: false;
  calculatesKpi: false;
  nexoFamilyRecipeImplemented: false;
  authoritativeOwner: string;
}>;

const RECIPE_FAMILY: Partial<Record<NexoFamilyCapabilityId, keyof typeof DTH_EXP_NEXO_FAMILY_IMPLEMENTATION>> = {
  NexoCause: "NexoCause",
  NexoBars: "NexoBars",
  NexoTime: "NexoTime",
  NexoBubble: "NexoBubble",
  NexoFlow: "NexoFlow",
  NexoImpact: "NexoImpact",
  NexoRisk: "NexoRisk",
  NexoExecution: "NexoExecution",
  NexoOutcome: "NexoOutcome",
};

const OWNERS: Record<NexoFamilyCapabilityId, string> = {
  NexoCause: "scene-org/canonicalCausalInvestigationDomain",
  NexoBars: "stage-prod/stageProdExecutiveVisualizationRoute",
  NexoTime: "dth-exp/dthExpVisualRole.DTH_EXP_NEXO_TIME_BOUNDARY",
  NexoBubble: "dth-exp/dthExpNexoFamilyRecipes",
  NexoFlow: "dth-exp/dthExpNexoFamilyRecipes",
  NexoImpact: "dth-exp/dthExpNexoFamilyRecipes",
  NexoRisk: "dth-exp/dthExpNexoFamilyRecipes",
  NexoExecution: "dth-exp/dthExpNexoFamilyRecipes",
  NexoOutcome: "dth-exp/dthExpNexoFamilyRecipes",
  NexoChart: "none",
  NexoPareto: "nexo-family/nexoParetoEngine",
  NexoLoop: "none",
  NexoSync: "none",
};

function engineImplemented(capabilityId: NexoFamilyCapabilityId): false {
  const sceneFamily = RECIPE_FAMILY[capabilityId];
  if (sceneFamily == null) return false;
  return DTH_EXP_NEXO_FAMILY_IMPLEMENTATION[sceneFamily];
}

export function nexoFamilyCapability(capabilityId: NexoFamilyCapabilityId): NexoFamilyCapabilityRecord {
  const recipeRegistered = RECIPE_FAMILY[capabilityId] != null;
  const presentationConnected = capabilityId === "NexoBars" || capabilityId === "NexoTime";
  const investigationDomainConnected = capabilityId === "NexoCause";
  const classification: NexoFamilyClassification = investigationDomainConnected
    ? "PARTIALLY IMPLEMENTED"
    : presentationConnected
      ? "PRESENTATION ONLY"
      : recipeRegistered
        ? "RECIPE ONLY"
        : "NOT IMPLEMENTED";
  const category: NexoFamilyCategory = capabilityId === "NexoSync"
    ? "data-integration"
    : presentationConnected || capabilityId === "NexoChart"
      ? "presentation"
      : "analytical";
  return Object.freeze({
    capabilityId,
    category,
    classification,
    recipeRegistered,
    engineImplemented: engineImplemented(capabilityId),
    presentationConnected,
    calculationImplemented: capabilityId === "NexoPareto" && NEXO_PARETO_ENGINE_IMPLEMENTED,
    directorPresentationAvailable: capabilityId === "NexoPareto",
    investigationDomainConnected,
    synchronizationEnabled: false as const,
    executionEligible: false as const,
    calculatesKpi: DTH_EXP_NEXO_FAMILY_BOUNDARY.calculatesKpi,
    nexoFamilyRecipeImplemented: false as const,
    authoritativeOwner: OWNERS[capabilityId],
  });
}

export function listNexoFamilyCapabilities(): readonly NexoFamilyCapabilityRecord[] {
  return Object.freeze(NEXO_FAMILY_CAPABILITY_IDS.map((capabilityId) => nexoFamilyCapability(capabilityId)));
}

export function isNexoFamilyCapabilityId(value: string): value is NexoFamilyCapabilityId {
  return (NEXO_FAMILY_CAPABILITY_IDS as readonly string[]).includes(value);
}

export type NexoFamilyAnalyticalRequest = Readonly<{
  requestId: string;
  capabilityId: string;
  workspaceId: string;
  deckId?: string | null;
  canonicalObjectIds?: readonly string[];
  datasetIds?: readonly string[];
  approvedKpiIds?: readonly string[];
  evidenceRefs?: readonly string[];
  reinterpretConfirmedMeanings?: boolean;
  alternateKpiFormula?: boolean;
  analyticalEvidence?: Readonly<{
    evidenceStatus: "sufficient";
    datasetId: string;
    importId: string;
    dimensionTargetId: string;
    measureTargetId: string;
    additive: true;
    observations: readonly NexoParetoObservation[];
  }> | null;
}>;

export type NexoFamilyExecutionStatus = "refused" | "unsupported" | "limited" | "admitted";

export type NexoFamilyAnalyticalResult = Readonly<{
  requestId: string;
  capabilityId: string;
  executionStatus: NexoFamilyExecutionStatus;
  executionEligible: boolean;
  executionSucceeded: false;
  findings: readonly [];
  evidenceRefs: readonly string[];
  limitations: readonly string[];
  missingDependencies: readonly string[];
  warnings: readonly string[];
  recommendations: readonly [];
  approvesDecision: false;
  authorizesExecution: false;
  approvesKpi: false;
  changesMeaning: false;
  mutatesAuthoritativeDomain: false;
  synchronizationPerformed: false;
  provenance: NexoFamilyCapabilityRecord | null;
}>;

function unique(items: readonly string[]): readonly string[] {
  return Object.freeze(items.filter((item, index) => items.indexOf(item) === index));
}

function objectWorkspace(canonicalObjectId: string, exceptWorkspaceId: string): string | null {
  for (const workspaceId of listCanonicalObjectWorkspaceIds()) {
    if (workspaceId === exceptWorkspaceId) continue;
    const object = getCanonicalObject(workspaceId, canonicalObjectId);
    if (object && object.lifecycleStatus !== "DELETED") return workspaceId;
  }
  return null;
}

export function admitNexoFamilyAnalyticalRequest(
  request: NexoFamilyAnalyticalRequest,
): NexoFamilyAnalyticalResult {
  const capability = isNexoFamilyCapabilityId(request.capabilityId)
    ? nexoFamilyCapability(request.capabilityId)
    : null;
  const limitations: string[] = [];
  const missingDependencies: string[] = [];
  const warnings: string[] = [];
  const evidenceRefs = Object.freeze([...(request.evidenceRefs ?? [])]);

  if (capability == null) {
    limitations.push("unknown-capability");
  } else if (!capability.engineImplemented || !capability.executionEligible) {
    limitations.push("engine-not-implemented");
    missingDependencies.push("analytical-engine");
  }
  if (request.capabilityId === "NexoSync") {
    limitations.push("synchronization-not-enabled");
  }
  if (request.reinterpretConfirmedMeanings === true) {
    limitations.push("meaning-authority");
  }
  if (request.alternateKpiFormula === true) {
    limitations.push("kpi-formula-authority");
  }
  if (evidenceRefs.length === 0) {
    limitations.push("missing-evidence");
    missingDependencies.push("evidence");
  }

  const workspaceId = request.workspaceId.trim();
  const deckId = request.deckId?.trim() || null;
  for (const canonicalObjectId of request.canonicalObjectIds ?? []) {
    const object = workspaceId.length === 0 ? null : getCanonicalObject(workspaceId, canonicalObjectId);
    if (object == null || object.workspaceId !== workspaceId) {
      limitations.push(objectWorkspace(canonicalObjectId, workspaceId) ? "cross-workspace-object" : "unknown-object");
      continue;
    }
    if (object.lifecycleStatus === "DELETED") {
      limitations.push("stale-object");
      continue;
    }
    if (deckId && !listDeckCanonicalObjects(workspaceId, deckId).some((entry) => entry.canonicalObjectId === canonicalObjectId)) {
      limitations.push("object-outside-deck");
    }
  }

  if ((request.datasetIds?.length ?? 0) > 0 && deckId == null) {
    limitations.push("deck-context-required");
  }
  if (deckId && request.datasetIds) {
    const authorized = new Set(listManagerDeckDatasetIds(workspaceId, deckId));
    for (const datasetId of request.datasetIds) {
      if (!authorized.has(datasetId)) limitations.push("unauthorized-dataset");
    }
  }

  if ((request.approvedKpiIds?.length ?? 0) > 0 && (request.canonicalObjectIds?.length ?? 0) === 0) {
    limitations.push("kpi-without-object");
  }
  for (const kpiId of request.approvedKpiIds ?? []) {
    const approved = (request.canonicalObjectIds ?? []).some((canonicalObjectId) =>
      getCanonicalObjectKpiSelection(workspaceId, canonicalObjectId)?.kpiIds.includes(kpiId) === true);
    if (!approved) limitations.push("unapproved-kpi");
  }

  if (request.capabilityId === "NexoCause" && isProtectedDemoWorkspaceId(workspaceId)) {
    limitations.push(CAUSAL_INVESTIGATION_DEMO_NOTICE);
  }
  if (request.capabilityId === "NexoCause" && deckId === NEXORA_EXECUTIVE_DECK_ID) {
    limitations.push(CAUSAL_INVESTIGATION_EXECUTIVE_NOTICE);
  }
  if (request.capabilityId === "NexoTime" && DTH_EXP_NEXO_TIME_BOUNDARY.nexoTimeImplemented) {
    limitations.push("nexo-time-boundary-drift");
  }

  const folded = unique(limitations);
  const evidence = request.analyticalEvidence ?? null;
  const observationsReady = evidence?.evidenceStatus === "sufficient"
    && evidence.datasetId.length > 0
    && evidence.importId.length > 0
    && evidence.dimensionTargetId.length > 0
    && evidence.measureTargetId.length > 0
    && evidence.additive === true
    && evidence.observations.length > 0
    && evidence.observations.every((entry) => entry.group.trim().length > 0 && Number.isFinite(entry.value) && entry.value >= 0);
  const executionEligible = request.capabilityId === "NexoPareto"
    && NEXO_PARETO_ENGINE_IMPLEMENTED
    && observationsReady
    && evidenceRefs.length > 0
    && folded.every((item) => item === "engine-not-implemented");
  const reportedLimitations = executionEligible
    ? folded.filter((item) => item !== "engine-not-implemented")
    : folded;
  const referenceRefusal = reportedLimitations.some((item) =>
    item === "cross-workspace-object" ||
    item === "unknown-object" ||
    item === "stale-object" ||
    item === "object-outside-deck" ||
    item === "unauthorized-dataset" ||
    item === "deck-context-required" ||
    item === "unapproved-kpi" ||
    item === "kpi-without-object" ||
    item === "meaning-authority" ||
    item === "kpi-formula-authority" ||
    item === CAUSAL_INVESTIGATION_DEMO_NOTICE ||
    item === CAUSAL_INVESTIGATION_EXECUTIVE_NOTICE);
  const executionStatus: NexoFamilyExecutionStatus = executionEligible
    ? "admitted"
    : capability == null || capability.classification === "NOT IMPLEMENTED"
      ? "unsupported"
      : referenceRefusal
        ? "refused"
        : "limited";

  return Object.freeze({
    requestId: request.requestId,
    capabilityId: request.capabilityId,
    executionStatus,
    executionEligible,
    executionSucceeded: false as const,
    findings: Object.freeze([]) as readonly [],
    evidenceRefs,
    limitations: Object.freeze(reportedLimitations),
    missingDependencies: unique(executionEligible ? missingDependencies.filter((item) => item !== "analytical-engine") : missingDependencies),
    warnings: Object.freeze(warnings),
    recommendations: Object.freeze([]) as readonly [],
    approvesDecision: false as const,
    authorizesExecution: false as const,
    approvesKpi: false as const,
    changesMeaning: false as const,
    mutatesAuthoritativeDomain: false as const,
    synchronizationPerformed: false as const,
    provenance: capability,
  });
}

export function verifyNexoFamilyBoundary(): { readonly ok: true } {
  if (DTH_EXP_NEXO_FAMILY_BOUNDARY.calculatesKpi !== false) {
    throw new Error("NF-01 must not calculate KPIs");
  }
  if (DTH_EXP_NEXO_TIME_BOUNDARY.nexoTimeImplemented !== false) {
    throw new Error("NF-01 must not treat NexoTime as implemented");
  }
  for (const record of listNexoFamilyCapabilities()) {
    if (record.engineImplemented !== false || record.executionEligible !== false || record.calculatesKpi !== false) {
      throw new Error(`NF-01 capability ${record.capabilityId} is not an executable engine`);
    }
    if (record.synchronizationEnabled !== false) {
      throw new Error("NF-01 must not enable NexoSync");
    }
  }
  const sample = admitNexoFamilyAnalyticalRequest({
    requestId: "nf01-verify",
    capabilityId: "NexoBars",
    workspaceId: "nf01-verify",
  });
  if (sample.executionSucceeded !== false || sample.findings.length !== 0) {
    throw new Error("NF-01 must not report analytical success");
  }
  return Object.freeze({ ok: true as const });
}
