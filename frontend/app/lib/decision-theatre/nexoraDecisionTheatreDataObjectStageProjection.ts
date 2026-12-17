/**
 * DATA-UX:4 — Director-owned, read-only spatial presentation of canonical DATA_OBJECTs.
 * No RDI, Data Reality, focus, relationship, or Stage truth is stored here.
 */

import type {
  NexoraMVPStageConnectionPresentation,
  NexoraMVPStageObjectPresentation,
} from "../nex-mvp/nexora3DExecutiveStage.ts";
import type { NexoraDecisionTheatreDataObject } from "./nexoraDecisionTheatreDataObjectProjection.ts";
import {
  resolveExecutiveStageSharedCaptionBox,
  type ExecutiveStageLabelSide,
} from "../spatial-presentation/executiveStageObjectLabelTerritory.ts";
import { parseStagePlanePosition } from "../scene-org/sceneOrgSavedSceneSpatialState.ts";

export const nexoraDecisionTheatreDataObjectStageProjectionIdentity =
  "DATA-UX:4/DirectorDataObjectStageProjection" as const;

const ORGANIZATIONAL_TYPE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  ORGANIZATION_UNIT: "Organizational Unit",
  MACHINE: "Machine",
  PERSON_ROLE: "Role",
  ACTIVITY: "Activity",
  RESOURCE: "Resource",
  PROJECT: "Project",
  PRODUCT: "Product",
});

function readableOrganizationalType(objectType: string): string {
  return ORGANIZATIONAL_TYPE_LABELS[objectType] ?? objectType.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const DENSITY_OMIT_INTENTS = Object.freeze([
  "COMPARE_CANDIDATES",
  "REVIEW_COMMITMENT",
  "REVIEW_CONSEQUENCE",
] as const);

/** Family scale. Row count does not change it. Camera authority is unchanged. */
export const NEXORA_DATA_OBJECT_STAGE_SCALE = 1 as const;

export function dataObjectStageCaptionLines(
  dataObject: NexoraDecisionTheatreDataObject,
): readonly [string, string] {
  if (dataObject.decisionDomain) {
    return [
      dataObject.label,
      `${dataObject.decisionDomain.kind} · ${dataObject.decisionDomain.lifecycleStatus}`,
    ];
  }
  if (dataObject.organizational) {
    return [dataObject.label, readableOrganizationalType(dataObject.organizational.objectType)];
  }
  const status = dataObject.unresolvedFieldCount > 0 ? "Needs clarification" : "Ready";
  return [dataObject.label, `Data source · CSV · ${status}`];
}

/**
 * One caption box for the renderer and the obstacle pass.
 * Side defaults to the object-caption contract: top-right.
 */
export function resolveDataObjectStageCaption(input: {
  readonly dataObject: NexoraDecisionTheatreDataObject;
  readonly ownerX: number;
  readonly ownerY: number;
  readonly side?: ExecutiveStageLabelSide;
  readonly scale?: number;
  readonly viewportHeight?: number;
}): ReturnType<typeof resolveExecutiveStageSharedCaptionBox> {
  const scale = input.scale ?? NEXORA_DATA_OBJECT_STAGE_SCALE;
  return resolveExecutiveStageSharedCaptionBox({
    ownerX: input.ownerX,
    ownerY: input.ownerY,
    halfExtent: 0.52 * scale,
    kind: "object",
    lines: dataObjectStageCaptionLines(input.dataObject),
    side: input.side ?? "top-right",
    singleLine: true,
    footprintScale: 1.6,
    ...(input.viewportHeight != null ? { viewportHeight: input.viewportHeight } : {}),
  });
}

export type NexoraDecisionTheatreDataObjectStageParticipant = Readonly<{
  dataObject: NexoraDecisionTheatreDataObject;
  presentation: NexoraMVPStageObjectPresentation;
  visibilityReason: "manager-requested-data-inspection" | "explicit-data-inspection";
  placementAuthority: typeof nexoraDecisionTheatreDataObjectStageProjectionIdentity;
  sceneIntent: "ORIENT_TO_STAGE" | "PRESERVE_SCENE";
}>;

export type NexoraDecisionTheatreDataObjectStageProjection = Readonly<{
  identity: typeof nexoraDecisionTheatreDataObjectStageProjectionIdentity;
  participants: readonly NexoraDecisionTheatreDataObjectStageParticipant[];
  connections: readonly NexoraMVPStageConnectionPresentation[];
  diagnostics: Readonly<{
    canonicalSourceIds: readonly string[];
    dataObjectIds: readonly string[];
    stageInstanceIds: readonly string[];
    selectedDataObjectId: string | null;
    businessFocusId: string | null;
    relationshipIds: readonly string[];
    relationshipSemantics: readonly string[];
    visibilityReasons: readonly string[];
    duplicateCount: number;
    directorOwnsPlacement: true;
    projectionOnly: true;
    mutatesBusinessFocus: false;
    mutatesDataReality: false;
  }>;
}>;

function stableUnique(values: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(values)]);
}

/** Stage-plane tuple. Z stays the render plane, matching SceneOrgStagePlanePosition. */
type DataObjectStagePlanePosition = readonly [number, number, 0];

function resolvePlacement(
  index: number,
  count: number,
  stageObjects: readonly NexoraMVPStageObjectPresentation[],
): DataObjectStagePlanePosition {
  const visible = stageObjects.filter((entry) => entry.disclosureState !== "hidden");
  const centerX = visible.length
    ? visible.reduce((sum, entry) => sum + entry.targetPosition[0], 0) / visible.length
    : 0;
  const lowestY = visible.length
    ? Math.min(...visible.map((entry) => entry.targetPosition[1]))
    : 0;
  const spacing = Math.min(2.1, count <= 1 ? 2.1 : 5.4 / (count - 1));
  const x = Math.max(-2.7, Math.min(2.7, centerX + (index - (count - 1) / 2) * spacing));
  const y = Math.max(-2.65, Math.min(-1.72, lowestY - 1.15));
  return Object.freeze([x, y, 0] as const);
}

const DATA_OBJECT_BODY_RADIUS = 0.53;
const DATA_OBJECT_BODY_GAP = 0.28;

/** Keep each mesh inside the space between its center and the nearest neighbor. */
function dataObjectBodyScales(
  positions: readonly (readonly [number, number, number])[],
): readonly number[] {
  return positions.map((position, index) => {
    let nearest = Number.POSITIVE_INFINITY;
    positions.forEach((other, otherIndex) => {
      if (otherIndex === index) return;
      nearest = Math.min(nearest, Math.hypot(position[0] - other[0], position[1] - other[1]));
    });
    if (!Number.isFinite(nearest)) return 1;
    return Math.max(
      0.45,
      Math.min(1, (nearest - DATA_OBJECT_BODY_GAP) / (DATA_OBJECT_BODY_RADIUS * 2)),
    );
  });
}

export function projectNexoraDecisionTheatreDataObjectsToStage(input: Readonly<{
  dataObjects: readonly NexoraDecisionTheatreDataObject[];
  visibleDataObjectIds: readonly string[];
  selectedDataObjectId: string | null;
  businessFocusId: string | null;
  stageObjects: readonly NexoraMVPStageObjectPresentation[];
  sceneIntentKind?: string | null;
  labelSide?: ExecutiveStageLabelSide;
  /** Scene-owned stage-plane positions. Present entries replace the solver. */
  spatialPositions?: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  /**
   * Workspace-owned edges already authorized for this Deck.
   * They are drawn between data objects and are not invented here.
   */
  graphEdges?: readonly {
    readonly relationshipId: string;
    readonly sourceObjectId: string;
    readonly targetObjectId: string;
    readonly relationshipType: string;
    readonly direction: "DIRECTED" | "UNDIRECTED";
  }[];
}>): NexoraDecisionTheatreDataObjectStageProjection {
  const labelSide = input.labelSide ?? "top-right";
  const requestedIds = stableUnique(input.visibleDataObjectIds);
  const omitForDensity = DENSITY_OMIT_INTENTS.includes(
    input.sceneIntentKind as (typeof DENSITY_OMIT_INTENTS)[number],
  );
  const visibleIds = omitForDensity
    ? requestedIds.filter((id) => id === input.selectedDataObjectId)
    : requestedIds;
  const byId = new Map(input.dataObjects.map((entry) => [entry.id, entry]));
  const visible = visibleIds.flatMap((id) => byId.get(id) ?? []);
  const positions: readonly DataObjectStagePlanePosition[] = visible.map((dataObject, index) => {
    const saved = parseStagePlanePosition(
      input.spatialPositions?.[dataObject.id]
        ? { x: input.spatialPositions[dataObject.id].x, y: input.spatialPositions[dataObject.id].y, z: 0 }
        : null,
    );
    return saved
      ? Object.freeze([saved.x, saved.y, 0] as const)
      : resolvePlacement(index, visible.length, input.stageObjects);
  });
  const scales = dataObjectBodyScales(positions);
  const participants = Object.freeze(
    visible.map((dataObject, index): NexoraDecisionTheatreDataObjectStageParticipant => {
      const position = positions[index]!;
      const selected = dataObject.id === input.selectedDataObjectId;
      const unresolved = dataObject.unresolvedFieldCount > 0;
      const caption = resolveDataObjectStageCaption({
        dataObject,
        ownerX: position[0],
        ownerY: position[1],
        side: labelSide,
        scale: scales[index] ?? NEXORA_DATA_OBJECT_STAGE_SCALE,
      });
      const resolvedSide = labelSide;
      return Object.freeze({
        dataObject,
        presentation: Object.freeze({
          id: dataObject.id,
          label: dataObject.label,
          kind: "data-object data-source csv",
          role: "peripheral" as const,
          overviewPosition: position,
          targetPosition: position,
          scale: scales[index] ?? NEXORA_DATA_OBJECT_STAGE_SCALE,
          opacity: 0.94,
          emissiveIntensity: selected ? 0.24 : 0.08,
          labelProminence: selected ? "full" as const : "reduced" as const,
          selected,
          focused: false,
          attention: unresolved ? "elevated" as const : "normal" as const,
          status: unresolved ? "unresolved" : "ready",
          executiveVisualState: unresolved ? "unresolved" as const : "normal" as const,
          stateMarker: unresolved ? "unresolved" as const : "none" as const,
          rimIntensity: unresolved ? 0.32 : selected ? 0.22 : 0.08,
          disclosureState: "visible-related" as const,
          spatialRole: "related" as const,
          interactive: true,
          labelVisible: true,
          labelPrimaryLine: dataObject.label,
          labelSecondaryLine: dataObjectStageCaptionLines(dataObject)[1],
          labelSide: resolvedSide,
          labelWorldOffsetX: caption.offsetX,
          labelWorldOffsetY: caption.offsetY,
          labelOwnerDistance: Math.hypot(caption.offsetX, caption.offsetY),
          labelVisibilityMode: selected ? "full" as const : "compact" as const,
          labelTerritoryStatus: "owned" as const,
          stageLabelContract: "stage-label-1" as const,
          compositionMode: "executive-2_5d" as const,
          presentationPosition: Object.freeze({ x: position[0], y: position[1] }),
          depthRole: "background" as const,
          presentationRegion: "background-context" as const,
        }),
        visibilityReason: omitForDensity
          ? "explicit-data-inspection" as const
          : "manager-requested-data-inspection" as const,
        placementAuthority: nexoraDecisionTheatreDataObjectStageProjectionIdentity,
        sceneIntent: omitForDensity ? "PRESERVE_SCENE" as const : "ORIENT_TO_STAGE" as const,
      });
    }),
  );
  const visibleStageIds = new Set(input.stageObjects.map((entry) => entry.id));
  const participantIds = new Set(participants.map((entry) => entry.dataObject.id));
  const graphConnections = Object.freeze((input.graphEdges ?? []).flatMap((edge): readonly NexoraMVPStageConnectionPresentation[] => {
    if (!participantIds.has(edge.sourceObjectId) || !participantIds.has(edge.targetObjectId)) return [];
    return [Object.freeze({
      id: edge.relationshipId,
      sourceId: edge.sourceObjectId,
      targetId: edge.targetObjectId,
      emphasized: edge.sourceObjectId === input.selectedDataObjectId || edge.targetObjectId === input.selectedDataObjectId,
      opacity: 0.72,
      relation: edge.relationshipType,
      visualRole: "context" as const,
      directionCue: edge.direction === "DIRECTED" ? "source-to-target" as const : "none" as const,
      lineWidth: 1.2,
      impliesCausality: false as const,
      linePattern: "solid" as const,
      routeKind: "straight" as const,
    })];
  }));
  const connections = Object.freeze([
    ...graphConnections,
    ...participants.flatMap(({ dataObject }) =>
      dataObject.relationships.flatMap((relationship): readonly NexoraMVPStageConnectionPresentation[] => {
        if (!visibleStageIds.has(relationship.targetId)) return [];
        return [Object.freeze({
          id: relationship.id,
          sourceId: relationship.sourceId,
          targetId: relationship.targetId,
          emphasized: dataObject.id === input.selectedDataObjectId,
          opacity: dataObject.id === input.selectedDataObjectId ? 0.42 : 0.24,
          relation: relationship.semanticRelation,
          visualRole: "context" as const,
          directionCue: "source-to-target" as const,
          lineWidth: 0.9,
          impliesCausality: false as const,
          linePattern: "dashed" as const,
          routeKind: "straight" as const,
        })];
      }),
    ),
  ]);
  return Object.freeze({
    identity: nexoraDecisionTheatreDataObjectStageProjectionIdentity,
    participants,
    connections,
    diagnostics: Object.freeze({
      canonicalSourceIds: Object.freeze(participants.map((entry) => entry.dataObject.sourceId)),
      dataObjectIds: Object.freeze(participants.map((entry) => entry.dataObject.id)),
      stageInstanceIds: Object.freeze(participants.map((entry) => `stage:${entry.dataObject.id}`)),
      selectedDataObjectId: input.selectedDataObjectId,
      businessFocusId: input.businessFocusId,
      relationshipIds: Object.freeze(connections.map((entry) => entry.id)),
      relationshipSemantics: Object.freeze(connections.map((entry) => entry.relation ?? "related")),
      visibilityReasons: Object.freeze(participants.map((entry) => entry.visibilityReason)),
      duplicateCount: input.visibleDataObjectIds.length - requestedIds.length,
      directorOwnsPlacement: true as const,
      projectionOnly: true as const,
      mutatesBusinessFocus: false as const,
      mutatesDataReality: false as const,
    }),
  });
}
