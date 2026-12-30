/**
 * NEM-UI-02B-R — shared Executive overlay placement.
 * Dropdowns render in a portal outside clipping ancestors.
 * Dialogs remain above menus. Arbitrary extreme z-index is not used.
 */

export const NEXORA_EXECUTIVE_OVERLAY_Z = Object.freeze({
  content: 1,
  stage: 10,
  navigation: 20,
  dropdown: 70,
  popover: 74,
  tooltip: 78,
  dialog: 90,
  confirm: 96,
});

export const NEXORA_EXECUTIVE_OVERLAY_EVENT = "nexora-executive-overlay-open";

export type ExecutiveOverlayBox = Readonly<{
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}>;

export function placeExecutiveOverlay(
  anchor: Pick<DOMRect, "top" | "bottom" | "left" | "right" | "width">,
  viewport: { readonly width: number; readonly height: number },
  options?: {
    readonly width?: number;
    readonly maxHeight?: number;
    readonly align?: "start" | "end";
    readonly gap?: number;
    readonly margin?: number;
  },
): ExecutiveOverlayBox {
  const margin = options?.margin ?? 8;
  const gap = options?.gap ?? 6;
  const width = Math.min(options?.width ?? Math.max(anchor.width, 220), viewport.width - margin * 2);
  const preferredMax = Math.min(options?.maxHeight ?? 420, viewport.height - margin * 2);
  const spaceBelow = viewport.height - anchor.bottom - gap - margin;
  const spaceAbove = anchor.top - gap - margin;
  const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(120, Math.min(preferredMax, openUp ? spaceAbove : Math.max(spaceBelow, 120)));
  let left = options?.align === "end" ? anchor.right - width : anchor.left;
  left = Math.max(margin, Math.min(left, viewport.width - width - margin));
  const top = openUp
    ? Math.max(margin, anchor.top - gap - maxHeight)
    : Math.min(anchor.bottom + gap, viewport.height - margin - 40);
  return Object.freeze({ top, left, width, maxHeight, openUp });
}

export function announceExecutiveOverlay(id: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(NEXORA_EXECUTIVE_OVERLAY_EVENT, { detail: { id } }));
}
