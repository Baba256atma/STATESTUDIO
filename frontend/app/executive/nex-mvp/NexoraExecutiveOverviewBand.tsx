"use client";

import { useMemo, useSyncExternalStore } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import {
  formatExecutiveKpiValue,
  projectExecutiveOverview,
  type ExecutiveOverviewKpiCard,
} from "@/app/lib/nex-mvp/nexoraExecutiveMasterOverview";
import {
  canonicalObjectRevision,
  subscribeCanonicalObjects,
} from "@/app/lib/scene-org/canonicalObjectRegistry";
import {
  listCanonicalObjectKpiSelectionRecords,
  subscribeCanonicalObjectKpiSelections,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import {
  getProblemRecordVersion,
  subscribeProblemRecords,
} from "@/app/lib/scene-org/problemManagement";
import {
  getCsvRealDataImportVersion,
  subscribeCsvRealDataImports,
} from "@/app/lib/data-reality/csvRealDataImportStore";

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly deckName: string | null;
  readonly managerName: string | null;
  readonly selectedKpiId: string | null;
  readonly onSelectKpi: (card: ExecutiveOverviewKpiCard) => void;
  readonly onImportData: () => void;
  readonly onCreateObject: () => void;
  readonly onDefineGoal: () => void;
};

function subscribeOverview(listener: () => void): () => void {
  const stops = [
    subscribeCanonicalObjects(listener),
    subscribeCanonicalObjectKpiSelections(listener),
    subscribeProblemRecords(listener),
    subscribeCsvRealDataImports(listener),
  ];
  return () => stops.forEach((stop) => stop());
}

function overviewVersion(): string {
  return `${canonicalObjectRevision()}:${getProblemRecordVersion()}:${getCsvRealDataImportVersion()}`;
}

function overviewVersionFor(workspaceId: string): string {
  const selections = listCanonicalObjectKpiSelectionRecords(workspaceId)
    .map((entry) => `${entry.canonicalObjectId}:${entry.kpiIds.join(",")}`)
    .join("|");
  return `${overviewVersion()}:${selections}`;
}

function subscribeLocalHour(listener: () => void): () => void {
  const timer = window.setInterval(listener, 60_000);
  return () => window.clearInterval(timer);
}

function localHour(): number {
  return new Date().getHours();
}

function serverHour(): number {
  return 12;
}

export function NexoraExecutiveOverviewBand({
  workspaceId,
  deckId,
  deckName,
  managerName,
  selectedKpiId,
  onSelectKpi,
  onImportData,
  onCreateObject,
  onDefineGoal,
}: Props) {
  const version = useSyncExternalStore(subscribeOverview, () => overviewVersionFor(workspaceId), () => "0");
  const hour = useSyncExternalStore(subscribeLocalHour, localHour, serverHour);
  const projection = useMemo(() => {
    void version;
    return projectExecutiveOverview({ workspaceId, deckId, deckName, managerName, hour });
  }, [deckId, deckName, hour, managerName, version, workspaceId]);

  return (
    <section
      data-testid="nexora-executive-overview"
      data-overview-heading={projection.heading}
      data-kpi-count={String(projection.cards.length)}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 12,
        padding: "12px 16px 8px",
        minWidth: 0,
      }}
    >
      <div>
        <h1
          data-testid="nexora-overview-heading"
          style={{
            margin: 0,
            fontSize: 30,
            lineHeight: 1.15,
            fontWeight: 650,
            color: cockpit.text,
          }}
        >
          {projection.heading}
        </h1>
        <p
          data-testid="nexora-overview-greeting"
          style={{ margin: "6px 0 0", fontSize: 15, color: cockpit.muted }}
        >
          {projection.greeting}
        </p>
      </div>

      {projection.cards.length > 0 ? (
        <div
          data-testid="nexora-overview-kpi-row"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
          {projection.cards.map((card) => {
            const selected = selectedKpiId === `${card.canonicalObjectId}:${card.kpiId}`;
            return (
              <button
                key={`${card.canonicalObjectId}:${card.kpiId}`}
                type="button"
                data-testid={`nexora-overview-kpi-${card.kpiId}`}
                data-kpi-status={card.status}
                data-kpi-value={card.value == null ? "missing" : String(card.value)}
                aria-pressed={selected}
                onClick={() => onSelectKpi(card)}
                style={{
                  textAlign: "left",
                  border: `1px solid ${selected ? cockpit.accent : cockpit.border}`,
                  borderRadius: 12,
                  background: "var(--nx-bg-panel)",
                  color: cockpit.text,
                  padding: "12px 14px",
                  cursor: "pointer",
                  minHeight: 108,
                  boxShadow: selected ? `inset 0 0 0 1px ${cockpit.accent}` : "none",
                }}
              >
                <span style={{ display: "block", fontSize: 13, color: cockpit.muted }}>{card.name}</span>
                <strong
                  data-testid={`nexora-overview-kpi-value-${card.kpiId}`}
                  style={{ display: "block", marginTop: 6, fontSize: 28, lineHeight: 1.1, fontWeight: 650 }}
                >
                  {card.value == null ? "—" : formatExecutiveKpiValue(card.value, card.unit)}
                </strong>
                <span style={{ display: "block", marginTop: 8, fontSize: 12, color: cockpit.muted }}>
                  {card.objectName}
                </span>
                <span style={{ display: "block", marginTop: 4, fontSize: 12, color: cockpit.lowMuted }}>
                  {card.status === "ready"
                    ? card.reportingPeriod ?? "Evidence available"
                    : `${card.evidenceLabel} · Review evidence`}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {projection.emptyGuidance ? (
        <div
          data-testid="nexora-overview-empty"
          style={{
            border: `1px solid ${cockpit.border}`,
            borderRadius: 12,
            padding: "12px 14px",
            background: "var(--nx-bg-panel-soft)",
            color: cockpit.textSoft,
            fontSize: 14,
          }}
        >
          <p style={{ margin: 0 }}>{projection.emptyGuidance}</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            <button type="button" data-testid="nexora-overview-import" onClick={onImportData} style={actionStyle}>
              Import Data
            </button>
            <button type="button" data-testid="nexora-overview-create-object" onClick={onCreateObject} style={actionStyle}>
              Create Object
            </button>
            <button type="button" data-testid="nexora-overview-define-goal" onClick={onDefineGoal} style={actionStyle}>
              Define Goal
            </button>
          </div>
        </div>
      ) : null}

      <div
        data-testid="nexora-overview-relationship-heading"
        style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}
      >
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: cockpit.text }}>
          {projection.relationshipHeading}
        </h2>
        {projection.objectCount > 0 && !projection.relationshipsEstablished ? (
          <p
            data-testid="nexora-overview-relationships-unestablished"
            style={{ margin: 0, fontSize: 12, color: cockpit.muted }}
          >
            Relationships are not yet established. Nearby Objects are not a verified connection.
          </p>
        ) : null}
      </div>
    </section>
  );
}

const actionStyle = {
  border: `1px solid ${cockpit.border}`,
  borderRadius: 8,
  background: "transparent",
  color: cockpit.accent,
  font: "inherit",
  fontSize: 13,
  padding: "6px 10px",
  cursor: "pointer",
} as const;
