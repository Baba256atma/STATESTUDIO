"use client";

import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { listCsvRealDataImports } from "@/app/lib/data-reality/csvRealDataImportStore";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "@/app/lib/data-reality/canonicalObjectKpiGuidance";
import { getCanonicalObject } from "@/app/lib/scene-org/canonicalObjectRegistry";

type Props = {
  readonly workspaceId: string;
  readonly selectedObjectId: string | null;
  readonly selectedKpi: Readonly<{ kpiId: string; canonicalObjectId: string }> | null;
  readonly onOpenData: () => void;
};

export function NexoraExecutiveEvidencePanel({
  workspaceId,
  selectedObjectId,
  selectedKpi,
  onOpenData,
}: Props) {
  const imports = listCsvRealDataImports(workspaceId);
  const objectId = selectedKpi?.canonicalObjectId ?? selectedObjectId;
  const object = objectId ? getCanonicalObject(workspaceId, objectId) : null;
  const assessed = selectedKpi
    ? assessCanonicalObjectKpi({
        canonicalObjectId: selectedKpi.canonicalObjectId,
        kpiId: selectedKpi.kpiId,
        evidence: readWorkspaceProductionMetricEvidence(workspaceId),
      })
    : null;
  const meanings = imports.flatMap((entry) =>
    entry.prepared.mapping.mappings
      .filter((mapping) => mapping.confirmed && mapping.targetLabel)
      .map((mapping) => `${mapping.sourceColumn} → ${mapping.targetLabel}`),
  );

  return (
    <div data-testid="nexora-executive-evidence" style={{ display: "flex", flexDirection: "column", gap: 12, color: cockpit.text }}>
      {imports.length === 0 ? (
        <p data-testid="nexora-evidence-missing" style={{ margin: 0, fontSize: 14, color: cockpit.textSoft, lineHeight: 1.45 }}>
          Connect confirmed business data to trace this finding. Import a dataset and confirm its meanings.
        </p>
      ) : (
        <>
          <section>
            <h3 style={headingStyle}>Datasets</h3>
            {imports.map((entry) => (
              <p key={entry.importId} style={bodyStyle}>
                {entry.prepared.fileName || entry.sourceContextId}
              </p>
            ))}
          </section>
          <section>
            <h3 style={headingStyle}>Confirmed meanings</h3>
            {meanings.length ? meanings.slice(0, 8).map((meaning) => (
              <p key={meaning} style={bodyStyle}>{meaning}</p>
            )) : <p style={bodyStyle}>No confirmed meanings yet.</p>}
          </section>
        </>
      )}

      {object ? <p style={bodyStyle}>Related Object: {object.displayName}</p> : null}
      {assessed ? (
        <section>
          <h3 style={headingStyle}>KPI evidence</h3>
          <p style={bodyStyle}>{assessed.name}</p>
          <p style={bodyStyle}>
            {assessed.value == null ? "Not calculated from the available evidence." : `Calculated value ${assessed.value}${assessed.unit ? ` ${assessed.unit}` : ""}.`}
          </p>
          <p style={metaStyle}>Period: {assessed.reportingMonth ?? "Not available"}</p>
        </section>
      ) : null}

      <button
        type="button"
        data-testid="nexora-evidence-open-data"
        onClick={onOpenData}
        style={{
          alignSelf: "flex-start",
          border: `1px solid ${cockpit.border}`,
          borderRadius: 8,
          background: "transparent",
          color: cockpit.accent,
          font: "inherit",
          fontSize: 13,
          padding: "6px 10px",
          cursor: "pointer",
        }}
      >
        Open Data
      </button>
    </div>
  );
}

const headingStyle = { margin: 0, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase" as const, color: cockpit.lowMuted };
const bodyStyle = { margin: "6px 0 0", fontSize: 14, lineHeight: 1.45, color: cockpit.textSoft };
const metaStyle = { margin: "6px 0 0", fontSize: 13, color: cockpit.muted };
