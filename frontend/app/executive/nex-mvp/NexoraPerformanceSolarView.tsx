"use client";

import { useMemo, useState } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import type { ExecutiveManagementSubject } from "@/app/lib/scene-org/executiveManagementSubject";
import { projectPerformanceSolar } from "@/app/lib/scene-org/performanceSolarProjection";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly onSelectIndicator: (assignmentId: string, canonicalObjectId: string, kpiId: string) => void;
};

export function NexoraPerformanceSolarView({
  workspaceId,
  deckId,
  subject,
  onSelectIndicator,
}: Props) {
  const [classification, setClassification] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const projection = useMemo(() => {
    if (!deckId) return null;
    return projectPerformanceSolar({ workspaceId, deckId, subject });
  }, [deckId, subject, workspaceId]);

  const visibleNodes = (projection?.nodes ?? []).filter((node) => {
    if (classification !== "ALL" && node.classification !== classification) return false;
    if (status !== "ALL" && node.performanceStatus !== status) return false;
    return true;
  });
  const selected = projection?.cards.find((card) => card.assignmentId === selectedId) ?? null;

  return (
    <section data-testid="nexora-performance-solar" style={panelStyle}>
      <h2 style={{ margin: 0, fontSize: "1rem", color: cockpit.text }}>Performance Solar</h2>
      <p style={{ margin: "6px 0 0", fontSize: 12, color: cockpit.muted }}>{projection?.notice ?? "Select a management subject."}</p>
      {!projection?.supported ? (
        <p data-testid="nexora-performance-solar-unavailable" style={{ margin: "12px 0 0", fontSize: 14, color: cockpit.textSoft }}>
          {projection?.limitation ?? "Performance Solar is not available."}
        </p>
      ) : (
        <>
          <p data-testid="nexora-performance-solar-center" style={{ margin: "10px 0 0", fontSize: 14, color: cockpit.text }}>
            Center: {projection.center?.label} · {projection.center?.entityType.replaceAll("_", " ")}
          </p>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <select data-testid="nexora-performance-solar-class-filter" value={classification} onChange={(event) => setClassification(event.target.value)}>
              <option value="ALL">All classifications</option>
              <option value="KPI">KPI</option>
              <option value="PI">PI</option>
              <option value="RI">RI</option>
              <option value="KRI">KRI</option>
            </select>
            <select data-testid="nexora-performance-solar-status-filter" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="ALL">All statuses</option>
              <option value="ON_TARGET">On target</option>
              <option value="OUTSIDE_TARGET">Outside target</option>
              <option value="THRESHOLD_EXCEEDED">Threshold exceeded</option>
              <option value="TARGET_NOT_CONFIGURED">Target not configured</option>
              <option value="UNKNOWN">Unknown</option>
              <option value="INSUFFICIENT_EVIDENCE">Insufficient evidence</option>
            </select>
          </div>
          <svg
            data-testid="nexora-performance-solar-canvas"
            viewBox="-240 -240 480 480"
            role="img"
            aria-label="Performance Solar"
            style={{ width: "100%", height: "min(58vh, 480px)", marginTop: 8 }}
          >
            {projection.rings.map((ring) => (
              <g key={ring.ringId}>
                <circle cx={0} cy={0} r={ring.radius} fill="none" stroke={cockpit.border} />
                <text x={8} y={-ring.radius - 4} fill={cockpit.muted} fontSize={10}>{ring.label}</text>
              </g>
            ))}
            <circle cx={0} cy={0} r={22} fill="var(--nx-bg-elevated)" stroke={cockpit.accent} />
            <text x={0} y={4} textAnchor="middle" fill={cockpit.text} fontSize={9}>{projection.center?.label.slice(0, 16)}</text>
            {visibleNodes.map((node) => (
              <g
                key={node.assignmentId}
                data-testid={`nexora-performance-solar-node-${node.assignmentId}`}
                data-classification={node.classification}
                data-status={node.performanceStatus}
                onClick={() => {
                  setSelectedId(node.assignmentId);
                  const card = projection.cards.find((entry) => entry.assignmentId === node.assignmentId);
                  if (card) onSelectIndicator(card.assignmentId, card.canonicalObjectId, card.kpiId);
                }}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={node.x - 8}
                  y={node.y - 8}
                  width={16}
                  height={16}
                  rx={3}
                  fill={selectedId === node.assignmentId ? "var(--nx-accent-soft, rgba(56,189,248,0.25))" : "var(--nx-bg-elevated)"}
                  stroke={cockpit.accent}
                />
                <text x={node.x + 12} y={node.y - 10} fill={cockpit.text} fontSize={10}>{node.name}</text>
              </g>
            ))}
          </svg>
          {projection.rings.map((ring) => (
            <p key={ring.ringId} data-testid={`nexora-performance-solar-ring-${ring.ringId}`} style={{ margin: "4px 0 0", fontSize: 12, color: cockpit.muted }}>
              {ring.label}: {ring.assignmentIds.length === 0 ? "Empty" : ring.assignmentIds.length}
            </p>
          ))}
          <div data-testid="nexora-performance-solar-unclassified" style={{ marginTop: 8 }}>
            <strong style={{ fontSize: 12, color: cockpit.text }}>Unclassified</strong>
            {projection.unclassified.length === 0 ? (
              <p style={{ margin: "4px 0 0", fontSize: 12, color: cockpit.muted }}>None</p>
            ) : projection.unclassified.map((card) => (
              <button
                key={card.assignmentId}
                type="button"
                onClick={() => {
                  setSelectedId(card.assignmentId);
                  onSelectIndicator(card.assignmentId, card.canonicalObjectId, card.kpiId);
                }}
                style={{ display: "block", marginTop: 4, background: "transparent", border: 0, color: cockpit.text, cursor: "pointer", font: "inherit" }}
              >
                {card.name}
              </button>
            ))}
          </div>
          {projection.limitation ? <p style={{ margin: "8px 0 0", fontSize: 12, color: cockpit.muted }}>{projection.limitation}</p> : null}
        </>
      )}
      {selected ? (
        <div data-testid="nexora-performance-solar-details" style={{ marginTop: 10, fontSize: 13, color: cockpit.textSoft }}>
          <p style={{ margin: 0 }}>{selected.name}</p>
          <p style={{ margin: "4px 0 0" }}>Classification: {selected.classification}{selected.approved ? " · Approved" : " · Not approved"}</p>
          <p style={{ margin: "4px 0 0" }}>Value: {selected.value == null ? "Unknown" : selected.value} · Target: {selected.target ?? "Not configured"}</p>
          <p style={{ margin: "4px 0 0" }}>Status: {selected.performanceStatus.replaceAll("_", " ").toLowerCase()}</p>
          <p style={{ margin: "4px 0 0" }}>Object: {selected.responsibleObjectName} · Goal: {selected.relatedGoalName ?? "None"}</p>
          <p style={{ margin: "4px 0 0" }}>Evidence: {selected.evidenceReadiness}</p>
        </div>
      ) : null}
    </section>
  );
}

const panelStyle = {
  position: "absolute" as const,
  inset: 12,
  overflow: "auto" as const,
  padding: "0.9rem 1rem 1rem",
  borderRadius: 12,
  background: "var(--nx-bg-elevated)",
  border: `1px solid ${cockpit.border}`,
  zIndex: 20,
};
