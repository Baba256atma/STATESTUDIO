"use client";

import { useMemo, useState } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import type { ExecutiveManagementSubject } from "@/app/lib/scene-org/executiveManagementSubject";
import { projectManagementMap } from "@/app/lib/scene-org/managementMapProjection";
import type { ManagementPathDirection } from "@/app/lib/scene-org/managementPathQuery";
import type { ManagementEntityType } from "@/app/lib/scene-org/managementEntityReference";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly onInspect: (entityType: ManagementEntityType, canonicalId: string) => void;
  readonly onFocus: (entityType: ManagementEntityType, canonicalId: string) => void;
};

const ENTITY_FILTERS: readonly ManagementEntityType[] = Object.freeze([
  "OBJECT",
  "GOAL",
  "INDICATOR_ASSIGNMENT",
  "PROBLEM",
  "INVESTIGATION",
  "SCENARIO",
  "DECISION",
  "EXECUTION_PLAN",
  "ACTION",
  "RESULT",
  "EVIDENCE",
]);

export function NexoraManagementMapView({
  workspaceId,
  deckId,
  subject,
  onInspect,
  onFocus,
}: Props) {
  const [direction, setDirection] = useState<ManagementPathDirection>("BIDIRECTIONAL");
  const [entityFilter, setEntityFilter] = useState<ManagementEntityType | "ALL">("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [depth, setDepth] = useState(3);
  const projection = useMemo(() => {
    if (!subject || !deckId) return null;
    return projectManagementMap({
      workspaceId,
      deckId,
      subject: {
        entityType: subject.entityType,
        canonicalId: subject.canonicalId,
        authorityDomain: "unavailable",
        workspaceId,
        deckId,
      },
      direction,
      maxDepth: depth,
      entityTypes: entityFilter === "ALL" ? undefined : [subject.entityType, entityFilter],
    });
  }, [deckId, depth, direction, entityFilter, subject, workspaceId]);

  if (!subject || !deckId) {
    return (
      <section data-testid="nexora-management-map" style={panelStyle}>
        <h2 style={titleStyle}>Management Map</h2>
        <p data-testid="nexora-management-map-empty" style={bodyStyle}>Select a management subject to see related records.</p>
      </section>
    );
  }

  const selected = projection?.nodes.find((node) => node.id === selectedId) ?? projection?.nodes.find((node) => node.depth === 0) ?? null;
  const viewBox = (() => {
    const nodes = projection?.nodes ?? [];
    if (nodes.length === 0) return "-280 -220 560 440";
    const padX = 150;
    const padY = 78;
    const minX = Math.min(...nodes.map((node) => node.x)) - padX;
    const maxX = Math.max(...nodes.map((node) => node.x)) + padX;
    const minY = Math.min(...nodes.map((node) => node.y)) - padY;
    const maxY = Math.max(...nodes.map((node) => node.y)) + padY;
    return `${minX} ${minY} ${Math.max(320, maxX - minX)} ${Math.max(260, maxY - minY)}`;
  })();

  return (
    <section data-testid="nexora-management-map" style={panelStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <h2 style={titleStyle}>Management Map</h2>
        <p style={{ margin: 0, fontSize: 12, color: cockpit.muted }}>{projection?.notice}</p>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {([
          ["FORWARD", "Forward"],
          ["REVERSE", "Reverse"],
          ["BIDIRECTIONAL", "All related"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            data-testid={`nexora-management-map-${value.toLowerCase()}`}
            aria-pressed={direction === value}
            onClick={() => setDirection(value)}
            style={chipStyle(direction === value)}
          >
            {label}
          </button>
        ))}
        <label style={{ fontSize: 12, color: cockpit.muted }}>
          Depth
          <select
            data-testid="nexora-management-map-depth"
            value={depth}
            onChange={(event) => setDepth(Number(event.target.value))}
            style={{ marginLeft: 6 }}
          >
            {[1, 2, 3, 4].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 12, color: cockpit.muted }}>
          Type
          <select
            data-testid="nexora-management-map-filter"
            value={entityFilter}
            onChange={(event) => setEntityFilter(event.target.value as ManagementEntityType | "ALL")}
            style={{ marginLeft: 6 }}
          >
            <option value="ALL">All types</option>
            {ENTITY_FILTERS.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
          </select>
        </label>
      </div>
      {projection && projection.nodes.length === 0 ? (
        <p data-testid="nexora-management-map-empty" style={bodyStyle}>No related management records are available for this subject.</p>
      ) : (
        <svg
          data-testid="nexora-management-map-canvas"
          viewBox={viewBox}
          role="img"
          aria-label="Management Map"
          style={{ width: "100%", height: "min(46vh, 400px)", marginTop: 8 }}
        >
          {projection?.edges.map((edge) => {
            const source = projection.nodes.find((node) => node.id === edge.sourceId);
            const target = projection.nodes.find((node) => node.id === edge.targetId);
            if (!source || !target) return null;
            const dashed = edge.provenance === "SUGGESTED" || edge.provenance === "HYPOTHETICAL" || edge.unresolved;
            return (
              <g key={edge.relationshipId}>
                <line
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={edge.unresolved ? cockpit.lowMuted : cockpit.muted}
                  strokeDasharray={dashed ? "4 4" : undefined}
                  strokeWidth={1.2}
                />
              </g>
            );
          })}
          {projection?.nodes.map((node) => {
            const active = selected?.id === node.id;
            return (
              <g
                key={node.id}
                data-testid={`nexora-management-map-node-${node.canonicalId}`}
                data-entity-type={node.entityType}
                data-unresolved={node.unresolved ? "true" : "false"}
                onClick={() => {
                  setSelectedId(node.id);
                  onInspect(node.entityType, node.canonicalId);
                }}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.depth === 0 ? 18 : 13}
                  fill={active ? "var(--nx-accent-soft, rgba(56,189,248,0.25))" : "var(--nx-bg-elevated)"}
                  stroke={node.unresolved ? cockpit.lowMuted : cockpit.accent}
                  strokeWidth={active ? 2.4 : 1.4}
                />
                <text
                  x={node.x + 16}
                  y={node.y - 16}
                  fill={cockpit.text}
                  fontSize={11}
                >
                  {node.label}
                </text>
                <text x={node.x + 16} y={node.y - 4} fill={cockpit.muted} fontSize={9}>
                  {node.entityType.replaceAll("_", " ")}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {selected ? (
        <div data-testid="nexora-management-map-selection" style={{ marginTop: 8, fontSize: 13, color: cockpit.textSoft }}>
          <p style={{ margin: 0 }}>{selected.label} · {selected.entityType.replaceAll("_", " ")}{selected.lifecycleStatus ? ` · ${selected.lifecycleStatus}` : ""}</p>
          <p style={{ margin: "4px 0 0", color: cockpit.muted }}>
            {projection?.edges.filter((edge) => edge.sourceId === selected.id || edge.targetId === selected.id).map((edge) => `${edge.label} (${edge.provenance}${edge.unresolved ? ", unresolved" : ""})`).join(" · ") || "No visible relationships for this node."}
          </p>
          <button
            type="button"
            data-testid="nexora-management-map-focus"
            onClick={() => onFocus(selected.entityType, selected.canonicalId)}
            style={{ ...chipStyle(true), marginTop: 8 }}
          >
            Focus Map on this record
          </button>
        </div>
      ) : null}
      {projection && projection.unresolvedCount > 0 ? (
        <p data-testid="nexora-management-map-unresolved" style={{ margin: "8px 0 0", fontSize: 12, color: cockpit.muted }}>
          Unresolved references: {projection.unresolvedCount}
        </p>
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
  pointerEvents: "auto" as const,
};

const titleStyle = { margin: 0, fontSize: "1rem", color: cockpit.text };
const bodyStyle = { margin: "12px 0 0", fontSize: 14, color: cockpit.textSoft };

function chipStyle(active: boolean) {
  return {
    border: `1px solid ${active ? cockpit.accent : cockpit.border}`,
    background: active ? "var(--nx-accent-soft, rgba(56,189,248,0.16))" : "transparent",
    color: cockpit.text,
    borderRadius: 999,
    padding: "0.2rem 0.65rem",
    cursor: "pointer",
    font: "inherit",
    fontSize: 12,
  } as const;
}
