import type { ReactNode } from "react";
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
        flexWrap: compact ? "wrap" : "nowrap",
        gap: compact ? "0.75rem" : "1.25rem",
        rowGap: compact ? "0.4rem" : undefined,
        height: compact ? "auto" : cockpit.contextHeight,
        minHeight: compact ? "3.75rem" : undefined,
        padding: compact ? "0.45rem 1.25rem" : "0 1rem 0 0.75rem",
        background: compact
          ? cockpit.charcoal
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
            paddingRight: "1rem",
            borderRight: `1px solid ${cockpit.border}`,
            flexShrink: 0,
            minWidth: 0,
          }}
        >
          {managerWorkspace}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "1.35rem",
          flex: 1,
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

      {compact ? (
        <details
          data-testid="executive-context-display"
          style={{
            position: "relative",
            flexShrink: 0,
          }}
        >
          <summary
            style={{
              listStyle: "none",
              cursor: "pointer",
              fontSize: "0.58rem",
              letterSpacing: "0.12em",
              textTransform: "uppercase",
              color: cockpit.lowMuted,
              padding: "0.22rem 0.4rem",
              border: `1px solid ${cockpit.border}`,
              borderRadius: "0.3rem",
              fontFamily: "inherit",
            }}
          >
            Display
          </summary>
          <div
            style={{
              position: "absolute",
              right: 0,
              top: "calc(100% + 0.35rem)",
              zIndex: 30,
              minWidth: "11rem",
              padding: "0.55rem 0.6rem",
              borderRadius: cockpit.radius.md,
              border: `1px solid ${cockpit.border}`,
              background: cockpit.charcoal,
              boxShadow: cockpit.elevation.panel,
              display: "flex",
              flexDirection: "column",
              gap: "0.45rem",
            }}
          >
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
        </details>
      ) : (
        <ThemeControls context={context} onThemeChange={onThemeChange} />
      )}

      {compact && onSelectPeriod ? (
        <PeriodControl lens={context.lens} onSelectPeriod={onSelectPeriod} />
      ) : null}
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

function PeriodControl({
  lens,
  onSelectPeriod,
}: {
  readonly lens: ExecutiveTimelineLens;
  readonly onSelectPeriod: (lens: ExecutiveTimelineLens) => void;
}) {
  return (
    <details
      data-testid="executive-period-control"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
        }
      }}
      style={{ position: "relative", flexShrink: 0 }}
    >
      <summary
        aria-label={`Period ${periodLabel(lens)}`}
        style={{
          listStyle: "none",
          cursor: "pointer",
          display: "inline-flex",
          alignItems: "center",
          gap: "0.4rem",
          height: "2.4rem",
          padding: "0 0.7rem",
          borderRadius: "0.55rem",
          border: `1px solid ${cockpit.border}`,
          color: cockpit.text,
          fontSize: "0.9rem",
        }}
      >
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
          <rect x="1.5" y="2.5" width="11" height="10" rx="1.2" />
          <path d="M1.5 5.5h11M4.5 1.5v2M9.5 1.5v2" />
        </svg>
        {periodLabel(lens)}
        <span aria-hidden="true">▾</span>
      </summary>
      <div
        role="listbox"
        aria-label="Time period"
        style={{
          position: "absolute",
          right: 0,
          top: "calc(100% + 0.35rem)",
          zIndex: 40,
          minWidth: "9rem",
          padding: "0.35rem",
          borderRadius: cockpit.radius.md,
          border: `1px solid ${cockpit.border}`,
          background: cockpit.charcoal,
        }}
      >
        {EXECUTIVE_TIMELINE_LENSES.map((item) => (
          <button
            key={item}
            type="button"
            role="option"
            aria-selected={item === lens}
            data-testid={`executive-period-${item}`}
            onClick={(event) => {
              onSelectPeriod(item);
              event.currentTarget.closest("details")?.removeAttribute("open");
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
      </div>
    </details>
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
}: {
  readonly context: ExecutiveContextSnapshot;
  readonly onThemeChange: (theme: ExecutiveThemeMode) => void;
}) {
  return (
    <div
      data-testid="executive-theme-control"
      style={{
        display: "flex",
        alignItems: "center",
        gap: "0.25rem",
        flexShrink: 0,
      }}
    >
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
      {THEMES.map((theme) => {
        const active = context.theme === theme;
        return (
          <button
            key={theme}
            type="button"
            data-testid={`executive-theme-${theme}`}
            aria-pressed={active}
            onClick={() => onThemeChange(theme)}
            style={{
              padding: "0.22rem 0.45rem",
              borderRadius: "0.3rem",
              border: active
                ? `1px solid ${cockpit.borderStrong}`
                : `1px solid ${cockpit.border}`,
              background: active ? cockpit.accentSoft : "transparent",
              color: active ? cockpit.accent : cockpit.muted,
              fontSize: "0.62rem",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: "pointer",
              fontFamily: "inherit",
              transition: cockpit.transition,
            }}
          >
            {theme}
          </button>
        );
      })}
    </div>
  );
}
