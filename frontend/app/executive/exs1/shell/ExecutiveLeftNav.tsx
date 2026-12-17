import { useState, type CSSProperties } from "react";
import { NexoraExecutiveNewMenu, type ExecutiveCreateCommand } from "../../nex-mvp/NexoraExecutiveNewMenu";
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
}: Props) {
  const [newOpen, setNewOpen] = useState(false);
  if (compact) {
    return (
      <nav
        data-testid="executive-left-nav"
        data-exs1-compat="exs1-left-rail"
        data-ux1-nav="compact"
        aria-label="Executive Navigation"
        style={{
          width: "6.25rem",
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          gap: "0.2rem",
          minHeight: 0,
          overflow: "visible",
          zIndex: 30,
          padding: "0.55rem 0.4rem 4.5rem",
          background: cockpit.charcoal,
          borderRight: `1px solid ${cockpit.border}`,
        }}
      >
        <NexoraExecutiveNewMenu open={newOpen} onOpenChange={setNewOpen} onCommand={(command) => onCreate?.(command)} />
        <RailButton testId="executive-nav-home" label="Home" active={focus === "home"} onClick={() => onFocus?.("home") ?? onSelect("Home")} />
        <RailButton testId="executive-nav-goals" label="Goals & OKRs" active={focus === "goals"} onClick={() => onFocus?.("goals")} />
        <RailButton testId="executive-nav-data" label="Data" active={focus === "data"} onClick={() => onFocus?.("data") ?? onSelect("Data")} />
        <RailButton testId="executive-nav-journal" label="Timeline" active={focus === "timeline"} onClick={() => onFocus?.("timeline") ?? onSelect("Journal")} />
        <RailButton testId="executive-nav-objects" label="Objects" active={focus === "objects"} onClick={() => onFocus?.("objects") ?? onSelect("Objects")} />
        <details data-testid="executive-nav-more" style={{ width: "100%" }}>
          <summary aria-label="More navigation" title="More" style={{ ...railStyle(false), listStyle: "none", cursor: "pointer" }}>More</summary>
          {onToggleNmi ? (
            <RailButton testId="executive-nav-nmi" label="Attention" active={nmiOpen} pressed={nmiOpen} title={nmiOpen ? "Collapse NMI" : "Open NMI"} onClick={onToggleNmi} />
          ) : null}
          {(["Model", "Knowledge", "Intelligence", "Simulations", "Search"] as const).map((id) => (
            <button key={id} type="button" data-testid={`executive-nav-${id.toLowerCase()}`} aria-current={active === id ? "page" : undefined} onClick={() => onSelect(id)} style={{ ...railStyle(active === id), minHeight: "2.2rem" }}>{id}</button>
          ))}
        </details>
        <div style={{ marginTop: "auto" }}>
          <RailButton testId="executive-nav-settings" label="Settings" active={focus === "settings"} onClick={() => onFocus?.("settings") ?? onSelect("Settings")} />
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
    minHeight: "3.4rem",
    border: 0,
    borderRadius: "0.45rem",
    background: active ? cockpit.accentSoft : "transparent",
    color: active ? cockpit.text : cockpit.muted,
    boxShadow: active ? `inset 3px 0 0 ${cockpit.accent}` : "none",
    cursor: "pointer",
    font: "inherit",
    fontSize: "0.72rem",
    lineHeight: 1.2,
    textAlign: "center",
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
