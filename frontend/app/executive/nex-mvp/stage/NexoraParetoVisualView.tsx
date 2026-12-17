"use client";

import { useState } from "react";

import { cockpit } from "@/app/executive/exs1/shell/executiveCockpitTheme";
import type { NexoParetoDirectorPresentation } from "@/app/lib/director/nexoParetoDirectorPresentation.ts";
import { getCsvRealDataImport } from "@/app/lib/data-reality/csvRealDataImportStore.ts";
import { listManagerDeckDatasetIds } from "@/app/lib/deck/nexoraDeckDatasetReferenceAuthority.ts";
import { getCanonicalObject } from "@/app/lib/scene-org/canonicalObjectRegistry.ts";

function percentLabel(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(2)}%`;
}

export function paretoCategoryAxis(labels: readonly string[]): Readonly<{
  angled: boolean;
  viewHeight: number;
}> {
  const slot = labels.length === 0 ? 360 : 360 / labels.length;
  const angled = labels.some((label) => label.length * 5.6 > slot - 6);
  return Object.freeze({ angled, viewHeight: angled ? 268 : 210 });
}

function scopeLabel(presentation: NexoParetoDirectorPresentation): string {
  const parts = [
    presentation.dimensionLabel,
    presentation.measureLabel,
    presentation.unit ? `(${presentation.unit})` : "",
    presentation.timeScope ? `during ${presentation.timeScope}` : "",
    presentation.datasetId ? `dataset ${presentation.datasetId}` : "",
    presentation.importId ? `revision ${presentation.importId}` : "",
  ].filter((part) => part.length > 0);
  return parts.join(" · ");
}

export function NexoraParetoDirectorSurface({
  presentation,
  workspaceId,
  deckId,
  onDismiss,
}: Readonly<{
  presentation: NexoParetoDirectorPresentation;
  workspaceId: string;
  deckId: string | null;
  onDismiss?: () => void;
}>) {
  const stored = presentation.datasetId
    ? getCsvRealDataImport(presentation.workspaceId ?? workspaceId, presentation.datasetId)
    : null;
  const scopedObject = presentation.canonicalObjectId
    ? getCanonicalObject(workspaceId, presentation.canonicalObjectId)
    : null;
  const objectCurrent = presentation.canonicalObjectId == null
    || scopedObject?.lifecycleStatus === "ACTIVE";
  const deckAuthorized = presentation.datasetId == null
    || deckId == null
    || listManagerDeckDatasetIds(workspaceId, deckId).includes(presentation.datasetId);
  const current = Boolean(
    stored
    && stored.importId === presentation.importId
    && stored.workspaceId === workspaceId
    && presentation.workspaceId === workspaceId
    && (presentation.deckId == null || presentation.deckId === deckId)
    && deckAuthorized
    && objectCurrent,
  );
  if (!current) {
    return (
      <aside
        data-testid="nexora-pareto-visual"
        data-pareto-rendered="false"
        data-pareto-stale="true"
        data-pareto-renderer={presentation.rendererId}
        style={{ position: "absolute", left: "1.25rem", bottom: "1.35rem", zIndex: 5, maxWidth: "min(560px, calc(100% - 2.5rem))", padding: "0.8rem", background: cockpit.panel, color: cockpit.text, border: `1px solid ${cockpit.border}` }}
      >
        This Pareto chart is not the current authorized dataset.
      </aside>
    );
  }
  return <NexoraParetoVisualView presentation={presentation} onDismiss={onDismiss} />;
}

export function NexoraParetoVisualView({
  presentation,
  onDismiss,
}: Readonly<{
  presentation: NexoParetoDirectorPresentation;
  onDismiss?: () => void;
}>) {
  const [selectedRank, setSelectedRank] = useState<number | null>(null);
  const [minimized, setMinimized] = useState(false);
  const selected = presentation.bars.find((bar) => bar.rank === selectedRank) ?? null;
  const drawChart = presentation.status === "calculated" && presentation.bars.length > 0 && presentation.total != null && presentation.total > 0;
  const max = drawChart ? Math.max(...presentation.bars.map((bar) => bar.contribution), 0) : 0;
  const axis = paretoCategoryAxis(presentation.bars.map((bar) => bar.label));
  const reaching = presentation.bars.filter((bar) => bar.reachesThreshold).length;
  return (
    <aside
      data-testid="nexora-pareto-visual"
      data-pareto-rendered={drawChart && !minimized ? "true" : "false"}
      data-pareto-minimized={minimized ? "true" : "false"}
      data-pareto-renderer={presentation.rendererId}
      data-pareto-recalculates="false"
      data-pareto-status={presentation.status}
      data-pareto-total={presentation.total == null ? "" : String(presentation.total)}
      data-pareto-threshold={String(presentation.thresholdPercent)}
      data-pareto-unit={presentation.unit ?? presentation.measureLabel}
      aria-label={`${presentation.measureLabel} by ${presentation.dimensionLabel}`}
      style={{
        pointerEvents: "auto",
        position: "absolute",
        left: "1.25rem",
        bottom: "4.5rem",
        zIndex: 5,
        width: "min(560px, calc(100% - 2.5rem))",
        maxHeight: "62%",
        overflow: "auto",
        padding: "0.9rem 1rem",
        borderRadius: "0.85rem",
        background: cockpit.panel,
        border: `1px solid ${cockpit.border}`,
        color: cockpit.text,
      }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem" }}>
        <div>
          <p style={{ margin: 0, fontSize: "0.62rem", letterSpacing: "0.12em", textTransform: "uppercase", color: cockpit.muted }}>Pareto · {presentation.dimensionLabel}</p>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "0.92rem" }}>{presentation.measureLabel}</h2>
        </div>
        <div style={{ display: "flex", gap: "0.35rem" }}>
          <button type="button" data-testid="nexora-pareto-minimize" onClick={() => setMinimized((current) => !current)} style={{ background: "transparent", color: cockpit.muted, border: `1px solid ${cockpit.border}`, borderRadius: "999px" }}>{minimized ? "Restore" : "Minimize"}</button>
          {onDismiss ? <button type="button" onClick={onDismiss} style={{ background: "transparent", color: cockpit.muted, border: `1px solid ${cockpit.border}`, borderRadius: "999px" }}>Close</button> : null}
        </div>
      </header>
      <p style={{ margin: "0.45rem 0 0", color: cockpit.textSoft, fontSize: "0.72rem" }}>{scopeLabel(presentation)}</p>
      <p data-testid="nexora-pareto-summary" style={{ margin: "0.35rem 0 0", fontSize: "0.75rem" }}>
        Total {presentation.total ?? "—"} {presentation.unit ?? presentation.measureLabel}. Groups {presentation.bars.length}. Reference threshold {presentation.thresholdPercent}%. Threshold-reaching groups {reaching}.
      </p>
      {presentation.limitations.includes("single-group") ? <p>One group accounts for the entire analytical total, so this is not a comparison across groups.</p> : null}
      {presentation.limitations.includes("tied-contribution") ? <p>Equal contributions are ordered by name. That order is not a judgment of importance.</p> : null}
      {presentation.status === "no-contribution" ? <p>No positive contribution exists. No contribution percentage is shown.</p> : null}
      {!minimized && drawChart ? (
        <svg role="img" aria-label={`${presentation.measureLabel} Pareto chart`} data-pareto-axis={axis.angled ? "angled" : "horizontal"} viewBox={`0 0 480 ${axis.viewHeight}`} width="100%" style={{ display: "block" }}>
          <line x1={46} y1={24} x2={46} y2={156} stroke={cockpit.borderStrong} />
          <line x1={430} y1={24} x2={430} y2={156} stroke={cockpit.borderStrong} />
          <text data-testid="nexora-pareto-primary-max" data-pareto-primary-max={String(max)} x={4} y={28} fill={cockpit.muted} fontSize="10">{max}</text>
          <text data-testid="nexora-pareto-primary-zero" data-pareto-primary-baseline="0" x={4} y={160} fill={cockpit.muted} fontSize="10">0</text>
          <text data-testid="nexora-pareto-secondary-max" data-pareto-secondary-max="100%" x={438} y={20} fill={cockpit.muted} fontSize="10">100%</text>
          <text data-testid="nexora-pareto-secondary-zero" data-pareto-secondary-baseline="0%" x={446} y={156} fill={cockpit.muted} fontSize="10">0%</text>
          <line
            data-testid="nexora-pareto-threshold"
            data-pareto-threshold-line={String(presentation.thresholdPercent)}
            x1={46}
            x2={430}
            y1={156 - (presentation.thresholdPercent / 100) * 132}
            y2={156 - (presentation.thresholdPercent / 100) * 132}
            stroke={cockpit.warning}
            strokeDasharray="4 3"
          />
          {presentation.bars.map((bar, index) => {
            const slot = 360 / presentation.bars.length;
            const width = Math.min(28, slot * 0.5);
            const x = 58 + index * slot;
            const height = max === 0 ? 0 : (bar.contribution / max) * 132;
            const y = 156 - height;
            const lineX = x + width / 2;
            const lineY = bar.cumulativePercent == null ? null : 156 - (bar.cumulativePercent / 100) * 132;
            const next = presentation.bars[index + 1];
            const nextX = next ? 58 + (index + 1) * slot + Math.min(28, slot * 0.5) / 2 : null;
            const nextY = next?.cumulativePercent == null ? null : 156 - (next.cumulativePercent / 100) * 132;
            return (
              <g key={`${bar.rank}-${bar.label}`} data-testid="nexora-pareto-bar" data-pareto-label={bar.label} data-pareto-rank={String(bar.rank)} data-pareto-contribution={String(bar.contribution)} data-pareto-percent={percentLabel(bar.contributionPercent)} data-pareto-cumulative={percentLabel(bar.cumulativePercent)} data-pareto-threshold-member={bar.reachesThreshold ? "yes" : "no"} data-pareto-records={bar.recordIds.join(",")}>
                <rect x={x} y={y} width={width} height={height} fill={cockpit.accentSoft} stroke={cockpit.accent} />
                <text
                  x={x + width / 2}
                  y={axis.angled ? 168 : 174}
                  textAnchor={axis.angled ? "start" : "middle"}
                  transform={axis.angled ? `rotate(55 ${x + width / 2} 168)` : undefined}
                  fill="#f8fafc"
                  fontSize="10"
                >
                  <title>{bar.label}</title>
                  {axis.angled || bar.label.length <= 12 ? bar.label : `${bar.label.slice(0, 12)}…`}
                </text>
                {lineY != null ? <circle data-testid="nexora-pareto-line-point" cx={lineX} cy={lineY} r={3.5} fill={cockpit.success} /> : null}
                {lineY != null && nextX != null && nextY != null ? <line data-testid="nexora-pareto-line" x1={lineX} y1={lineY} x2={nextX} y2={nextY} stroke={cockpit.success} strokeWidth={2} /> : null}
              </g>
            );
          })}
        </svg>
      ) : null}
      <p style={{ margin: "0.35rem 0", fontSize: "0.7rem", color: cockpit.textSoft }}>
        <span style={{ borderBottom: `3px solid ${cockpit.accent}`, marginRight: "0.8rem" }}>Contribution</span>
        <span style={{ borderBottom: `3px solid ${cockpit.success}`, marginRight: "0.8rem" }}>Cumulative contribution</span>
        <span style={{ borderBottom: `3px dashed ${cockpit.warning}` }}>{presentation.thresholdPercent}% reference threshold</span>
      </p>
      <table data-testid="nexora-pareto-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.72rem" }}>
        <thead>
          <tr>
            <th align="left">Group</th>
            <th align="right">Rank</th>
            <th align="right">Contribution</th>
            <th align="right">Percent</th>
            <th align="right">Cumulative</th>
            <th align="left">Records</th>
          </tr>
        </thead>
        <tbody>
          {presentation.bars.map((bar) => (
            <tr key={bar.rank}>
              <td>
                <button type="button" data-testid={`nexora-pareto-inspect-${bar.rank}`} title={bar.label} onClick={() => setSelectedRank(bar.rank)} style={{ background: "transparent", color: cockpit.text, border: 0, padding: 0, cursor: "pointer" }}>
                  {bar.label}
                </button>
              </td>
              <td align="right">{bar.rank}</td>
              <td align="right">{bar.contribution} {presentation.unit ?? ""}</td>
              <td align="right">{percentLabel(bar.contributionPercent)}</td>
              <td align="right">{percentLabel(bar.cumulativePercent)}</td>
              <td>{bar.recordIds.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {selected ? (
        <p data-testid="nexora-pareto-inspection">
          {selected.label}. Rank {selected.rank}. {presentation.measureLabel}: {selected.contribution} {presentation.unit ?? ""}. Contribution {percentLabel(selected.contributionPercent)}. Cumulative contribution {percentLabel(selected.cumulativePercent)}. Included in {presentation.thresholdPercent}% threshold set: {selected.reachesThreshold ? "Yes" : "No"}. Records {selected.recordIds.join(", ") || "none"}.
        </p>
      ) : null}
    </aside>
  );
}
