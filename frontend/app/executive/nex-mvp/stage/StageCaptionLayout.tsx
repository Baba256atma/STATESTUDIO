"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Plane, Raycaster, Vector2, Vector3, type Camera } from "three";
import {
  STAGE_CAPTION_MESH_RADIUS,
  estimateCaptionCssSize,
  layoutStageCaptions,
  type StageCaptionRect,
} from "@/app/lib/decision-theatre/stageCaptionScreenPlacement";

export type StageCaptionRegistration = Readonly<{
  id: string;
  worldX: number;
  worldY: number;
  groupScale: number;
  captionWidth: number;
  captionHeight: number;
  selected: boolean;
}>;

export type StageCaptionOffset = Readonly<{
  x: number;
  y: number;
  side: "top-right" | "top";
  gap: number;
  body: StageCaptionRect;
  screenLeft: number;
  screenTop: number;
  anchorX: number;
  anchorY: number;
}>;

type CaptionContextValue = Readonly<{
  register: (entry: StageCaptionRegistration) => void;
  offsetFor: (id: string) => StageCaptionOffset | null;
}>;

const StageCaptionContext = createContext<CaptionContextValue | null>(null);

function sameEntry(left: StageCaptionRegistration | undefined, right: StageCaptionRegistration): boolean {
  if (!left) return false;
  return left.worldX === right.worldX
    && left.worldY === right.worldY
    && left.groupScale === right.groupScale
    && left.captionWidth === right.captionWidth
    && left.captionHeight === right.captionHeight
    && left.selected === right.selected;
}

function worldToCanvas(camera: Camera, width: number, height: number, x: number, y: number, target: Vector3): { x: number; y: number; z: number } {
  target.set(x, y, 0);
  target.project(camera);
  return {
    x: (target.x * 0.5 + 0.5) * width,
    y: (-target.y * 0.5 + 0.5) * height,
    z: target.z,
  };
}

function canvasToStagePlane(
  camera: Camera,
  width: number,
  height: number,
  x: number,
  y: number,
  raycaster: Raycaster,
  pointer: Vector2,
  plane: Plane,
  target: Vector3,
): { x: number; y: number } | null {
  pointer.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.ray.intersectPlane(plane, target);
  return hit ? { x: hit.x, y: hit.y } : null;
}

export function StageCaptionLayout({
  children,
  exclusions = [],
  origin = { x: 0, y: 0 },
}: {
  readonly children: ReactNode;
  readonly exclusions?: readonly { readonly worldX: number; readonly worldY: number; readonly width: number; readonly height: number }[];
  readonly origin?: Readonly<{ x: number; y: number }>;
}) {
  const { camera, gl } = useThree();
  const entries = useRef(new Map<string, StageCaptionRegistration>());
  const scratch = useRef(new Vector3());
  const raycaster = useRef(new Raycaster());
  const pointer = useRef(new Vector2());
  const stagePlane = useRef(new Plane(new Vector3(0, 0, 1), 0));
  const [version, setVersion] = useState(0);
  const [offsets, setOffsets] = useState<ReadonlyMap<string, StageCaptionOffset>>(new Map());
  const exclusionKey = JSON.stringify(exclusions);
  const cameraKey = useRef("");
  const register = useCallback((entry: StageCaptionRegistration) => {
    const previous = entries.current.get(entry.id);
    if (sameEntry(previous, entry)) return;
    entries.current.set(entry.id, entry);
    setVersion((current) => current + 1);
  }, []);
  useFrame(() => {
    const view = gl.domElement.getBoundingClientRect();
    const width = view.width;
    const height = view.height;
    if (width < 2 || height < 2) return;
    const projection = camera.projectionMatrix.elements;
    const position = camera.position;
    const quaternion = camera.quaternion;
    const signature = [
      width,
      height,
      projection[0].toFixed(4),
      projection[5].toFixed(4),
      position.x.toFixed(3),
      position.y.toFixed(3),
      position.z.toFixed(3),
      quaternion.x.toFixed(4),
      quaternion.y.toFixed(4),
      quaternion.z.toFixed(4),
      quaternion.w.toFixed(4),
      version,
      exclusionKey,
      origin.x.toFixed(3),
      origin.y.toFixed(3),
    ].join("|");
    if (signature === cameraKey.current) return;
    cameraKey.current = signature;
    const items = [...entries.current.values()].map((entry) => {
      const center = worldToCanvas(camera, width, height, entry.worldX + origin.x, entry.worldY + origin.y, scratch.current);
      const radius = STAGE_CAPTION_MESH_RADIUS * entry.groupScale;
      const edgeX = worldToCanvas(camera, width, height, entry.worldX + origin.x + radius, entry.worldY + origin.y, scratch.current);
      const edgeY = worldToCanvas(camera, width, height, entry.worldX + origin.x, entry.worldY + origin.y + radius, scratch.current);
      const radiusX = Math.max(8, Math.abs(edgeX.x - center.x));
      const radiusY = Math.max(8, Math.abs(edgeY.y - center.y));
      return {
        id: entry.id,
        selected: entry.selected,
        captionWidth: entry.captionWidth,
        captionHeight: entry.captionHeight,
        body: {
          left: center.x - radiusX,
          top: center.y - radiusY,
          width: radiusX * 2,
          height: radiusY * 2,
        },
      };
    });
    const obstacles = exclusions.map((exclusion) => {
      const point = worldToCanvas(camera, width, height, exclusion.worldX + origin.x, exclusion.worldY + origin.y, scratch.current);
      return {
        left: point.x - exclusion.width / 2,
        top: point.y - exclusion.height / 2,
        width: exclusion.width,
        height: exclusion.height,
      };
    });
    const placed = layoutStageCaptions({
      items,
      obstacles,
      viewport: { left: 0, top: 0, width, height },
    });
    const next = new Map<string, StageCaptionOffset>();
    for (const placement of placed) {
      const item = items.find((entry) => entry.id === placement.id);
      const source = entries.current.get(placement.id);
      if (!item || !source || source.groupScale === 0) continue;
      const world = canvasToStagePlane(
        camera,
        width,
        height,
        placement.rect.left + placement.rect.width / 2,
        placement.rect.top + placement.rect.height / 2,
        raycaster.current,
        pointer.current,
        stagePlane.current,
        scratch.current,
      );
      if (!world) continue;
      const anchor = worldToCanvas(camera, width, height, world.x, world.y, scratch.current);
      next.set(placement.id, {
        x: (world.x - (source.worldX + origin.x)) / source.groupScale,
        y: (world.y - (source.worldY + origin.y)) / source.groupScale,
        side: placement.side,
        gap: placement.gapToBody,
        body: item.body,
        screenLeft: placement.rect.left,
        screenTop: placement.rect.top,
        anchorX: anchor.x,
        anchorY: anchor.y,
      });
    }
    setOffsets((current) => {
      if (current.size === next.size && [...next].every(([id, offset]) => {
        const previous = current.get(id);
        return previous != null
          && Math.abs(previous.x - offset.x) < 0.02
          && Math.abs(previous.y - offset.y) < 0.02
          && Math.abs(previous.anchorX - offset.anchorX) < 1
          && Math.abs(previous.anchorY - offset.anchorY) < 1
          && previous.side === offset.side;
      })) return current;
      return next;
    });
  });
  const value = useMemo<CaptionContextValue>(() => ({
    register,
    offsetFor: (id) => offsets.get(id) ?? null,
  }), [offsets, register]);
  return <StageCaptionContext.Provider value={value}>{children}</StageCaptionContext.Provider>;
}

export function useStageCaptionOffset(entry: StageCaptionRegistration): StageCaptionOffset | null {
  const context = useContext(StageCaptionContext);
  useLayoutEffect(() => {
    context?.register(entry);
  }, [context, entry]);
  return context?.offsetFor(entry.id) ?? null;
}

export function captionRegistrationKey(entry: StageCaptionRegistration): string {
  return [
    entry.id,
    entry.worldX,
    entry.worldY,
    entry.groupScale,
    entry.captionWidth,
    entry.captionHeight,
    entry.selected ? "1" : "0",
  ].join("|");
}

export { estimateCaptionCssSize };
