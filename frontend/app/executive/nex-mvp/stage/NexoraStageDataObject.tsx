"use client";

import { Html } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { NEXORA_DATA_OBJECT_STAGE_APPEARANCE, resolveNexoraDataObjectTokenMaterial } from "@/app/lib/decision-theatre/nexoraDataObjectStageAppearance";
import {
  dataObjectStageCaptionLines,
  resolveDataObjectStageCaption,
  type NexoraDecisionTheatreDataObjectStageParticipant,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection";
import { EXECUTIVE_STAGE_LABEL_MEASUREMENT } from "@/app/lib/spatial-presentation/executiveStageObjectLabelTerritory";
import { semanticStagePositionFromWorldHit, stagePointerDrag } from "./stageDataObjectDragEpoch";

type Props = Readonly<{
  participant: NexoraDecisionTheatreDataObjectStageParticipant;
  onSelect: (dataObjectId: string) => void;
  onReposition?: (dataObjectId: string, position: { x: number; y: number; z: 0 }) => boolean;
  spatialEpoch?: string;
  presentationOffset?: Readonly<{ x: number; y: number }>;
}>;

/** Native R3F DATA_OBJECT renderer. Presentation-only; it owns no source state. */
export function NexoraStageDataObject({
  participant,
  onSelect,
  onReposition,
  spatialEpoch = "",
  presentationOffset = { x: 0, y: 0 },
}: Props) {
  const { dataObject, presentation } = participant;
  const selected = presentation.selected;
  const unresolved = dataObject.unresolvedFieldCount > 0;
  const caption = resolveDataObjectStageCaption({
    dataObject,
    ownerX: 0,
    ownerY: 0,
    side: presentation.labelSide,
    scale: presentation.scale,
  });
  const token = resolveNexoraDataObjectTokenMaterial({
    ...(dataObject.impactRole ? { impactRole: dataObject.impactRole } : {}),
    decisionDomain: dataObject.decisionDomain != null,
    selected,
  });
  const appearance = NEXORA_DATA_OBJECT_STAGE_APPEARANCE;
  const select = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    onSelect(dataObject.id);
  };
  const { camera, gl } = useThree();
  const dragging = useRef(false);
  const dragEpoch = useRef(spatialEpoch);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const plane = useMemo(() => new Plane(new Vector3(0, 0, 1), 0), []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const pointer = useMemo(() => new Vector2(), []);
  const hit = useMemo(() => new Vector3(), []);
  useEffect(() => {
    const element = gl.domElement;
    const move = (event: PointerEvent) => {
      const origin = dragOrigin.current;
      const pointerDeltaPx = origin
        ? Math.hypot(event.clientX - origin.x, event.clientY - origin.y)
        : 0;
      const dragMove = stagePointerDrag(
        dragging.current,
        dragEpoch.current,
        spatialEpoch,
        pointerDeltaPx,
      );
      if (dragMove === "idle" || !onReposition) return;
      if (dragMove === "cancel") {
        dragging.current = false;
        dragOrigin.current = null;
        return;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectPlane(plane, hit)) return;
      onReposition(
        dataObject.id,
        semanticStagePositionFromWorldHit(hit, presentationOffset),
      );
    };
    const stop = () => {
      dragging.current = false;
      dragOrigin.current = null;
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", stop);
    element.addEventListener("pointercancel", stop);
    return () => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", stop);
      element.removeEventListener("pointercancel", stop);
    };
  }, [camera, dataObject.id, gl, hit, onReposition, plane, pointer, presentationOffset, raycaster, spatialEpoch]);
  const beginDrag = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    dragging.current = true;
    dragEpoch.current = spatialEpoch;
    dragOrigin.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
  };
  const selectFromCaption = (event: { stopPropagation: () => void; preventDefault: () => void }) => {
    event.stopPropagation();
    event.preventDefault();
    onSelect(dataObject.id);
  };

  return (
    <group
      position={presentation.targetPosition}
      scale={presentation.scale}
      userData={{
        objectId: dataObject.id,
        canonicalId: dataObject.id,
        sourceId: dataObject.sourceId,
        sourceType: dataObject.sourceType,
        visualFamily: dataObject.visualFamily,
        stageInstanceId: `stage:${dataObject.id}`,
        projectionAuthority: participant.placementAuthority,
        visibilityReason: participant.visibilityReason,
        selected,
        businessFocus: false,
        writesDataReality: false,
        visualAudit: "stage-data-object",
      }}
    >
      {/* Hexagonal source token — engineered family form, not an executive body. */}
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]} onClick={select} onPointerDown={beginDrag}>
        <cylinderGeometry args={[0.42, 0.42, 0.22, 6]} />
        <meshStandardMaterial
          color={token.color}
          metalness={token.metalness}
          roughness={token.roughness}
          emissive={token.emissive}
          emissiveIntensity={token.emissiveIntensity}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]} onClick={select}>
        <ringGeometry args={[appearance.edge.innerRadius, appearance.edge.outerRadius, 6]} />
        <meshBasicMaterial color={appearance.edge.color} transparent opacity={appearance.edge.opacity} depthWrite={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]} position={[0, 0, 0.02]} onClick={select}>
        <cylinderGeometry args={[0.3, 0.3, 0.05, 6]} />
        <meshStandardMaterial color={appearance.inner.color} metalness={appearance.inner.metalness} roughness={appearance.inner.roughness} />
      </mesh>

      {/* CSV subtype lattice — form identity, not a file icon and not color coding. */}
      {dataObject.sourceType === "csv" ? [-0.09, 0, 0.09].map((x) => (
        <mesh key={`v-${x}`} position={[x, 0.02, 0.14]} onClick={select}>
          <boxGeometry args={[0.028, 0.2, 0.02]} />
          <meshStandardMaterial color={appearance.lattice.vertical} metalness={appearance.lattice.metalness} roughness={appearance.lattice.roughness} />
        </mesh>
      )) : null}
      {dataObject.sourceType === "csv" ? [-0.07, 0.07].map((y) => (
        <mesh key={`h-${y}`} position={[0, y, 0.14]} onClick={select}>
          <boxGeometry args={[0.22, 0.022, 0.02]} />
          <meshStandardMaterial color={appearance.lattice.horizontal} metalness={appearance.lattice.metalness} roughness={appearance.lattice.roughness} />
        </mesh>
      )) : null}
      {dataObject.sourceType === "csv" ? (
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 4]} position={[0, 0.28, 0.13]} onClick={select}>
        <cylinderGeometry args={[0.055, 0.055, 0.03, 4]} />
        <meshStandardMaterial color={appearance.lattice.diamond} metalness={appearance.lattice.metalness} roughness={appearance.lattice.roughness} />
      </mesh>
      ) : null}

      {selected ? (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]}>
          <ringGeometry args={[0.5, 0.55, 6]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.42} depthWrite={false} />
        </mesh>
      ) : null}
      {unresolved ? (
        <mesh position={[0.3, 0.22, 0.16]}>
          <circleGeometry args={[0.032, 12]} />
          <meshBasicMaterial color="#c9a86a" transparent opacity={0.86} />
        </mesh>
      ) : null}

      <Html
        center
        position={[caption.offsetX, caption.offsetY, 0]}
        distanceFactor={EXECUTIVE_STAGE_LABEL_MEASUREMENT.distanceFactor}
        zIndexRange={[90, 0]}
        style={{
          pointerEvents: "auto",
          userSelect: "none",
          whiteSpace: "nowrap",
          transformOrigin: EXECUTIVE_STAGE_LABEL_MEASUREMENT.paintOrigin,
        }}
      >
        <span
          data-testid={`nexora-stage-data-object-label-${dataObject.id}`}
          onClick={selectFromCaption}
          data-data-object-id={dataObject.id}
          data-source-id={dataObject.sourceId}
          data-source-type={dataObject.sourceType}
          data-source-status={unresolved ? "needs-clarification" : "ready"}
          data-label-side={presentation.labelSide}
          data-stage-position={presentation.targetPosition.join(",")}
          data-impact-role={dataObject.impactRole ?? "none"}
          aria-label={dataObjectStageCaptionLines(dataObject).join(", ")}
          style={{
            display: "grid",
            gap: 2,
            color: "rgba(241,245,249,0.92)",
            fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
            fontSize: 9,
            fontWeight: 600,
            letterSpacing: "0.045em",
            textAlign: "center",
            textShadow: "0 1px 6px rgba(2,6,14,0.82)",
            cursor: "pointer",
          }}
        >
          <span>{dataObject.label}</span>
          <span style={{ color: "rgba(226,232,240,0.86)", fontSize: 7, textTransform: "uppercase" }}>
            {dataObjectStageCaptionLines(dataObject)[1]}
          </span>
        </span>
      </Html>
    </group>
  );
}
