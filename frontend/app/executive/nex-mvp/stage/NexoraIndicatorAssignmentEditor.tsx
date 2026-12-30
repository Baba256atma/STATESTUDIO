"use client";

import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import {
  INDICATOR_CLASSIFICATIONS,
  INDICATOR_CLASSIFICATION_LABELS,
  INDICATOR_CRITICALITIES,
  INDICATOR_DIRECTIONS,
  INDICATOR_FREQUENCIES,
  type IndicatorManagementAssignment,
} from "@/app/lib/scene-org/indicatorAssignmentContract";

const fieldStyle = {
  font: "inherit",
  color: cockpit.text,
  background: cockpit.graphite,
  border: `1px solid ${cockpit.border}`,
  borderRadius: "0.3rem",
  padding: "0.22rem 0.3rem",
} as const;

export function NexoraIndicatorAssignmentEditor({
  kpiId,
  assignment,
  suggestedClassification,
  suggestedRationale,
  disabled,
  onChange,
}: {
  readonly kpiId: string;
  readonly assignment: IndicatorManagementAssignment;
  readonly suggestedClassification?: string | null;
  readonly suggestedRationale?: string | null;
  readonly disabled?: boolean;
  readonly onChange: (next: IndicatorManagementAssignment) => void;
}) {
  function patch(partial: Partial<IndicatorManagementAssignment>) {
    onChange({ ...assignment, ...partial });
  }
  return (
    <div data-testid={`nexora-indicator-assignment-${kpiId}`} style={{ display: "grid", gap: "0.25rem", marginTop: "0.25rem" }}>
      {suggestedClassification ? (
        <p data-testid={`nexora-indicator-suggestion-${kpiId}`} style={{ margin: 0, color: cockpit.muted, fontSize: "0.62rem", lineHeight: 1.35 }}>
          Suggested classification: {suggestedClassification}. {suggestedRationale ?? "This suggestion is not approved."}
        </p>
      ) : (
        <p style={{ margin: 0, color: cockpit.muted, fontSize: "0.62rem" }}>Classification is unclassified until the manager approves one.</p>
      )}
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Classification
        <select
          data-testid={`nexora-indicator-classification-${kpiId}`}
          disabled={disabled}
          title="KRI Key Result Indicator, RI Result Indicator, PI Performance Indicator, KPI Key Performance Indicator. Classification is contextual and requires manager approval."
          value={assignment.classification ?? ""}
          onChange={(event) => patch({ classification: event.target.value === "" ? null : event.target.value as IndicatorManagementAssignment["classification"] })}
          style={fieldStyle}
        >
          <option value="">Unclassified</option>
          {INDICATOR_CLASSIFICATIONS.map((entry) => (
            <option key={entry} value={entry}>{entry} · {INDICATOR_CLASSIFICATION_LABELS[entry]}</option>
          ))}
        </select>
      </label>
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Criticality
        <select
          data-testid={`nexora-indicator-criticality-${kpiId}`}
          disabled={disabled}
          value={assignment.criticality ?? ""}
          onChange={(event) => patch({ criticality: event.target.value === "" ? null : event.target.value as IndicatorManagementAssignment["criticality"] })}
          style={fieldStyle}
        >
          <option value="">Not set</option>
          {INDICATOR_CRITICALITIES.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
        </select>
      </label>
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Desired direction
        <select
          data-testid={`nexora-indicator-direction-${kpiId}`}
          disabled={disabled}
          value={assignment.desiredDirection ?? ""}
          onChange={(event) => patch({ desiredDirection: event.target.value === "" ? null : event.target.value as IndicatorManagementAssignment["desiredDirection"] })}
          style={fieldStyle}
        >
          <option value="">Not set</option>
          {INDICATOR_DIRECTIONS.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
        </select>
      </label>
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Owner
        <input
          data-testid={`nexora-indicator-owner-${kpiId}`}
          disabled={disabled}
          value={assignment.ownerLabel ?? ""}
          placeholder="Unassigned"
          onChange={(event) => patch({ ownerLabel: event.target.value.trim() === "" ? null : event.target.value })}
          style={fieldStyle}
        />
      </label>
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Target
        <input
          data-testid={`nexora-indicator-target-${kpiId}`}
          disabled={disabled}
          inputMode="decimal"
          value={assignment.target ?? ""}
          onChange={(event) => patch({ target: event.target.value.trim() === "" ? null : Number(event.target.value) })}
          style={fieldStyle}
        />
      </label>
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Threshold
        <input
          data-testid={`nexora-indicator-threshold-${kpiId}`}
          disabled={disabled}
          inputMode="decimal"
          value={assignment.threshold ?? ""}
          onChange={(event) => patch({ threshold: event.target.value.trim() === "" ? null : Number(event.target.value) })}
          style={fieldStyle}
        />
      </label>
      {assignment.desiredDirection === "RANGE" ? (
        <>
          <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
            Range minimum
            <input
              data-testid={`nexora-indicator-range-min-${kpiId}`}
              disabled={disabled}
              inputMode="decimal"
              value={assignment.rangeMin ?? ""}
              onChange={(event) => patch({ rangeMin: event.target.value.trim() === "" ? null : Number(event.target.value) })}
              style={fieldStyle}
            />
          </label>
          <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
            Range maximum
            <input
              data-testid={`nexora-indicator-range-max-${kpiId}`}
              disabled={disabled}
              inputMode="decimal"
              value={assignment.rangeMax ?? ""}
              onChange={(event) => patch({ rangeMax: event.target.value.trim() === "" ? null : Number(event.target.value) })}
              style={fieldStyle}
            />
          </label>
        </>
      ) : null}
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Evaluation frequency
        <select
          data-testid={`nexora-indicator-frequency-${kpiId}`}
          disabled={disabled}
          value={assignment.evaluationFrequency ?? ""}
          onChange={(event) => patch({ evaluationFrequency: event.target.value === "" ? null : event.target.value as IndicatorManagementAssignment["evaluationFrequency"] })}
          style={fieldStyle}
        >
          <option value="">Not set</option>
          {INDICATOR_FREQUENCIES.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
        </select>
      </label>
      {assignment.evaluationFrequency === "CUSTOM" ? (
        <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
          Custom interval
          <input
            data-testid={`nexora-indicator-custom-frequency-${kpiId}`}
            disabled={disabled}
            value={assignment.customFrequency ?? ""}
            onChange={(event) => patch({ customFrequency: event.target.value.trim() === "" ? null : event.target.value })}
            style={fieldStyle}
          />
        </label>
      ) : null}
      <label style={{ display: "grid", gap: "0.1rem", fontSize: "0.62rem", color: cockpit.lowMuted }}>
        Classification rationale
        <input
          data-testid={`nexora-indicator-rationale-${kpiId}`}
          disabled={disabled}
          value={assignment.classificationRationale ?? ""}
          onChange={(event) => patch({ classificationRationale: event.target.value.trim() === "" ? null : event.target.value })}
          style={fieldStyle}
        />
      </label>
    </div>
  );
}
