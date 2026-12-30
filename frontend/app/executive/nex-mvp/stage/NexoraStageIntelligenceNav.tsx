"use client";

import { useCallback, type KeyboardEvent } from "react";
import {
  CAUSAL_INVESTIGATION_VIEW,
  DECISION_SOLAR_VIEW,
  MANAGEMENT_MAP_VIEW,
  ORGANIZATIONAL_SOLAR_VIEW,
  PERFORMANCE_SOLAR_VIEW,
  STAGE_PRESENTATION_VIEW,
  type StagePresentationView,
} from "@/app/lib/scene-org/organizationalSolarView";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

const ENVIRONMENTS = [
  { view: STAGE_PRESENTATION_VIEW, testId: "nexora-stage-view-stage", label: "Stage" },
  { view: ORGANIZATIONAL_SOLAR_VIEW, testId: "nexora-stage-view-solar", label: "Solar" },
  { view: DECISION_SOLAR_VIEW, testId: "nexora-stage-view-decision", label: "Decision" },
  { view: CAUSAL_INVESTIGATION_VIEW, testId: "nexora-stage-view-causal", label: "NexoCause" },
  { view: MANAGEMENT_MAP_VIEW, testId: "nexora-stage-view-map", label: "Map" },
  { view: PERFORMANCE_SOLAR_VIEW, testId: "nexora-stage-view-performance", label: "Performance" },
] as const;

type Props = {
  readonly stageView: StagePresentationView;
  readonly onSelect: (view: StagePresentationView) => void;
};

function EnvironmentMark({ view }: { readonly view: StagePresentationView }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 14 14",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.25,
    "aria-hidden": true as const,
  };
  if (view === ORGANIZATIONAL_SOLAR_VIEW) {
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="2.1" />
        <circle cx="7" cy="7" r="5" />
      </svg>
    );
  }
  if (view === DECISION_SOLAR_VIEW) {
    return (
      <svg {...common}>
        <path d="M2 7h10M7 2v10M4.2 4.2l5.6 5.6M9.8 4.2l-5.6 5.6" />
      </svg>
    );
  }
  if (view === MANAGEMENT_MAP_VIEW) {
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="1.6" />
        <circle cx="3" cy="3.5" r="1.2" />
        <circle cx="11" cy="3.5" r="1.2" />
        <circle cx="3.5" cy="11" r="1.2" />
        <path d="M4.2 4.4 6 6.1M9.8 4.4 8 6.1M4.4 10.1 6 8.4" />
      </svg>
    );
  }
  if (view === PERFORMANCE_SOLAR_VIEW) {
    return (
      <svg {...common}>
        <circle cx="7" cy="7" r="1.5" />
        <circle cx="7" cy="7" r="3.4" />
        <circle cx="7" cy="7" r="5.3" />
      </svg>
    );
  }
  if (view === CAUSAL_INVESTIGATION_VIEW) {
    return (
      <svg {...common}>
        <circle cx="3" cy="7" r="1.4" />
        <circle cx="11" cy="3.5" r="1.4" />
        <circle cx="11" cy="10.5" r="1.4" />
        <path d="M4.4 6.4 9.6 4.1M4.4 7.6l5.2 2.3" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="2" y="2.5" width="10" height="9" rx="1.2" />
      <path d="M2 5.2h10" />
    </svg>
  );
}

/** Segmented intelligence environments. Selection is the authoritative stage view. */
export function NexoraStageIntelligenceNav({ stageView, onSelect }: Props) {
  const onKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const index = Math.max(0, ENVIRONMENTS.findIndex((entry) => entry.view === stageView));
    const move = (next: number) => {
      event.preventDefault();
      const environment = ENVIRONMENTS[next];
      if (!environment) return;
      onSelect(environment.view);
      const button = event.currentTarget.querySelector<HTMLButtonElement>(
        `[data-testid="${environment.testId}"]`,
      );
      button?.focus();
    };
    if (event.key === "ArrowRight" || event.key === "ArrowDown") move((index + 1) % ENVIRONMENTS.length);
    if (event.key === "ArrowLeft" || event.key === "ArrowUp") move((index - 1 + ENVIRONMENTS.length) % ENVIRONMENTS.length);
    if (event.key === "Home") move(0);
    if (event.key === "End") move(ENVIRONMENTS.length - 1);
  }, [onSelect, stageView]);

  return (
    <div
      data-testid="nexora-stage-view-switch"
      data-nexora-region="intelligence-navigation"
      role="radiogroup"
      aria-label="Intelligence environment"
      onKeyDown={onKeyDown}
      style={{
        display: "inline-flex",
        flex: "0 1 auto",
        alignItems: "stretch",
        minWidth: 0,
        maxWidth: "100%",
        padding: "0.12rem",
        gap: "0.12rem",
        border: `1px solid ${cockpit.border}`,
        borderRadius: cockpit.radius.md,
        background: cockpit.panelSoft,
      }}
    >
      <style>{`
        [data-testid="nexora-stage-view-switch"] button {
          border: 0;
          background: transparent;
          color: var(--nx-muted);
          font: inherit;
          font-size: 0.84rem;
          font-weight: 550;
          letter-spacing: 0.01em;
          line-height: 1;
          min-height: 2.25rem;
          padding: 0.35rem 0.7rem;
          border-radius: 0.35rem;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 0.32rem;
          white-space: nowrap;
        }
        [data-testid="nexora-stage-view-switch"] button:hover {
          background: var(--nx-bg-control);
          color: var(--nx-text);
        }
        [data-testid="nexora-stage-view-switch"] button:focus-visible {
          outline: 2px solid var(--nx-accent);
          outline-offset: 1px;
        }
        [data-testid="nexora-stage-view-switch"] button[aria-pressed="true"] {
          background: var(--nx-accent-soft);
          color: var(--nx-text);
          font-weight: 650;
          box-shadow: inset 0 -2px 0 var(--nx-accent);
        }
        @media (max-width: 800px) {
          [data-testid="nexora-stage-view-switch"] {
            flex-wrap: wrap;
          }
        }
      `}</style>
      {ENVIRONMENTS.map((environment) => {
        const selected = stageView === environment.view;
        return (
          <button
            key={environment.view}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-pressed={selected}
            data-testid={environment.testId}
            data-environment={environment.view}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(environment.view)}
          >
            <EnvironmentMark view={environment.view} />
            {environment.label}
          </button>
        );
      })}
    </div>
  );
}
