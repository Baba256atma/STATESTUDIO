"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { decisionDomainRevision, subscribeDecisionDomain } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { managementActionRevision, subscribeManagementActions } from "@/app/lib/scene-org/canonicalManagementAction";
import { managementResultRevision, subscribeManagementResults } from "@/app/lib/scene-org/canonicalManagementResult";
import type { ExecutiveManagementSubject } from "@/app/lib/scene-org/executiveManagementSubject";
import { projectManagementTimeline, type ManagementTimelineItem } from "@/app/lib/scene-org/managementTimelineProjection";
import type { ManagementEntityType } from "@/app/lib/scene-org/managementEntityReference";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly subject: ExecutiveManagementSubject | null;
  readonly onInspect: (entityType: ManagementEntityType, canonicalId: string) => void;
  readonly onOpenMap: () => void;
};

export function NexoraManagementTimelineView({ workspaceId, deckId, subject, onInspect, onOpenMap }: Props) {
  useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  useSyncExternalStore(subscribeManagementActions, managementActionRevision, () => 0);
  useSyncExternalStore(subscribeManagementResults, managementResultRevision, () => 0);
  const [eventType, setEventType] = useState("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const items = useMemo(() => {
    if (!deckId) return [];
    return projectManagementTimeline({
      workspaceId,
      deckId,
      entityType: subject?.entityType ?? null,
      canonicalId: subject?.canonicalId ?? null,
      eventType: eventType === "ALL" ? null : eventType,
      from: from || null,
      to: to || null,
    });
  }, [workspaceId, deckId, subject, eventType, from, to]);
  const selected = items.find((item) => item.id === selectedId) ?? null;
  const types = [...new Set(items.map((item) => item.eventType))];

  return (
    <section data-testid="nexora-management-timeline" style={{ position: "absolute", inset: 0, zIndex: 2, padding: "1rem 1.1rem", color: cockpit.text, overflow: "auto", pointerEvents: "auto", background: cockpit.stageBg }}>
      <h2 style={{ margin: 0, fontSize: "1.05rem" }}>Management Timeline</h2>
      <p style={{ margin: "8px 0 0", fontSize: 13, color: cockpit.textSoft }}>
        {subject ? `History and planned activity for ${subject.label}.` : "Select a management subject to review recorded events."}
        {" "}Analytical time series remain on NexoTime. This Timeline uses Historical Truth and planned due dates.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
        <label style={{ fontSize: 12, color: cockpit.muted }}>
          Event type
          <select data-testid="nexora-management-timeline-type" value={eventType} onChange={(event) => setEventType(event.target.value)} style={{ display: "block", marginTop: 4 }}>
            <option value="ALL">All events</option>
            {types.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 12, color: cockpit.muted }}>
          From
          <input data-testid="nexora-management-timeline-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} style={{ display: "block", marginTop: 4 }} />
        </label>
        <label style={{ fontSize: 12, color: cockpit.muted }}>
          To
          <input data-testid="nexora-management-timeline-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} style={{ display: "block", marginTop: 4 }} />
        </label>
      </div>
      {items.length === 0 ? (
        <p data-testid="nexora-management-timeline-empty" style={{ marginTop: 12, color: cockpit.muted }}>No recorded or planned management events are available for this context.</p>
      ) : (
        <ol data-testid="nexora-management-timeline-list" style={{ margin: "12px 0 0", padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid={`nexora-management-timeline-event-${item.id}`}
                data-horizon={item.horizon}
                data-provenance={item.provenance}
                data-overdue={item.overdue ? "true" : "false"}
                onClick={() => setSelectedId(item.id)}
                style={{ width: "100%", textAlign: "left", border: `1px solid ${cockpit.border}`, background: selectedId === item.id ? "rgba(255,255,255,0.04)" : "transparent", color: cockpit.text, borderRadius: 8, padding: "0.5rem 0.65rem", cursor: "pointer" }}
              >
                <strong>{item.title}</strong>
                <span style={{ display: "block", fontSize: 12, color: cockpit.muted }}>
                  {item.horizon} · {item.provenance} · {item.timestamp ?? "Time unknown"} · {item.subjectLabel}
                  {item.overdue ? " · Overdue" : ""}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {selected ? <TimelineDetail item={selected} onInspect={onInspect} onOpenMap={onOpenMap} /> : null}
    </section>
  );
}

function TimelineDetail({
  item,
  onInspect,
  onOpenMap,
}: {
  readonly item: ManagementTimelineItem;
  readonly onInspect: (entityType: ManagementEntityType, canonicalId: string) => void;
  readonly onOpenMap: () => void;
}) {
  return (
    <article data-testid="nexora-management-timeline-detail" style={{ marginTop: 14, border: `1px solid ${cockpit.border}`, borderRadius: 8, padding: "0.75rem" }}>
      <h3 style={{ margin: 0, fontSize: "0.95rem" }}>{item.title}</h3>
      <p style={{ margin: "6px 0 0", fontSize: 13 }}>Type: {item.eventType.replaceAll("_", " ")}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>Timestamp: {item.timestamp ?? "Unknown"}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>Actor: {item.actor ?? "Unknown"}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>Subject: {item.subjectLabel}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>Previous state: {item.previousState ?? "Not recorded"}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>New state: {item.newState ?? "Not recorded"}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13 }}>Provenance: {item.provenance === "RECORDED" ? "Directly recorded" : item.provenance === "PLANNED" ? "Planned activity" : "Reconstructed historical information"}</p>
      <p data-testid="nexora-management-timeline-evidence" style={{ margin: "4px 0 0", fontSize: 13 }}>
        Evidence: {item.evidenceRefs.length > 0 ? item.evidenceRefs.join(", ") : "Supporting evidence is missing or not linked."}
      </p>
      <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
        <button type="button" data-testid="nexora-management-timeline-open-record" onClick={() => onInspect(item.entityType as ManagementEntityType, item.entityId)} style={{ border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.35rem 0.7rem", cursor: "pointer" }}>
          Open related record
        </button>
        <button type="button" data-testid="nexora-management-timeline-open-map" onClick={onOpenMap} style={{ border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.35rem 0.7rem", cursor: "pointer" }}>
          Open Management Map
        </button>
      </div>
    </article>
  );
}
