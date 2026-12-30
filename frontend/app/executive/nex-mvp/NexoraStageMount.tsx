"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { NexoraMVPPresentationState } from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import type {
  NexoraMVPAdvisorContextBridge,
  NexoraMVPStageInteractionPresentation,
} from "@/app/lib/nex-mvp/nexoraMVPObjectInteraction";
import type {
  NexoraMVPPresentationAvailableAction,
  NexoraMVPPresentationViewModel,
} from "@/app/lib/nex-mvp/nexoraMVPPresentationState";
import type { NexoraMVPSceneEnvironmentVisualState } from "@/app/lib/nex-mvp/nexoraMVPWorkspacePresentation";
import type { NexoraDecisionTheatreIconicObject } from "@/app/lib/decision-theatre/nexoraDecisionTheatreIconicProjection.ts";
import type { NexoraDecisionTheatreParticipantVisualPresentation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreVisualProjection.ts";
import type { NexoraDecisionTheatreAtmosphereProjection } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphere.ts";
import type { NexoraDecisionTheatreDataObjectStageProjection } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection.ts";
import type { NexoraDecisionTheatreObjectInvestigation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreObjectInvestigation.ts";
import type { NexoraDecisionTheatreInvestigationLevel } from "@/app/lib/decision-theatre/nexoraDecisionTheatreObjectInvestigation.ts";
import type { NexoraDecisionTheatreDecisionComparison } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionComparison.ts";
import type { NexoraDecisionTheatreComparisonLevel } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionComparison.ts";
import { resolveNexoraDecisionTheatreAtmosphereSwatch } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphereRendererTokens.ts";
import { Nexora3DExecutiveStage, type NexoraStageMenuSlotElements } from "./stage/Nexora3DExecutiveStage";
import type { CanonicalRelationshipInspection } from "./stage/NexoraStageDataObjectInspection";
import type { DecisionImpactAnalysis } from "@/app/lib/scene-org/decisionImpactPreview";
import type { NexoraDecisionTheatreDecisionCommitment } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionCommitment.ts";
import type { NexoraDecisionTheatreFoundation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreContract.ts";
import type { NexoraVisualView } from "@/app/lib/director/nexoraVisualIntelligence.ts";
import type { NexoraDecisionTheatreExecutionReadiness } from "@/app/lib/decision-theatre/nexoraDecisionTheatreExecutionReadiness.ts";
import type { NexoraDecisionTheatreLiveExecution } from "@/app/lib/decision-theatre/nexoraDecisionTheatreLiveExecution.ts";
import type { NexoraDecisionTheatreOutcomeObservation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreOutcomeObservation.ts";
import type { NexoraDecisionTheatreLearningReassessment } from "@/app/lib/decision-theatre/nexoraDecisionTheatreLearningReassessment.ts";
import { NexoraStageDataObjectInspection } from "./stage/NexoraStageDataObjectInspection";
import {
  projectStageProdContextualVisuals,
  projectStageProdDirectorComposition,
  projectStageProdLiveFoundation,
  projectStageProdInteractiveDisclosure,
  resolveStageProdOverlayPlacement,
  type StageProdLiveFoundationProjection,
} from "@/app/lib/stage-prod/stageProdPublicIndex";
import type { ManagementLevelSpatialComposition } from "@/app/lib/nmi/nmiManagementLevelSpatialContract.ts";
import { resolveNexoraLiveStageDthExpSpatial } from "./resolveNexoraLiveStageDthExpSpatial";
import { StageCardWindowFrame } from "./stage/StageCardWindowFrame";
import {
  closeStageCard,
  focusStageCard,
  maximizeStageCard,
  minimizeStageCard,
  moveStageCard,
  openStageCard,
  placeStageCardsClearOfChart,
  reconcileStageCardViewport,
  restoreStageCard,
  retainStageCards,
  type StageCardViewport,
  type StageCardWindow,
} from "@/app/lib/stage-prod/stageCardWindow";

type Props = {
  readonly liveFoundation?: StageProdLiveFoundationProjection | null;
  readonly workspaceLabel: string;
  readonly interaction: NexoraMVPStageInteractionPresentation;
  readonly managementLevelSpatial?: ManagementLevelSpatialComposition | null;
  readonly environment: NexoraMVPSceneEnvironmentVisualState;
  readonly presentationViewModel: NexoraMVPPresentationViewModel;
  readonly advisorBridge: NexoraMVPAdvisorContextBridge;
  readonly onSelectSubject: (subjectId: string | null) => void;
  readonly onStepBack: () => void;
  readonly onStepForward?: () => void;
  readonly onNavigateTrailIndex?: (index: number) => void;
  readonly onOverview: () => void;
  readonly onPresentationStateChange: (
    state: NexoraMVPPresentationState,
  ) => void;
  readonly onPresentationAction: (
    action: NexoraMVPPresentationAvailableAction,
  ) => void;
  readonly iconicObjects?: readonly NexoraDecisionTheatreIconicObject[];
  readonly visualPresentations?: Readonly<
    Record<string, NexoraDecisionTheatreParticipantVisualPresentation>
  >;
  readonly visualGrammarVersion?: string;
  readonly visualClaimCount?: number;
  readonly warRoomAtmosphere?: NexoraDecisionTheatreAtmosphereProjection | null;
  readonly sceneIntentKind?: string | null;
  readonly sceneScriptId?: string | null;
  readonly theatreComposition?: NexoraDecisionTheatreFoundation | null;
  readonly requestedVisual?: NexoraVisualView | null;
  readonly paretoPresentation?: import("@/app/lib/director/nexoParetoDirectorPresentation").NexoParetoDirectorPresentation | null;
  readonly analyticalChartPresentation?: import("@/app/lib/nexo-family/nexoFamilyChartPresentation").NexoFamilyChartPresentation | null;
  readonly paretoWorkspaceId?: string | null;
  readonly paretoDeckId?: string | null;
  readonly onDismissVisual?: () => void;
  readonly objectInvestigation?: NexoraDecisionTheatreObjectInvestigation | null;
  readonly investigationVisible?: boolean;
  readonly onInvestigationLevelChange?: (level: NexoraDecisionTheatreInvestigationLevel) => void;
  readonly onCloseInvestigation?: () => void;
  readonly onAskInvestigationQuestion?: (question: string) => void;
  readonly onOpenInvestigationInRight?: (input: {
    readonly canonicalId: string;
    readonly label: string;
  }) => void;
  readonly decisionComparison?: NexoraDecisionTheatreDecisionComparison | null;
  readonly onComparisonLevelChange?: (level: NexoraDecisionTheatreComparisonLevel) => void;
  readonly onReviewDecision?: () => void;
  readonly decisionCommitment?: NexoraDecisionTheatreDecisionCommitment | null;
  readonly onCancelDecisionReview?: () => void;
  readonly onChangeDecisionCandidate?: (candidateId: string) => void;
  readonly onCommitDecision?: () => void;
  readonly executionReadiness?: NexoraDecisionTheatreExecutionReadiness | null;
  readonly liveExecution?: NexoraDecisionTheatreLiveExecution | null;
  readonly outcomeObservation?: NexoraDecisionTheatreOutcomeObservation | null;
  readonly learningReassessment?: NexoraDecisionTheatreLearningReassessment | null;
  readonly onRequestStartExecution?: () => void;
  readonly onShowDecisionHistory?: () => void;
  readonly dataObjectStage: NexoraDecisionTheatreDataObjectStageProjection;
  readonly showDataSources?: boolean;
  readonly hiddenDataSourceCount?: number;
  readonly onShowDataSourcesChange?: (visible: boolean) => void;
  readonly onSelectDataObject: (dataObjectId: string) => void;
  readonly onRepositionDataObject?: (
    dataObjectId: string,
    position: { x: number; y: number; z: 0 },
  ) => boolean;
  readonly spatialEpoch?: string;
  readonly solarLayout?: import("@/app/lib/scene-org/organizationalSolarView").OrganizationalSolarLayout | null;
  readonly decisionSolarLayout?: import("@/app/lib/scene-org/decisionSolarProjection").DecisionSolarLayout | null;
  readonly relationshipInspection?: CanonicalRelationshipInspection | null;
  readonly topologyInspection?: import("./stage/NexoraStageDataObjectInspection").NexoraStageTopologyInspection | null;
  readonly impactAnalysis?: DecisionImpactAnalysis | null;
  readonly onAnalyzeImpact?: (decisionId: string) => void;
  readonly onIncreaseImpactDepth?: () => void;
  readonly onRemoveDataObjectFromStage: (dataObjectId: string) => void;
  readonly onOpenDataRail: (sourceId?: string) => void;
  readonly onViewObjectKpis?: (canonicalObjectId: string) => void;
  readonly onAskDataObject: (question: string, reference?: import("@/app/lib/manager-object/nexoraSubjectReference").NexoraRuntimeSubjectReference) => void;
  readonly backGuidedAttentionCue?: "SOFT_HALO" | "EMPHASIS" | null;
  /** STAGE-VISIBILITY:FIX1 — Detail Workspace owns the surface when false. */
  readonly stageSurfaceActive?: boolean;
  readonly menuSlots?: NexoraStageMenuSlotElements;
};

/**
 * Stage mount boundary — hosts Stage + interaction + presentation depth.
 */
export function NexoraStageMount({
  liveFoundation = null,
  workspaceLabel,
  interaction,
  managementLevelSpatial = null,
  environment,
  presentationViewModel,
  advisorBridge,
  onSelectSubject,
  onStepBack,
  onStepForward,
  onNavigateTrailIndex,
  onOverview,
  onPresentationStateChange,
  onPresentationAction,
  iconicObjects = [],
  visualPresentations = {},
  visualGrammarVersion = "1.0.0",
  visualClaimCount = 0,
  warRoomAtmosphere = null,
  sceneIntentKind = null,
  sceneScriptId = null,
  theatreComposition = null,
  requestedVisual = null,
  paretoPresentation = null,
  analyticalChartPresentation = null,
  paretoWorkspaceId = null,
  paretoDeckId = null,
  onDismissVisual,
  objectInvestigation = null,
  investigationVisible = true,
  onAskInvestigationQuestion,
  decisionComparison = null,
  onComparisonLevelChange,
  onReviewDecision,
  decisionCommitment = null,
  executionReadiness = null,
  liveExecution = null,
  outcomeObservation = null,
  learningReassessment = null,
  dataObjectStage,
  showDataSources = true,
  hiddenDataSourceCount = 0,
  onShowDataSourcesChange,
  onSelectDataObject,
  onRepositionDataObject,
  spatialEpoch,
  solarLayout = null,
  decisionSolarLayout = null,
  relationshipInspection = null,
  topologyInspection = null,
  impactAnalysis = null,
  onAnalyzeImpact,
  onIncreaseImpactDepth,
  onRemoveDataObjectFromStage,
  onOpenDataRail,
  onViewObjectKpis,
  onAskDataObject,
  backGuidedAttentionCue = null,
  stageSurfaceActive = true,
  menuSlots,
}: Props) {
  const dthExpSpatial = useMemo(
    () => resolveNexoraLiveStageDthExpSpatial(theatreComposition),
    [theatreComposition],
  );
  const foundation =
    liveFoundation ??
    projectStageProdLiveFoundation({
      focusedCanonicalObjectId: interaction.focusedSubjectId ?? null,
      conversationalReferentId: advisorBridge.advisorSubjectId ?? null,
    });
  const atmosphereMode = warRoomAtmosphere?.mode ?? "none";
  const atmosphereIntensity = warRoomAtmosphere?.intensity ?? "none";
  const cardScope = spatialEpoch ?? "";
  const participantIds = dataObjectStage.participants.map((entry) => entry.dataObject.id).join("\0");
  const selectedDataObjectId = dataObjectStage.diagnostics.selectedDataObjectId;
  const [cards, setCards] = useState<readonly StageCardWindow[]>([]);
  const stageRegionRef = useRef<HTMLDivElement | null>(null);
  const chartHeldCardIds = useRef<ReadonlySet<string>>(new Set());
  const [viewport, setViewport] = useState<StageCardViewport>(Object.freeze({ width: 1280, height: 800 }));
  const chartOpen = paretoPresentation != null || analyticalChartPresentation != null;
  useEffect(() => {
    setCards((current) => {
      if (!chartOpen) {
        if (chartHeldCardIds.current.size === 0) return current;
        const held = chartHeldCardIds.current;
        chartHeldCardIds.current = new Set();
        return current.map((card) => held.has(card.cardId) && card.status === "minimized"
          ? Object.freeze({ ...card, status: "normal" as const, position: card.normalPosition })
          : card);
      }
      const placed = placeStageCardsClearOfChart(current, viewport, true);
      if (placed === current) return current;
      const held = new Set(chartHeldCardIds.current);
      for (const card of placed) {
        const before = current.find((item) => item.cardId === card.cardId);
        if (before && before.status !== "minimized" && card.status === "minimized") held.add(card.cardId);
      }
      chartHeldCardIds.current = held;
      return placed;
    });
  }, [cards, chartOpen, viewport]);
  useEffect(() => {
    const node = stageRegionRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      const next = Object.freeze({
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
      });
      setViewport((current) => current.width === next.width && current.height === next.height ? current : next);
      setCards((cards) => reconcileStageCardViewport(cards, next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const [trackedScope, setTrackedScope] = useState(cardScope);
  const [trackedParticipants, setTrackedParticipants] = useState(participantIds);
  const [trackedSelection, setTrackedSelection] = useState<string | null>(selectedDataObjectId);
  if (cardScope !== trackedScope || participantIds !== trackedParticipants) {
    setTrackedScope(cardScope);
    setTrackedParticipants(participantIds);
    setTrackedSelection(selectedDataObjectId);
    const objectIds = participantIds.length === 0 ? [] : participantIds.split("\0");
    setCards((current) => retainStageCards(current, { scopeKey: cardScope, objectIds }));
  } else if (selectedDataObjectId !== trackedSelection) {
    setTrackedSelection(selectedDataObjectId);
    setCards((current) => current.map((card) => (
      card.open && card.objectId !== selectedDataObjectId
        ? Object.freeze({ ...card, open: false })
        : card
    )));
  }
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setCards((current) => current.map((card) => (
        card.open ? Object.freeze({ ...card, open: false }) : card
      )));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  const selectDataObject = (dataObjectId: string) => {
    onSelectDataObject(dataObjectId);
    setCards((current) => current.map((card) => (
      card.open && card.objectId !== dataObjectId
        ? Object.freeze({ ...card, open: false })
        : card
    )));
  };
  const inspectDataObject = (dataObjectId: string) => {
    onSelectDataObject(dataObjectId);
    setCards((current) => openStageCard(current, { scopeKey: cardScope, objectId: dataObjectId }));
  };
  const atmosphereTransition = warRoomAtmosphere?.transitionToken ?? "atmosphere-hold";
  const swatch = resolveNexoraDecisionTheatreAtmosphereSwatch(atmosphereMode);
  const selectedCanonicalObjectId =
    interaction.selectedSubjectId ?? interaction.focusedSubjectId ?? null;
  const disclosureComposition = projectStageProdDirectorComposition({
    presentation: interaction,
    theatre: theatreComposition,
    spatial: dthExpSpatial,
  });
  const disclosure = projectStageProdInteractiveDisclosure({
    selectedCanonicalObjectId,
    visibleCanonicalObjectIds: disclosureComposition.canonicalObjectIds,
    investigation: objectInvestigation,
    disclosureVisible: investigationVisible,
  });
  const overlayPlacement = useMemo(() => {
    const visuals = projectStageProdContextualVisuals({
      theatre: theatreComposition,
      composition: disclosureComposition,
      requestedVisual,
      focalSubjectId:
        interaction.focusedSubjectId ?? interaction.selectedSubjectId ?? null,
    });
    return resolveStageProdOverlayPlacement({
      investigation: false,
      comparison:
        decisionComparison != null && decisionCommitment == null,
      report:
        presentationViewModel.showReportSurface &&
        presentationViewModel.subjectId != null,
      operation: presentationViewModel.showOperationSurface,
      chart: visuals.specs.some(
        (spec) =>
          spec.family === "TREND" ||
          spec.family === "COMPARISON" ||
          spec.family === "STATUS_CARD",
      ),
    });
  }, [
    decisionCommitment,
    decisionComparison,
    disclosureComposition,
    interaction.focusedSubjectId,
    interaction.selectedSubjectId,
    presentationViewModel.showOperationSurface,
    presentationViewModel.showReportSurface,
    presentationViewModel.subjectId,
    requestedVisual,
    theatreComposition,
  ]);
  return (
    <div
      data-testid="nexora-stage-mount"
      data-stage-overlay-placement={overlayPlacement.identity}
      data-stage-prod-live={foundation.identity}
      data-stage-prod-status={foundation.status}
      data-stage-prod-host={foundation.host}
      data-stage-prod-degraded={foundation.degraded ? "true" : "false"}
      data-stage-prod-object-id={
        foundation.identities.focusedCanonicalObjectId ?? "none"
      }
      data-stage-prod-scene-intent={
        foundation.identities.theatreSceneIntentKind ?? "none"
      }
      data-stage-prod-director-intent={
        foundation.identities.directorIntent ?? "none"
      }
      data-stage-prod-referent-id={
        foundation.identities.conversationalReferentId ?? "none"
      }
      data-stage-prod-writes="false"
      data-stage-prod-disclosure={disclosure.identity}
      data-stage-prod-disclosure-status={disclosure.status}
      data-stage-prod-disclosed-object-id={
        disclosure.canonicalObjectId ?? "none"
      }
      data-stage-prod-disclosure-writes="false"
      data-stage-prod-disclosure-label-lookup="false"
      data-mvp-surface="stage"
      data-environment-intent={interaction.scene.environmentIntent}
      data-environment-treatment={environment.objectSurfaceTreatment}
      data-presentation-state={interaction.scene.presentationState}
      data-selected-object={interaction.selectedSubjectId ?? "none"}
      data-focused-object={interaction.focusedSubjectId ?? "none"}
      data-interaction-mode={interaction.mode}
      data-theatre-visual-language="executive-and-iconic"
      data-theatre-iconic-count={String(iconicObjects.length)}
      data-nexograph-grammar-version={visualGrammarVersion}
      data-nexograph-supported="true"
      data-nexograph-claim-count={String(visualClaimCount)}
      data-nexograph-atmosphere={atmosphereMode}
      data-nexograph-atmosphere-intensity={atmosphereIntensity}
      data-nexograph-atmosphere-transition={atmosphereTransition}
      data-nexograph-atmosphere-token={swatch.token}
      data-nexograph-legend-visible="false"
      data-theatre-scene-intent={sceneIntentKind ?? "none"}
      data-theatre-scene-script-id={sceneScriptId ?? "none"}
      data-stage-prod-composition-source={
        theatreComposition?.sceneScript.identity ?? "none"
      }
      data-stage-data-object-count={String(dataObjectStage.participants.length)}
      data-stage-data-object-ids={dataObjectStage.diagnostics.dataObjectIds.join(",") || "none"}
      data-stage-data-object-selected={dataObjectStage.diagnostics.selectedDataObjectId ?? "none"}
      data-stage-data-object-director={dataObjectStage.identity}
      data-stage-data-object-relationship-ids={dataObjectStage.diagnostics.relationshipIds.join(",") || "none"}
      data-stage-data-object-business-focus={dataObjectStage.diagnostics.businessFocusId ?? "none"}
      data-stage-data-object-projection-only="true"
      data-theatre-investigation-object-id={objectInvestigation?.objectId ?? "none"}
      data-theatre-investigation-object-type={objectInvestigation?.canonicalObjectType ?? "none"}
      data-theatre-investigation-level={
        objectInvestigation == null
          ? "none"
          : investigationVisible
            ? objectInvestigation.level
            : "closed"
      }
      data-nex-stage-card-role={objectInvestigation?.presentationRole ?? "none"}
      data-nex-stage-card-provenance={objectInvestigation?.catalogProvenance ?? "none"}
      data-nex-stage-card-status-source={objectInvestigation?.statusSource ?? "none"}
      data-nex-stage-card-evidence={objectInvestigation?.evidenceApplicability ?? "none"}
      data-nex-stage-card-relationships={objectInvestigation?.relationshipApplicability ?? "none"}
      data-theatre-comparison-id={decisionComparison?.comparisonId ?? "none"}
      data-theatre-comparison-candidate-count={String(decisionComparison?.candidateIds.length ?? 0)}
      data-theatre-comparison-level={decisionComparison?.level ?? "none"}
      data-theatre-comparison-active-candidate={decisionComparison?.activeCandidateId ?? "none"}
      data-theatre-decision-commitment-id={decisionCommitment?.commitmentId ?? "none"}
      data-theatre-decision-candidate-id={decisionCommitment?.candidateId ?? "none"}
      data-theatre-decision-state={decisionCommitment?.state ?? "none"}
      data-theatre-decision-authoritative-id={decisionCommitment?.authoritativeDecisionId ?? "none"}
      data-theatre-execution-readiness={executionReadiness?.readiness ?? "none"}
      data-theatre-execution-readiness-id={executionReadiness?.readinessId ?? "none"}
      data-theatre-execution-decision-id={
        liveExecution?.decisionId ?? executionReadiness?.decisionId ?? "none"
      }
      data-theatre-execution-id={liveExecution?.executionId ?? executionReadiness?.executionId ?? "none"}
      data-theatre-live-execution-state={liveExecution?.state ?? "none"}
      data-theatre-live-execution-id={liveExecution?.liveExecutionId ?? "none"}
      data-theatre-live-execution-canonical={liveExecution?.canonicalStatus ?? "none"}
      data-theatre-outcome-observation-state={outcomeObservation?.state ?? "none"}
      data-theatre-outcome-observation-id={outcomeObservation?.outcomeObservationId ?? "none"}
      data-theatre-outcome-id={outcomeObservation?.outcomeId ?? "none"}
      data-theatre-outcome-execution-id={outcomeObservation?.executionId ?? "none"}
      data-theatre-learning-state={learningReassessment?.state ?? "none"}
      data-theatre-learning-id={learningReassessment?.learningReassessmentId ?? "none"}
      data-theatre-reassessment-state={learningReassessment?.reassessmentState ?? "none"}
      data-theatre-learning-durable={learningReassessment == null ? "none" : "false"}
      role="region"
      aria-label="Executive Stage"
      aria-hidden={stageSurfaceActive ? undefined : true}
      data-stage-surface-active={stageSurfaceActive ? "true" : "false"}
      ref={stageRegionRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        isolation: "isolate",
        containerType: "size",
        zIndex: 0,
        visibility: stageSurfaceActive ? "visible" : "hidden",
        pointerEvents: stageSurfaceActive ? "auto" : "none",
      }}
    >
      <Nexora3DExecutiveStage
        workspaceLabel={workspaceLabel}
        interaction={interaction}
        managementLevelSpatial={managementLevelSpatial}
        environment={environment}
        presentationViewModel={presentationViewModel}
        advisorBridge={advisorBridge}
        onSelectSubject={onSelectSubject}
        onStepBack={onStepBack}
        onStepForward={onStepForward}
        onNavigateTrailIndex={onNavigateTrailIndex}
        onOverview={onOverview}
        onPresentationStateChange={onPresentationStateChange}
        onPresentationAction={onPresentationAction}
        iconicObjects={iconicObjects}
        visualPresentations={visualPresentations}
        atmosphereMode={atmosphereMode}
        warRoomAtmosphere={warRoomAtmosphere}
        theatreComposition={theatreComposition}
        dthExpSpatial={dthExpSpatial}
        requestedVisual={requestedVisual}
        paretoPresentation={paretoPresentation}
        analyticalChartPresentation={analyticalChartPresentation}
        paretoWorkspaceId={paretoWorkspaceId}
        paretoDeckId={paretoDeckId}
        overlayPlacement={overlayPlacement}
        decisionComparison={decisionComparison}
        decisionCommitment={decisionCommitment}
        onComparisonLevelChange={onComparisonLevelChange}
        onAskComparisonQuestion={onAskInvestigationQuestion}
        onReviewDecision={onReviewDecision}
        onDismissVisual={onDismissVisual}
        dataObjectStage={dataObjectStage}
        showDataSources={showDataSources}
        hiddenDataSourceCount={hiddenDataSourceCount}
        onShowDataSourcesChange={onShowDataSourcesChange}
        onSelectDataObject={selectDataObject}
        onRepositionDataObject={onRepositionDataObject}
        spatialEpoch={spatialEpoch}
        solarLayout={solarLayout}
        decisionSolarLayout={decisionSolarLayout}
        backGuidedAttentionCue={backGuidedAttentionCue}
        menuSlots={menuSlots}
      />
      {selectedDataObjectId ? (
        <div
          data-testid="nexora-stage-object-actions"
          style={{
            position: "absolute",
            left: 12,
            bottom: 12,
            zIndex: 4,
            display: "flex",
            gap: "0.35rem",
            pointerEvents: "auto",
          }}
        >
          <button
            type="button"
            data-testid="nexora-stage-action-details"
            onClick={() => inspectDataObject(selectedDataObjectId)}
            style={{
              border: "1px solid var(--nx-border)",
              borderRadius: "0.35rem",
              background: "var(--nx-bg-hud)",
              color: "var(--nx-text)",
              font: "inherit",
              fontSize: "0.78rem",
              padding: "0.3rem 0.55rem",
              cursor: "pointer",
            }}
          >
            View Details
          </button>
        </div>
      ) : null}
      <div
        data-testid="nexora-stage-card-layer"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <style>{`
          @container (max-width: 36rem) {
            [data-testid="nexora-stage-card-layer"] {
              display: flex;
              flex-direction: column;
              align-items: stretch;
              gap: 0.5rem;
              overflow: auto;
              padding: 0.5rem;
              box-sizing: border-box;
            }
            [data-testid="nexora-stage-card-window"] {
              position: relative !important;
              left: auto !important;
              top: auto !important;
              right: auto !important;
              width: 100% !important;
              max-width: 100%;
              max-height: 18rem;
              flex: 0 0 auto;
              pointer-events: auto;
            }
          }
        `}</style>
      {cards.filter((card) => card.open).map((card) => {
        const participant = dataObjectStage.participants.find((entry) => entry.dataObject.id === card.objectId);
        if (!participant) return null;
        const selected = card.objectId === selectedDataObjectId;
        return (
          <StageCardWindowFrame
            key={card.cardId}
            cardId={card.cardId}
            objectId={card.objectId}
            scopeKey={card.scopeKey}
            title={participant.dataObject.label}
            status={card.status}
            position={card.position}
            zIndex={card.zIndex}
            onMinimize={() => setCards((current) => minimizeStageCard(current, card.cardId))}
            onMaximize={() => setCards((current) => maximizeStageCard(current, card.cardId))}
            onRestore={() => setCards((current) => restoreStageCard(current, card.cardId))}
            onClose={() => setCards((current) => closeStageCard(current, card.cardId))}
            onFocus={() => setCards((current) => focusStageCard(current, card.cardId))}
            onMove={(position) => setCards((current) => moveStageCard(current, card.cardId, position, viewport))}
            onNudge={(dx, dy) => setCards((current) => moveStageCard(current, card.cardId, { x: card.position.x + dx, y: card.position.y + dy }, viewport))}
          >
            <NexoraStageDataObjectInspection
              dataObject={participant.dataObject}
              onRemoveFromStage={onRemoveDataObjectFromStage}
              onOpenDataRail={onOpenDataRail}
              onViewObjectKpis={onViewObjectKpis}
              onAskNexora={onAskDataObject}
              relationshipInspection={selected ? relationshipInspection : null}
              topologyInspection={selected ? topologyInspection : null}
              impactAnalysis={selected ? impactAnalysis : null}
              onAnalyzeImpact={onAnalyzeImpact}
              onIncreaseImpactDepth={onIncreaseImpactDepth}
              onInspectImpactObject={selectDataObject}
            />
          </StageCardWindowFrame>
        );
      })}
      </div>
    </div>
  );
}
