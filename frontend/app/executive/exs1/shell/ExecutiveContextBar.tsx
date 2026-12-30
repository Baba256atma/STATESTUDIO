"use client";

import { useRef, useState, type ReactNode } from "react";
import { NexoraExecutiveOverlayMenu } from "../../nex-mvp/overlay/NexoraExecutiveOverlayMenu";
import { NexoraBrandMark } from "./NexoraBrandMark";
import type { NexoraClientSessionProjection } from "@/app/lib/auth/nexoraPrincipal";
import {
  EXECUTIVE_TIMELINE_LENSES,
  type ExecutiveContextSnapshot,
  type ExecutiveThemeMode,
  type ExecutiveTimelineLens,
} from "./executiveCockpitTypes";
import { cockpit } from "./executiveCockpitTheme";

type Props = {
  readonly context: ExecutiveContextSnapshot;
  readonly onThemeChange: (theme: ExecutiveThemeMode) => void;
  /** UX:1 — manager-first labels and secondary Display disclosure. */
  readonly compact?: boolean;
  readonly onHelp?: () => void;
  /** Active Company or Project. Workflow mode stays on the executive dial. */
  readonly managerWorkspace?: ReactNode;
  readonly onSelectPeriod?: (lens: ExecutiveTimelineLens) => void;
  readonly profile?: NexoraClientSessionProjection | null;
};

function Chip({
  label,
  value,
  accent,
}: {
  readonly label: string;
  readonly value: string;
  readonly accent?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: "0.4rem",
        minWidth: 0,
      }}
    >
      <span
        style={{
          fontSize: "0.62rem",
          letterSpacing: "0.14em",
          textTransform: "uppercase",
          color: cockpit.lowMuted,
          flexShrink: 0,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: "0.78rem",
          fontWeight: 500,
          letterSpacing: "0.02em",
          color: accent ? cockpit.accent : cockpit.text,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {value}
      </span>
    </div>
  );
}

const THEMES: readonly ExecutiveThemeMode[] = ["night", "day", "auto"];

function dataStatusColor(
  kind: ExecutiveContextSnapshot["liveStatusKind"],
): string {
  switch (kind) {
    case "live":
    case "hosted":
      return cockpit.success;
    case "imported":
      return cockpit.accent;
    case "limited":
    case "stale":
    case "unavailable":
    case "session-expired":
      return cockpit.warning;
    default:
      return cockpit.muted;
  }
}

/**
 * Executive Context Bar — always visible executive context only.
 * No workspace controls.
 */
export function ExecutiveContextBar({
  context,
  onThemeChange,
  compact = false,
  onHelp,
  managerWorkspace,
  onSelectPeriod,
  profile = null,
}: Props) {
  return (
    <header
      data-testid="executive-context-bar"
      data-exs1-compat="exs1-context-bar"
      data-ux1-region={compact ? "executive-context" : undefined}
      aria-label="Executive Context"
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "nowrap",
        gap: compact ? "0.75rem" : "1.25rem",
        height: compact ? "4.75rem" : cockpit.contextHeight,
        minHeight: compact ? "4.75rem" : undefined,
        overflowX: compact ? "auto" : undefined,
        padding: compact ? "0.55rem 1.25rem" : "0 1rem 0 0.75rem",
        background: compact
          ? "var(--nx-header-bg)"
          : `linear-gradient(180deg, ${cockpit.graphite} 0%, ${cockpit.charcoal} 100%)`,
        borderBottom: `1px solid ${cockpit.border}`,
        flexShrink: 0,
        zIndex: 20,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.55rem",
          paddingRight: "1rem",
          borderRight: `1px solid ${cockpit.border}`,
          flexShrink: 0,
        }}
      >
        <NexoraBrandMark size={compact ? 36 : 28} />
        <span
          data-testid="nexora-wordmark"
          style={{
            fontSize: compact ? "1.35rem" : "0.82rem",
            fontWeight: 600,
            letterSpacing: "0.01em",
            color: cockpit.text,
          }}
        >
          Nexora
        </span>
      </div>

      {managerWorkspace ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: compact ? "center" : "flex-start",
            gap: "0.75rem",
            flex: compact ? 1 : undefined,
            paddingRight: compact ? 0 : "1rem",
            borderRight: compact ? "none" : `1px solid ${cockpit.border}`,
            flexShrink: 0,
            minWidth: 0,
          }}
        >
          {managerWorkspace}
          {compact && onSelectPeriod ? (
            <PeriodControl lens={context.lens} onSelectPeriod={onSelectPeriod} />
          ) : null}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "1.35rem",
          flex: managerWorkspace && compact ? "0 0 auto" : 1,
          minWidth: 0,
          overflow: "hidden",
        }}
      >
        {managerWorkspace ? null : <Chip label="Company" value={context.company} />}
        {compact ? (
          <span style={cockpit.visuallyHidden}>Mode {context.pack}</span>
        ) : (
          <Chip label="Model" value={context.model} />
        )}
        {compact ? null : <Chip label="Pack" value={context.pack} accent />}
        {compact ? null : <Chip label="Lens" value={context.lens} />}
      </div>

      {compact ? <ThemeControls context={context} onThemeChange={onThemeChange} compact /> : null}

      {compact ? (
        <DisplayControl context={context} onThemeChange={onThemeChange} onHelp={onHelp} />
      ) : (
        <ThemeControls context={context} onThemeChange={onThemeChange} />
      )}
      <div
        data-testid="executive-live-status"
        data-exs1-compat="exs1-data-status"
        data-data-status-kind={context.liveStatusKind ?? "local"}
        title={context.liveStatusTitle ?? environmentTitle(context.liveStatusKind)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.45rem",
          flexShrink: 0,
        }}
      >
        <span
          aria-hidden
          style={{
            width: "0.45rem",
            height: "0.45rem",
            borderRadius: "999px",
            background: dataStatusColor(context.liveStatusKind),
            boxShadow:
              context.liveStatusKind === "live"
                ? `0 0 8px ${cockpit.success}`
                : "none",
          }}
        />
        <span
          style={{
            fontSize: compact ? "0.84rem" : "0.68rem",
            letterSpacing: compact ? "0.01em" : "0.1em",
            textTransform: compact ? "none" : "uppercase",
            color: cockpit.text,
          }}
        >
          {context.liveStatus}
        </span>
      </div>
      {compact ? <ProfileMark profile={profile} /> : null}
    </header>
  );
}

const PERIOD_LABEL: Record<ExecutiveTimelineLens, string> = {
  day: "Today",
  week: "This week",
  month: "This month",
  year: "This year",
};

function periodLabel(lens: ExecutiveTimelineLens): string {
  return PERIOD_LABEL[lens];
}

function environmentTitle(kind: ExecutiveContextSnapshot["liveStatusKind"]): string {
  if (kind === "imported") return "An imported dataset is active.";
  if (kind === "live") return "A live data source is active. This does not confirm that every record is hosted.";
  if (kind === "limited") return "Data is available with unresolved items.";
  if (kind === "stale") return "The active data source needs review.";
  if (kind === "hosted") return "Hosted workspace. Some features are stored in this browser.";
  if (kind === "connecting" || kind === "checking") return "Checking where this workspace is stored.";
  if (kind === "unavailable") return "Hosted workspace. The database connection is unavailable. Some features are stored in this browser.";
  if (kind === "session-expired") return "Hosted workspace. Sign in again to continue. Some features are stored in this browser.";
  return "Data is stored in this browser.";
}

function DisplayControl({
  context,
  onThemeChange,
  onHelp,
}: {
  readonly context: ExecutiveContextSnapshot;
  readonly onThemeChange: (theme: ExecutiveThemeMode) => void;
  readonly onHelp?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="executive-context-display"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        style={{
          cursor: "pointer",
          fontSize: "0.58rem",
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: cockpit.lowMuted,
          padding: "0.22rem 0.4rem",
          border: `1px solid ${cockpit.border}`,
          borderRadius: "0.3rem",
          fontFamily: "inherit",
          background: "transparent",
        }}
      >
        Display
      </button>
      <NexoraExecutiveOverlayMenu
        open={open}
        onOpenChange={setOpen}
        anchorRef={buttonRef}
        role="dialog"
        label="Display"
        width={200}
        align="end"
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
          <Chip label="Model" value={context.model} />
          <ThemeControls context={context} onThemeChange={onThemeChange} />
          {onHelp ? (
            <button
              type="button"
              data-testid="executive-context-help"
              onClick={onHelp}
              style={{
                border: "none",
                background: "transparent",
                color: cockpit.accent,
                fontSize: "0.62rem",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                cursor: "pointer",
                fontFamily: "inherit",
                textAlign: "left",
                padding: 0,
              }}
            >
              Help
            </button>
          ) : null}
        </div>
      </NexoraExecutiveOverlayMenu>
    </div>
  );
}

function PeriodControl({
  lens,
  onSelectPeriod,
}: {
  readonly lens: ExecutiveTimelineLens;
  readonly onSelectPeriod: (lens: ExecutiveTimelineLens) => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="executive-period-control"
        aria-label={`Period ${periodLabel(lens)}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-period-label="Period"
        onClick={() => setOpen((current) => !current)}
        style={{
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: "0.4rem",
          height: "2.4rem",
          minWidth: "8.5rem",
          padding: "0 0.7rem",
          borderRadius: "0.55rem",
          border: `1px solid ${cockpit.border}`,
          color: cockpit.text,
          fontSize: "0.9rem",
          whiteSpace: "nowrap",
          background: "transparent",
          fontFamily: "inherit",
        }}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
          <rect x="1.5" y="2.5" width="11" height="10" rx="1.2" />
          <path d="M1.5 5.5h11M4.5 1.5v2M9.5 1.5v2" />
        </svg>
        <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1.1 }}>
          <span style={{ fontSize: "0.62rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.lowMuted }}>Period</span>
          <span>{periodLabel(lens)}</span>
        </span>
        <span aria-hidden="true">▾</span>
      </button>
      <NexoraExecutiveOverlayMenu
        open={open}
        onOpenChange={setOpen}
        anchorRef={buttonRef}
        role="listbox"
        label="Time period"
        width={180}
        align="end"
      >
        {EXECUTIVE_TIMELINE_LENSES.map((item) => (
          <button
            key={item}
            type="button"
            role="option"
            aria-selected={item === lens}
            data-testid={`executive-period-${item}`}
            onClick={() => {
              onSelectPeriod(item);
              setOpen(false);
            }}
            style={{
              display: "block",
              width: "100%",
              textAlign: "left",
              border: 0,
              background: item === lens ? cockpit.accentSoft : "transparent",
              color: cockpit.text,
              font: "inherit",
              fontSize: "0.84rem",
              padding: "0.35rem 0.45rem",
              cursor: "pointer",
            }}
          >
            {periodLabel(item)}
          </button>
        ))}
      </NexoraExecutiveOverlayMenu>
    </div>
  );
}

function ProfileMark({ profile }: { readonly profile: NexoraClientSessionProjection | null }) {
  const label = profile?.authenticated ? profile.name || profile.displayLabel : null;
  if (!label) {
    return (
      <span
        data-testid="nexora-profile-anonymous"
        role="img"
        aria-label="No signed-in profile"
        title="No signed-in profile"
        style={{
          width: "2rem",
          height: "2rem",
          borderRadius: "999px",
          border: `1px solid ${cockpit.border}`,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          color: cockpit.muted,
          flexShrink: 0,
        }}
      >
        <span aria-hidden="true">○</span>
      </span>
    );
  }
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span
      data-testid="nexora-profile-initials"
      role="img"
      aria-label={label}
      title={label}
      style={{
        width: "2rem",
        height: "2rem",
        borderRadius: "999px",
        background: cockpit.accentSoft,
        color: cockpit.text,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: "0.75rem",
        flexShrink: 0,
      }}
    >
      {initials}
    </span>
  );
}

function ThemeControls({
  context,
  onThemeChange,
  compact = false,
}: {
  readonly context: ExecutiveContextSnapshot;
  readonly onThemeChange: (theme: ExecutiveThemeMode) => void;
  readonly compact?: boolean;
}) {
  const modes = compact ? (["day", "night"] as const) : THEMES;
  return (
    <div
      data-testid={compact ? "executive-theme-control-header" : "executive-theme-control"}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.25rem",
        flexShrink: 0,
      }}
    >
      {compact ? null : (
        <span
          style={{
            fontSize: "0.58rem",
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: cockpit.lowMuted,
            marginRight: "0.25rem",
          }}
        >
          Theme
        </span>
      )}
      {modes.map((theme) => {
        return (
          <button
            key={theme}
            type="button"
            data-testid={compact ? `executive-theme-header-${theme}` : `executive-theme-${theme}`}
            aria-pressed={context.theme === theme}
            aria-label={theme === "day" ? "Day mode" : theme === "night" ? "Night mode" : "Auto theme"}
            title={theme === "day" ? "Day" : theme === "night" ? "Night" : "Auto"}
            onClick={() => onThemeChange(theme)}
            style={{
              padding: compact ? "0.35rem" : "0.22rem 0.45rem",
              borderRadius: "0.45rem",
              border: context.theme === theme
                ? `1px solid ${cockpit.borderStrong}`
                : `1px solid ${cockpit.border}`,
              background: context.theme === theme ? cockpit.accentSoft : "transparent",
              color: context.theme === theme ? cockpit.accent : cockpit.muted,
              fontSize: "0.62rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: "pointer",
              fontFamily: "inherit",
              transition: cockpit.transition,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {compact ? (theme === "day" ? <SunIcon /> : <MoonIcon />) : theme}
          </button>
        );
      })}
    </div>
  );
}

function SunIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <circle cx="8" cy="8" r="2.6" />
      <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M12.7 3.3l-1.1 1.1M4.4 11.6l-1.1 1.1" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <path d="M13.2 9.6A5.4 5.4 0 0 1 6.4 2.8 5.5 5.5 0 1 0 13.2 9.6z" />
    </svg>
  );
}
