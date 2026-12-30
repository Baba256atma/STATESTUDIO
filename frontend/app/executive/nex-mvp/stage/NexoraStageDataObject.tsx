"use client";

import { Html } from "@react-three/drei";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from "react";
import { Plane, Raycaster, Vector2, Vector3 } from "three";
import { NEXORA_DATA_OBJECT_STAGE_APPEARANCE, resolveCsvStageShape } from "@/app/lib/decision-theatre/nexoraDataObjectStageAppearance";
import {
  dataObjectStageCaptionLines,
  type NexoraDecisionTheatreDataObjectStageParticipant,
} from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectStageProjection";
import {
  dataObjectGroupScale,
  estimateCaptionCssSize,
} from "@/app/lib/decision-theatre/stageCaptionScreenPlacement";
import { EXECUTIVE_STAGE_LABEL_MEASUREMENT } from "@/app/lib/spatial-presentation/executiveStageObjectLabelTerritory";
import {
  executiveStageLabelVisible,
  resolveExecutiveStageBusinessIcon,
  resolveExecutiveStageLabelFontPx,
  resolveExecutiveStageObjectKpi,
} from "@/app/lib/spatial-presentation/executiveStageObjectExperience";
import { useStageCaptionOffset } from "./StageCaptionLayout";
import { semanticStagePositionFromWorldHit, stagePointerDrag } from "./stageDataObjectDragEpoch";

type Props = Readonly<{
  participant: NexoraDecisionTheatreDataObjectStageParticipant;
  onSelect: (dataObjectId: string) => void;
  onReposition?: (dataObjectId: string, position: { x: number; y: number; z: 0 }) => boolean;
  spatialEpoch?: string;
  presentationOffset?: Readonly<{ x: number; y: number }>;
  objectCount?: number;
}>;

function ExecutiveStageObjectIcon({ icon }: { readonly icon: string }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, "aria-hidden": true as const };
  if (icon === "finance") return <svg {...common}><rect x="4" y="6" width="16" height="12" rx="1.6" /><path d="M4 10h16M8 14h3" /></svg>;
  if (icon === "procurement") return <svg {...common}><path d="M5 8h14l-1.4 9.2H6.4L5 8Z" /><path d="M9 8V6.6A3 3 0 0 1 15 6.6V8" /></svg>;
  if (icon === "production") return <svg {...common}><path d="M4 18V9l5 3V9l5 3V8h6v10H4Z" /></svg>;
  if (icon === "quality") return <svg {...common}><path d="M12 3.8 19 7v5.2c0 4-2.8 6.8-7 8.2-4.2-1.4-7-4.2-7-8.2V7l7-3.2Z" /><path d="m9 12 2 2 4-4" /></svg>;
  if (icon === "inventory") return <svg {...common}><path d="M4 8.5 12 4l8 4.5v9L12 22 4 17.5v-9Z" /><path d="M12 12.2 20 8.5M12 12.2 4 8.5M12 12.2V22" /></svg>;
  if (icon === "maintenance") return <svg {...common}><path d="M14.5 6.5a3.5 3.5 0 0 0-4.7 4.7L5 16l3 3 4.8-4.8a3.5 3.5 0 0 0 4.7-4.7L15.2 12 12 8.8l2.5-2.3Z" /></svg>;
  if (icon === "delivery") return <svg {...common}><path d="M3 8h11v8H3V8Zm11 3h4l3 3v2h-7v-5Z" /><circle cx="7" cy="18" r="1.5" /><circle cx="17" cy="18" r="1.5" /></svg>;
  if (icon === "people") return <svg {...common}><circle cx="9" cy="8" r="2.4" /><circle cx="16" cy="9" r="2" /><path d="M4.5 18c.6-3 2.6-4.5 4.5-4.5S13 15 13.5 18M14 14.2c1.6 0 3.2 1.1 3.8 3.8" /></svg>;
  if (icon === "project") return <svg {...common}><rect x="4" y="5" width="16" height="14" rx="1.5" /><path d="M8 9h8M8 12.5h5" /></svg>;
  if (icon === "sales") return <svg {...common}><path d="M4 16.5 9 11l3.2 3.2L20 7" /><path d="M14 7h6v6" /></svg>;
  if (icon === "equipment") return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M12 4.5v2.2M12 17.3v2.2M4.5 12h2.2M17.3 12h2.2M6.4 6.4l1.6 1.6M16 16l1.6 1.6M17.6 6.4 16 8M8 16l-1.6 1.6" /></svg>;
  if (icon === "operations") return <svg {...common}><circle cx="12" cy="12" r="7.2" /><path d="M12 8.2v4.1l2.6 1.6" /></svg>;
  if (icon === "risk") return <svg {...common}><path d="M12 4.2 21 19.5H3L12 4.2Z" /><path d="M12 10v4.2M12 16.8h.01" /></svg>;
  return <svg {...common}><rect x="5" y="5" width="14" height="14" rx="2" /><path d="M9 12h6" /></svg>;
}

/** Native R3F DATA_OBJECT renderer. Presentation-only; it owns no source state. */
export function NexoraStageDataObject({
  participant,
  onSelect,
  onReposition,
  spatialEpoch = "",
  presentationOffset = { x: 0, y: 0 },
  objectCount = 1,
}: Props) {
  const { dataObject, presentation } = participant;
  const selected = presentation.selected;
  const opacity = presentation.opacity ?? 1;
  const unresolved = dataObject.unresolvedFieldCount > 0;
  const csvToken = dataObject.sourceType === "csv";
  const groupScale = dataObjectGroupScale(
    dataObject.sourceType,
    presentation.scale,
    dataObject.organizational != null,
    objectCount,
    selected,
  );
  const captionLines = dataObjectStageCaptionLines(dataObject);
  const kpi = dataObject.organizational
    ? resolveExecutiveStageObjectKpi({
      workspaceId: dataObject.workspaceId,
      canonicalObjectId: dataObject.id,
    })
    : null;
  const icon = resolveExecutiveStageBusinessIcon(dataObject.label);
  const labelFontPx = resolveExecutiveStageLabelFontPx({ objectCount, selected });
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
  const [hovered, setHovered] = useState(false);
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
      {!csvToken && stageTheme === "day" ? (
        <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]} position={[0.03, -0.04, -0.04]}>
          <cylinderGeometry args={[0.44, 0.44, 0.08, 6]} />
          <meshBasicMaterial color="#C5D5E6" transparent opacity={0.55 * opacity} depthWrite={false} toneMapped={false} fog={false} />
        </mesh>
      ) : null}
      <mesh
        rotation={[Math.PI / 2, 0, Math.PI / 6]}
        onClick={select}
        onPointerDown={beginDrag}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
      >
        <cylinderGeometry args={[0.42, 0.42, 0.22, 6]} />
        {csvToken ? (
          <meshBasicMaterial color={csvShape.body} toneMapped={false} fog={false} />
        ) : (
          <meshBasicMaterial
            color={selected ? (stageTheme === "day" ? "#1769DE" : "#146BFF") : stageTheme === "day" ? "#D5E4F2" : "#123451"}
            toneMapped={false}
            fog={false}
            transparent={opacity < 0.99}
            opacity={opacity}
          />
        )}
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]} onClick={select}>
        <ringGeometry args={[appearance.edge.innerRadius, appearance.edge.outerRadius, 6]} />
        {csvToken ? (
          <meshBasicMaterial color={csvShape.rim} transparent opacity={1} depthWrite={false} toneMapped={false} fog={false} />
        ) : (
          <meshBasicMaterial color={selected ? "#54B9FF" : stageTheme === "day" ? "#5F86A8" : "#3D6A8F"} transparent opacity={0.95 * opacity} depthWrite={false} />
        )}
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, Math.PI / 6]} position={[0, 0, 0.02]} onClick={select}>
        <cylinderGeometry args={[0.3, 0.3, 0.05, 6]} />
        {csvToken ? (
          <meshBasicMaterial color={csvShape.body} toneMapped={false} fog={false} />
        ) : (
          <meshBasicMaterial color={selected ? (stageTheme === "day" ? "#3B82F6" : "#1D4ED8") : stageTheme === "day" ? "#E7EFF8" : "#0F2A44"} toneMapped={false} fog={false} transparent={opacity < 0.99} opacity={opacity} />
        )}
      </mesh>

      {!csvToken ? (
        <Html
          center
          position={[0, 0, 0.18]}
          zIndexRange={[40, 0]}
          style={{ pointerEvents: "none", width: "max-content", minWidth: "max-content" }}
        >
          <span
            aria-hidden="true"
            data-stage-object-icon-glyph={icon.icon}
            title={icon.label}
            style={{
              display: "grid",
              placeItems: "center",
              width: 26,
              height: 26,
              color: selected ? "#F8FBFF" : stageTheme === "day" ? "#1769DE" : "#D6E8FF",
              opacity,
            }}
          >
            <ExecutiveStageObjectIcon icon={icon.icon} />
          </span>
        </Html>
      ) : null}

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
          <ringGeometry args={[0.5, 0.58, 6]} />
          <meshBasicMaterial color="#54B9FF" transparent opacity={0.92} depthWrite={false} />
        </mesh>
      ) : null}
      {unresolved ? (
        <mesh position={[0.3, 0.22, 0.16]}>
          <circleGeometry args={[0.032, 12]} />
          <meshBasicMaterial color="#c9a86a" transparent opacity={0.86} />
        </mesh>
      ) : null}

      {executiveStageLabelVisible({ objectCount, selected, hovered }) ? (
      <Html
        center
        position={[captionOffsetX, captionOffsetY, 0]}
        distanceFactor={EXECUTIVE_STAGE_LABEL_MEASUREMENT.distanceFactor}
        zIndexRange={[90, 0]}
        style={{
          pointerEvents: "none",
          userSelect: "none",
          whiteSpace: "nowrap",
          width: "max-content",
          minWidth: "max-content",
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
          aria-label={[dataObject.label, kpi?.valueText, kpi?.statusLabel].filter(Boolean).join(", ")}
          data-stage-object-icon={icon.icon}
          data-stage-object-kpi={kpi?.kpiId ?? "none"}
          data-stage-object-kpi-value={kpi?.valueText ?? ""}
          data-stage-object-status={kpi?.status ?? (unresolved ? "unresolved" : "ready")}
          style={{
            display: "grid",
            gap: 1,
            color: stageTheme === "day" ? "#10233D" : "#F1F5FA",
            background: stageTheme === "day" ? "rgba(255,255,255,0.94)" : "rgba(7, 20, 38, 0.88)",
            border: `1px solid ${selected ? "#54B9FF" : stageTheme === "day" ? "#9CB6CF" : "rgba(84, 185, 255, 0.28)"}`,
            borderRadius: 6,
            padding: "3px 8px",
            fontFamily: '"IBM Plex Sans", system-ui, sans-serif',
            fontSize: labelFontPx,
            fontWeight: 650,
            letterSpacing: "0.01em",
            textAlign: "center",
            cursor: "pointer",
            pointerEvents: "auto",
            maxWidth: "12.5rem",
            width: "max-content",
            minWidth: "max-content",
            opacity,
            boxShadow: stageTheme === "day" ? "0 4px 14px rgba(16, 35, 61, 0.08)" : "0 6px 16px rgba(2, 8, 18, 0.35)",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, overflow: "hidden", textOverflow: "ellipsis" }}>
            <span
              aria-hidden="true"
              data-stage-status-marker={kpi?.tone ?? "gray"}
              style={{
                width: 7,
                height: 7,
                borderRadius: 99,
                background: kpi?.tone === "green" ? "#2F9E6B" : kpi?.tone === "amber" ? "#C4922A" : kpi?.tone === "red" ? "#C45050" : "#8AA0B8",
                flex: "0 0 auto",
              }}
            />
            {dataObject.label}
          </span>
          {kpi?.valueText ? (
            <span data-stage-kpi-value="true" style={{ fontSize: Math.max(12, labelFontPx - 2), fontWeight: 700 }}>
              {kpi.valueText}
            </span>
          ) : selected && (kpi?.status === "missing-evidence" || kpi?.status === "none") ? (
            <span style={{ color: stageTheme === "day" ? "#526780" : "#A6B8CF", fontSize: 12, fontWeight: 500 }}>
              Evidence unavailable
            </span>
          ) : captionLines[1] ? (
            <span style={{ color: stageTheme === "day" ? "#526780" : "#A6B8CF", fontSize: 12 }}>
              {captionLines[1]}
            </span>
          ) : null}
        </span>
      </Html>
      ) : null}
    </group>
  );
}
