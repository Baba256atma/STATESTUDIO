"use client";

import { useRef } from "react";
import type { ReactNode, PointerEvent as ReactPointerEvent } from "react";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import {
  stageCardHeaderDragAllowed,
  type StageCardWindowStatus,
} from "@/app/lib/stage-prod/stageCardWindow";

type Props = Readonly<{
  cardId: string;
  objectId: string;
  scopeKey: string;
  title: string;
  status: StageCardWindowStatus;
  position: Readonly<{ x: number; y: number }>;
  zIndex: number;
  onMinimize: () => void;
  onMaximize: () => void;
  onRestore: () => void;
  onClose: () => void;
  onFocus: () => void;
  onMove: (position: Readonly<{ x: number; y: number }>) => void;
  onNudge: (dx: number, dy: number) => void;
  children: ReactNode;
}>;

const controlStyle = {
  border: `1px solid ${cockpit.border}`,
  borderRadius: cockpit.radius.sm,
  background: "transparent",
  color: cockpit.text,
  cursor: "pointer",
  fontFamily: "inherit",
  fontSize: "0.72rem",
  lineHeight: 1,
  flex: "0 0 auto",
  minWidth: "1.6rem",
  minHeight: "1.6rem",
  padding: "0.15rem 0.3rem",
} as const;

export function StageCardWindowFrame({
  cardId,
  objectId,
  scopeKey,
  title,
  status,
  position,
  zIndex,
  onMinimize,
  onMaximize,
  onRestore,
  onClose,
  onFocus,
  onMove,
  onNudge,
  children,
}: Props) {
  const drag = useRef<{ pointerId: number; originX: number; originY: number; cardX: number; cardY: number } | null>(null);
  const maximized = status === "maximized";
  const minimized = status === "minimized";

  const beginDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || maximized) return;
    const target = event.target as HTMLElement;
    if (!stageCardHeaderDragAllowed(target.tagName)) return;
    drag.current = {
      pointerId: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      cardX: position.x,
      cardY: position.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    onFocus();
  };

  return (
    <section
      data-testid="nexora-stage-card-window"
      data-stage-card-id={cardId}
      data-object-id={objectId}
      data-scope-key={scopeKey}
      data-card-status={status}
      data-card-x={position.x}
      data-card-y={position.y}
      aria-label={title}
      onPointerDown={() => onFocus()}
      style={{
        position: "absolute",
        left: maximized ? 12 : position.x,
        top: maximized ? 12 : position.y,
        right: maximized ? 12 : "auto",
        bottom: maximized ? 56 : "auto",
        zIndex,
        width: maximized ? "auto" : minimized ? "min(16rem, calc(100% - 1rem))" : "min(18.5rem, calc(100% - 1rem))",
        maxHeight: maximized ? "none" : minimized ? "none" : "min(42%, calc(100% - 5rem))",
        display: "grid",
        gridTemplateRows: minimized ? "auto" : "auto minmax(0, 1fr)",
        overflow: "hidden",
        border: `1px solid ${cockpit.borderStrong}`,
        borderRadius: cockpit.radius.md,
        background: "var(--nx-overlay-card-bg)",
        boxShadow: "var(--nx-overlay-card-shadow)",
        color: cockpit.text,
        pointerEvents: "auto",
      }}
    >
      <header
        data-testid="nexora-stage-card-header"
        tabIndex={0}
        aria-label={`Move ${title}. Arrow keys move this card.`}
        onPointerDown={beginDrag}
        onPointerMove={(event) => {
          const active = drag.current;
          if (!active || active.pointerId !== event.pointerId) return;
          onMove({
            x: active.cardX + event.clientX - active.originX,
            y: active.cardY + event.clientY - active.originY,
          });
        }}
        onPointerUp={(event) => {
          if (drag.current?.pointerId === event.pointerId) drag.current = null;
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 48 : 16;
          if (event.key === "ArrowLeft") onNudge(-step, 0);
          else if (event.key === "ArrowRight") onNudge(step, 0);
          else if (event.key === "ArrowUp") onNudge(0, -step);
          else if (event.key === "ArrowDown") onNudge(0, step);
          else return;
          event.preventDefault();
        }}
        style={{
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "0.4rem",
          padding: "0.4rem 0.5rem",
          cursor: maximized ? "default" : "grab",
          touchAction: "none",
        }}
      >
        <strong style={{ flex: "1 1 8rem", minWidth: 0, overflowWrap: "anywhere", fontSize: "0.74rem" }}>{title}</strong>
        <button type="button" aria-label={minimized ? `Restore ${title}` : `Minimize ${title}`} data-testid="nexora-stage-card-minimize" style={controlStyle} onClick={minimized ? onRestore : onMinimize}>{minimized ? "↗" : "−"}</button>
        <button type="button" aria-label={maximized ? `Restore ${title}` : `Maximize ${title}`} data-testid="nexora-stage-card-maximize" style={controlStyle} onClick={maximized ? onRestore : onMaximize}>{maximized ? "❐" : "□"}</button>
        <button type="button" aria-label={`Close ${title}`} data-testid="nexora-stage-card-close" style={controlStyle} onClick={onClose}>×</button>
      </header>
      <div style={{ display: minimized ? "none" : "block", overflow: "auto", minHeight: 0, padding: "0 0.15rem 0.45rem" }}>
        {children}
      </div>
    </section>
  );
}
