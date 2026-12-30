"use client";

import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { getCanonicalObject } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { getCanonicalObjectKpiSelection } from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "@/app/lib/data-reality/canonicalObjectKpiGuidance";
import { listActiveDeckGoalKpiRelationships } from "@/app/lib/scene-org/deckGoalKpiRelationship";
import { listDecisionGoals } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { listCanonicalProblems } from "@/app/lib/scene-org/problemManagement";
import { formatExecutiveKpiValue } from "@/app/lib/nex-mvp/nexoraExecutiveMasterOverview";
import { managerFacingObjectTypeLabel } from "@/app/lib/spatial-presentation/executiveStageObjectExperience";
import { classificationLabel } from "@/app/lib/scene-org/indicatorAssignmentContract";
import { assessResolvedIndicatorPerformance } from "@/app/lib/scene-org/indicatorAssignmentResolution";
import { resolveManagementContext } from "@/app/lib/scene-org/managementContextResolution";
import {
  executiveManagementSubjectTypeLabel,
  inspectManagementSubjectDetails,
  listContextualIndicatorCards,
  summarizeContextualIndicators,
  type ExecutiveManagementSubject,
} from "@/app/lib/scene-org/executiveManagementSubject";
import { resolveManagementEntity, type ManagementEntityType } from "@/app/lib/scene-org/managementEntityReference";

type SelectedKpi = Readonly<{
  kpiId: string;
  canonicalObjectId: string;
}> | null;

type Props = {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly selectedObjectId: string | null;
  readonly selectedKpi: SelectedKpi;
  readonly selectedProblem: Readonly<{ id: string; title: string; status: string }> | null;
  readonly selectedGoalId?: string | null;
  readonly managementSubject?: ExecutiveManagementSubject | null;
  readonly onSelectRelated?: (entityType: ManagementEntityType, canonicalId: string) => void;
  readonly onOpenEvidence?: () => void;
};

export function NexoraExecutiveDetailsPanel({
  workspaceId,
  deckId,
  selectedObjectId,
  selectedKpi,
  selectedProblem,
  selectedGoalId = null,
  managementSubject = null,
  onSelectRelated,
  onOpenEvidence,
}: Props) {
  const objectId = selectedObjectId
    ?? (selectedKpi && (!deckId || getCanonicalObject(workspaceId, selectedKpi.canonicalObjectId)?.deckIds.includes(deckId))
      ? selectedKpi.canonicalObjectId
      : null);
  const object = objectId ? getCanonicalObject(workspaceId, objectId) : null;
  const objectOnDeck = object && deckId ? object.deckIds.includes(deckId) : Boolean(object);
  const selection = object ? getCanonicalObjectKpiSelection(workspaceId, object.canonicalObjectId) : null;
  const evidence = readWorkspaceProductionMetricEvidence(workspaceId);
  const kpiId = objectOnDeck
    ? (selectedKpi && selectedKpi.canonicalObjectId === object?.canonicalObjectId ? selectedKpi.kpiId : selection?.kpiIds[0] ?? null)
    : null;
  const assessed = object && kpiId
    ? assessCanonicalObjectKpi({ canonicalObjectId: object.canonicalObjectId, kpiId, evidence })
    : null;
  const goals = deckId ? listDecisionGoals(workspaceId, deckId) : [];
  const goalLinks = deckId && object
    ? listActiveDeckGoalKpiRelationships({ workspaceId, deckId, canonicalObjectId: object.canonicalObjectId })
    : [];
  const selectedGoal = selectedGoalId ? goals.find((goal) => goal.goalId === selectedGoalId) ?? null : null;
  const relatedGoal = (selectedGoal && goalLinks.some((link) => link.goalId === selectedGoal.goalId) ? selectedGoal : null)
    ?? goals.find((goal) => goalLinks.some((link) => link.goalId === goal.goalId))
    ?? null;
  const resolved = object && kpiId
    ? assessResolvedIndicatorPerformance({
        workspaceId,
        canonicalObjectId: object.canonicalObjectId,
        kpiId,
        deckId,
        goalId: managementSubject?.entityType === "GOAL" ? managementSubject.canonicalId : selectedGoal?.goalId ?? relatedGoal?.goalId ?? null,
        evidence,
      })
    : null;
  const problems = deckId ? listCanonicalProblems(workspaceId, deckId) : null;
  const relatedProblems = problems?.ok && object
    ? problems.value.filter((problem) => problem.links.objects.some((link) => link.canonicalObjectId === object.canonicalObjectId && link.lifecycle === "ACTIVE"))
    : [];
  const selectedProblemRecord = selectedProblem && problems?.ok
    ? problems.value.find((problem) => problem.problemId === selectedProblem.id) ?? null
    : null;
  const pathSubject: ExecutiveManagementSubject | null = managementSubject
    ?? (deckId && (selectedProblemRecord || selectedGoal || object)
      ? {
          entityType: selectedProblemRecord ? "PROBLEM" : selectedGoal ? "GOAL" : "OBJECT",
          canonicalId: selectedProblemRecord?.problemId ?? selectedGoal?.goalId ?? object!.canonicalObjectId,
          workspaceId,
          deckId,
          label: selectedProblemRecord?.title || selectedGoal?.name || object?.displayName || "",
          lifecycleStatus: null,
        }
      : null);
  const pathContext = deckId && pathSubject
    ? resolveManagementContext({
        entityType: pathSubject.entityType,
        canonicalId: pathSubject.canonicalId,
        workspaceId,
        deckId,
      })
    : null;
  const indicatorCards = deckId && pathSubject
    ? listContextualIndicatorCards({ workspaceId, deckId, subject: pathSubject })
    : [];
  const indicatorSummary = summarizeContextualIndicators(indicatorCards);
  const subjectDetails = deckId && managementSubject
    ? inspectManagementSubjectDetails({ workspaceId, deckId, subject: managementSubject })
    : null;

  return (
    <div data-testid="nexora-executive-details" style={{ display: "flex", flexDirection: "column", gap: 12, color: cockpit.text }}>
      {managementSubject ? (
        <section data-testid="nexora-details-management-subject">
          <h3 style={headingStyle}>{executiveManagementSubjectTypeLabel(managementSubject.entityType)}</h3>
          <p style={titleStyle}>{managementSubject.label}</p>
          {managementSubject.lifecycleStatus ? <p style={metaStyle}>Status: {managementSubject.lifecycleStatus}</p> : null}
          {subjectDetails?.facts.map((fact) => <p key={fact} style={bodyStyle}>{fact}</p>)}
        </section>
      ) : null}

      {selectedProblemRecord && managementSubject?.entityType !== "PROBLEM" ? (
        <section>
          <h3 style={headingStyle}>Problem</h3>
          <p style={titleStyle}>{selectedProblemRecord.title || "Untitled problem"}</p>
          <p style={bodyStyle}>{selectedProblemRecord.statement}</p>
          <p style={metaStyle}>Status: {selectedProblemRecord.status}</p>
        </section>
      ) : null}

      {object && objectOnDeck && (!managementSubject || managementSubject.entityType === "INDICATOR_ASSIGNMENT") ? (
        <section>
          <h3 style={headingStyle}>Object</h3>
          <p style={titleStyle}>{object.displayName}</p>
          <p style={metaStyle}>{managerFacingObjectTypeLabel(object.objectType)}</p>
          {object.description ? <p style={bodyStyle}>{object.description}</p> : null}
          {object.responsibility ? <p style={bodyStyle}>Responsibility: {object.responsibility}</p> : null}
          <p style={metaStyle}>
            Approved KPIs: {selection?.kpiIds.length
              ? selection.kpiIds.map((id) => getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === id)?.name ?? id).join(", ")
              : "None approved"}
          </p>
          <p style={metaStyle}>Related Goal: {relatedGoal?.name ?? "None linked"}</p>
          <p style={metaStyle}>
            Related Problems: {relatedProblems.length ? relatedProblems.map((problem) => problem.title || problem.statement).join("; ") : "None linked"}
          </p>
        </section>
      ) : !managementSubject && !(object && objectOnDeck) ? (
        <p data-testid="nexora-details-empty" style={bodyStyle}>Select an Object, KPI, Goal, Problem, Scenario, or Decision to review its details.</p>
      ) : null}

      {assessed ? (
        <section data-testid="nexora-details-kpi">
          <h3 style={headingStyle}>KPI</h3>
          <p style={titleStyle}>{assessed.name}</p>
          <p style={bodyStyle}>
            {assessed.value == null
              ? "Performance has not been evaluated."
              : `Current value: ${formatExecutiveKpiValue(assessed.value, assessed.unit)}`}
          </p>
          {assessed.value == null ? (
            <p style={metaStyle}>
              {assessed.readiness === "ready"
                ? "No approved target is available for this comparison."
                : "Additional evidence is required to assess this KPI."}
            </p>
          ) : (
            <>
              <p style={metaStyle}>{assessed.reportingMonth ? `Period: ${assessed.reportingMonth}` : "No reporting period is available."}</p>
              <p style={metaStyle}>{assessed.readiness === "ready" ? "Evidence available" : "Additional evidence is required to assess this KPI."}</p>
            </>
          )}
          {resolved ? (
            <>
              <p data-testid="nexora-details-kpi-classification" data-classification={resolved.resolved.assignment.classification ?? "UNCLASSIFIED"} data-scope={resolved.resolved.scope} style={metaStyle} title="Approved classification for the current Goal when a Goal assignment exists; otherwise the Object assignment. Unclassified means classification has not been approved.">
                Approved classification: {classificationLabel(resolved.resolved.assignment.classification)}
              </p>
              <p data-testid="nexora-details-kpi-performance" style={metaStyle}>
                Performance status: {resolved.evaluation.status.replaceAll("_", " ").toLowerCase()}. {resolved.evaluation.explanation}
              </p>
            </>
          ) : null}
        </section>
      ) : null}

      {indicatorCards.length > 0 ? (
        <section data-testid="nexora-details-indicator-summary">
          <h3 style={headingStyle}>Indicators</h3>
          <p style={metaStyle}>KRI: {indicatorSummary.KRI} · RI: {indicatorSummary.RI} · PI: {indicatorSummary.PI} · KPI: {indicatorSummary.KPI} · Unclassified: {indicatorSummary.UNCLASSIFIED}</p>
          {indicatorCards.map((card) => (
            <button
              key={card.assignmentId}
              type="button"
              data-testid={`nexora-details-indicator-${card.assignmentId}`}
              data-classification={card.classificationDisplay}
              data-assignment-scope={card.assignmentScope}
              onClick={() => onSelectRelated?.("INDICATOR_ASSIGNMENT", card.assignmentId)}
              style={{ display: "block", width: "100%", textAlign: "left", marginTop: 6, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.4rem 0.55rem", cursor: "pointer" }}
            >
              {card.name} · {card.assignmentScopeLabel} · {card.value == null ? "Unknown" : card.value} · {card.performanceStatus.replaceAll("_", " ").toLowerCase()}
            </button>
          ))}
        </section>
      ) : pathSubject ? (
        <p data-testid="nexora-details-indicator-empty" style={metaStyle}>No related Indicator Assignments are available for this subject.</p>
      ) : null}

      {pathContext ? (
        <section data-testid="nexora-details-management-path">
          <h3 style={headingStyle}>Management Path</h3>
          <RelatedGroup title="Objects" items={pathContext.objects} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Goals" items={pathContext.goals} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Indicators" items={pathContext.indicatorAssignments} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Problems" items={pathContext.problems} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Investigations" items={pathContext.investigations} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Analysis" items={pathContext.analysis} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Scenarios" items={pathContext.scenarios} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Decisions" items={pathContext.decisions} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Execution Plans" items={pathContext.executionPlans} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Actions" items={pathContext.actions} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <RelatedGroup title="Results" items={pathContext.results} workspaceId={workspaceId} deckId={deckId} onSelect={onSelectRelated} />
          <p style={metaStyle}>Unresolved relationships: {pathContext.limitations.some((entry) => entry.includes("unresolved")) ? "Present" : "None"}</p>
        </section>
      ) : null}

      {pathContext ? (
        <section data-testid="nexora-details-traceability">
          <h3 style={headingStyle}>Traceability</h3>
          {pathContext.trace.facts.map((fact) => (
            <p key={`${fact.source}:${fact.statement}`} style={metaStyle}>{fact.kind}: {fact.statement}</p>
          ))}
          {pathContext.trace.missing.map((entry) => (
            <p key={entry} data-testid="nexora-details-trace-missing" style={metaStyle}>Missing: {entry}</p>
          ))}
          <p style={metaStyle}>This trace does not establish causation.</p>
        </section>
      ) : null}

      {pathSubject ? (
        <p style={metaStyle}>Open Timeline from the left navigation to review recorded history and planned activity for this subject.</p>
      ) : null}

      {pathContext && pathContext.events.length > 0 ? (
        <section data-testid="nexora-details-management-events">
          <h3 style={headingStyle}>Related events</h3>
          {pathContext.events.slice(0, 6).map((event) => (
            <p key={event.eventId} style={metaStyle}>{event.eventType.replaceAll("_", " ")} · {event.timestamp ?? "Time not recorded"}</p>
          ))}
        </section>
      ) : null}

      {pathContext ? (
        <section data-testid="nexora-details-evidence">
          <h3 style={headingStyle}>Evidence</h3>
          {pathContext.evidence.length === 0 ? (
            <p style={metaStyle}>Supporting evidence is missing or not linked to this record.</p>
          ) : pathContext.evidence.map((entry) => {
            const resolved = resolveManagementEntity({
              entityType: entry.entityType,
              canonicalId: entry.canonicalId,
              workspaceId,
              deckId,
            });
            return <p key={entry.canonicalId} style={metaStyle}>{resolved.status === "resolved" ? resolved.label : "Referenced evidence is unavailable."}</p>;
          })}
          <button
            type="button"
            data-testid="nexora-details-open-evidence"
            onClick={() => onOpenEvidence?.()}
            style={{ marginTop: 8, border: `1px solid ${cockpit.border}`, background: "transparent", color: cockpit.text, borderRadius: 8, padding: "0.3rem 0.6rem", cursor: "pointer" }}
          >
            Inspect evidence
          </button>
        </section>
      ) : null}
    </div>
  );
}

function RelatedGroup({
  title,
  items,
  workspaceId,
  deckId,
  onSelect,
}: {
  readonly title: string;
  readonly items: readonly { entityType: ManagementEntityType; canonicalId: string }[];
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly onSelect?: (entityType: ManagementEntityType, canonicalId: string) => void;
}) {
  if (items.length === 0) {
    return <p style={metaStyle}>{title}: None related</p>;
  }
  return (
    <div>
      <p style={metaStyle}>{title}: {items.length}</p>
      {items.map((item) => {
        const resolved = resolveManagementEntity({
          entityType: item.entityType,
          canonicalId: item.canonicalId,
          workspaceId,
          deckId,
        });
        const label = resolved.status === "resolved" ? resolved.label : "Unresolved reference";
        return (
          <button
            key={`${item.entityType}:${item.canonicalId}`}
            type="button"
            data-testid={`nexora-details-related-${item.canonicalId}`}
            onClick={() => onSelect?.(item.entityType, item.canonicalId)}
            style={{ display: "block", marginTop: 4, border: 0, background: "transparent", color: cockpit.text, cursor: "pointer", font: "inherit", fontSize: 13, padding: 0 }}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

const headingStyle = { margin: 0, fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase" as const, color: cockpit.lowMuted };
const titleStyle = { margin: "6px 0 0", fontSize: 18, fontWeight: 650, color: cockpit.text };
const bodyStyle = { margin: "6px 0 0", fontSize: 14, lineHeight: 1.45, color: cockpit.textSoft };
const metaStyle = { margin: "6px 0 0", fontSize: 13, color: cockpit.muted };
