"use client";

import { useMemo, useRef, useState, type CSSProperties } from "react";
import { NexoraExecutiveNewMenu, type ExecutiveCreateCommand } from "../../nex-mvp/NexoraExecutiveNewMenu";
import { NexoraExecutiveOverlayMenu } from "../../nex-mvp/overlay/NexoraExecutiveOverlayMenu";
import type { ExecutiveNavId } from "./executiveCockpitTypes";
import { EXECUTIVE_NAV_ITEMS } from "./executiveCockpitTypes";
import { cockpit } from "./executiveCockpitTheme";

const NAV_SHORT: Record<ExecutiveNavId, string> = {
  Home: "Hm",
  Model: "Md",
  Objects: "Ob",
  Data: "Dt",
  Knowledge: "Kn",
  Intelligence: "In",
  Simulations: "Sm",
  Journal: "Jn",
  Search: "Sr",
  Settings: "St",
};

export type ExecutiveSidebarObject = Readonly<{
  canonicalObjectId: string;
  displayName: string;
}>;

type Props = {
  readonly active: ExecutiveNavId;
  readonly onSelect: (id: ExecutiveNavId) => void;
  /** UX:1 — primary destinations visible; secondary behind More. */
  readonly compact?: boolean;
  /** ORG:8 — presentation-only toggle for the existing NMI panel. */
  readonly nmiOpen?: boolean;
  readonly onToggleNmi?: () => void;
  readonly onCreate?: (command: ExecutiveCreateCommand) => void;
  readonly focus?: "home" | "goals" | "timeline" | "data" | "objects" | "settings" | null;
  readonly onFocus?: (focus: "home" | "goals" | "timeline" | "data" | "objects" | "settings") => void;
  readonly objects?: readonly ExecutiveSidebarObject[];
  readonly selectedObjectId?: string | null;
  readonly onSelectObject?: (canonicalObjectId: string) => void;
};

/**
 * Executive Left Navigation — collapsed icon rail.
 * Never expands. Fixed width.
 */
export function ExecutiveLeftNav({
  active,
  onSelect,
  compact = false,
  nmiOpen = false,
  onToggleNmi,
  onCreate,
  focus = null,
  onFocus,
  objects = [],
  selectedObjectId = null,
  onSelectObject,
}: Props) {
  const [newOpen, setNewOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return objects;
    return objects.filter((object) => object.displayName.toLowerCase().includes(needle));
  }, [objects, query]);

  if (compact) {
    return (
      <nav
        data-testid="executive-left-nav"
        data-exs1-compat="exs1-left-rail"
        data-ux1-nav="compact"
        data-collapsed={collapsed ? "true" : "false"}
        aria-label="Executive Navigation"
        style={{
          width: collapsed ? "4.5rem" : "14.5rem",
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          gap: "0.35rem",
          minHeight: 0,
          overflow: "auto",
          position: "relative",
          zIndex: 45,
          padding: collapsed ? "0.7rem 0.4rem 1rem" : "0.85rem 0.75rem 1rem",
          background: "var(--nx-leftnav-bg)",
          borderRight: `1px solid ${cockpit.border}`,
          transition: `width 180ms ${cockpit.motion.easing}`,
        }}
      >
        <NexoraExecutiveNewMenu open={newOpen} onOpenChange={setNewOpen} onCommand={(command) => onCreate?.(command)} collapsed={collapsed} />
        <RailButton testId="executive-nav-home" label={collapsed ? "Ov" : "Overview"} title="Overview" active={focus === "home"} onClick={() => onFocus?.("home") ?? onSelect("Home")} />
        {!collapsed && objects.length > 8 ? (
          <input
            data-testid="executive-nav-object-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter Objects"
            aria-label="Filter Objects"
            style={{
              border: `1px solid ${cockpit.border}`,
              borderRadius: 8,
              background: "var(--nx-bg-control)",
              color: cockpit.text,
              font: "inherit",
              fontSize: 13,
              padding: "6px 8px",
            }}
          />
        ) : null}
        <div data-testid="executive-nav-objects-context" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {filtered.map((object) => {
            const selected = selectedObjectId === object.canonicalObjectId;
            return (
              <button
                key={object.canonicalObjectId}
                type="button"
                data-testid={`executive-nav-object-${object.canonicalObjectId}`}
                title={object.displayName}
                aria-current={selected ? "page" : undefined}
                onClick={() => onSelectObject?.(object.canonicalObjectId)}
                style={{
                  ...railStyle(selected),
                  minHeight: collapsed ? "2.4rem" : "2.2rem",
                  textAlign: collapsed ? "center" : "left",
                  padding: collapsed ? "0.35rem" : "0.4rem 0.65rem",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {collapsed ? object.displayName.slice(0, 2) : object.displayName}
              </button>
            );
          })}
        </div>
        <RailButton testId="executive-nav-goals" label={collapsed ? "Go" : "Goals & OKRs"} title="Goals & OKRs" active={focus === "goals"} onClick={() => onFocus?.("goals")} />
        <RailButton testId="executive-nav-data" label={collapsed ? "Dt" : "Data"} title="Data" active={focus === "data"} onClick={() => onFocus?.("data") ?? onSelect("Data")} />
        <RailButton testId="executive-nav-journal" label={collapsed ? "Tl" : "Timeline"} title="Timeline" active={focus === "timeline"} onClick={() => onFocus?.("timeline") ?? onSelect("Journal")} />
        <RailButton testId="executive-nav-objects" label={collapsed ? "Ob" : "Objects"} title="Objects" active={focus === "objects"} onClick={() => onFocus?.("objects") ?? onSelect("Objects")} />
        <div data-testid="executive-nav-more" style={{ width: "100%" }}>
          <button
            ref={moreRef}
            type="button"
            aria-label="More navigation"
            title="More"
            aria-haspopup="menu"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((open) => !open)}
            style={{ ...railStyle(false), minHeight: "2.2rem", textAlign: collapsed ? "center" : "left", width: "100%" }}
          >
            {collapsed ? "Mo" : "More"}
          </button>
          <NexoraExecutiveOverlayMenu
            open={moreOpen}
            onOpenChange={setMoreOpen}
            anchorRef={moreRef}
            role="menu"
            label="More navigation"
            width={200}
          >
            {onToggleNmi ? (
              <RailButton testId="executive-nav-nmi" label="Attention" active={nmiOpen} pressed={nmiOpen} title={nmiOpen ? "Collapse NMI" : "Open NMI"} onClick={() => { onToggleNmi(); setMoreOpen(false); }} />
            ) : null}
            {(["Model", "Knowledge", "Intelligence", "Simulations", "Search"] as const).map((id) => (
              <button key={id} type="button" role="menuitem" data-testid={`executive-nav-${id.toLowerCase()}`} aria-current={active === id ? "page" : undefined} onClick={() => { onSelect(id); setMoreOpen(false); }} style={{ ...railStyle(active === id), minHeight: "2.2rem" }}>{id}</button>
            ))}
          </NexoraExecutiveOverlayMenu>
        </div>
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          <RailButton
            testId="executive-nav-collapse"
            label={collapsed ? "»" : "Collapse"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            active={false}
            onClick={() => setCollapsed((value) => !value)}
          />
          <RailButton testId="executive-nav-settings" label={collapsed ? "St" : "Settings"} title="Settings" active={focus === "settings"} onClick={() => onFocus?.("settings") ?? onSelect("Settings")} />
        </div>
      </nav>
    );
  }
  return (
    <nav
      data-testid="executive-left-nav"
      data-exs1-compat="exs1-left-rail"
        data-ux1-nav="full"
      aria-label="Executive Navigation"
      style={{
        width: cockpit.navWidth,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "0.4rem",
        padding: "0.75rem 0.4rem",
        background: `linear-gradient(180deg, ${cockpit.charcoal} 0%, ${cockpit.navy} 100%)`,
        borderRight: `1px solid ${cockpit.border}`,
        zIndex: 12,
      }}
    >
      {EXECUTIVE_NAV_ITEMS.map((id) => (
        <NavButton key={id} id={id} active={active} compact={false} onSelect={onSelect} />
      ))}
    </nav>
  );
}

function RailButton({
  testId,
  label,
  active,
  pressed,
  title,
  onClick,
}: {
  readonly testId: string;
  readonly label: string;
  readonly active: boolean;
  readonly pressed?: boolean;
  readonly title?: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-current={active ? "page" : undefined}
      aria-pressed={pressed}
      title={title ?? label}
      onClick={onClick}
      style={railStyle(active)}
    >
      {label}
    </button>
  );
}

function railStyle(active: boolean): CSSProperties {
  return {
    width: "100%",
    minHeight: "2.35rem",
    border: 0,
    borderRadius: "0.55rem",
    background: active ? cockpit.accentSoft : "transparent",
    color: active ? cockpit.text : cockpit.muted,
    boxShadow: active ? `inset 3px 0 0 ${cockpit.accent}` : "none",
    cursor: "pointer",
    font: "inherit",
    fontSize: "0.88rem",
    lineHeight: 1.2,
    textAlign: "left",
    padding: "0.4rem 0.65rem",
  };
}

function NavButton({
  id,
  active,
  compact,
  onSelect,
}: {
  readonly id: ExecutiveNavId;
  readonly active: ExecutiveNavId;
  readonly compact: boolean;
  readonly onSelect: (id: ExecutiveNavId) => void;
}) {
  const isActive = id === active;
  return (
    <button
      type="button"
      data-testid={`executive-nav-${id.toLowerCase()}`}
      aria-label={id}
      aria-current={isActive ? "page" : undefined}
      title={id}
      onClick={() => onSelect(id)}
      style={navButtonStyle(isActive, compact)}
    >
      <span
        style={{
          fontSize: compact ? "0.62rem" : "0.68rem",
          fontWeight: 600,
          letterSpacing: "0.04em",
        }}
      >
        {NAV_SHORT[id]}
      </span>
      {compact ? null : (
        <span
          style={{
            fontSize: "0.48rem",
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            opacity: 0.85,
          }}
        >
          {id.slice(0, 4)}
        </span>
      )}
    </button>
  );
}

function navButtonStyle(isActive: boolean, compact: boolean): CSSProperties {
  return {
    width: compact ? "2.2rem" : "2.55rem",
    height: compact ? "2.2rem" : "2.55rem",
    borderRadius: "0.45rem",
    border: isActive
      ? `1px solid ${cockpit.borderStrong}`
      : "1px solid transparent",
    background: isActive
      ? `linear-gradient(135deg, ${cockpit.accentSoft}, ${cockpit.graphite})`
      : "transparent",
    color: isActive ? cockpit.accent : cockpit.muted,
    boxShadow: isActive && !compact ? `0 0 16px ${cockpit.accentGlow}` : "none",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.15rem",
    transition: cockpit.transition,
    fontFamily: "inherit",
  };
}
