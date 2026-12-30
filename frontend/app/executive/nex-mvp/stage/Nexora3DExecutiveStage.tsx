"use client";

import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
  type CSSProperties,
} from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { getNexora3DExecutiveStageIdentity } from "@/app/lib/nex-mvp/nexora3DExecutiveStage";
import {
  classifyDeckStageParticipant,
  formatStageInventoryReadout,
  summarizeStageInventory,
  isNexoraMvpStageBodyPhysicallyPresent,
  resolveNexoraMvpStagePopulationSnapshot,
} from "@/app/lib/nex-mvp/nexoraMvpComposedPopulation";
import {
  getDefaultNexoraMVPObjectInteractionCatalog,
  type NexoraMVPAdvisorContextBridge,
  type NexoraMVPStageInteractionPresentation,
} from "@/app/lib/nex-mvp/nexoraMVPObjectInteraction";
import {
  explainNexoraMVPStagePresentationDepth,
  type NexoraMVPPresentationAvailableAction,
  type NexoraMVPPresentationViewModel,
} from "@/app/lib/nex-mvp/nexoraMVPPresentationState";
/*
 * Presentation state is resolved upstream. This component only renders it and
 * exposes bounded certification metadata.
 */
import type { NexoraMVPPresentationState } from "@/app/lib/nex-mvp/nexoraMVPApplicationFoundation";
import type { NexoraMVPSceneEnvironmentVisualState } from "@/app/lib/nex-mvp/nexoraMVPWorkspacePresentation";
import type { NexoraDecisionTheatreIconicObject } from "@/app/lib/decision-theatre/nexoraDecisionTheatreIconicProjection.ts";
import type { NexoraDecisionTheatreParticipantVisualPresentation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreVisualProjection.ts";
import { NexoraDecisionTheatreIconicSatellite } from "./NexoraDecisionTheatreIconicSatellites";
import type { NexoraDecisionTheatreAtmosphereMode } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphere.ts";
import { NEXORA_DECISION_THEATRE_ATMOSPHERE_MODES } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphere.ts";
import type { NexoraDecisionTheatreAtmosphereProjection } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphere.ts";
import type { NexoraDecisionTheatreFoundation } from "@/app/lib/decision-theatre/nexoraDecisionTheatreContract.ts";
import type { NexoraDecisionTheatreDecisionComparison } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionComparison.ts";
import type { NexoraDecisionTheatreComparisonLevel } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionComparison.ts";
import type { NexoraDecisionTheatreDecisionCommitment } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDecisionCommitment.ts";
import type { DthExpSpatialLayoutProjection } from "@/app/lib/dth-exp/dthExpSpatialLayoutContract.ts";
import type { ManagementLevelSpatialComposition } from "@/app/lib/nmi/nmiManagementLevelSpatialContract.ts";
import { applyManagementLevelSpatialToStagePresentation } from "@/app/lib/nmi/nmiLiveManagementLevelStageAdapter.ts";
import { projectStageProdDirectorComposition } from "@/app/lib/stage-prod/stageProdDirectorComposition.ts";
import {
  applyExecutiveOvsIsometricPlacementToStagePresentation,
  getExecutiveOvsIsometricTheatreObservability,
  projectExecutiveOvsIsometricTheatreVisual,
} from "@/app/lib/spatial-presentation/executiveOvsIsometricTheatreVisual";
import { projectStageProdContextualVisuals } from "@/app/lib/stage-prod/stageProdVisualSpecification.ts";
import {
  resolveStageProdOverlayPlacement,
  type StageProdOverlayPlacement,
} from "@/app/lib/stage-prod/stageProdOverlayPlacement.ts";
import type { NexoraVisualView } from "@/app/lib/director/nexoraVisualIntelligence.ts";
import type { NexoParetoDirectorPresentation } from "@/app/lib/director/nexoParetoDirectorPresentation.ts";
import type { NexoFamilyChartPresentation } from "@/app/lib/nexo-family/nexoFamilyChartPresentation.ts";
import { NexoraParetoDirectorSurface } from "./NexoraParetoVisualView";
import { NexoraAnalyticalDirectorSurface } from "./NexoraAnalyticalVisualView";
import { NexoraStageContextualVisual } from "./NexoraStageContextualVisual";
import { NexoraStagePerformanceProbe } from "./NexoraStagePerformanceProbe";
import { useExecutiveStageSafeViewportInsets } from "./useExecutiveStageSafeViewportInsets";
import {
  deriveExecutiveStageSafeSceneBounds,
  resolveExecutiveStageSafeViewportCameraFit,
} from "@/app/lib/spatial-presentation/executiveStageSafeViewportCameraFit";
import { projectStageProdObjectMotion } from "@/app/lib/stage-prod/stageProdObjectMotion.ts";
import {
  projectNexoraDecisionTheatreDataObjectsToStage,
  resolveDataObjectStageCaption,
  type NexoraDecisionTheatreDataObjectStageProjection,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection.ts";
import { resolveNexoraDecisionTheatreAtmosphereSwatch } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAtmosphereRendererTokens.ts";
import { dataObjectGroupScale } from "@/app/lib/decision-theatre/stageCaptionScreenPlacement";
import {
  applyExecutiveStageFixedCameraToStagePresentation,
  getNexoraMVPExecutiveStage2DFixedCameraObservability,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DFixedCamera";
import {
  applyExecutiveStage2DTopologyPlaneToStagePresentation,
  getNexoraMVPExecutiveStage2DTopologyPlaneObservability,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DTopologyPlane";
import {
  applyExecutiveStage2DTopologyRecompositionToStagePresentation,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DTopologyRecomposition";
import { applyExecutiveStageObjectLabelTerritoryToStagePresentation } from "@/app/lib/nex-mvp/nexoraMVPExecutiveStageObjectLabelTerritory";
import { resolveExecutiveStageSharedCaptionBox } from "@/app/lib/spatial-presentation/executiveStageObjectLabelTerritory";
import {
  getNexoraMVPExecutiveStage2DReadabilityObservability,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveStage2DTopologyReadability";
import { getExecutiveStage2DNavigationTrailObservability } from "@/app/lib/spatial-presentation/executiveStage2DNavigationTrail";
import {
  getExecutiveStage2DNavigationContextObservability,
  resolveExecutiveStage2DNavigationBreadcrumbWindow,
  createEmptyExecutiveStage2DScopedNavigationTrail,
} from "@/app/lib/spatial-presentation/executiveStage2DNavigationContext";
import {
  certifyExecutiveStage2DAnchorScreenCenter,
  getExecutiveStage2DVisualCertificationObservability,
} from "@/app/lib/spatial-presentation/executiveStage2DVisualCertification";
import {
  getExecutiveStageDeepZVisualEnvironmentObservability,
  isExecutiveStageDeepZEnvironmentEnabled,
} from "@/app/lib/spatial-presentation/executiveStageDeepZVisualEnvironment";
import {
  getExecutiveObject3DGeometryObservability,
  isExecutiveObject3DGeometryEnabled,
} from "@/app/lib/spatial-presentation/executiveObject3DGeometry";
import {
  getExecutive3DObjectVisualObservability,
  isExecutive3DObjectVisualEnabled,
} from "@/app/lib/spatial-presentation/executive3DObjectVisualProfile";
import {
  getExecutiveOvsObjectVisualLanguageIdentity,
  getExecutiveOvsObjectVisualLanguageObservability,
  isExecutiveOvsObjectVisualLanguageEnabled,
} from "@/app/lib/spatial-presentation/executiveOvsObjectVisualLanguage";
import { projectExecutiveOvsObjectKindHandoff } from "@/app/lib/spatial-presentation/projectExecutiveOvsObjectKindHandoff.ts";
import {
  getExecutive3DObjectFaceSymbologyObservability,
  isExecutive3DObjectSurfaceEnabled,
} from "@/app/lib/spatial-presentation/executive3DObjectFaceSymbology";
import {
  getExecutive3DObjectPremiumFormObservability,
  isExecutive3DObjectFormOnlyMode,
  isExecutive3DObjectPremiumFormEnabled,
  isExecutive3DObjectSymbolVisible,
  isExecutive3DObjectTerritoryVisible,
  bumpExecutive3DObjectFormRuntime,
} from "@/app/lib/spatial-presentation/executive3DObjectPremiumForm";
import {
  EXECUTIVE_STAGE_MOTION,
  getExecutiveStageMotionIdentity,
} from "@/app/lib/spatial-presentation/executiveStageMotion";
import {
  getExecutiveObjectPresenceIdentity,
  getExecutiveObjectPresenceObservability,
  isExecutiveObjectPresenceV2Enabled,
  syncExecutiveObjectPresenceV2FromEnvironment,
} from "@/app/lib/spatial-presentation/executiveObjectPresenceIdentity";
import {
  getExecutiveObjectLabelRelationshipGrammarIdentity,
  getExecutiveObjectLabelRelationshipObservability,
} from "@/app/lib/spatial-presentation/executiveObjectLabelRelationshipGrammar";
import {
  getExecutiveStageVisualBalanceIdentity,
  getExecutiveStageVisualBalanceObservability,
  mapNeighborhoodClassToVisualRole,
  resolveExecutiveStageVisualBalance,
} from "@/app/lib/spatial-presentation/executiveStageVisualBalance";
import {
  getExecutiveStageReservedRegionContainmentIdentity,
  getExecutiveStageReservedRegionContainmentObservability,
} from "@/app/lib/spatial-presentation/executiveStageReservedRegionContainment";
import {
  buildExecutiveStageProductivityObservability,
  EXECUTIVE_STAGE_PRODUCTIVITY_REGIONS,
  getExecutiveStageProductivityContractIdentity,
  resolveExecutiveStageDisclosure,
} from "@/app/lib/spatial-presentation/executiveStageProductivityContract";
import {
  EXECUTIVE_THREAD_COLLAPSE_CONTROL_SURFACE,
  EXECUTIVE_THREAD_GATEWAY_FOOTPRINT,
  getExecutiveThreadCollapseControlPlacementIdentity,
  getExecutiveThreadExpansionIdentity,
  getExecutiveThreadExpansionObservability,
  getExecutiveThreadGatewayDiscoverabilityIdentity,
  isExecutiveThreadControlNode,
  isExecutiveThreadDiscoverableGatewayNode,
  isExecutiveThreadQuietCollapseNode,
  measureExecutiveThreadGatewayContainment,
  measureExecutiveThreadGatewayObjectOverlap,
} from "@/app/lib/spatial-presentation/executiveThreadExpansion";
import {
  getExecutiveStageObjectLabelTerritoryIdentity,
  getExecutiveStageObjectLabelObservability,
} from "@/app/lib/spatial-presentation/executiveStageObjectLabelTerritory";
import { EXECUTIVE_STAGE_2D_VISUAL_FOOTPRINT } from "@/app/lib/spatial-presentation/executiveStage2DHardSeparation";
import { captureExecutiveFocusLayoutAuthoritySnapshot } from "@/app/lib/spatial-presentation/executiveFocusLayoutAuthorityTrace";
import {
  createExecutive2DPosition,
  mapExecutive2DPositionToRenderWorld,
} from "@/app/lib/spatial-presentation/executivePresentationPlaneFoundation";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import { NexoraPresentationStateSelector } from "../presentation/NexoraPresentationStateSelector";
import { NexoraSubjectOperation } from "../presentation/NexoraSubjectOperation";
import { NexoraSubjectReport } from "../presentation/NexoraSubjectReport";
import { NexoraDecisionTheatreComparisonSurface } from "./NexoraDecisionTheatreComparisonSurface";
import { NexoraStageInteractionBreadcrumb } from "./NexoraStageInteractionBreadcrumb";
import { NexoraStageRenderedBoundsTruthOverlay } from "./NexoraStageRenderedBoundsTruthOverlay";

const NexoraStageCanvas = dynamic(
  () =>
    import("./NexoraStageCanvas").then((module) => module.NexoraStageCanvas),
  {
    ssr: false,
    loading: () => <StageLoadingState />,
  },
);

export type NexoraStageMenuSlotElements = {
  readonly onStage: HTMLElement | null;
  readonly navigation: HTMLElement | null;
};

const EMPTY_STAGE_MENU_SLOTS: NexoraStageMenuSlotElements = {
  onStage: null,
  navigation: null,
};

export type Nexora3DExecutiveStageProps = {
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
  readonly atmosphereMode?: string;
  readonly warRoomAtmosphere?: NexoraDecisionTheatreAtmosphereProjection | null;
  readonly theatreComposition?: NexoraDecisionTheatreFoundation | null;
  readonly dthExpSpatial?: DthExpSpatialLayoutProjection | null;
  readonly requestedVisual?: NexoraVisualView | null;
  readonly paretoPresentation?: NexoParetoDirectorPresentation | null;
  readonly analyticalChartPresentation?: NexoFamilyChartPresentation | null;
  readonly paretoWorkspaceId?: string | null;
  readonly paretoDeckId?: string | null;
  readonly overlayPlacement?: StageProdOverlayPlacement | null;
  readonly decisionComparison?: NexoraDecisionTheatreDecisionComparison | null;
  readonly decisionCommitment?: NexoraDecisionTheatreDecisionCommitment | null;
  readonly onComparisonLevelChange?: (level: NexoraDecisionTheatreComparisonLevel) => void;
  readonly onAskComparisonQuestion?: (question: string) => void;
  readonly onReviewDecision?: () => void;
  readonly onDismissVisual?: () => void;
  readonly dataObjectStage?: NexoraDecisionTheatreDataObjectStageProjection;
  readonly showDataSources?: boolean;
  readonly hiddenDataSourceCount?: number;
  readonly onShowDataSourcesChange?: (visible: boolean) => void;
  readonly onSelectDataObject?: (dataObjectId: string) => void;
  readonly onRepositionDataObject?: (
    dataObjectId: string,
    position: { x: number; y: number; z: 0 },
  ) => boolean;
  readonly spatialEpoch?: string;
  readonly solarLayout?: import("@/app/lib/scene-org/organizationalSolarView").OrganizationalSolarLayout | null;
  readonly decisionSolarLayout?: import("@/app/lib/scene-org/decisionSolarProjection").DecisionSolarLayout | null;
  readonly backGuidedAttentionCue?: "SOFT_HALO" | "EMPHASIS" | null;
  /** Portal targets owned by the process bar and stage navigation. Absent in isolated Stage renders. */
  readonly menuSlots?: NexoraStageMenuSlotElements;
};

const EMPTY_DATA_OBJECT_STAGE = projectNexoraDecisionTheatreDataObjectsToStage({
  dataObjects: Object.freeze([]),
  visibleDataObjectIds: Object.freeze([]),
  selectedDataObjectId: null,
  businessFocusId: null,
  stageObjects: Object.freeze([]),
});

type FallbackProps = {
  readonly message: string;
  readonly workspaceLabel: string;
  readonly presentationState: string;
  readonly environmentIntent: string;
};

function stageAtmosphereOverlayStyle(
  atmosphere: NexoraDecisionTheatreAtmosphereProjection | null,
  mode: string,
  theme: "day" | "night" = "night",
): CSSProperties {
  const candidate = atmosphere?.mode ?? mode;
  const resolvedMode: NexoraDecisionTheatreAtmosphereMode =
    (NEXORA_DECISION_THEATRE_ATMOSPHERE_MODES as readonly string[]).includes(candidate)
      ? (candidate as NexoraDecisionTheatreAtmosphereMode)
      : "none";
  const swatch = resolveNexoraDecisionTheatreAtmosphereSwatch(resolvedMode);
  const animate =
    atmosphere?.transitionToken === "atmosphere-crossfade" && atmosphere.reducedMotion !== true;
  const day = theme === "day" && resolvedMode !== "none";
  return {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    zIndex: 1,
    opacity: day ? 0.28 : Number(swatch.opacity),
    background: day
      ? "radial-gradient(ellipse at 50% 42%, rgba(247,251,254,0.18) 0%, rgba(243,247,252,0.10) 58%, rgba(215,227,240,0.16) 100%)"
      : `radial-gradient(ellipse at 50% 42%, ${swatch.radial} 0%, ${swatch.background} 58%, ${swatch.vignette} 100%)`,
    boxShadow: day ? "inset 0 0 0 1px rgba(156, 182, 207, 0.22)" : `inset 0 0 0 1px ${swatch.edge}`,
    transition: animate ? "opacity 240ms ease, background 240ms ease" : "none",
  };
}

function StageLoadingState() {
  return (
    <div
      data-testid="nexora-stage-loading"
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        color: cockpit.muted,
        fontSize: "0.68rem",
        letterSpacing: "0.16em",
        textTransform: "uppercase",
      }}
    >
      Preparing Stage
    </div>
  );
}

function StageFallback({
  message,
  workspaceLabel,
  presentationState,
  environmentIntent,
}: FallbackProps) {
  return (
    <div
      data-testid="nexora-stage-fallback"
      role="status"
      aria-live="polite"
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.45rem",
        padding: "1.5rem",
        background: cockpit.stageBg,
        color: cockpit.textSoft,
        textAlign: "center",
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: "0.68rem",
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: cockpit.lowMuted,
        }}
      >
        Spatial Stage Unavailable
      </p>
      <p style={{ margin: 0, fontSize: "0.9rem", color: cockpit.text }}>
        {workspaceLabel}
      </p>
      <p style={{ margin: 0, fontSize: "0.75rem", maxWidth: "22rem" }}>
        {message}
      </p>
      <p
        style={{
          margin: "0.35rem 0 0",
          fontSize: "0.62rem",
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: cockpit.muted,
        }}
      >
        {presentationState} · {environmentIntent}
      </p>
    </div>
  );
}

class StageErrorBoundary extends Component<
  {
    readonly children: ReactNode;
    readonly fallback: ReactNode;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Nexora Stage renderer failed", error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/**
 * NEX-MVP:3/4/5/6 — 3D Executive Stage host.
 * Consumes interaction + presentation view models; does not own authority.
 */
export function Nexora3DExecutiveStage({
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
  atmosphereMode = "none",
  warRoomAtmosphere = null,
  theatreComposition = null,
  dthExpSpatial = null,
  requestedVisual = null,
  paretoPresentation = null,
  analyticalChartPresentation = null,
  paretoWorkspaceId = null,
  paretoDeckId = null,
  overlayPlacement = null,
  decisionComparison = null,
  decisionCommitment = null,
  onComparisonLevelChange,
  onAskComparisonQuestion,
  onReviewDecision,
  onDismissVisual,
  dataObjectStage = EMPTY_DATA_OBJECT_STAGE,
  showDataSources = true,
  hiddenDataSourceCount = 0,
  onShowDataSourcesChange,
  onSelectDataObject = () => undefined,
  onRepositionDataObject,
  spatialEpoch,
  solarLayout = null,
  decisionSolarLayout = null,
  backGuidedAttentionCue = null,
  menuSlots = EMPTY_STAGE_MENU_SLOTS,
}: Nexora3DExecutiveStageProps) {
  const identity = getNexora3DExecutiveStageIdentity();
  const [webglSupported] = useState(() => {
    if (typeof document === "undefined") return true;
    try {
      const canvas = document.createElement("canvas");
      return Boolean(
        canvas.getContext("webgl") || canvas.getContext("experimental-webgl"),
      );
    } catch {
      return false;
    }
  });
  const [stageTheme, setStageTheme] = useState<"day" | "night">("night");
  useEffect(() => {
    const read = () => {
      setStageTheme(document.documentElement.getAttribute("data-theme") === "day" ? "day" : "night");
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const safeViewportInsets = useExecutiveStageSafeViewportInsets(canvasHostRef);

  const stage2dObservability = getNexoraMVPExecutiveStage2DFixedCameraObservability();
  const topologyPlaneObservability =
    getNexoraMVPExecutiveStage2DTopologyPlaneObservability();

  /**
   * STAGE-2D:1 — SP:1.3 orbit/tilt/zoom navigation is bypassed.
   * Camera is fixed at the canonical Stage pose; focus/selection cannot retarget it.
   * Focus layout snapshots remain for topology authority tracing only.
   */
  useEffect(() => {
    const focusedObjectId = interaction.scene.focusedObjectId;
    if (focusedObjectId == null) return;
    const focus = interaction.scene.objects.find(
      (entry) => entry.id === focusedObjectId,
    );
    if (!focus) return;
    const mapped = mapExecutive2DPositionToRenderWorld({
      position: createExecutive2DPosition(0, 0),
    });
    const topology = (
      interaction.scene as {
        readonly networkTopology?: {
          readonly anchorObjectId?: string | null;
          readonly positions?: Readonly<
            Record<string, Readonly<{ readonly x: number; readonly y: number }>>
          >;
        };
      }
    ).networkTopology;
    captureExecutiveFocusLayoutAuthoritySnapshot({
      objectId: focusedObjectId,
      clickedObjectId: interaction.scene.selectedObjectId,
      selectedObjectId: interaction.scene.selectedObjectId,
      focusedObjectId,
      focusSource:
        interaction.scene.selectedObjectId != null &&
        interaction.scene.selectedObjectId === focusedObjectId
          ? "user-selection"
          : "automatic-attention",
      automaticAttentionObjectId: null,
      anchorObjectId: topology?.anchorObjectId ?? null,
      disclosureState: focus.disclosureState ?? null,
      topologyPosition: topology?.positions?.[focusedObjectId] ?? null,
      presentationPosition: focus.presentationPosition ?? null,
      targetPosition: focus.targetPosition,
      mappedWorldPosition: [mapped.x, mapped.y, mapped.z],
      stageTargetPosition: focus.targetPosition,
      overviewPosition: focus.overviewPosition,
      overviewMatchesTarget:
        focus.overviewPosition[0] === focus.targetPosition[0] &&
        focus.overviewPosition[1] === focus.targetPosition[1] &&
        focus.overviewPosition[2] === focus.targetPosition[2],
    });
  }, [interaction.scene]);

  /**
   * STAGE-2D:2 flatten, then Theatre placement preferences.
   * Readability is the last targetPosition writer and runs after isometric
   * and management-level preferences.
   */
  const directorComposition = useMemo(() => {
    const flattened =
      applyExecutiveStage2DTopologyPlaneToStagePresentation(interaction);
    return projectStageProdDirectorComposition({
      presentation: flattened,
      theatre: theatreComposition,
      spatial: dthExpSpatial,
    });
  }, [interaction, theatreComposition, dthExpSpatial]);
  const ovs3Visual = useMemo(() => {
    if (dthExpSpatial == null) return null;
    return projectExecutiveOvsIsometricTheatreVisual({
      spatial: dthExpSpatial,
      objects: directorComposition.presentation.scene.objects,
      connections: directorComposition.presentation.scene.connections,
    });
  }, [dthExpSpatial, directorComposition]);
  const fixedCameraInteraction = useMemo(() => {
    const placed =
      ovs3Visual == null
        ? directorComposition.presentation
        : applyExecutiveOvsIsometricPlacementToStagePresentation(
            directorComposition.presentation,
            ovs3Visual,
          );
    const leveled = applyManagementLevelSpatialToStagePresentation(placed, managementLevelSpatial, {
      theatreActive: theatreComposition != null,
    });
    const externalPlacement =
      directorComposition.status === "applied" ||
      ovs3Visual?.sceneStatus === "available" ||
      (managementLevelSpatial != null &&
        managementLevelSpatial.visibleLevelCount >= 2);
    // Final targetPosition writer. Theatre, isometric, and management-level
    // coordinates are preferences. Camera and captions follow this write.
    const composed = applyExecutiveStage2DTopologyRecompositionToStagePresentation(
      leveled,
      {
        ...(externalPlacement ? { sealExternalPlacement: true as const } : {}),
        ...(leveled.scene.overviewAnchorId != null
          ? { overviewAnchorId: leveled.scene.overviewAnchorId }
          : {}),
      },
    );
    const fixed = applyExecutiveStageFixedCameraToStagePresentation(composed);
    const width = Math.max(safeViewportInsets.width, 1);
    const height = Math.max(safeViewportInsets.height, 1);
    const captionObstacles = dataObjectStage.participants.map((participant) => {
      const box = resolveDataObjectStageCaption({
        dataObject: participant.dataObject,
        ownerX: participant.presentation.targetPosition[0],
        ownerY: participant.presentation.targetPosition[1],
        side: participant.presentation.labelSide,
        scale: participant.presentation.scale,
      });
      return Object.freeze({
        id: `data-caption-${participant.dataObject.id}`,
        bounds: box.rect,
      });
    });
    return applyExecutiveStageObjectLabelTerritoryToStagePresentation(fixed, {
      presentationLevel:
        presentationViewModel.state === "report" ||
        presentationViewModel.state === "operation"
          ? presentationViewModel.state
          : "minimum",
      viewport: {
        width,
        height,
        ndc: {
          left: -1 + (safeViewportInsets.left / width) * 2,
          right: 1 - (safeViewportInsets.right / width) * 2,
          top: 1 - (safeViewportInsets.top / height) * 2,
          bottom: -1 + (safeViewportInsets.bottom / height) * 2,
        },
      },
      obstacles: captionObstacles,
    });
  }, [
    dataObjectStage.participants,
    directorComposition,
    ovs3Visual,
    managementLevelSpatial,
    safeViewportInsets,
    theatreComposition,
    presentationViewModel.state,
  ]);
  const stageBodyPopulation = useMemo(
    () =>
      resolveNexoraMvpStagePopulationSnapshot({
        catalog: getDefaultNexoraMVPObjectInteractionCatalog(),
        composedObjects: fixedCameraInteraction.scene.objects,
        contextNodeCount: fixedCameraInteraction.contextNodes.length,
      }),
    [fixedCameraInteraction.scene.objects, fixedCameraInteraction.contextNodes],
  );
  const stageInventory = summarizeStageInventory({
    managementSubjectCount: stageBodyPopulation.composedPrimaryCount,
    participants: dataObjectStage.participants.map((participant) =>
      classifyDeckStageParticipant(participant.dataObject)),
  });
  const stagePopulationReadout = formatStageInventoryReadout(stageInventory, hiddenDataSourceCount);
  const safeViewportFit = useMemo(() => {
    // Fit the usable Stage around visible managerial bodies and Stage Objects.
    // Automatic camera distance is presentation-only and is not a Scene change.
    const sceneBounds = deriveExecutiveStageSafeSceneBounds([
      ...fixedCameraInteraction.scene.objects,
      ...dataObjectStage.participants.map((participant) => ({
        targetPosition: participant.presentation.targetPosition,
        scale: dataObjectGroupScale(
          participant.dataObject.sourceType,
          participant.presentation.scale,
          participant.dataObject.organizational != null,
          dataObjectStage.participants.length,
          participant.presentation.selected,
        ),
        opacity: participant.presentation.opacity,
      })),
    ]);
    return resolveExecutiveStageSafeViewportCameraFit({
      insets: safeViewportInsets,
      sceneBounds,
    });
  }, [dataObjectStage.participants, fixedCameraInteraction.scene.objects, safeViewportInsets]);
  const ovs3Observability =
    getExecutiveOvsIsometricTheatreObservability(ovs3Visual);
  const contextualVisuals = useMemo(
    () =>
      projectStageProdContextualVisuals({
        theatre: theatreComposition,
        composition: directorComposition,
        requestedVisual,
        focalSubjectId:
          interaction.focusedSubjectId ?? interaction.selectedSubjectId ?? null,
      }),
    [
      directorComposition,
      interaction.focusedSubjectId,
      interaction.selectedSubjectId,
      requestedVisual,
      theatreComposition,
    ],
  );
  const resolvedOverlayPlacement = useMemo(
    () =>
      overlayPlacement ??
      resolveStageProdOverlayPlacement({
        investigation: false,
        comparison:
          decisionComparison != null && decisionCommitment == null,
        report:
          presentationViewModel.showReportSurface &&
          presentationViewModel.subjectId != null,
        operation: presentationViewModel.showOperationSurface,
        chart: contextualVisuals.specs.some(
          (spec) =>
            spec.family === "TREND" ||
            spec.family === "COMPARISON" ||
            spec.family === "STATUS_CARD",
        ),
      }),
    [
      contextualVisuals.specs,
      overlayPlacement,
      decisionCommitment,
      decisionComparison,
      presentationViewModel.showOperationSurface,
      presentationViewModel.showReportSurface,
      presentationViewModel.subjectId,
      theatreComposition?.objectInvestigation,
    ],
  );

  const readabilityObservability =
    getNexoraMVPExecutiveStage2DReadabilityObservability(
      fixedCameraInteraction,
    );
  const navigationTrail =
    interaction.stage2dNavigationTrail ??
    createEmptyExecutiveStage2DScopedNavigationTrail({
      workspace: "overview",
    });
  const navigationWindow =
    resolveExecutiveStage2DNavigationBreadcrumbWindow(navigationTrail);
  const navigationTrailObservability =
    getExecutiveStage2DNavigationContextObservability({
      trail: navigationTrail,
      window: navigationWindow,
      scopeStatus: interaction.stage2dNavigationScopeStatus,
    });
  const visualCertification = certifyExecutiveStage2DAnchorScreenCenter();
  const visualObservability = getExecutiveStage2DVisualCertificationObservability({
    screenCentered: visualCertification.withinTolerance,
    overlapCount: 0,
    controlCollisionCount: 0,
  });
  const [deepZEnabled, setDeepZEnabled] = useState(
    isExecutiveStageDeepZEnvironmentEnabled(),
  );
  // Initialize toggles to stable defaults (no window.query) so SSR + first client
  // paint match. Query overrides apply only after mount via useEffect.
  const [object3dEnabled, setObject3dEnabled] = useState(true);
  const [object3dVisualEnabled, setObject3dVisualEnabled] = useState(true);
  const [object3dSurfaceEnabled, setObject3dSurfaceEnabled] = useState(true);
  const [object3dFormEnabled, setObject3dFormEnabled] = useState(true);
  const [object3dSymbolsVisible, setObject3dSymbolsVisible] = useState(true);
  const [object3dTerritoryVisible, setObject3dTerritoryVisible] =
    useState(true);
  const [object3dFormOnly, setObject3dFormOnly] = useState(false);
  const [ovsLanguageEnabled, setOvsLanguageEnabled] = useState(true);
  const [objectPresenceEnabled, setObjectPresenceEnabled] = useState(true);
  const [objectPresenceQuery, setObjectPresenceQuery] = useState("default");
  useEffect(() => {
    const sync = () => {
      syncExecutiveObjectPresenceV2FromEnvironment();
      setDeepZEnabled(isExecutiveStageDeepZEnvironmentEnabled());
      setObject3dEnabled(isExecutiveObject3DGeometryEnabled());
      setObject3dVisualEnabled(isExecutive3DObjectVisualEnabled());
      setObject3dSurfaceEnabled(isExecutive3DObjectSurfaceEnabled());
      setObject3dFormEnabled(isExecutive3DObjectPremiumFormEnabled());
      setObject3dFormOnly(isExecutive3DObjectFormOnlyMode());
      setObject3dSymbolsVisible(isExecutive3DObjectSymbolVisible());
      setObject3dTerritoryVisible(isExecutive3DObjectTerritoryVisible());
      setOvsLanguageEnabled(isExecutiveOvsObjectVisualLanguageEnabled());
      bumpExecutive3DObjectFormRuntime();
      const presenceOn = isExecutiveObjectPresenceV2Enabled();
      setObjectPresenceEnabled(presenceOn);
      try {
        setObjectPresenceQuery(
          new URLSearchParams(window.location.search).get("objPresence") ??
            "default",
        );
      } catch {
        setObjectPresenceQuery("default");
      }
    };
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const deepZObservability = getExecutiveStageDeepZVisualEnvironmentObservability({
    enabled: deepZEnabled,
  });
  const object3dObservability = getExecutiveObject3DGeometryObservability({
    enabled: object3dEnabled,
  });
  const focusedObject = fixedCameraInteraction.scene.objects.find(
    (entry) => entry.id === fixedCameraInteraction.scene.focusedObjectId,
  );
  const focusedKindCue = projectExecutiveOvsObjectKindHandoff({
    id: focusedObject?.id ?? null,
    kind: focusedObject?.kind ?? null,
    objectKind: focusedObject?.objectKind ?? null,
  });
  const presentationLevelForVisual = (presentationViewModel.state ===
  "report" ||
  presentationViewModel.state === "operation"
    ? presentationViewModel.state
    : "minimum") as "minimum" | "report" | "operation";
  const object3dVisualObservability = getExecutive3DObjectVisualObservability({
    enabled: object3dVisualEnabled,
    objectKind: focusedKindCue,
    presentationLevel: presentationLevelForVisual,
  });
  const ovsLanguageIdentity = getExecutiveOvsObjectVisualLanguageIdentity();
  const ovsLanguageObservability = getExecutiveOvsObjectVisualLanguageObservability({
    enabled: ovsLanguageEnabled,
    objectKind: focusedKindCue,
  });
  const object3dSurfaceObservability =
    getExecutive3DObjectFaceSymbologyObservability({
      enabled:
        object3dSurfaceEnabled &&
        object3dVisualEnabled &&
        object3dSymbolsVisible &&
        !object3dFormOnly,
      objectKind: focusedKindCue,
      presentationLevel: presentationLevelForVisual,
    });
  // When symbols are suppressed, force observability kind/scale to off.
  const object3dSurfaceObservabilityView =
    object3dSymbolsVisible && !object3dFormOnly
      ? object3dSurfaceObservability
      : {
          ...object3dSurfaceObservability,
          enabled: "false",
          symbolKind: "none",
          symbolScale: "0",
          faceReadability: "off",
        };
  const object3dFormObservability = getExecutive3DObjectPremiumFormObservability({
    enabled:
      object3dFormEnabled && object3dVisualEnabled && object3dEnabled,
    objectKind: focusedKindCue,
    presentationLevel: presentationLevelForVisual,
  });
  const motionIdentity = getExecutiveStageMotionIdentity();
  const presenceIdentity = getExecutiveObjectPresenceIdentity();
  const presenceObservability = getExecutiveObjectPresenceObservability({
    enabled: objectPresenceEnabled,
  });
  const labelGrammarIdentity =
    getExecutiveObjectLabelRelationshipGrammarIdentity();
  const labelGrammarObservability =
    getExecutiveObjectLabelRelationshipObservability({
      sectorCompression: Number(
        (
          fixedCameraInteraction.scene as {
            readonly stage2dReadability?: {
              readonly sectorCompression?: number;
            };
          }
        ).stage2dReadability?.sectorCompression ?? 0,
      ),
    });
  const readabilityScene = fixedCameraInteraction.scene as {
    readonly stage2dReadability?: {
      readonly classifications?: Readonly<Record<string, string>>;
      readonly positions?: Readonly<
        Record<string, { readonly x: number; readonly y: number }>
      >;
      readonly relatedObjectIds?: readonly string[];
      readonly peripheralObjectIds?: readonly string[];
      readonly backgroundObjectIds?: readonly string[];
      readonly secondaryObjectIds?: readonly string[];
      readonly hiddenObjectIds?: readonly string[];
      readonly layoutOverlapCount?: number;
      readonly layoutMinGap?: number;
      readonly sectorCompression?: number;
      readonly mode?: string;
      readonly anchorObjectId?: string | null;
      readonly containmentStatus?: "valid" | "degraded" | "failed";
      readonly boundaryViolationCount?: number;
      readonly reservedRegionCollisionCount?: number;
      readonly bottomBoundaryViolationCount?: number;
      readonly containedObjectCount?: number;
      readonly clippedObjectCount?: number;
    };
  };
  const stageReadability = readabilityScene.stage2dReadability;
  const containmentIdentity =
    getExecutiveStageReservedRegionContainmentIdentity();
  const containmentObservability =
    getExecutiveStageReservedRegionContainmentObservability({
      status: stageReadability?.containmentStatus ?? "valid",
      boundaryViolationCount: stageReadability?.boundaryViolationCount ?? 0,
      reservedRegionCollisionCount:
        stageReadability?.reservedRegionCollisionCount ?? 0,
      bottomBoundaryViolationCount:
        stageReadability?.bottomBoundaryViolationCount ?? 0,
      containedObjectCount: stageReadability?.containedObjectCount ?? 0,
      clippedObjectCount: stageReadability?.clippedObjectCount ?? 0,
    });
  const productivityIdentity = getExecutiveStageProductivityContractIdentity();
  const productivityDisclosure = resolveExecutiveStageDisclosure({
    subjects: fixedCameraInteraction.scene.objects.map((object) =>
      Object.freeze({
        subjectId: object.id,
        label: object.label,
        objectKind: object.kind,
        family: "business-object" as const,
        attention: object.attention,
        status: object.status,
      }),
    ),
    relationships: fixedCameraInteraction.scene.connections.map(
      (connection) =>
        Object.freeze({
          id: connection.id,
          sourceId: connection.sourceId,
          targetId: connection.targetId,
        }),
    ),
    presentationMode:
      fixedCameraInteraction.scene.mode === "overview"
        ? "overview"
        : "object-focus",
    presentationDepth: fixedCameraInteraction.scene.presentationState,
    primaryStageSubjectId:
      fixedCameraInteraction.scene.focusedObjectId ??
      fixedCameraInteraction.scene.selectedObjectId,
  });
  const productivityObservability = buildExecutiveStageProductivityObservability(
    productivityDisclosure,
    Object.fromEntries(
      fixedCameraInteraction.scene.objects.map((object) => [
        object.id,
        {
          x: object.presentationPosition?.x ?? object.targetPosition[0],
          y: object.presentationPosition?.y ?? object.targetPosition[1],
        },
      ]),
    ),
  );
  const threadExpansion = interaction.threadExpansion;
  const threadIdentity = getExecutiveThreadExpansionIdentity();
  const gatewayIdentity = getExecutiveThreadGatewayDiscoverabilityIdentity();
  const threadSubjects = (threadExpansion?.subjects ?? []).map((subject) =>
    Object.freeze({
      id: subject.id,
      label: subject.label,
      kind: subject.kind as "problem" | "scenario" | "decision" | "execution",
      status: "stable",
      attention: "elevated",
    }),
  );
  const gatewayNode = fixedCameraInteraction.contextNodes.find(
    isExecutiveThreadDiscoverableGatewayNode,
  );
  const collapseNode = fixedCameraInteraction.contextNodes.find(
    isExecutiveThreadQuietCollapseNode,
  );
  const threadControlNode = collapseNode ?? gatewayNode ?? null;
  const threadControlAction =
    collapseNode != null
      ? ("collapse" as const)
      : gatewayNode != null
        ? ("open" as const)
        : null;
  const collapsePlacement = getExecutiveThreadCollapseControlPlacementIdentity();
  const gatewayObjects = fixedCameraInteraction.scene.objects
    .filter(
      (object) =>
        object.disclosureState !== "hidden" &&
        object.opacity > 0.05,
    )
    .map((object) => {
      const classification =
        stageReadability?.classifications?.[object.id] ??
        (object.role === "focused"
          ? "anchor"
          : object.role === "related"
            ? "related"
            : "peripheral");
      const half =
        classification === "anchor"
          ? EXECUTIVE_STAGE_2D_VISUAL_FOOTPRINT.minimum.anchor
          : classification === "related"
            ? EXECUTIVE_STAGE_2D_VISUAL_FOOTPRINT.minimum.related
            : EXECUTIVE_STAGE_2D_VISUAL_FOOTPRINT.minimum.secondary;
      return Object.freeze({
        x: object.targetPosition[0],
        y: object.targetPosition[1],
        halfExtent: half,
      });
    });
  const gatewayX = null;
  const gatewayY = null;
  const gatewayHalfWidth = EXECUTIVE_THREAD_GATEWAY_FOOTPRINT.halfWidth;
  const gatewayHalfHeight = EXECUTIVE_THREAD_GATEWAY_FOOTPRINT.halfHeight;
  const gatewayOverlapCount =
    gatewayX != null && gatewayY != null
      ? measureExecutiveThreadGatewayObjectOverlap({
          gatewayX,
          gatewayY,
          gatewayHalfWidth,
          gatewayHalfHeight,
          objects: gatewayObjects,
        })
      : 0;
  const gatewayContainment =
    gatewayX != null && gatewayY != null
      ? measureExecutiveThreadGatewayContainment({
          gatewayX,
          gatewayY,
          gatewayHalfWidth,
          gatewayHalfHeight,
        })
      : Object.freeze({ clipped: false, reservedCollisionCount: 0 });
  const threadObservability = getExecutiveThreadExpansionObservability({
    expanded: threadExpansion?.expanded === true,
    anchorObjectId: threadExpansion?.anchorObjectId ?? null,
    threadId: threadExpansion?.threadId ?? null,
    subjects: threadSubjects,
    selectedSubjectId: threadExpansion?.selectedSubjectId ?? null,
    orphanLabelCount: 0,
    clippedObjectCount: Number(containmentObservability.clippedObjectCount),
    overlapCount: stageReadability?.layoutOverlapCount ?? 0,
    gatewayVisible: gatewayNode != null,
    gatewayX,
    gatewayY,
    gatewayHitTarget: threadControlNode != null,
    gatewayOverlapCount,
    gatewayClipped: gatewayContainment.clipped,
    gatewayReservedCollisionCount: gatewayContainment.reservedCollisionCount,
    gatewayCount:
      gatewayNode?.gatewayCount ??
      collapseNode?.gatewayCount ??
      threadSubjects.length,
  });
  const labelLayoutScene = fixedCameraInteraction.scene as {
    readonly stageLabelObservability?: ReturnType<
      typeof getExecutiveStageObjectLabelObservability
    >;
  };
  const labelIdentity = getExecutiveStageObjectLabelTerritoryIdentity();
  const labelObservability =
    labelLayoutScene.stageLabelObservability ??
    getExecutiveStageObjectLabelObservability();
  const visualRoles: Record<string, ReturnType<typeof mapNeighborhoodClassToVisualRole>> =
    {};
  for (const object of fixedCameraInteraction.scene.objects) {
    const classification =
      stageReadability?.classifications?.[object.id] ??
      (object.role === "focused"
        ? "anchor"
        : object.role === "related"
          ? "related"
          : object.role === "peripheral"
            ? "peripheral"
            : object.disclosureState === "hidden"
              ? "hidden"
              : "hidden");
    visualRoles[object.id] = mapNeighborhoodClassToVisualRole(classification);
  }
  const positionsForBalance: Record<string, { x: number; y: number }> = {};
  for (const object of fixedCameraInteraction.scene.objects) {
    if (object.disclosureState === "hidden" || object.opacity <= 0) continue;
    positionsForBalance[object.id] = {
      x: object.targetPosition[0],
      y: object.targetPosition[1],
    };
  }
  const balanceDiagnostic = resolveExecutiveStageVisualBalance({
    positions: positionsForBalance,
    visualRoles,
    labelVisibleCount: fixedCameraInteraction.scene.objects.filter(
      (object) => object.labelVisible !== false && object.opacity > 0.2,
    ).length,
    visibleObjectCount: Object.keys(positionsForBalance).length,
    primaryEdgeCount: fixedCameraInteraction.scene.connections.filter(
      (connection) => connection.visualRole === "anchor-incident",
    ).length,
    secondaryEdgeCount: fixedCameraInteraction.scene.connections.filter(
      (connection) => connection.visualRole === "context",
    ).length,
    unrelatedVisibleEdgeCount: fixedCameraInteraction.scene.connections.filter(
      (connection) => {
        if (
          connection.visualRole === "hidden" ||
          (connection.opacity ?? 0) <= 0
        ) {
          return false;
        }
        const sourceRole = visualRoles[connection.sourceId];
        const targetRole = visualRoles[connection.targetId];
        return (
          sourceRole === "peripheral" ||
          targetRole === "peripheral" ||
          sourceRole === "hidden" ||
          targetRole === "hidden"
        );
      },
    ).length,
    orphanLabelCount: fixedCameraInteraction.scene.objects.filter(
      (object) =>
        object.labelVisible !== false &&
        object.opacity > 0 &&
        object.opacity < 0.2,
    ).length,
  });
  const visualBalanceIdentity = getExecutiveStageVisualBalanceIdentity();
  const visualBalanceObservability = getExecutiveStageVisualBalanceObservability({
    anchorCount:
      stageReadability?.mode === "anchored" && stageReadability.anchorObjectId
        ? 1
        : 0,
    relatedCount: stageReadability?.relatedObjectIds?.length ?? 0,
    peripheralCount:
      stageReadability?.peripheralObjectIds?.length ??
      stageReadability?.backgroundObjectIds?.length ??
      0,
    contextCount: stageReadability?.secondaryObjectIds?.length ?? 0,
    hiddenCount: stageReadability?.hiddenObjectIds?.length ?? 0,
    orphanLabelCount: balanceDiagnostic.orphanLabelCount,
    hardOverlapCount: stageReadability?.layoutOverlapCount ?? 0,
    minGap: stageReadability?.layoutMinGap ?? 0,
    primaryEdgeCount: Number(labelGrammarObservability.primaryEdgeCount),
    secondaryEdgeCount: Number(labelGrammarObservability.secondaryEdgeCount),
    unrelatedVisibleEdgeCount: balanceDiagnostic.unrelatedVisibleEdgeCount,
    visualCentroidX: balanceDiagnostic.visualCentroidX,
    visualCentroidY: balanceDiagnostic.visualCentroidY,
    sectorCompression: stageReadability?.sectorCompression ?? 0,
    reservedRegionCollisionCount: 0,
  });

  // STAGE-MOTION:1 — live phase/progress attrs are written imperatively by the
  // Canvas motion controller so React commits cannot tear mid-transition.
  // STAGE-2D:5 contract retained for compatibility checks.
  void getExecutiveStage2DNavigationTrailObservability(navigationTrail);
  const onClearSelection = useCallback(() => {
    onOverview();
  }, [onOverview]);

  const focusedLabel =
    interaction.breadcrumb[interaction.breadcrumb.length - 1]?.label ?? null;
  const presentationDepthReason = explainNexoraMVPStagePresentationDepth({
    presentationState: interaction.scene.presentationState,
    subjectId:
      interaction.focusedSubjectId ?? interaction.selectedSubjectId ?? null,
  });

  const focusedTargetZ = (() => {
    if (interaction.focusedSubjectId == null) return "none";
    const focused = fixedCameraInteraction.scene.objects.find(
      (entry) => entry.id === interaction.focusedSubjectId,
    );
    return focused == null ? "none" : String(focused.targetPosition[2]);
  })();
  const collectionIntegrity = (
    fixedCameraInteraction.scene as typeof fixedCameraInteraction.scene & {
      readonly collectionIntegrity?: {
        readonly contract: string;
        readonly finalXyWriter: string;
        readonly memberIds: readonly string[];
        readonly watchContextIds: readonly string[];
        readonly duplicateObjectIds: readonly string[];
        readonly hiddenWatchIds: readonly string[];
        readonly overlapCount: number;
        readonly minObservedGap: number;
        readonly requiredGap: number;
        readonly layoutStatus: string;
        readonly snapshots: readonly unknown[];
      };
    }
  ).collectionIntegrity;

  const menuDock = menuSlots.onStage != null && menuSlots.navigation != null;

  const onStageMenu = (
    <>
      <style>{`
        details[data-testid="nexora-stage-object-list"]:not([open]) > [data-testid="nexora-stage-object-list-body"] {
          display: none !important;
        }
        details[data-testid="nexora-stage-object-list"][open] > [data-testid="nexora-stage-object-list-body"] {
          display: flex;
        }
      `}</style>
      <details
        data-testid="nexora-stage-object-list"
        data-ux1-disclosure="objects"
        aria-label={`On Stage. ${stagePopulationReadout}. Management subjects, data sources, and organizational objects are counted separately.`}
        data-management-object-count={String(stageInventory.managementSubjects)}
        data-data-source-count={String(stageInventory.dataSources)}
        data-organizational-object-count={String(stageInventory.organizationalObjects)}
        data-hidden-data-source-count={String(hiddenDataSourceCount)}
        data-show-data-sources={showDataSources ? "true" : "false"}
        style={{
          position: "relative",
          flex: "0 0 auto",
          alignSelf: "center",
          zIndex: 2,
          maxWidth: "10.5rem",
          minWidth: "7.5rem",
          pointerEvents: "auto",
        }}
      >
        <summary
          style={{
            listStyle: "none",
            cursor: "pointer",
            fontSize: "0.58rem",
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: cockpit.muted,
            fontWeight: 600,
            fontFamily: "inherit",
            padding: "0.28rem 0.4rem",
            borderRadius: cockpit.radius.md,
            border: `1px solid ${cockpit.border}`,
            background: cockpit.panelSoft,
          }}
        >
          <span style={{ display: "flex", alignItems: "baseline", gap: "0.35rem", lineHeight: 1.2 }}>
            <span>On Stage</span>
            <span data-testid="nexora-stage-population-readout" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{stagePopulationReadout}</span>
          </span>
        </summary>
        <div
          data-testid="nexora-stage-object-list-body"
          style={{
            position: "absolute",
            top: "calc(100% + 0.35rem)",
            right: 0,
            zIndex: 6,
            flexDirection: "column",
            gap: "0.25rem",
            width: "11rem",
            maxHeight: "12rem",
            overflow: "auto",
            boxSizing: "border-box",
            padding: "0.35rem",
            borderRadius: cockpit.radius.md,
            border: `1px solid ${cockpit.border}`,
            background: cockpit.panelSoft,
            backdropFilter: "blur(8px)",
          }}
        >
        {fixedCameraInteraction.scene.objects.map((object) => {
          const showKpi =
            object.focused &&
            presentationViewModel.state === "minimum" &&
            presentationViewModel.primaryKpi &&
            presentationViewModel.subjectId === object.id;
          const visual = visualPresentations[object.id];
          const objectMotion = projectStageProdObjectMotion({
            canonicalObjectId: object.id,
            focused: object.focused,
            selected: object.selected,
          });
          return (
            <div
              key={object.id}
              hidden={!isNexoraMvpStageBodyPhysicallyPresent(object)}
            >
            <button
              type="button"
              data-testid={`nexora-stage-object-control-${object.id}`}
              data-visual-family="executive-object"
              data-role={object.role}
              data-canonical-id={object.id}
              data-object-type={object.kind}
              data-management-kind={object.objectKind ?? object.kind}
              data-stage-representation-role={
                object.stageRepresentationRole ?? "unspecified"
              }
              data-stage-position={object.targetPosition.join(",")}
              data-status={object.status}
              data-attention={object.attention}
              data-focused={object.focused ? "true" : "false"}
              data-selected={object.selected ? "true" : "false"}
              data-nexograph-form-token={visual?.formToken ?? `form-executive-${object.kind}`}
              data-nexograph-state-token={visual?.stateToken ?? "state-neutral"}
              data-nexograph-halo={visual?.haloToken ?? "halo-none"}
              data-nexograph-scale={visual?.scaleToken ?? "size-equal"}
              data-nexograph-opacity={visual?.opacityToken ?? "opacity-full"}
              data-nexograph-focus={object.focused ? "true" : "false"}
              data-nexograph-selection={object.selected ? "true" : "false"}
              aria-label={visual?.accessibilityDescription ?? object.label}
              data-opacity={String(object.opacity)}
              data-scale={String(object.scale)}
              data-label-prominence={object.labelProminence}
              data-executive-visual-state={
                object.executiveVisualState ?? "normal"
              }
              data-state-marker={object.stateMarker ?? "none"}
              data-rim-intensity={String(object.rimIntensity ?? 0)}
              data-visual-audit="stage-object"
              data-stage-prod-activation="canonical-id"
              data-stage-prod-activation-writes="false"
              data-stage-prod-object-motion={objectMotion.identity}
              data-stage-prod-motion-state={objectMotion.state}
              data-stage-prod-motion-reason={objectMotion.reason}
              data-stage-prod-motion-treatment={objectMotion.treatment}
              data-stage-prod-motion-object-id={objectMotion.canonicalObjectId}
              data-stage-prod-motion-writes="false"
              className="nexora-stage-object-motion"
              aria-pressed={object.focused}
              onClick={() => onSelectSubject(object.id)}
              style={{
                border: object.focused
                  ? `1px solid ${cockpit.accent}`
                  : `1px solid ${cockpit.border}`,
                background: object.focused
                  ? cockpit.accentSoft
                  : cockpit.panel,
                color:
                  object.role === "unrelated"
                    ? cockpit.lowMuted
                    : cockpit.textSoft,
                fontSize: "0.62rem",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                textAlign: "left",
                padding: "0.28rem 0.4rem",
                borderRadius: "0.3rem",
                cursor: "pointer",
                fontFamily: "inherit",
                width: "100%",
                boxSizing: "border-box",
              }}
            >
              {object.label}
              {showKpi ? (
                <span
                  data-testid={`nexora-stage-object-kpi-${object.id}`}
                  style={{
                    display: "block",
                    marginTop: "0.12rem",
                    fontSize: "0.58rem",
                    letterSpacing: "0.04em",
                    textTransform: "none",
                    color: cockpit.accent,
                  }}
                >
                  {presentationViewModel.primaryKpi?.value}
                  {presentationViewModel.primaryKpi?.delta
                    ? ` ${presentationViewModel.primaryKpi.delta}`
                    : ""}
                </span>
              ) : null}
            </button>
            {iconicObjects
              .filter((item) => item.ownerExecutiveObjectId === object.id)
              .map((item) => (
                <NexoraDecisionTheatreIconicSatellite
                  key={item.presentationId}
                  iconic={item}
                />
              ))}
            </div>
          );
        })}

        {interaction.contextNodes
          .filter((node) => node.role !== "source-anchor")
          .filter((node) => !isExecutiveThreadControlNode(node))
          .map((node) => {
            const isGateway =
              node.role === "collapsed-thread" &&
              node.gatewayMode === "discoverable-collapsed";
            const gatewayCount =
              node.gatewayCount ?? node.collapsedMemberIds?.length ?? 0;
            return (
              <div key={node.id}>
              <button
                type="button"
                data-testid={`nexora-stage-context-control-${node.subjectId}`}
                data-visual-family="executive-object"
                data-role={node.role}
                data-kind={node.kind}
                data-canonical-id={node.id}
                data-object-type={node.kind}
                data-context-subject={node.subjectId}
                data-gateway-mode={node.gatewayMode ?? undefined}
                data-gateway-count={
                  node.role === "collapsed-thread"
                    ? String(gatewayCount)
                    : undefined
                }
                data-opacity={String(node.opacity)}
                data-scale={String(node.scale)}
                data-context-visibility={
                  node.opacity >= 0.5 ? "revealed" : "hidden-or-background"
                }
                data-visual-audit={
                  isGateway ? "stage-thread-gateway" : "stage-context"
                }
                data-stage-prod-activation="canonical-id"
                data-stage-prod-activation-writes="false"
                aria-pressed={node.focused}
                aria-expanded={
                  node.role === "collapsed-thread" ? false : undefined
                }
                aria-label={
                  isGateway
                    ? `Open Executive Thread with ${gatewayCount} items`
                    : undefined
                }
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectSubject(node.subjectId);
                }}
                style={{
                  border: isGateway
                    ? `1px solid ${cockpit.accent}`
                    : node.focused
                      ? `1px solid ${cockpit.accent}`
                      : `1px solid ${cockpit.border}`,
                  background: isGateway
                    ? cockpit.panel
                    : cockpit.panelSoft,
                  color: cockpit.textSoft,
                  fontSize: isGateway ? "0.68rem" : "0.58rem",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  textAlign: "left",
                  padding: isGateway
                    ? "0.42rem 0.72rem"
                    : "0.28rem 0.4rem",
                  borderRadius: isGateway ? "999px" : "0.3rem",
                  cursor: "pointer",
                  fontFamily: "inherit",
                  minWidth: isGateway ? "10.5rem" : undefined,
                  opacity: 1,
                }}
              >
                {isGateway
                  ? node.label
                  : `${node.kind}: ${node.label}`}
              </button>
              {iconicObjects
                .filter((item) => item.ownerExecutiveObjectId === node.subjectId || item.ownerExecutiveObjectId === node.id)
                .map((item) => (
                  <NexoraDecisionTheatreIconicSatellite
                    key={item.presentationId}
                    iconic={item}
                  />
                ))}
              </div>
            );
          })}

        <button
          type="button"
          data-testid="nexora-stage-reset"
          onClick={onOverview}
          style={{
            marginTop: "0.2rem",
            border: "none",
            background: "transparent",
            color: cockpit.accent,
            fontSize: "0.58rem",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            cursor: "pointer",
            textAlign: "left",
            fontFamily: "inherit",
          }}
        >
          Overview
        </button>
        </div>
      </details>
    </>
  );
  const stageNavigation = (
<>
      <NexoraStageInteractionBreadcrumb
        breadcrumb={interaction.breadcrumb}
        canStepBack={interaction.canStepBack}
        canStepForward={interaction.canStepForward === true}
        breadcrumbHasOverflow={interaction.breadcrumbHasOverflow === true}
        breadcrumbHasOverflowBefore={
          interaction.breadcrumbHasOverflowBefore === true
        }
        breadcrumbHasOverflowAfter={
          interaction.breadcrumbHasOverflowAfter === true
        }
        currentObjectId={
          interaction.stage2dNavigationTrail?.activeObjectId ??
          interaction.focusedSubjectId
        }
        currentTrailIndex={
          interaction.stage2dNavigationTrail?.currentIndex ?? -1
        }
        onStepBack={onStepBack}
        onStepForward={onStepForward}
        onNavigateTrailIndex={onNavigateTrailIndex}
        onOverview={onOverview}
        guidedAttentionCue={backGuidedAttentionCue}
        threadControlAction={threadControlAction}
        threadControlSubjectId={threadControlNode?.subjectId ?? null}
        threadControlLabel={threadControlNode?.label ?? null}
        threadControlCount={
          threadControlNode?.gatewayCount ??
          threadControlNode?.collapsedMemberIds?.length ??
          null
        }
        onThreadControl={
          threadControlNode != null
            ? () => onSelectSubject(threadControlNode.subjectId)
            : undefined
        }
      />

      <div style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
      <NexoraPresentationStateSelector
        activePresentationState={presentationViewModel.state}
        capability={presentationViewModel.capability}
        onPresentationStateChange={onPresentationStateChange}
      />
      </div>
      {onShowDataSourcesChange ? (
        <button
          type="button"
          role="switch"
          data-testid="nexora-show-data-sources"
          aria-checked={showDataSources}
          aria-pressed={showDataSources}
          aria-label="Data sources"
          title={showDataSources ? "Data sources are visible on Stage" : "Data sources are hidden on Stage"}
          onClick={() => onShowDataSourcesChange(!showDataSources)}
          style={{
            font: "inherit",
            fontSize: "0.7rem",
            color: "inherit",
            background: showDataSources ? "var(--nx-accent-soft)" : "transparent",
            border: "1px solid var(--nx-border)",
            borderRadius: "0.4rem",
            minHeight: "1.7rem",
            padding: "0.16rem 0.42rem",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "0.4rem",
          }}
        >
          Data sources
          <span aria-hidden="true" style={{ fontSize: "0.68rem", letterSpacing: "0.04em" }}>
            {showDataSources ? "On" : "Off"}
          </span>
        </button>
      ) : null}

</>
  );

  const fallback = (
    <StageFallback
      message="Spatial rendering is unavailable in this environment. The Executive Shell remains operable."
      workspaceLabel={workspaceLabel}
      presentationState={interaction.scene.presentationState}
      environmentIntent={interaction.scene.environmentIntent}
    />
  );

  return (
    <div
      data-testid="nexora-3d-executive-stage"
      data-nexograph-atmosphere={atmosphereMode}
      data-ux2="stage-interaction"
      data-ux2-center-law="click-object-center-recompose"
      data-mo1="stage-reader"
      data-mo2="stage-reader"
      data-mo3="stage-reader"
      data-mo4="stage-reader"
      data-mo5="stage-reader"
      data-mo6="stage-reader"
      data-mo-int1="stage-reader"
      data-nex-mvp="3"
      data-nex-mvp-interaction="4"
      data-nex-mvp-workspace="5"
      data-nex-mvp-presentation="6"
      data-stage-identity={identity.id}
      data-stage-version={identity.version}
      data-mlevel-visible-depth={String(managementLevelSpatial?.visibleLevelCount ?? 0)}
      data-mlevel-second-stage="false"
      data-mlevel-second-canvas="false"
      data-stage-prod-composition={directorComposition.identity}
      data-stage-prod-composition-status={directorComposition.status}
      data-stage-prod-scene-family={directorComposition.family}
      data-stage-prod-scene-intent={directorComposition.sceneIntentKind ?? "none"}
      data-stage-prod-scene-script={directorComposition.sceneScriptId ?? "none"}
      data-stage-prod-composition-object-ids={
        directorComposition.canonicalObjectIds.join("|") || "none"
      }
      data-stage-prod-composition-signature={
        directorComposition.structuralSignature
      }
      data-stage-prod-composition-writes="false"
      data-stage-prod-visual={contextualVisuals.identity}
      data-stage-prod-visual-status={contextualVisuals.status}
      data-stage-prod-visual-count={String(contextualVisuals.specs.length)}
      data-stage-prod-visual-family={contextualVisuals.specs[0]?.family ?? "none"}
      data-stage-prod-visual-writes="false"
      data-presentation-state={interaction.scene.presentationState}
      data-presentation-depth-authority="NEX-MVP:6/NexoraPresentationStates"
      data-presentation-depth-reason={presentationDepthReason}
      data-environment-intent={interaction.scene.environmentIntent}
      data-environment-treatment={environment.objectSurfaceTreatment}
      data-selected-object={interaction.selectedSubjectId ?? "none"}
      data-focused-object={interaction.focusedSubjectId ?? "none"}
      data-stage-clicked-object-id={interaction.selectedSubjectId ?? "none"}
      data-stage-selected-object-id={
        interaction.scene.selectedObjectId ?? "none"
      }
      data-stage-focused-object-id={
        interaction.scene.focusedObjectId ?? "none"
      }
      data-stage-advisor-object-id={
        advisorBridge.advisorSubjectId ??
        advisorBridge.focusedSubject?.id ??
        "none"
      }
      data-stage-mode={interaction.scene.mode}
      data-interaction-mode={interaction.mode}
      data-advisor-subject={
        advisorBridge.advisorSubjectId ??
        advisorBridge.focusedSubject?.id ??
        "none"
      }
      data-advisor-kind={advisorBridge.subjectKind ?? "none"}
      data-stage-prod-contract={productivityIdentity.id}
      data-stage-prod-version={productivityIdentity.version}
      data-stage-presentation-mode={
        interaction.presentationMode ??
        productivityObservability.presentationMode
      }
      data-stage-active-queue-category={
        interaction.collectionContext?.category ?? "none"
      }
      data-stage-collection-total={String(
        interaction.collectionHeader?.totalCount ?? 0,
      )}
      data-stage-collection-visible={String(
        interaction.collectionHeader?.visibleCount ?? 0,
      )}
      data-advisor-presentation-context={
        advisorBridge.advisorPresentationContext ?? "none"
      }
      data-stage-primary-subject={
        productivityObservability.primaryStageSubjectId ??
        advisorBridge.primaryStageSubjectId ??
        "none"
      }
      data-stage-advisor-subject-id={
        productivityObservability.advisorSubjectId ??
        advisorBridge.advisorSubjectId ??
        "none"
      }
      data-stage-center-object={
        productivityObservability.centerObjectId ?? "none"
      }
      data-stage-related-ids={
        productivityObservability.relatedObjectIds.join("|") || "none"
      }
      data-stage-watch-ids={
        productivityObservability.watchObjectIds.join("|") || "none"
      }
      data-stage-watch-ranked-ids={
        productivityObservability.rankedWatchObjectIds.join("|") || "none"
      }
      data-stage-watch-budget={String(
        productivityObservability.resolvedWatchBudget,
      )}
      data-stage-prod-hidden-count={String(
        productivityObservability.hiddenObjectIds.length,
      )}
      data-stage-queue-region-reserved={
        productivityObservability.queueRegionReserved ? "1" : "0"
      }
      data-stage-watch-region-reserved={
        productivityObservability.watchRegionReserved ? "1" : "0"
      }
      data-stage-queue-region={EXECUTIVE_STAGE_PRODUCTIVITY_REGIONS.executiveQueue.id}
      data-stage-watch-region={EXECUTIVE_STAGE_PRODUCTIVITY_REGIONS.watchTerritory.id}
      data-stage-camera-contract-prod={productivityObservability.cameraContract}
      data-stage-topology-z-contract={String(
        productivityObservability.topologyZContract,
      )}
      data-visual-audit-namespace="nexora.visual-stage-audit"
      data-choreography-anchor={interaction.focusedSubjectId ?? "none"}
      data-connection-count={String(interaction.scene.connections.length)}
      data-revealed-connection-count={String(
        interaction.scene.connections.filter(
          (connection) => connection.emphasized || connection.opacity >= 0.5,
        ).length,
      )}
      data-context-node-count={String(interaction.contextNodes.length)}
      data-catalog-primary-count={String(
        stageBodyPopulation.catalogPrimaryCount,
      )}
      data-primary-body-count={String(stageBodyPopulation.composedPrimaryCount)}
      data-visible-data-object-count={String(stageInventory.dataSources)}
      data-visible-organizational-object-count={String(stageInventory.organizationalObjects)}
      data-rendered-stage-body-count={String(
        stageBodyPopulation.renderedStageBodyCount,
      )}
      data-executive-work-center-id={
        stageBodyPopulation.executiveWorkCenterId ?? "none"
      }
      data-stage-population-badge-source={
        stageBodyPopulation.operatorFacingSource
      }
      data-camera-navigation="stage-2d-1-disabled"
      data-stage-camera-mode={stage2dObservability.cameraMode}
      data-stage-camera-target={stage2dObservability.cameraTarget}
      data-stage-camera-azimuth={stage2dObservability.azimuthDeg}
      data-stage-camera-elevation={stage2dObservability.elevationDeg}
      data-stage-camera-distance={stage2dObservability.distance}
      data-stage-camera-base-distance="11"
      data-stage-camera-effective-distance={String(safeViewportFit.effectiveDistance)}
      data-stage-camera-fit-reason={safeViewportFit.reason}
      data-stage-camera-fit-conflict={safeViewportFit.conflict}
      data-stage-safe-viewport={`${safeViewportInsets.left},${safeViewportInsets.top},${safeViewportInsets.right},${safeViewportInsets.bottom}`}
      data-stage-camera-fov={stage2dObservability.fov}
      data-stage-camera-pointer-offset={stage2dObservability.pointerOffset}
      data-stage-depth={stage2dObservability.stageDepth}
      data-stage-camera-contract={stage2dObservability.contract}
      data-stage-plane={topologyPlaneObservability.stagePlane}
      data-stage-position-mode={topologyPlaneObservability.positionMode}
      data-stage-topology-contract={topologyPlaneObservability.contract}
      data-stage-topology-mode={readabilityObservability.topologyMode}
      data-stage-anchor-object-id={readabilityObservability.anchorObjectId}
      data-stage-anchor-position={readabilityObservability.anchorPosition}
      data-stage-neighborhood-depth={
        readabilityObservability.topologyMode === "anchored"
          ? readabilityObservability.neighborhoodDepth
          : "none"
      }
      data-stage-related-visible={readabilityObservability.relatedVisible}
      data-stage-secondary-visible={readabilityObservability.secondaryVisible}
      data-stage-hidden-count={readabilityObservability.hiddenCount}
      data-stage-secondary-overflow={readabilityObservability.secondaryOverflow}
      data-stage-routing-mode={readabilityObservability.routingMode}
      data-stage-recomposition-contract="stage-2d-3"
      data-stage-readability-contract={readabilityObservability.contract}
      data-stage-navigation-mode={navigationTrailObservability.navigationMode}
      data-stage-navigation-scope={navigationTrailObservability.navigationScope}
      data-stage-navigation-scope-status={
        navigationTrailObservability.navigationScopeStatus
      }
      data-stage-navigation-depth={navigationTrailObservability.navigationDepth}
      data-stage-navigation-visible-count={
        navigationTrailObservability.visibleCount
      }
      data-stage-navigation-overflow-before={
        navigationTrailObservability.overflowBefore
      }
      data-stage-navigation-overflow-after={
        navigationTrailObservability.overflowAfter
      }
      data-stage-navigation-current-index={
        navigationTrailObservability.currentIndex
      }
      data-stage-navigation-current-object-id={
        navigationTrailObservability.currentObjectId
      }
      data-stage-navigation-subject-ids={navigationTrail.objectIds.join("|")}
      data-stage-navigation-entry-ids={navigationTrail.trailEntryIds.join("|")}
      data-stage-navigation-current-entry-id={
        navigationTrail.currentIndex >= 0
          ? navigationTrail.trailEntryIds[navigationTrail.currentIndex] ?? "none"
          : "none"
      }
      data-stage-navigation-can-back={navigationTrailObservability.canBack}
      data-stage-navigation-can-forward={
        navigationTrailObservability.canForward
      }
      data-stage-navigation-contract={navigationTrailObservability.contract}
      data-stage-visual-certification={visualObservability.visualCertification}
      data-stage-anchor-world-center={visualObservability.anchorWorldCenter}
      data-stage-anchor-screen-centered={
        visualObservability.anchorScreenCentered
      }
      data-stage-object-plane={visualObservability.objectPlane}
      data-stage-visual-overlap-count={visualObservability.visualOverlapCount}
      data-stage-control-collision-count={
        visualObservability.controlCollisionCount
      }
      data-stage-layout-overlap-count={
        readabilityObservability.layoutOverlapCount
      }
      data-stage-layout-min-gap={readabilityObservability.layoutMinGap}
      data-stage-layout-status={readabilityObservability.layoutStatus}
      data-stage-collection-integrity={
        collectionIntegrity?.contract ?? "inactive"
      }
      data-stage-collection-final-xy-writer={
        collectionIntegrity?.finalXyWriter ?? "none"
      }
      data-stage-collection-member-ids={
        collectionIntegrity?.memberIds.join("|") ?? "none"
      }
      data-stage-collection-watch-context-ids={
        collectionIntegrity?.watchContextIds.join("|") ?? "none"
      }
      data-stage-collection-duplicate-object-ids={
        collectionIntegrity?.duplicateObjectIds.join("|") ?? "none"
      }
      data-stage-collection-hidden-watch-ids={
        collectionIntegrity?.hiddenWatchIds.join("|") ?? "none"
      }
      data-stage-collection-overlap-count={
        collectionIntegrity?.overlapCount ?? "none"
      }
      data-stage-collection-min-gap={
        collectionIntegrity?.minObservedGap ?? "none"
      }
      data-stage-collection-required-gap={
        collectionIntegrity?.requiredGap ?? "none"
      }
      data-stage-collection-layout-status={
        collectionIntegrity?.layoutStatus ?? "none"
      }
      data-stage-collection-snapshots={
        collectionIntegrity == null
          ? "[]"
          : JSON.stringify(collectionIntegrity.snapshots)
      }
      data-stage-planar-body-count={String(
        fixedCameraInteraction.scene.objects.filter(
          (entry) => entry.disclosureState !== "hidden",
        ).length,
      )}
      data-stage-volumetric-body-count="0"
      data-stage-visual-certification-fix="stage-2d-6v-fix"
      data-stage-semantic-plane-z={deepZObservability.semanticPlaneZ}
      data-stage-depth-environment={deepZObservability.depthEnvironment}
      data-stage-depth-near={deepZObservability.depthNear}
      data-stage-depth-far={deepZObservability.depthFar}
      data-stage-depth-interactive={deepZObservability.depthInteractive}
      data-stage-depth-enabled={deepZObservability.enabled}
      data-stage-depth-contract={deepZObservability.contract}
      data-stage-camera-fixed={deepZObservability.cameraFixed}
      data-stage-object-geometry={object3dObservability.objectGeometry}
      data-stage-object-3d-enabled={object3dObservability.enabled}
      data-stage-object-3d-max-depth={object3dObservability.maxDepth}
      data-stage-object-3d-contract={object3dObservability.contract}
      data-stage-object-geometry-origin={object3dObservability.geometryOrigin}
      data-stage-3dobj-contract={object3dVisualObservability.contract}
      data-ovs-1-contract={ovsLanguageObservability.contract}
      data-ovs-1-identity={ovsLanguageIdentity.id}
      data-ovs-1-enabled={ovsLanguageObservability.enabled}
      data-ovs-1-family={ovsLanguageObservability.family}
      data-ovs-1-primitive={ovsLanguageObservability.primitive}
      data-ovs-3-contract={ovs3Observability.contract}
      data-ovs-3-identity={ovs3Observability.identity}
      data-ovs-3-enabled={ovs3Observability.enabled}
      data-ovs-3-family={ovs3Observability.family}
      data-ovs-3-scene={ovs3Observability.sceneStatus}
      data-ovs-3-data={ovs3Observability.dataRepresentation}
      data-ovs-3-structures={ovs3Observability.structureCount}
      data-ovs-3-roadmap={ovs3Observability.roadmapFamily}
      data-stage-3dobj-enabled={object3dVisualObservability.enabled}
      data-stage-3dobj-kind={object3dVisualObservability.kind}
      data-stage-3dobj-depth={object3dVisualObservability.depth}
      data-stage-3dobj-bevel={object3dVisualObservability.bevel}
      data-stage-3dobj-profile={object3dVisualObservability.profile}
      data-stage-3dobj-material-role={object3dVisualObservability.materialRole}
      data-stage-3dobj-front-z={object3dVisualObservability.frontZ}
      data-stage-3dobj-back-z={object3dVisualObservability.backZ}
      data-stage-3dobj-surface-contract={object3dSurfaceObservabilityView.contract}
      data-stage-3dobj-surface-enabled={object3dSurfaceObservabilityView.enabled}
      data-stage-3dobj-symbol-kind={object3dSurfaceObservabilityView.symbolKind}
      data-stage-3dobj-surface-role={object3dSurfaceObservabilityView.surfaceRole}
      data-stage-3dobj-symbol-depth={object3dSurfaceObservabilityView.symbolDepth}
      data-stage-3dobj-symbol-scale={object3dSurfaceObservabilityView.symbolScale}
      data-stage-3dobj-face-inset={object3dSurfaceObservabilityView.faceInset}
      data-stage-3dobj-face-readability={
        object3dSurfaceObservabilityView.faceReadability
      }
      data-stage-3dobj-symbol-body-ratio={
        object3dSurfaceObservabilityView.symbolBodyRatio
      }
      data-stage-3dobj-symbol-contrast={
        object3dSurfaceObservabilityView.symbolContrast
      }
      data-stage-3dobj-territory-dominance={
        object3dSurfaceObservabilityView.territoryDominance
      }
      data-stage-3dobj-face-calibration={
        object3dSurfaceObservabilityView.calibration
      }
      data-stage-3dobj-form-contract={object3dFormObservability.contract}
      data-stage-3dobj-form-profile={object3dFormObservability.formProfile}
      data-stage-3dobj-aspect-ratio={object3dFormObservability.aspectRatio}
      data-stage-3dobj-front-scale={object3dFormObservability.frontScale}
      data-stage-3dobj-taper={object3dFormObservability.taper}
      data-stage-3dobj-recess-profile={object3dFormObservability.recessProfile}
      data-stage-3dobj-edge-profile={object3dFormObservability.edgeProfile}
      data-stage-3dobj-form-enabled={object3dFormObservability.enabled}
      data-stage-3dobj-symbol-visible={
        object3dSymbolsVisible && !object3dFormOnly ? "true" : "false"
      }
      data-stage-3dobj-territory-visible={
        object3dTerritoryVisible && !object3dFormOnly ? "true" : "false"
      }
      data-stage-3dobj-form-only={object3dFormOnly ? "true" : "false"}
      data-stage-object-presence={objectPresenceEnabled ? "v2" : "v1"}
      data-stage-object-presence-enabled={
        objectPresenceEnabled ? "true" : "false"
      }
      data-stage-object-presence-contract={presenceObservability.contract}
      data-stage-object-presence-identity={presenceIdentity.id}
      data-stage-object-presence-version={presenceIdentity.version}
      data-stage-object-presence-query={objectPresenceQuery}
      data-stage-label-contract={labelGrammarObservability.contract}
      data-stage-label-identity={labelGrammarIdentity.id}
      data-stage-label-version={labelGrammarIdentity.version}
      data-stage-label-visible-count={
        labelGrammarObservability.labelVisibleCount
      }
      data-stage-label-hidden-count={labelGrammarObservability.labelHiddenCount}
      data-stage-label-collision-count={
        labelGrammarObservability.labelCollisionCount
      }
      data-stage-label-overflow-count={
        labelGrammarObservability.labelOverflowCount
      }
      data-stage-primary-edge-count={labelGrammarObservability.primaryEdgeCount}
      data-stage-secondary-edge-count={
        labelGrammarObservability.secondaryEdgeCount
      }
      data-stage-edge-label-collision-count={
        labelGrammarObservability.edgeLabelCollisionCount
      }
      data-stage-sector-compression={
        labelGrammarObservability.sectorCompression
      }
      data-stage-visual-balance-contract={visualBalanceObservability.contract}
      data-stage-visual-balance-identity={visualBalanceIdentity.id}
      data-stage-visual-balance-version={visualBalanceIdentity.version}
      data-stage-anchor-count={visualBalanceObservability.anchorCount}
      data-stage-related-count={visualBalanceObservability.relatedCount}
      data-stage-peripheral-count={visualBalanceObservability.peripheralCount}
      data-stage-context-count={visualBalanceObservability.contextCount}
      data-stage-orphan-label-count={
        visualBalanceObservability.orphanLabelCount
      }
      data-stage-hard-overlap-count={
        visualBalanceObservability.hardOverlapCount
      }
      data-stage-min-gap={visualBalanceObservability.minGap}
      data-stage-unrelated-visible-edge-count={
        visualBalanceObservability.unrelatedVisibleEdgeCount
      }
      data-stage-visual-centroid-x={visualBalanceObservability.visualCentroidX}
      data-stage-visual-centroid-y={visualBalanceObservability.visualCentroidY}
      data-stage-reserved-region-collision-count={
        containmentObservability.reservedRegionCollisionCount
      }
      data-stage-containment-contract={containmentObservability.contract}
      data-stage-containment-identity={containmentIdentity.id}
      data-stage-containment-version={containmentIdentity.version}
      data-stage-containment-status={
        containmentObservability.containmentStatus
      }
      data-stage-boundary-violation-count={
        containmentObservability.boundaryViolationCount
      }
      data-stage-bottom-boundary-violation-count={
        containmentObservability.bottomBoundaryViolationCount
      }
      data-stage-contained-object-count={
        containmentObservability.containedObjectCount
      }
      data-stage-clipped-object-count={
        containmentObservability.clippedObjectCount
      }
      data-stage-thread-contract={threadObservability.contract}
      data-stage-thread-identity={threadIdentity.id}
      data-stage-thread-version={threadIdentity.version}
      data-stage-thread-state={threadObservability.threadState}
      data-stage-thread-anchor={threadObservability.threadAnchor}
      data-stage-thread-id={threadObservability.threadId}
      data-stage-thread-subject-count={threadObservability.subjectCount}
      data-stage-thread-problem-count={threadObservability.problemCount}
      data-stage-thread-scenario-count={threadObservability.scenarioCount}
      data-stage-thread-decision-count={threadObservability.decisionCount}
      data-stage-thread-execution-count={threadObservability.executionCount}
      data-stage-thread-selected-subject={threadObservability.selectedSubjectId}
      data-stage-thread-orphan-label-count={
        threadObservability.orphanLabelCount
      }
      data-stage-thread-clipped-object-count={
        threadObservability.clippedObjectCount
      }
      data-stage-thread-overlap-count={threadObservability.overlapCount}
      data-stage-thread-gateway-contract={threadObservability.fixContract}
      data-stage-thread-gateway-identity={gatewayIdentity.id}
      data-stage-thread-gateway-state={threadObservability.gatewayState}
      data-stage-thread-gateway-count={threadObservability.gatewayCount}
      data-stage-thread-gateway-visible={threadObservability.gatewayVisible}
      data-stage-thread-gateway-x={threadObservability.gatewayX}
      data-stage-thread-gateway-y={threadObservability.gatewayY}
      data-stage-thread-gateway-hit-target={
        threadObservability.gatewayHitTarget
      }
      data-stage-thread-gateway-overlap-count={
        threadObservability.gatewayOverlapCount
      }
      data-stage-thread-gateway-clipped={threadObservability.gatewayClipped}
      data-stage-thread-gateway-reserved-collision-count={
        threadObservability.gatewayReservedCollisionCount
      }
      data-stage-thread-collapse-identity={collapsePlacement.id}
      data-stage-thread-collapse-surface={
        EXECUTIVE_THREAD_COLLAPSE_CONTROL_SURFACE.ownerTestId
      }
      data-stage-thread-collapse-control={
        EXECUTIVE_THREAD_COLLAPSE_CONTROL_SURFACE.controlTestId
      }
      data-stage-thread-collapse-available={
        collapseNode != null ? "true" : "false"
      }
      data-stage-thread-collapse-world-occupancy="false"
      data-stage-thread-control-state={threadControlAction ?? "none"}
      data-stage-thread-control-available={
        threadControlNode != null ? "true" : "false"
      }
      data-stage-thread-control-world-occupancy="false"
      data-stage-label-territory-contract={labelObservability.contract}
      data-stage-label-territory-identity={labelIdentity.id}
      data-stage-label-territory-version={labelIdentity.version}
      data-stage-label-territory-visible-count={labelObservability.visibleCount}
      data-stage-label-territory-hidden-count={labelObservability.hiddenCount}
      data-stage-label-territory-collision-count={labelObservability.collisionCount}
      data-stage-label-territory-body-overlap-count={labelObservability.bodyOverlapCount}
      data-stage-label-territory-owner-violation-count={
        labelObservability.ownerViolationCount
      }
      data-stage-label-territory-reserved-collision-count={
        labelObservability.reservedCollisionCount
      }
      data-stage-label-territory-clipped-count={labelObservability.clippedCount}
      data-stage-motion-contract="stage-motion-1"
      data-stage-motion-authority="stage-motion-1"
      data-stage-motion-easing="easeOutCubic"
      data-stage-motion-duration-ms={String(
        EXECUTIVE_STAGE_MOTION.topologyDurationMs,
      )}
      data-stage-motion-identity={motionIdentity.id}
      data-stage-motion-version={motionIdentity.version}
      data-focused-target-z={focusedTargetZ}
      tabIndex={0}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: cockpit.stageBg,
        outline: "none",
      }}
    >
      {menuDock && menuSlots.onStage
        ? createPortal(onStageMenu, menuSlots.onStage)
        : null}
      {menuDock && menuSlots.navigation
        ? createPortal(stageNavigation, menuSlots.navigation)
        : null}
      {menuDock ? null : (
      <div
        data-testid="nexora-stage-control-band"
        style={{
          flex: "0 0 auto",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-start",
          gap: "0.45rem",
          padding: "0.4rem 0.65rem",
          minWidth: 0,
          position: "relative",
          zIndex: 2,
        }}
      >
        {onStageMenu}
        {stageNavigation}
      </div>
      )}
      <div
        data-testid="nexora-stage-scene-region"
        style={{
          flex: "1 1 auto",
          minHeight: 0,
          position: "relative",
          overflow: "hidden",
        }}
      >
      <NexoraStagePerformanceProbe />
      <div
        data-testid="nexora-stage-atmosphere-overlay"
        aria-hidden="true"
        data-atmosphere-channel="stage-environment"
        data-atmosphere-mode={warRoomAtmosphere?.mode ?? atmosphereMode}
        style={stageAtmosphereOverlayStyle(warRoomAtmosphere, atmosphereMode, stageTheme)}
      />
      <div
        data-testid="nexora-stage-a11y"
        aria-live="polite"
        style={{
          position: "absolute",
          width: 1,
          height: 1,
          overflow: "hidden",
          clip: "rect(0 0 0 0)",
        }}
      >
        {`${
          focusedLabel
            ? `Focused subject: ${focusedLabel}. Presentation: ${presentationViewModel.state}`
            : `Overview · ${workspaceLabel}. Presentation: ${presentationViewModel.state}`
        }${
          warRoomAtmosphere?.accessibilityDescription
            ? ` ${warRoomAtmosphere.accessibilityDescription}`
            : ""
        }`}
      </div>

      <NexoraSubjectReport
        viewModel={presentationViewModel}
        overlayPlacement={resolvedOverlayPlacement.report}
      />
      <NexoraSubjectOperation
        viewModel={presentationViewModel}
        overlayPlacement={resolvedOverlayPlacement.operation}
        onAction={onPresentationAction}
      />
      {decisionComparison != null && decisionCommitment == null ? (
        <NexoraDecisionTheatreComparisonSurface
          comparison={decisionComparison}
          overlayPlacement={resolvedOverlayPlacement.comparison}
          onLevelChange={onComparisonLevelChange ?? (() => undefined)}
          onAsk={onAskComparisonQuestion ?? (() => undefined)}
          onReviewDecision={onReviewDecision}
        />
      ) : null}

      {contextualVisuals.specs[0] ? (
        <NexoraStageContextualVisual
          spec={contextualVisuals.specs[0]}
          overlayPlacement={resolvedOverlayPlacement.chart ?? undefined}
          onDismiss={requestedVisual ? onDismissVisual : undefined}
        />
      ) : null}
      {paretoPresentation && paretoWorkspaceId ? (
        <NexoraParetoDirectorSurface
          presentation={paretoPresentation}
          workspaceId={paretoWorkspaceId}
          deckId={paretoDeckId}
          onDismiss={onDismissVisual}
        />
      ) : analyticalChartPresentation && paretoWorkspaceId ? (
        <NexoraAnalyticalDirectorSurface
          presentation={analyticalChartPresentation}
          workspaceId={paretoWorkspaceId}
          deckId={paretoDeckId}
          onDismiss={onDismissVisual}
        />
      ) : null}

      {/* STAGE-2D:1 — SP:1.3 camera navigation controls intentionally unmounted. */}

      {!webglSupported ? (
        fallback
      ) : (
        <StageErrorBoundary fallback={fallback}>
          <div
            ref={canvasHostRef}
            data-testid="nexora-stage-canvas-host"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              isolation: "isolate",
              zIndex: 0,
              overflow: "hidden",
            }}
          >
            <NexoraStageCanvas
              presentation={fixedCameraInteraction}
              environment={environment}
              dataObjectStage={dataObjectStage}
              isometricVisual={ovs3Visual}
              fitDistance={safeViewportFit.effectiveDistance}
              onSelectSubject={(id) => onSelectSubject(id)}
              onSelectDataObject={onSelectDataObject}
              onRepositionDataObject={onRepositionDataObject}
              spatialEpoch={spatialEpoch}
              solarLayout={solarLayout}
              decisionSolarLayout={decisionSolarLayout}
              onClearSelection={onClearSelection}
            />
            <NexoraStageRenderedBoundsTruthOverlay
              presentation={fixedCameraInteraction}
            />
          </div>
        </StageErrorBoundary>
      )}
      </div>
    </div>
  );
}
