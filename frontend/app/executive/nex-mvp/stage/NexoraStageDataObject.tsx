"use client";

import { Html } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { NEXORA_DATA_OBJECT_STAGE_APPEARANCE, resolveCsvStageShape, resolveNexoraDataObjectTokenMaterial } from "@/app/lib/decision-theatre/nexoraDataObjectStageAppearance";
import {
  dataObjectStageCaptionLines,
  type NexoraDecisionTheatreDataObjectStageParticipant,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection";
import {
  dataObjectGroupScale,
  estimateCaptionCssSize,
} from "@/app/lib/decision-theatre/stageCaptionScreenPlacement";
import { EXECUTIVE_STAGE_LABEL_MEASUREMENT } from "@/app/lib/spatial-presentation/executiveStageObjectLabelTerritory";
import { useStageCaptionOffset } from "./StageCaptionLayout";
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
  const csvToken = dataObject.sourceType === "csv";
  const groupScale = dataObjectGroupScale(dataObject.sourceType, presentation.scale, dataObject.organizational != null);
  const captionLines = dataObjectStageCaptionLines(dataObject);
  const [measuredCaption, setMeasuredCaption] = useState<{ width: number; height: number } | null>(null);
  const estimatedCaption = estimateCaptionCssSize(captionLines[0], captionLines[1]);
  const captionRegistration = useMemo(() => ({
    id: dataObject.id,
    worldX: presentation.targetPosition[0],
    worldY: presentation.targetPosition[1],
    groupScale,
    captionWidth: measuredCaption?.width ?? estimatedCaption.width,
    captionHeight: measuredCaption?.height ?? estimatedCaption.height,
    selected,
  }), [
    dataObject.id,
    estimatedCaption.height,
    estimatedCaption.width,
    groupScale,
    measuredCaption?.height,
    measuredCaption?.width,
    presentation.targetPosition,
    selected,
  ]);
  const placedCaption = useStageCaptionOffset(captionRegistration);
  const captionOffsetX = placedCaption?.x ?? 0.36;
  const captionOffsetY = placedCaption?.y ?? 0.78;
  const captionRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = captionRef.current;
    if (!node) return;
    const read = () => {
      const box = node.getBoundingClientRect();
      const width = Math.ceil(box.width);
      const height = Math.ceil(box.height);
      if (width < 2 || height < 2) return;
      setMeasuredCaption((current) => (
        current != null && Math.abs(current.width - width) < 2 && Math.abs(current.height - height) < 2
          ? current
          : { width, height }
      ));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [captionLines[0], captionLines[1]]);
  const [stageTheme, setStageTheme] = useState<"day" | "night">("night");
  useEffect(() => {
    const read = () => {
      const theme = document.documentElement.getAttribute("data-theme");
      setStageTheme(theme === "day" ? "day" : "night");
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  const csvShape = resolveCsvStageShape(stageTheme);
  const token = resolveNexoraDataObjectTokenMaterial({
    ...(dataObject.impactRole ? { impactRole: dataObject.impactRole } : {}),
    decisionDomain: dataObject.decisionDomain != null,
    selected,
  });
  const appearance = NEXORA_DATA_OBJECT_STAGE_APPEARANCE;
  const select = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (dragMoved.current) {
      dragMoved.current = false;
      return;
    }
    onSelect(dataObject.id);
  };
  const { camera, gl } = useThree();
  const dragging = useRef(false);
  const dragMoved = useRef(false);
  const dragEpoch = useRef(spatialEpoch);
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const capturedPointer = useRef<number | null>(null);
  const plane = useMemo(() => new Plane(new Vector3(0, 0, 1), 0), []);
  const raycaster = useMemo(() => new Raycaster(), []);
  const pointer = useMemo(() => new Vector2(), []);
  const hit = useMemo(() => new Vector3(), []);
  const beginDrag = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    dragging.current = true;
    dragMoved.current = false;
    dragEpoch.current = spatialEpoch;
    dragOrigin.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
    const pointerId = event.nativeEvent.pointerId;
    if (pointerId != null) {
      capturedPointer.current = pointerId;
      try {
        gl.domElement.setPointerCapture(pointerId);
      } catch {
        // The canvas can already own the pointer. Drag still listens on the canvas.
      }
    }
  };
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
      dragMoved.current = true;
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
      const pointerId = capturedPointer.current;
      capturedPointer.current = null;
      if (pointerId != null && element.hasPointerCapture(pointerId)) {
        element.releasePointerCapture(pointerId);
      }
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
  const selectFromCaption = (event: { stopPropagation: () => void; preventDefault: () => void }) => {
    event.stopPropagation();
    event.preventDefault();
    onSelect(dataObject.id);
  };

  return (
      <group
      position={presentation.targetPosition}
      scale={groupScale}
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
        {csvToken ? (
          <meshBasicMaterial color={csvShape.body} toneMapped={false} fog={false} />
        ) : (
          <meshStandardMaterial
            color={token.color}
            metalness={token.metalness}
            roughness={token.roughness}
            emissive={token.emissive}
            emissiveIntensity={token.emissiveIntensity}
          />
        )}
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]} onClick={select}>
        <ringGeometry args={[appearance.edge.innerRadius, appearance.edge.outerRadius, 6]} />
        {csvToken ? (
          <meshBasicMaterial color={csvShape.rim} transparent opacity={1} depthWrite={false} toneMapped={false} fog={false} />
        ) : (
          <meshBasicMaterial color={appearance.edge.color} transparent opacity={appearance.edge.opacity} depthWrite={false} />
        )}
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]} position={[0, 0, 0.02]} onClick={select}>
        <cylinderGeometry args={[0.3, 0.3, 0.05, 6]} />
        {csvToken ? (
          <meshBasicMaterial color={csvShape.body} toneMapped={false} fog={false} />
        ) : (
          <meshStandardMaterial color={appearance.inner.color} metalness={appearance.inner.metalness} roughness={appearance.inner.roughness} />
        )}
      </mesh>

      {csvToken ? (
        <group position={[0, 0.02, 0.16]} onClick={select}>
          <mesh data-testid="nexora-stage-csv-file-icon">
            <boxGeometry args={[0.2, 0.26, 0.02]} />
            <meshBasicMaterial color={csvShape.page} toneMapped={false} fog={false} />
          </mesh>
          <mesh position={[0.065, 0.095, 0.015]}>
            <boxGeometry args={[0.07, 0.07, 0.02]} />
            <meshBasicMaterial color={csvShape.fold} toneMapped={false} fog={false} />
          </mesh>
          {[-0.04, 0.01, 0.06].map((y) => (
            <mesh key={y} position={[-0.01, y - 0.04, 0.016]}>
              <boxGeometry args={[0.11, 0.012, 0.012]} />
              <meshBasicMaterial color={csvShape.rule} toneMapped={false} fog={false} />
            </mesh>
          ))}
        </group>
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
        position={[captionOffsetX, captionOffsetY, 0]}
        distanceFactor={EXECUTIVE_STAGE_LABEL_MEASUREMENT.distanceFactor}
        zIndexRange={[90, 0]}
        style={{
          pointerEvents: "none",
          userSelect: "none",
          whiteSpace: "nowrap",
          transformOrigin: EXECUTIVE_STAGE_LABEL_MEASUREMENT.paintOrigin,
        }}
      >
        <span
          data-testid={`nexora-stage-data-object-label-${dataObject.id}`}
          onClick={selectFromCaption}
          title={dataObject.label}
          data-data-object-id={dataObject.id}
          data-source-id={dataObject.sourceId}
          data-source-type={dataObject.sourceType}
          data-source-status={unresolved ? "needs-clarification" : "ready"}
          data-label-side={placedCaption?.side ?? presentation.labelSide}
          data-caption-gap={placedCaption ? String(Math.round(placedCaption.gap)) : ""}
          data-body-left={placedCaption ? String(Math.round(placedCaption.body.left)) : ""}
          data-body-top={placedCaption ? String(Math.round(placedCaption.body.top)) : ""}
          data-body-width={placedCaption ? String(Math.round(placedCaption.body.width)) : ""}
          data-body-height={placedCaption ? String(Math.round(placedCaption.body.height)) : ""}
          ref={captionRef}
          data-csv-body={csvToken ? csvShape.body : undefined}
          data-stage-position={presentation.targetPosition.join(",")}
          data-impact-role={dataObject.impactRole ?? "none"}
          aria-label={dataObjectStageCaptionLines(dataObject).join(", ")}
          style={{
            display: "grid",
            gap: 2,
            color: "#f8fafc",
            background: "rgba(7, 13, 22, 0.92)",
            border: "1px solid rgba(226, 232, 240, 0.78)",
            borderRadius: 4,
            padding: "3px 6px",
            fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
            fontSize: 11,
            fontWeight: 650,
            letterSpacing: "0.02em",
            textAlign: "center",
            cursor: "pointer",
            pointerEvents: "auto",
          }}
        >
          <span>{dataObject.label}</span>
          <span style={{ color: "rgba(226,232,240,0.86)", fontSize: 7, textTransform: "uppercase" }}>
            {captionLines[1]}
          </span>
        </span>
      </Html>
    </group>
  );
}
