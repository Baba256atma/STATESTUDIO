"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import {
  NEXORA_EXECUTIVE_OVERLAY_EVENT,
  NEXORA_EXECUTIVE_OVERLAY_Z,
  announceExecutiveOverlay,
  placeExecutiveOverlay,
  type ExecutiveOverlayBox,
} from "./nexoraExecutiveOverlay";

type Props = {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly anchorRef: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
  readonly testId?: string;
  readonly role?: "listbox" | "menu" | "dialog";
  readonly label: string;
  readonly width?: number;
  readonly maxHeight?: number;
  readonly align?: "start" | "end";
  readonly id?: string;
  readonly style?: CSSProperties;
};

export function NexoraExecutiveOverlayMenu({
  open,
  onOpenChange,
  anchorRef,
  children,
  testId,
  role = "menu",
  label,
  width,
  maxHeight = 420,
  align = "start",
  id,
  style,
}: Props) {
  const generatedId = useId();
  const overlayId = id ?? generatedId;
  const menuRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<ExecutiveOverlayBox | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      setBox(placeExecutiveOverlay(rect, { width: window.innerWidth, height: window.innerHeight }, { width, maxHeight, align }));
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [align, anchorRef, maxHeight, open, width]);

  useEffect(() => {
    if (!open) return;
    announceExecutiveOverlay(overlayId);
    const onOther = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (detail?.id && detail.id !== overlayId) onOpenChange(false);
    };
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (menuRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onOpenChange(false);
        anchorRef.current?.focus();
      }
    };
    window.addEventListener(NEXORA_EXECUTIVE_OVERLAY_EVENT, onOther);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(NEXORA_EXECUTIVE_OVERLAY_EVENT, onOther);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [anchorRef, onOpenChange, open, overlayId]);

  if (!open || !box || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={menuRef}
      id={overlayId}
      role={role}
      aria-label={label}
      data-testid={testId}
      data-overlay-open-up={box.openUp ? "true" : "false"}
      tabIndex={-1}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>("[role='option'], [role='menuitem']") ?? [])
          .filter((item) => item.getAttribute("aria-disabled") !== "true" && !(item as HTMLButtonElement).disabled);
        if (items.length === 0) return;
        event.preventDefault();
        const index = items.findIndex((item) => item === document.activeElement);
        const next = event.key === "ArrowDown"
          ? items[(index + 1 + items.length) % items.length]
          : items[(index - 1 + items.length) % items.length];
        next?.focus();
      }}
      style={{
        position: "fixed",
        top: box.top,
        left: box.left,
        width: box.width,
        maxHeight: box.maxHeight,
        overflowY: "auto",
        zIndex: NEXORA_EXECUTIVE_OVERLAY_Z.dropdown,
        background: "var(--nx-bg-elevated)",
        color: cockpit.text,
        border: `1px solid ${cockpit.border}`,
        borderRadius: "0.55rem",
        boxShadow: "var(--nx-popover-shadow, 0 12px 32px rgba(2,6,23,0.28))",
        padding: "0.45rem",
        ...style,
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
