"use client";

import { useState } from "react";

import { cockpit } from "@/app/executive/exs1/shell/executiveCockpitTheme";
import { getCsvRealDataImport } from "@/app/lib/data-reality/csvRealDataImportStore.ts";
import { listManagerDeckDatasetIds } from "@/app/lib/deck/nexoraDeckDatasetReferenceAuthority.ts";
import type { NexoFamilyChartPresentation } from "@/app/lib/nexo-family/nexoFamilyChartPresentation.ts";

function scopeLabel(presentation: NexoFamilyChartPresentation): string {
  return [
    presentation.measureLabel,
    presentation.unit ? `(${presentation.unit})` : "",
    presentation.period ? `during ${presentation.period}` : "",
    presentation.datasetId ? `dataset ${presentation.datasetId}` : "",
    presentation.importId ? `revision ${presentation.importId}` : "",
  ].filter((part) => part.length > 0).join(" · ");
}

export function NexoraAnalyticalDirectorSurface({
  presentation,
  workspaceId,
  deckId,
  onDismiss,
}: Readonly<{
  presentation: NexoFamilyChartPresentation;
  workspaceId: string;
  deckId: string | null;
  onDismiss?: () => void;
}>) {
  const stored = presentation.datasetId
    ? getCsvRealDataImport(presentation.workspaceId ?? workspaceId, presentation.datasetId)
    : null;
  const deckAuthorized = presentation.datasetId == null
    || deckId == null
    || listManagerDeckDatasetIds(workspaceId, deckId).includes(presentation.datasetId);
  const current = Boolean(
    stored
    && stored.importId === presentation.importId
    && stored.workspaceId === workspaceId
    && presentation.workspaceId === workspaceId
    && (presentation.deckId == null || presentation.deckId === deckId)
    && deckAuthorized,
  );
  if (!current) {
    return (
      <aside
        data-testid="nexora-analytical-visual"
        data-analytical-rendered="false"
        data-analytical-stale="true"
        style={{ position: "absolute", left: "1.25rem", bottom: "4.5rem", zIndex: 5, maxWidth: "min(560px, calc(100% - 2.5rem))", padding: "0.8rem", background: cockpit.panel, color: cockpit.text, border: `1px solid ${cockpit.border}` }}
      >
        This analytical chart is not the current authorized dataset.
      </aside>
    );
  }
  return <NexoraAnalyticalVisualView presentation={presentation} onDismiss={onDismiss} />;
}

export function NexoraAnalyticalVisualView({
  presentation,
  onDismiss,
}: Readonly<{
  presentation: NexoFamilyChartPresentation;
  onDismiss?: () => void;
}>) {
  const [minimized, setMinimized] = useState(false);
  const values = presentation.points.flatMap((point) => [point.value, point.secondary ?? point.value]);
  const max = values.length === 0 ? 0 : Math.max(...values.map((value) => Math.abs(value)), 0);
  const min = values.length === 0 ? 0 : Math.min(...values, 0);
  return (
    <aside
      data-testid="nexora-analytical-visual"
      data-analytical-rendered={!minimized ? "true" : "false"}
      data-analytical-kind={presentation.kind}
      data-analytical-recalculates="false"
      data-analytical-measure={presentation.measureLabel}
      data-analytical-import={presentation.importId ?? ""}
      aria-label={presentation.title}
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
          <p style={{ margin: 0, fontSize: "0.62rem", letterSpacing: "0.12em", textTransform: "uppercase", color: cockpit.muted }}>{presentation.kind}</p>
          <h2 style={{ margin: "0.2rem 0 0", fontSize: "0.92rem" }}>{presentation.title}</h2>
        </div>
        <div style={{ display: "flex", gap: "0.35rem" }}>
          <button type="button" data-testid="nexora-analytical-minimize" onClick={() => setMinimized((current) => !current)} style={{ background: "transparent", color: cockpit.muted, border: `1px solid ${cockpit.border}`, borderRadius: "999px" }}>{minimized ? "Restore" : "Minimize"}</button>
          {onDismiss ? <button type="button" onClick={onDismiss} style={{ background: "transparent", color: cockpit.muted, border: `1px solid ${cockpit.border}`, borderRadius: "999px" }}>Close</button> : null}
        </div>
      </header>
      <p style={{ margin: "0.45rem 0 0", color: cockpit.textSoft, fontSize: "0.72rem" }}>{scopeLabel(presentation)}</p>
      <p data-testid="nexora-analytical-finding" style={{ margin: "0.35rem 0 0", fontSize: "0.75rem" }}>{presentation.finding}</p>
      {presentation.limitation ? <p style={{ margin: "0.25rem 0 0", fontSize: "0.7rem", color: cockpit.muted }}>{presentation.limitation}</p> : null}
      {!minimized && presentation.kind === "scatter" && presentation.scatter.length > 0 ? (
        <svg role="img" aria-label={presentation.title} viewBox="0 0 480 210" width="100%">
          <line x1={46} y1={24} x2={46} y2={156} stroke={cockpit.borderStrong} />
          <line x1={46} y1={156} x2={430} y2={156} stroke={cockpit.borderStrong} />
          {presentation.scatter.map((point, index) => {
            const xs = presentation.scatter.map((entry) => entry.x);
            const ys = presentation.scatter.map((entry) => entry.y);
            const xMin = Math.min(...xs);
            const xMax = Math.max(...xs);
            const yMin = Math.min(...ys);
            const yMax = Math.max(...ys);
            const x = 46 + ((point.x - xMin) / (xMax - xMin || 1)) * 384;
            const y = 156 - ((point.y - yMin) / (yMax - yMin || 1)) * 132;
            return <circle key={`${point.label}-${point.x}-${point.y}-${index}`} data-testid="nexora-analytical-scatter-point" data-x={String(point.x)} data-y={String(point.y)} cx={x} cy={y} r={4} fill={cockpit.accent} />;
          })}
        </svg>
      ) : null}
      {!minimized && presentation.kind !== "scatter" && presentation.kind !== "summary" && presentation.points.length > 0 ? (
        <svg role="img" aria-label={presentation.title} viewBox="0 0 480 210" width="100%">
          <line x1={46} y1={24} x2={46} y2={156} stroke={cockpit.borderStrong} />
          <line x1={46} y1={156} x2={430} y2={156} stroke={cockpit.borderStrong} />
          {presentation.kind === "variance" ? <line data-testid="nexora-analytical-zero" x1={46} x2={430} y1={156 - ((0 - min) / ((max - min) || 1)) * 132} y2={156 - ((0 - min) / ((max - min) || 1)) * 132} stroke={cockpit.warning} strokeDasharray="4 3" /> : null}
          {presentation.limits ? (
            <>
              <line data-testid="nexora-analytical-center" x1={46} x2={430} y1={156 - ((presentation.limits.center - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} y2={156 - ((presentation.limits.center - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} stroke={cockpit.success} />
              <line data-testid="nexora-analytical-ucl" x1={46} x2={430} y1={156 - ((presentation.limits.upper - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} y2={156 - ((presentation.limits.upper - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} stroke={cockpit.warning} strokeDasharray="4 3" />
              <line data-testid="nexora-analytical-lcl" x1={46} x2={430} y1={156 - ((presentation.limits.lower - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} y2={156 - ((presentation.limits.lower - Math.min(min, presentation.limits.lower)) / ((Math.max(max, presentation.limits.upper) - Math.min(min, presentation.limits.lower)) || 1)) * 132} stroke={cockpit.warning} strokeDasharray="4 3" />
            </>
          ) : null}
          {presentation.points.map((point, index) => {
            const slot = 360 / presentation.points.length;
            const width = Math.min(22, slot * 0.42);
            const x = 58 + index * slot;
            const scaleMax = presentation.limits ? Math.max(max, presentation.limits.upper) : max;
            const scaleMin = presentation.kind === "variance" || presentation.limits ? Math.min(min, presentation.limits?.lower ?? 0) : 0;
            const height = ((point.value - scaleMin) / ((scaleMax - scaleMin) || 1)) * 132;
            const y = 156 - height;
            const next = presentation.points[index + 1];
            const line = presentation.kind === "line" || presentation.kind === "control" || presentation.kind === "forecast";
            const forecast = point.series === "forecast";
            return (
              <g key={`${point.series ?? "actual"}-${point.label}-${index}`} data-testid="nexora-analytical-point" data-label={point.label} data-value={String(point.value)} data-series={point.series ?? "actual"}>
                {line ? <circle cx={x + width / 2} cy={y} r={3.5} fill={forecast ? cockpit.warning : cockpit.accent} /> : <rect x={x} y={Math.min(y, 156)} width={width} height={Math.abs(156 - y)} fill={cockpit.accentSoft} stroke={cockpit.accent} />}
                {point.secondary != null && !line ? <rect x={x + width + 2} y={156 - ((point.secondary - scaleMin) / ((scaleMax - scaleMin) || 1)) * 132} width={width} height={((point.secondary - scaleMin) / ((scaleMax - scaleMin) || 1)) * 132} fill={cockpit.success} /> : null}
                {line && next ? <line x1={x + width / 2} y1={y} x2={58 + (index + 1) * slot + width / 2} y2={156 - ((next.value - scaleMin) / ((scaleMax - scaleMin) || 1)) * 132} stroke={next.series === "forecast" ? cockpit.warning : cockpit.accent} strokeDasharray={next.series === "forecast" ? "4 3" : undefined} /> : null}
                <text x={x + width / 2} y={174} textAnchor="middle" fill="#f8fafc" fontSize="10">{point.label.length > 10 ? `${point.label.slice(0, 10)}…` : point.label}</text>
              </g>
            );
          })}
        </svg>
      ) : null}
      {!minimized && presentation.summary.length > 0 ? (
        <table data-testid="nexora-analytical-summary" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.72rem", marginTop: "0.4rem" }}>
          <tbody>
            {presentation.summary.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                <td align="right">{row.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {!minimized && presentation.points.length > 0 ? (
        <table data-testid="nexora-analytical-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.72rem" }}>
          <thead>
            <tr>
              <th align="left">Label</th>
              <th align="right">Value</th>
              {presentation.points.some((point) => point.secondary != null) ? <th align="right">Comparison</th> : null}
            </tr>
          </thead>
          <tbody>
            {presentation.points.map((point, index) => (
              <tr key={`${point.series ?? "actual"}-${point.label}-${index}`}>
                <td>{point.label}</td>
                <td align="right">{point.value}{presentation.unit ? ` ${presentation.unit}` : ""}</td>
                {point.secondary != null ? <td align="right">{point.secondary}</td> : presentation.points.some((entry) => entry.secondary != null) ? <td /> : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </aside>
  );
}
