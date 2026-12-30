"use client";

import { useState, type CSSProperties } from "react";
import { formatAdvisorObservation, type AdvisorManagementAction, type AdvisorManagementSubject } from "@/app/lib/nex-mvp/nexoraAdvisorManagementContext";
import type {
  NexoraMVPAdvisorViewModel,
  NexoraMVPIntelligenceAction,
} from "@/app/lib/nex-mvp/nexoraMVPExecutiveIntelligence";
import {
  composeNexoraProfessionalAdvisorPresentation,
  type NexoraProfessionalAdvisorAction,
  type NexoraProfessionalAdvisorNarrative,
} from "@/app/lib/nex-mvp/nexoraMVPProfessionalAdvisorPresentation";
import type { NexoraExecutiveIntelligenceExperience } from "@/app/lib/nex-mvp/nexoraExecutiveIntelligenceExperience";
import type {
  NexoraExi4OptionCard,
  NexoraExi4OptionLine,
} from "@/app/lib/nex-mvp/nexoraExecutiveIntelligenceExperienceExi4";
import type { NexoraDecisionTheatreAdvisorGuidance } from "@/app/lib/decision-theatre/nexoraDecisionTheatreAdvisorGuidanceProjection";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

type Props = {
  readonly viewModel: NexoraMVPAdvisorViewModel;
  readonly onAction: (action: NexoraMVPIntelligenceAction) => void;
  /** UX:1 — hide duplicate Next actions when Next Action panel is already shown. */
  readonly deferActions?: boolean;
  /** UX:3 — composed executive narrative. Falls back to view-model composition. */
  readonly narrative?: NexoraProfessionalAdvisorNarrative;
  readonly intelligenceExperience?: NexoraExecutiveIntelligenceExperience | null;
  readonly theatreGuidance?: NexoraDecisionTheatreAdvisorGuidance | null;
  readonly onExecuteNextBestAction?: (actionId: string) => void;
  readonly managementSubject?: AdvisorManagementSubject | null;
  readonly onManagementAction?: (action: AdvisorManagementAction) => void;
};

function sectionLabelStyle(): CSSProperties {
  return {
    margin: 0,
    fontSize: "0.58rem",
    letterSpacing: "0.1em",
    color: cockpit.lowMuted,
    fontWeight: 550,
    textTransform: "uppercase",
  };
}

function stripReadinessDimensionProse(
  why: string | null,
  readinessNote: string | null,
): string | null {
  if (why == null) return null;
  let text = why;
  if (readinessNote) {
    text = text.replace(readinessNote, " ");
  }
  text = text.replace(
    /\b(owner|timing|resources|dependencies|constraints|risk)\s+is not established\.?/gi,
    " ",
  );
  text = text.replace(/\s+/g, " ").replace(/^[.\s]+|[.\s]+$/g, "").trim();
  return text.length > 0 ? text : null;
}

function bodyStyle(): CSSProperties {
  return {
    margin: "0.28rem 0 0",
    fontSize: cockpit.type.body.size,
    color: cockpit.textSoft,
    lineHeight: 1.45,
  };
}

function stateLabel(value: string | null): string | null {
  if (value == null) return null;
  const normalized = value.toLowerCase();
  if (
    normalized === "watch" ||
    normalized === "risk" ||
    normalized === "important" ||
    normalized === "critical" ||
    normalized === "elevated"
  ) {
    return "Needs Attention";
  }
  if (normalized === "under review") return "Decision Required";
  if (normalized === "planned" || normalized.startsWith("planned")) {
    return "Planned";
  }
  if (normalized === "in progress" || normalized.startsWith("in progress")) {
    return "In Progress";
  }
  if (normalized.startsWith("paused")) return "Paused";
  if (normalized === "complete") return "Complete";
  return null;
}

function evidenceLabel(
  state: NexoraProfessionalAdvisorNarrative["evidenceState"],
): string {
  switch (state) {
    case "strong":
      return "Evidence strong";
    case "limited":
      return "Evidence limited";
    case "incomplete":
      return "Data incomplete";
    case "stale":
      return "Data stale";
    default:
      return "No validated evidence";
  }
}

function adviceKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function recommendationRepeatsAction(recommendation: string | null, actionLabel: string | undefined): boolean {
  if (!recommendation || !actionLabel) return false;
  return adviceKey(recommendation) === adviceKey(actionLabel);
}

function evidenceLimitationCopy(
  situation: string | null,
  summary: string | null,
  state: NexoraProfessionalAdvisorNarrative["evidenceState"],
): string | null {
  if (!summary || state === "strong") return null;
  const label = evidenceLabel(state);
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const specific = summary.replace(new RegExp(`^${escaped}\\.\\s*`, "i"), "").trim();
  const situationText = situation ?? "";
  const situationHasLimitation = situationText.toLowerCase().includes(label.toLowerCase())
    || situationText.includes(summary);
  if (situationHasLimitation && (specific.length === 0 || situationText.includes(specific))) return null;
  if (situationHasLimitation && specific.length > 0) return specific;
  return summary.startsWith(label) ? summary : `${label}. ${summary}`;
}

function disclosureSummaryStyle(): CSSProperties {
  return {
    cursor: "pointer",
    fontSize: "0.62rem",
    letterSpacing: "0.04em",
    color: cockpit.lowMuted,
    fontWeight: 550,
    listStyle: "none",
    textTransform: "uppercase",
  };
}

function optionLinePrefix(kind: NexoraExi4OptionLine["kind"]): string {
  if (kind === "benefit") return "+";
  if (kind === "risk" || kind === "constraint") return "!";
  if (kind === "missing") return "?";
  if (kind === "assumption") return "~";
  return "–";
}

function priorityHeading(experience: NexoraExecutiveIntelligenceExperience): string {
  const topId = experience.corePriorityAssessment.topPriority?.subjectId ?? null;
  const kind = experience.corePriorityAssessment.candidates.find((candidate) => candidate.subjectId === topId)?.eligibleKind;
  if (kind === "problem") return "Investigation Priority";
  if (kind === "risk") return "Risk Priority";
  if (kind === "opportunity") return "Opportunity Priority";
  if (kind === "decision") return "Decision Priority";
  return "Current Evidence Priority";
}

function renderOptionCards(cards: readonly NexoraExi4OptionCard[]) {
  if (cards.length === 0) return null;
  return (
    <ul
      data-testid="nexora-advisor-option-cards"
      data-exi4="option-cards"
      data-option-count={cards.length}
      style={{
        margin: "0.35rem 0 0",
        padding: 0,
        listStyle: "none",
        display: "flex",
        flexDirection: "column",
        gap: "0.45rem",
      }}
    >
      {cards.map((card) => (
        <li
          key={card.optionId}
          data-testid={`nexora-advisor-option-card-${card.optionId}`}
          style={{
            fontSize: "0.72rem",
            color: cockpit.textSoft,
            lineHeight: 1.4,
          }}
        >
          <strong style={{ color: cockpit.text, fontWeight: 600 }}>
            {card.title}
          </strong>
          {card.lines.map((line) => (
            <p
              key={`${card.optionId}-${line.kind}-${line.text}`}
              data-option-line={line.kind}
              style={{
                margin: "0.12rem 0 0",
                color: line.kind === "missing" ? cockpit.muted : cockpit.textSoft,
              }}
            >
              {optionLinePrefix(line.kind)} {line.text}
            </p>
          ))}
        </li>
      ))}
    </ul>
  );
}

/**
 * UX:3 Professional Advisor — one executive narrative, not competing panels.
 */
export function NexoraAdvisorView({
  viewModel,
  onAction,
  deferActions = false,
  narrative,
  intelligenceExperience = null,
  theatreGuidance = null,
  onExecuteNextBestAction,
  managementSubject = null,
  onManagementAction,
}: Props) {
  const [managementPane, setManagementPane] = useState<"summary" | "evidence" | "actions">("summary");
  const [evidenceKpiId, setEvidenceKpiId] = useState<string | null>(null);
  const [evidenceSubjectId, setEvidenceSubjectId] = useState(managementSubject?.subjectId ?? "");
  if ((managementSubject?.subjectId ?? "") !== evidenceSubjectId) {
    setEvidenceSubjectId(managementSubject?.subjectId ?? "");
    setEvidenceKpiId(null);
  }
  const composed =
    narrative ??
    composeNexoraProfessionalAdvisorPresentation({ advisor: viewModel });

  const subjectTitle = managementSubject?.title
    ?? (composed.isOverview
      ? "Executive Overview"
      : (composed.currentSubjectLabel ?? viewModel.subjectLabel ?? "Subject"));
  const subtleState = composed.isOverview
    ? null
    : stateLabel(composed.currentSubjectState);

  const runAction = (action: NexoraProfessionalAdvisorAction) => {
    if (action.source === "nba") {
      onExecuteNextBestAction?.(action.id);
      return;
    }
    if (action.intelligenceAction) {
      onAction(action.intelligenceAction);
    }
  };

  const showPrimary = composed.primaryAction != null && deferActions !== true;
  const showSecondary =
    composed.secondaryActions.length > 0 && deferActions !== true;
  const hierarchy = theatreGuidance?.hierarchy ?? null;
  const situationHeadline = hierarchy?.situationHeadline ?? null;
  const situationStatus = hierarchy?.situationStatus ?? null;
  const readinessRows = hierarchy?.readinessRows ?? [];
  const readinessNote = hierarchy?.readinessNote ?? null;
  const showHeadline =
    situationHeadline != null &&
    situationHeadline.toLowerCase() !== subjectTitle.toLowerCase();
  const showCompactSituation = situationStatus != null || showHeadline;
  const whySupporting =
    readinessRows.length > 0
      ? stripReadinessDimensionProse(composed.whyItMatters, readinessNote)
      : composed.whyItMatters;
  const recommendationHeading =
    hierarchy?.recommendationHeading ??
    intelligenceExperience?.presentation.recommendationTitle ??
    composed.headings.recommendation;

  return (
    <div
      data-testid="nexora-advisor-view"
      data-ux3="professional-advisor"
      data-right-panel-polish="1"
      data-exi4="presentation"
      data-context-key={viewModel.contextKey}
      data-subject-id={managementSubject?.subjectId ?? composed.currentSubjectId ?? "none"}
      data-advisor-resolved-kind={managementSubject?.subjectKind ?? "overview"}
      data-advisor-current-subject={composed.currentSubjectId ?? "none"}
      data-advisor-attention-subject={composed.attentionSubjectId ?? "none"}
      data-advisor-grammar={composed.grammarKind}
      data-recommendation-authority={composed.recommendationAuthority}
      data-evidence-state={composed.evidenceState}
      data-primary-action={composed.primaryAction?.id ?? "none"}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: theatreGuidance != null ? "0.48rem" : "0.62rem",
      }}
    >
      <header>
        <p
          data-testid="nexora-advisor-view-title"
          style={sectionLabelStyle()}
        >
          {composed.isOverview ? "Current Subject" : "Subject"}
        </p>
        <span style={cockpit.visuallyHidden}>{viewModel.title}</span>
        <p
          data-testid="nexora-advisor-view-context"
          style={cockpit.visuallyHidden}
        >
          {viewModel.contextLine}
        </p>
        <p
          data-testid="nexora-advisor-view-subject"
          style={{
            margin: "0.28rem 0 0",
            fontSize: "1.02rem",
            color: cockpit.text,
            fontWeight: 600,
            lineHeight: 1.25,
          }}
        >
          {subjectTitle}
        </p>
        {managementSubject ? (
          <div data-testid="nexora-advisor-management-context">
            <p data-testid="nexora-advisor-management-support" style={{ margin: "0.2rem 0 0", color: cockpit.muted, fontSize: "0.78rem" }}>
              {managementSubject.support}
            </p>
            <div role="tablist" aria-label="Advisor context" style={{ display: "flex", gap: "0.35rem", marginTop: "0.7rem" }}>
              {(["summary", "evidence", "actions"] as const).map((pane) => (
                <button
                  key={pane}
                  type="button"
                  role="tab"
                  aria-selected={managementPane === pane}
                  data-testid={`nexora-advisor-management-${pane}-tab`}
                  onClick={() => setManagementPane(pane)}
                  style={{
                    border: 0,
                    borderBottom: managementPane === pane ? `2px solid ${cockpit.accent}` : "2px solid transparent",
                    background: "transparent",
                    color: managementPane === pane ? cockpit.text : cockpit.muted,
                    font: "inherit",
                    fontSize: "0.84rem",
                    padding: "0.3rem 0.15rem",
                    cursor: "pointer",
                  }}
                >
                  {pane === "summary" ? "Summary" : pane === "evidence" ? "Evidence" : "Actions"}
                </button>
              ))}
            </div>
            <div data-testid={`nexora-advisor-management-${managementPane}`}>
              <p style={bodyStyle()}>{managementSubject[managementPane]}</p>
              {managementPane !== "actions" && (managementSubject.indicators ?? []).map((indicator) => {
                const focused = evidenceKpiId == null || indicator.kpiId === evidenceKpiId;
                if (managementPane === "evidence" && !focused) return null;
                return (
                  <article key={indicator.kpiId} data-testid={`nexora-advisor-kpi-${indicator.kpiId}`} style={{ marginTop: "0.7rem", padding: "0.7rem 0.8rem", border: `1px solid ${cockpit.border}`, borderRadius: "0.45rem" }}>
                    <p style={{ margin: 0, fontSize: "0.92rem", fontWeight: 600 }}>{indicator.name}</p>
                    <p data-testid={`nexora-advisor-kpi-value-${indicator.kpiId}`} style={{ margin: "0.25rem 0 0", fontSize: "1.6rem", fontWeight: 650 }}>{formatAdvisorObservation(indicator.value, indicator.unit)}</p>
                    <p style={{ margin: "0.2rem 0 0", color: cockpit.muted, fontSize: "0.78rem" }}>{indicator.reportingMonth ? `Period ${indicator.reportingMonth}` : "No reporting period"}</p>
                    <p style={{ margin: "0.2rem 0 0", color: cockpit.muted, fontSize: "0.78rem" }}>{indicator.sourceName ? `Source ${indicator.sourceName}` : "No named source"}</p>
                    <p data-testid={`nexora-advisor-kpi-classification-${indicator.kpiId}`} style={{ margin: "0.2rem 0 0", color: cockpit.muted, fontSize: "0.78rem" }} title="Approved classification is distinct from a suggestion. Unclassified means classification has not been approved.">
                      {indicator.approvedClassification ? `Approved classification ${indicator.approvedClassification}` : indicator.approved ? "Approved classification Unclassified" : "Classification not approved"}
                      {indicator.suggestedClassification && indicator.suggestedClassification !== indicator.approvedClassification ? ` · Suggested ${indicator.suggestedClassification}` : ""}
                      {indicator.performanceStatus ? ` · ${indicator.performanceStatus.replaceAll("_", " ").toLowerCase()}` : ""}
                    </p>
                    {managementPane === "summary" ? (
                      <button type="button" data-testid={`nexora-advisor-kpi-evidence-${indicator.kpiId}`} onClick={() => { setEvidenceKpiId(indicator.kpiId); setManagementPane("evidence"); }} style={{ marginTop: "0.45rem", background: "transparent", color: cockpit.accent, border: 0, padding: 0, cursor: "pointer" }}>
                        View evidence
                      </button>
                    ) : null}
                  </article>
                );
              })}
              {managementPane === "summary" && (managementSubject.suggestions ?? []).length > 0 ? (
                <p data-testid="nexora-advisor-kpi-suggestions" style={bodyStyle()}>Suggested indicators are listed above and remain unapproved.</p>
              ) : null}
              {managementPane === "actions" ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "0.4rem" }}>
                  {(managementSubject.actionItems ?? []).map((action) => (
                    <button key={action.id} type="button" data-testid={`nexora-advisor-action-${action.id}`} onClick={() => onManagementAction?.(action)} style={{ background: "transparent", color: cockpit.accent, border: `1px solid ${cockpit.border}`, borderRadius: "0.35rem", padding: "0.35rem 0.55rem", cursor: "pointer" }}>
                      {action.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {(managementSubject || !subtleState) ? null : (
          <p
            data-testid="nexora-advisor-subject-state"
            style={{
              margin: "0.2rem 0 0",
              fontSize: "0.68rem",
              color: cockpit.warning,
              fontWeight: 500,
            }}
          >
            {subtleState}
          </p>
        )}
      </header>

      {managementSubject ? null : <>
      {theatreGuidance == null && composed.isOverview &&
      intelligenceExperience?.presentation.topPriorityLabel ? (
        <section
          data-testid="nexora-advisor-top-priority"
          data-core-int4="priority"
          data-exi4="priority"
          style={{
            borderLeft: `2px solid ${cockpit.accent}`,
            paddingLeft: "0.55rem",
          }}
        >
          <p style={{ ...sectionLabelStyle(), color: cockpit.textSoft }}>
            {priorityHeading(intelligenceExperience)}
          </p>
          <p
            style={{
              margin: "0.28rem 0 0",
              fontSize: "0.92rem",
              color: cockpit.text,
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            {intelligenceExperience.presentation.topPriorityLabel}
          </p>
          {intelligenceExperience.presentation.topPriorityWhy ? (
            <p data-testid="nexora-advisor-priority-why" style={bodyStyle()}>
              {intelligenceExperience.presentation.topPriorityWhy}
            </p>
          ) : null}
        </section>
      ) : null}

      {theatreGuidance == null && composed.isOverview && composed.attentionSubjectLabel ? (
        <section data-testid="nexora-advisor-attention" data-exi4="attention">
          <p style={sectionLabelStyle()}>Needs Attention</p>
          <p
            data-testid="nexora-advisor-attention-subject"
            style={{
              margin: "0.28rem 0 0",
              fontSize: "0.82rem",
              color: cockpit.textSoft,
              fontWeight: 500,
            }}
          >
            {composed.attentionSubjectLabel}
          </p>
          {composed.attentionReason ? (
            <p style={bodyStyle()}>{composed.attentionReason}</p>
          ) : null}
        </section>
      ) : null}

      {managementSubject ? null : composed.situation ? (
        <section data-testid="nexora-advisor-situation">
          <p style={sectionLabelStyle()}>
            {intelligenceExperience?.presentation.situationTitle ??
              composed.headings.situation}
          </p>
          {showHeadline ? (
            <p
              data-testid="nexora-advisor-situation-headline"
              style={{
                margin: "0.22rem 0 0",
                fontSize: "0.92rem",
                color: cockpit.text,
                fontWeight: 600,
                lineHeight: 1.3,
                overflowWrap: "anywhere",
              }}
            >
              {situationHeadline}
            </p>
          ) : null}
          {showCompactSituation && situationStatus ? (
            <p
              data-testid="nexora-advisor-observation"
              style={{
                margin: "0.18rem 0 0",
                fontSize: "0.78rem",
                color: cockpit.textSoft,
                lineHeight: 1.35,
              }}
            >
              {situationStatus}
            </p>
          ) : (
            <p data-testid="nexora-advisor-observation" style={bodyStyle()}>
              {composed.situation}
            </p>
          )}
        </section>
      ) : null}

      {readinessRows.length > 0 ? (
        <section data-testid="nexora-advisor-readiness">
          <p style={sectionLabelStyle()}>Readiness</p>
          <dl
            data-testid="nexora-advisor-readiness-rows"
            style={{
              margin: "0.28rem 0 0",
              display: "grid",
              gridTemplateColumns: "minmax(4.5rem, 38%) minmax(0, 1fr)",
              columnGap: "0.55rem",
              rowGap: "0.18rem",
            }}
          >
            {readinessRows.map((row) => (
              <div
                key={row.dimension}
                data-testid={`nexora-advisor-readiness-${row.dimension.toLowerCase()}`}
                data-readiness-status={row.status}
                style={{ display: "contents" }}
              >
                <dt
                  style={{
                    margin: 0,
                    fontSize: "0.7rem",
                    color: cockpit.muted,
                    fontWeight: 500,
                  }}
                >
                  {row.dimension}
                </dt>
                <dd
                  style={{
                    margin: 0,
                    fontSize: "0.7rem",
                    color:
                      row.status === "blocked" ? cockpit.warning : cockpit.textSoft,
                    fontWeight: 500,
                    overflowWrap: "anywhere",
                  }}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
          {readinessNote ? (
            <p
              data-testid="nexora-advisor-readiness-note"
              style={{
                margin: "0.32rem 0 0",
                fontSize: "0.68rem",
                color: cockpit.muted,
                lineHeight: 1.4,
              }}
            >
              {readinessNote}
            </p>
          ) : null}
        </section>
      ) : null}

      {composed.recommendation && !recommendationRepeatsAction(composed.recommendation, composed.primaryAction?.label) ? (
        <section
          data-testid="nexora-advisor-recommendation"
          data-exi4="recommendation"
        >
          <p style={sectionLabelStyle()}>{recommendationHeading}</p>
          <p
            data-testid="nexora-advisor-recommendation-primary"
            style={{
              margin: "0.28rem 0 0",
              fontSize: "0.86rem",
              color: cockpit.text,
              fontWeight: 600,
              lineHeight: 1.35,
              overflowWrap: "anywhere",
            }}
          >
            {composed.recommendation}
          </p>
          {composed.recommendationRationale && theatreGuidance == null ? (
            <p data-testid="nexora-advisor-rationale" style={bodyStyle()}>
              {composed.recommendationRationale}
            </p>
          ) : null}
        </section>
      ) : composed.recommendation && composed.recommendationRationale && theatreGuidance == null ? (
        <p data-testid="nexora-advisor-rationale" style={bodyStyle()}>
          {composed.recommendationRationale}
        </p>
      ) : composed.noRecommendationReason && hierarchy == null ? (
        <section data-testid="nexora-advisor-empty">
          <p style={sectionLabelStyle()}>{recommendationHeading}</p>
          <p
            style={{
              margin: "0.28rem 0 0",
              fontSize: "0.82rem",
              color: cockpit.text,
              fontWeight: 600,
            }}
          >
            No recommendation yet
          </p>
          <p style={bodyStyle()}>{composed.noRecommendationReason}</p>
        </section>
      ) : null}

      {whySupporting ? (
        <section
          data-testid="nexora-advisor-why"
          style={{
            borderTop: `1px solid ${cockpit.border}`,
            paddingTop: "0.55rem",
          }}
        >
          <p style={sectionLabelStyle()}>{composed.headings.why}</p>
          <p style={bodyStyle()}>{whySupporting}</p>
        </section>
      ) : null}

      {theatreGuidance != null &&
      intelligenceExperience?.presentation.topPriorityLabel ? (
        <section
          data-testid="nexora-advisor-top-priority"
          data-core-int4="priority"
          data-exi4="priority"
          data-advisor-weight="secondary"
          style={{
            borderTop: `1px solid ${cockpit.border}`,
            paddingTop: "0.42rem",
          }}
        >
          <p style={sectionLabelStyle()}>
            {priorityHeading(intelligenceExperience)}
          </p>
          <p
            style={{
              margin: "0.14rem 0 0",
              fontSize: "0.78rem",
              color: cockpit.textSoft,
              fontWeight: 550,
              lineHeight: 1.3,
            }}
          >
            {intelligenceExperience.presentation.topPriorityLabel}
          </p>
        </section>
      ) : null}

      {theatreGuidance != null && composed.attentionSubjectLabel ? (
        <section
          data-testid="nexora-advisor-attention"
          data-exi4="attention"
          data-advisor-weight="secondary"
        >
          <p style={sectionLabelStyle()}>Needs Attention</p>
          <p
            data-testid="nexora-advisor-attention-subject"
            style={{
              margin: "0.14rem 0 0",
              fontSize: "0.78rem",
              color: cockpit.muted,
              fontWeight: 500,
            }}
          >
            {composed.attentionSubjectLabel}
          </p>
        </section>
      ) : null}

      {composed.decisionRequired ? (
        <section data-testid="nexora-advisor-decision-required">
          <p style={sectionLabelStyle()}>Decision Required</p>
          <p style={bodyStyle()}>{composed.decisionRequired}</p>
        </section>
      ) : null}

      {intelligenceExperience?.presentation.optionSummary &&
      !composed.isOverview ? (
        <section
          data-testid="nexora-advisor-option-summary"
          data-exi4="options"
        >
          <p style={sectionLabelStyle()}>Options</p>
          <p style={bodyStyle()}>
            {intelligenceExperience.presentation.optionSummary}
          </p>
        </section>
      ) : null}

      {intelligenceExperience?.presentation.contributorStatement &&
      !composed.isOverview ? (
        <details
          data-testid="nexora-advisor-contributors"
          data-exi2="cause"
          data-core-int3="cause"
          data-exi4="contributors"
        >
          <summary style={disclosureSummaryStyle()}>
            {intelligenceExperience.presentation.contributorTitle}
          </summary>
          <p style={bodyStyle()}>
            {intelligenceExperience.presentation.contributorStatement}
          </p>
        </details>
      ) : null}

      {intelligenceExperience?.presentation.constraintStatement &&
      !composed.isOverview ? (
        <details
          data-testid="nexora-advisor-constraint"
          data-exi2="constraint"
          data-core-int3="constraint"
          data-exi4="constraints"
        >
          <summary style={disclosureSummaryStyle()}>
            {intelligenceExperience.presentation.constraintTitle}
          </summary>
          <p style={bodyStyle()}>
            {intelligenceExperience.presentation.constraintStatement}
          </p>
          {intelligenceExperience.presentation.bindingUnknownNote ? (
            <p style={bodyStyle()}>
              {intelligenceExperience.presentation.bindingUnknownNote}
            </p>
          ) : null}
        </details>
      ) : null}

      {intelligenceExperience &&
      !composed.isOverview &&
      intelligenceExperience.presentation.optionCards.length > 0 &&
      intelligenceExperience.tradeoffs.authority !== "missing" ? (
        <details
          data-testid="nexora-advisor-tradeoffs"
          data-exi2="tradeoff"
          data-core-int5="reader"
          data-exi3={
            intelligenceExperience.presentation.comparable
              ? "comparison"
              : "single-option"
          }
          data-exi4="tradeoffs"
        >
          <summary style={disclosureSummaryStyle()}>Trade-offs</summary>
          {intelligenceExperience.presentation.optionCards.length > 0
            ? renderOptionCards(intelligenceExperience.presentation.optionCards)
            : intelligenceExperience.tradeoffs.statement
              ? <p style={bodyStyle()}>{intelligenceExperience.tradeoffs.statement}</p>
              : null}
        </details>
      ) : null}

      {composed.grammarKind === "scenario" && composed.assumptions.length > 0 ? (
        <details data-testid="nexora-advisor-assumptions">
          <summary style={disclosureSummaryStyle()}>Assumptions</summary>
          <ul
            style={{
              margin: "0.28rem 0 0",
              padding: 0,
              listStyle: "none",
              display: "flex",
              flexDirection: "column",
              gap: "0.2rem",
            }}
          >
            {composed.assumptions.map((item) => (
              <li
                key={item}
                style={{ fontSize: "0.74rem", color: cockpit.textSoft, lineHeight: 1.4 }}
              >
                {item}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {evidenceLimitationCopy(composed.situation, composed.evidenceSummary, composed.evidenceState) &&
      readinessRows.length === 0 &&
      !(composed.isOverview && composed.evidenceState === "none") ? (
        <p
          data-testid="nexora-advisor-evidence"
          role="status"
          style={{
            margin: 0,
            fontSize: "0.72rem",
            color: cockpit.muted,
            lineHeight: 1.4,
            overflowWrap: "anywhere",
          }}
        >
          {evidenceLimitationCopy(composed.situation, composed.evidenceSummary, composed.evidenceState)}
        </p>
      ) : composed.evidenceState === "strong" ? (
        <p
          data-testid="nexora-advisor-evidence"
          style={{
            margin: 0,
            fontSize: "0.68rem",
            color: cockpit.lowMuted,
          }}
        >
          {evidenceLabel(composed.evidenceState)}
        </p>
      ) : null}

      {intelligenceExperience && !composed.isOverview ? (
        <span
          data-testid="nexora-advisor-epistemic"
          data-core-int2="epistemic"
          data-exi4="epistemic"
          data-epistemic-observation={
            intelligenceExperience.epistemicFoundation.observation?.claim.type ??
            "none"
          }
          data-epistemic-interpretation={
            intelligenceExperience.epistemicFoundation.interpretation?.claim
              .type ?? "none"
          }
          data-epistemic-prediction={
            intelligenceExperience.epistemicFoundation.prediction?.claim.type ??
            "none"
          }
          style={cockpit.visuallyHidden}
        >
          {intelligenceExperience.presentation.confidenceLabel}
        </span>
      ) : null}

      {composed.recentChange && theatreGuidance == null ? (
        <section data-testid="nexora-advisor-recent-change">
          <p style={sectionLabelStyle()}>Recent Change</p>
          <p style={bodyStyle()}>{composed.recentChange}</p>
        </section>
      ) : null}

      {showPrimary || showSecondary ? (
        <div
          data-testid="nexora-advisor-actions"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.4rem",
          }}
        >
          {showPrimary && composed.primaryAction ? (
            <>
              <p style={sectionLabelStyle()}>{composed.headings.nextAction}</p>
              <button
                key={composed.primaryAction.id}
                type="button"
                data-testid={`nexora-advisor-action-${composed.primaryAction.id}`}
                data-advisor-action-priority="primary"
                onClick={() => runAction(composed.primaryAction!)}
                style={{
                  textAlign: "left",
                  border: `1px solid ${cockpit.accent}`,
                  background: "rgba(56, 120, 180, 0.16)",
                  color: cockpit.text,
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  borderRadius: cockpit.radius.sm,
                  padding: "0.5rem 0.6rem",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
              >
                {composed.primaryAction.label}
              </button>
            </>
          ) : null}
          {showSecondary ? (
            <div
              data-testid="nexora-advisor-secondary-actions"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.15rem",
              }}
            >
              {composed.secondaryActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  data-testid={`nexora-advisor-action-${action.id}`}
                  data-advisor-action-priority="secondary"
                  onClick={() => runAction(action)}
                  style={{
                    textAlign: "left",
                    border: "none",
                    background: "transparent",
                    color: cockpit.muted,
                    fontSize: "0.7rem",
                    padding: "0.22rem 0.1rem",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : composed.primaryAction == null && !composed.isOverview ? (
        <p
          data-testid="nexora-advisor-no-action"
          style={{ margin: 0, fontSize: "0.72rem", color: cockpit.muted }}
        >
          No recommended action is available for this context.
        </p>
      ) : null}

      {intelligenceExperience && !composed.isOverview ? (
        <details
          data-testid="nexora-advisor-outcome-learning"
          data-exi5="outcome-learning"
        >
          <summary style={disclosureSummaryStyle()}>Outcome and Learning</summary>
          <p style={bodyStyle()}>
            Expected: {intelligenceExperience.outcomeLearning.expectedOutcome}
          </p>
          <p style={bodyStyle()}>
            Observed: {intelligenceExperience.outcomeLearning.actualOutcome}
          </p>
          <p style={bodyStyle()}>
            {intelligenceExperience.outcomeLearning.outcomeAssessment}
          </p>
          <p style={bodyStyle()}>
            {intelligenceExperience.outcomeLearning.learningStatement}
          </p>
          <p style={bodyStyle()}>
            {intelligenceExperience.outcomeLearning.confidenceStatement}
          </p>
          <p style={bodyStyle()}>
            {intelligenceExperience.outcomeLearning.causalStatement}
          </p>
          <p style={bodyStyle()}>
            {intelligenceExperience.outcomeLearning.historicalStatement}
          </p>
        </details>
      ) : null}

      {intelligenceExperience && !composed.isOverview ? (
        <details data-testid="nexora-advisor-more-detail" data-exi4="details">
          <summary style={disclosureSummaryStyle()}>Details</summary>
          {intelligenceExperience.presentation.showFactVsInterpretation ? (
            <section data-testid="nexora-advisor-observed-interpretation">
              {intelligenceExperience.presentation.observed ? (
                <p style={bodyStyle()}>
                  Observed: {intelligenceExperience.presentation.observed}
                </p>
              ) : null}
              {intelligenceExperience.presentation.interpretation ? (
                <p style={bodyStyle()}>
                  Interpretation:{" "}
                  {intelligenceExperience.presentation.interpretation}
                </p>
              ) : null}
            </section>
          ) : null}
          {intelligenceExperience.presentation.missingNotes.length > 0 ? (
            <section data-testid="nexora-advisor-missing-dimensions">
              <p style={sectionLabelStyle()}>Missing evidence</p>
              <ul
                style={{
                  margin: "0.28rem 0 0",
                  padding: 0,
                  listStyle: "none",
                }}
              >
                {intelligenceExperience.presentation.missingNotes.map((note) => (
                  <li
                    key={note}
                    style={{
                      fontSize: "0.7rem",
                      color: cockpit.muted,
                      lineHeight: 1.4,
                    }}
                  >
                    {note}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {intelligenceExperience.presentation.rootCauseNote ? (
            <p data-testid="nexora-advisor-root-cause-note" style={bodyStyle()}>
              {intelligenceExperience.presentation.rootCauseNote}
            </p>
          ) : null}
          <p
            data-testid="nexora-advisor-confidence"
            style={{
              margin: "0.35rem 0 0",
              fontSize: "0.68rem",
              color: cockpit.lowMuted,
            }}
          >
            {intelligenceExperience.presentation.confidenceLabel}
          </p>
        </details>
      ) : composed.tradeoffs.length > 0 || viewModel.warning ? (
        <details data-testid="nexora-advisor-more-detail">
          <summary style={disclosureSummaryStyle()}>Details</summary>
          {composed.tradeoffs.length > 0 ? (
            <ul
              style={{
                margin: "0.35rem 0 0",
                padding: 0,
                listStyle: "none",
              }}
            >
              {composed.tradeoffs.map((item) => (
                <li
                  key={item}
                  style={{
                    fontSize: "0.7rem",
                    color: cockpit.textSoft,
                    lineHeight: 1.4,
                  }}
                >
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </details>
      ) : null}
      </>}
    </div>
  );
}
