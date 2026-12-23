"use client";

import type { NexoraDecisionTheatreDataObject } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectProjection";
import {
  CANONICAL_RELATIONSHIP_TYPES,
  type CanonicalRelationship,
  type CanonicalRelationshipType,
} from "@/app/lib/scene-org/canonicalRelationshipGraph";
import {
  archiveCanonicalObject,
  assignCanonicalObjectToDeck,
  deleteCanonicalObject,
  renameCanonicalObject,
  restoreCanonicalObject,
} from "@/app/lib/scene-org/canonicalObjectRegistry";
import { archiveDecisionNode } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { coordinateWorkspaceMutation } from "@/app/lib/workspace/workspaceAuthorityFence";
import type { DecisionImpactAnalysis } from "@/app/lib/scene-org/decisionImpactPreview";
import { stageAskNexoraRequest } from "@/app/lib/manager-object/nexoraSubjectReference";
import type { NexoraRuntimeSubjectReference } from "@/app/lib/manager-object/nexoraSubjectReference";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import { getCsvRealDataImport } from "@/app/lib/data-reality/csvRealDataImportStore";
import { getCanonicalObject, subscribeCanonicalObjects } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { getCanonicalObjectKpiSelection, subscribeCanonicalObjectKpiSelections } from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { useEffect, useState, type ReactNode } from "react";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import { NexoraTopologyInspection } from "./NexoraTopologyInspection";
import type { CanonicalTopologyAnalysis, CanonicalTopologyType } from "@/app/lib/scene-org/canonicalTopologyEngine";

export type CanonicalRelationshipInspection = Readonly<{
  authorityStatus: "ready" | "empty" | "corrupt" | "unsupported-version";
  relationships: readonly CanonicalRelationship[];
  candidates: readonly { readonly objectId: string; readonly label: string }[];
  onCreate: (targetObjectId: string, relationshipType: CanonicalRelationshipType) => void;
  onEditType: (relationshipId: string, relationshipType: CanonicalRelationshipType) => void;
  onArchive: (relationshipId: string) => void;
  onRestore: (relationshipId: string) => void;
  onDelete: (relationshipId: string) => void;
  topologyMembership?: Readonly<{
    presentation: string | null;
    role: string;
    explanation: string;
    hierarchyClaim: boolean;
  }> | null;
}>;

type Props = Readonly<{
  dataObject: NexoraDecisionTheatreDataObject;
  onRemoveFromStage: (dataObjectId: string) => void;
  onOpenDataRail: (sourceId?: string) => void;
  onViewObjectKpis?: (canonicalObjectId: string) => void;
  onAskNexora: (question: string, reference?: NexoraRuntimeSubjectReference) => void;
  relationshipInspection?: CanonicalRelationshipInspection | null;
  impactAnalysis?: DecisionImpactAnalysis | null;
  onAnalyzeImpact?: (decisionId: string) => void;
  onIncreaseImpactDepth?: () => void;
  onInspectImpactObject?: (objectId: string) => void;
  topologyInspection?: NexoraStageTopologyInspection | null;
}>;

export type NexoraStageTopologyInspection = Readonly<{
  analysis: CanonicalTopologyAnalysis | null;
  selectedType: CanonicalTopologyType | null;
  selectedHierarchy: boolean;
  revalidation: "match" | "fallback" | "none";
  onSelect: (topologyType: CanonicalTopologyType, hierarchy: boolean) => void;
  onClear: () => void;
}>;

function relationshipPhrase(relationship: CanonicalRelationship, selectedId: string): string {
  const incoming = relationship.targetObjectId === selectedId && relationship.sourceObjectId !== selectedId;
  if (relationship.relationshipType === "DEPENDS_ON") return incoming ? "Depended on by" : "Depends on";
  if (relationship.relationshipType === "REPORTS_TO") return incoming ? "Receives reports from" : "Reports to";
  if (relationship.relationshipType === "SUPPLIES_TO") return incoming ? "Supplied by" : "Supplies to";
  if (relationship.relationshipType === "MONITORS") return incoming ? "Monitored by" : "Monitors";
  if (relationship.relationshipType === "CONTAINS") return incoming ? "Contained by" : "Contains";
  return "Associated with";
}

/** Accessible progressive disclosure for the selected native Stage Data Object. */
export function NexoraStageDataObjectInspection({
  dataObject,
  onRemoveFromStage,
  onOpenDataRail,
  onViewObjectKpis,
  onAskNexora,
  relationshipInspection = null,
  impactAnalysis = null,
  onAnalyzeImpact,
  onIncreaseImpactDepth,
  onInspectImpactObject,
  topologyInspection = null,
}: Props) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const stopObject = subscribeCanonicalObjects(() => refresh((value) => value + 1));
    const stopKpi = subscribeCanonicalObjectKpiSelections(() => refresh((value) => value + 1));
    return () => {
      stopObject();
      stopKpi();
    };
  }, []);
  const canonical = dataObject.sourceType === "organizational-object"
    ? getCanonicalObject(dataObject.workspaceId, dataObject.id)
    : null;
  const approvedKpis = canonical
    ? getCanonicalObjectKpiSelection(canonical.workspaceId, canonical.canonicalObjectId)
    : null;
  const unresolved = dataObject.unresolvedFieldCount > 0;
  const actionStyle = {
    border: `1px solid ${cockpit.border}`,
    borderRadius: cockpit.radius.sm,
    background: "transparent",
    color: cockpit.textSoft,
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: "0.56rem",
    fontWeight: 650,
    padding: "0.34rem 0.44rem",
    whiteSpace: "normal",
    overflowWrap: "anywhere",
    flex: "1 1 7.5rem",
    minWidth: 0,
    textAlign: "left",
    lineHeight: 1.3,
  } as const;
  const kpiNames = approvedKpis == null
    ? null
    : approvedKpis.kpiIds.map((kpiId) => getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === kpiId)?.name ?? kpiId);
  const summary = organizationalCardSummary(dataObject, canonical, kpiNames);
  return (
    <aside
      data-testid="nexora-stage-data-object-inspection"
      data-data-object-id={dataObject.id}
      data-source-id={dataObject.sourceId}
      data-source-type={dataObject.sourceType}
      data-remove-from-stage-deletes-source="false"
      aria-label={`Data source ${dataObject.label}`}
      style={{
        position: "relative",
        width: "100%",
        display: "grid",
        gap: "0.48rem",
        padding: "0.35rem 0.55rem 0.55rem",
        color: cockpit.text,
        minWidth: 0,
        overflowWrap: "anywhere",
      }}
    >
      {summary}
      <details data-testid="nexora-stage-card-details" style={{ minWidth: 0 }}>
        <summary style={{ cursor: "pointer", color: cockpit.muted, fontSize: "0.62rem" }}>Details</summary>
        <div style={{ display: "grid", gap: "0.48rem", minWidth: 0, overflowWrap: "anywhere", paddingTop: "0.4rem" }}>
      {dataObject.decisionDomain ? (
        <section
          data-testid="nexora-decision-inspection"
          data-node-kind={dataObject.decisionDomain.kind}
          data-canonical-id={dataObject.id}
          data-lifecycle={dataObject.decisionDomain.lifecycleStatus}
          data-provenance={dataObject.decisionDomain.provenance}
          data-approval={dataObject.decisionDomain.approvalStatus ?? "none"}
          data-related={dataObject.decisionDomain.related.join("|") || "none"}
        >
          <strong>{dataObject.decisionDomain.kind}</strong>
          <span style={{ display: "block" }}>{dataObject.label}</span>
          <span style={{ display: "block" }}>{dataObject.id}</span>
          <span style={{ display: "block" }}>{dataObject.decisionDomain.provenance} · {dataObject.decisionDomain.lifecycleStatus}</span>
          <span style={{ display: "block" }}>Related: {dataObject.decisionDomain.related.join(", ") || "none"}</span>
          {dataObject.decisionDomain.lifecycleStatus !== "ARCHIVED" && dataObject.decisionDomain.lifecycleStatus !== "DELETED" ? (
            <button type="button" data-testid="nexora-decision-archive" onClick={() => { void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, async () => { archiveDecisionNode({ workspaceId: dataObject.workspaceId, deckId: dataObject.decisionDomain!.deckId, nodeId: dataObject.id }); const { persistHostedBusinessIfRequired } = await import("@/app/lib/workspace-auth/hostedBusinessClient"); await persistHostedBusinessIfRequired(dataObject.workspaceId); }); }}>Archive</button>
          ) : null}
          {dataObject.decisionDomain.kind === "DECISION" ? (
            <button type="button" data-testid="nexora-impact-analyze" onClick={() => onAnalyzeImpact?.(dataObject.id)}>Analyze Impact</button>
          ) : null}
        </section>
      ) : null}
      {impactAnalysis && (dataObject.decisionDomain?.kind === "DECISION" || dataObject.impactRole === "DIRECT_TARGET" || dataObject.impactRole === "CONNECTED_OBJECT") ? (
        <section
          data-testid="nexora-impact-preview"
          data-impact-status={impactAnalysis.status}
          data-impact-truncated={impactAnalysis.status === "ready" ? String(impactAnalysis.preview.truncated) : "blocked"}
          data-impact-decision-status={impactAnalysis.status === "ready" ? impactAnalysis.preview.decisionStatus : "none"}
          data-direct-ids={impactAnalysis.status === "ready" ? impactAnalysis.preview.directTargets.map((item) => item.objectId).join(",") || "none" : "none"}
          data-connected-ids={impactAnalysis.status === "ready" ? impactAnalysis.preview.connectedObjects.map((item) => item.objectId).join(",") || "none" : "none"}
          data-context-ids={impactAnalysis.status === "ready" ? impactAnalysis.preview.decisionContext.map((item) => item.id).join(",") || "none" : "none"}
          data-missing-count={impactAnalysis.status === "ready" ? String(impactAnalysis.preview.missingReferences.length) : "0"}
          data-evidence-count={impactAnalysis.status === "ready" ? String(impactAnalysis.preview.evidenceSources.length) : "0"}
          data-consequence="insufficient-evidence"
        >
          <strong>Impact inspection</strong>
          {impactAnalysis.status === "blocked" ? <span style={{ display: "block" }}>Analysis unavailable: {impactAnalysis.reason}</span> : null}
          {impactAnalysis.status === "ready" ? (
            <>
              <span style={{ display: "block" }}>Decision {impactAnalysis.preview.decisionId} · {impactAnalysis.preview.decisionStatus}</span>
              <span style={{ display: "block" }}>Context: {impactAnalysis.preview.decisionContext.map((item) => `${item.kind} ${item.name} ${item.lifecycleStatus}`).join(" · ") || "none"}</span>
              {impactAnalysis.preview.directTargets.map((item) => (
                <button key={item.objectId} type="button" data-testid={`nexora-impact-direct-${item.objectId}`} onClick={() => onInspectImpactObject?.(item.objectId)}>
                  Direct target {item.name} {item.objectType}. {item.explanation} Requires investigation.
                </button>
              ))}
              {impactAnalysis.preview.connectedObjects.map((item) => (
                <button key={item.objectId} type="button" data-testid={`nexora-impact-connected-${item.objectId}`} data-path-depth={item.depth} data-traversal={item.path.map((step) => `${step.relationshipType}:${step.traversal}`).join("|")} onClick={() => onInspectImpactObject?.(item.objectId)}>
                  Connected {item.name}. Potentially relevant. {item.explanation}
                </button>
              ))}
              {impactAnalysis.preview.evidenceSources.map((item) => (
                <span key={`${item.datasetId}:${item.sourceKey}`} style={{ display: "block" }} data-testid={`nexora-impact-evidence-${item.datasetId}`}>
                  Dataset {item.datasetId} · {item.sourceKey} · {item.availability} · {item.importId ?? "no import"} · conflicts {item.conflicts.map((conflict) => `${conflict.attribute} ${conflict.canonicalValue}/${conflict.sourceValue}`).join(", ") || "none"}
                </span>
              ))}
              {impactAnalysis.preview.missingReferences.map((item) => (
                <span key={`${item.reason}:${item.relationshipId}`} style={{ display: "block" }}>{item.detail}</span>
              ))}
              {impactAnalysis.preview.limitations.map((item) => <span key={item} style={{ display: "block" }}>{item}</span>)}
              <button type="button" data-testid="nexora-impact-deeper" onClick={() => onIncreaseImpactDepth?.()}>Trace one more relationship hop</button>
            </>
          ) : null}
        </section>
      ) : null}
      {dataObject.organizational ? (
        <section data-testid="nexora-org-inspection" data-canonical-object-id={dataObject.id} data-object-type={dataObject.organizational.objectType} data-object-provenance={dataObject.organizational.provenance} data-object-lifecycle={dataObject.organizational.lifecycleStatus} data-object-decks={dataObject.organizational.deckIds.join(",") || "none"}>
          <strong>{dataObject.organizational.objectType}</strong>
          <span style={{ display: "block" }}>{dataObject.id}</span>
          <span style={{ display: "block" }}>{dataObject.organizational.provenance} · {dataObject.organizational.lifecycleStatus} · {dataObject.organizational.reconciliationStatus}</span>
          <span style={{ display: "block" }}>{Object.entries(dataObject.organizational.attributes).map(([key, value]) => `${key}: ${String(value)}`).join(" · ") || "No attributes"}</span>
          <span style={{ display: "block" }} data-testid="nexora-org-source-associations">Sources: {dataObject.organizational.sourceAssociations?.join(" | ") || dataObject.organizational.sourceDatasetIds.join(", ") || "none"}</span>
          <form onSubmit={(event) => {
            event.preventDefault();
            const name = (event.currentTarget.elements.namedItem("name") as HTMLInputElement).value;
            if (name.trim()) void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, () => { renameCanonicalObject({ workspaceId: dataObject.workspaceId, canonicalObjectId: dataObject.id, displayName: name }); });
          }}>
            <input name="name" data-testid="nexora-org-rename-name" defaultValue={dataObject.label} />
            <button type="submit" data-testid="nexora-org-rename">Rename</button>
          </form>
          {dataObject.organizational.lifecycleStatus === "ACTIVE" ? (
            <button type="button" data-testid="nexora-org-archive" onClick={() => { void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, () => { archiveCanonicalObject({ workspaceId: dataObject.workspaceId, canonicalObjectId: dataObject.id }); }); }}>Archive</button>
          ) : (
            <button type="button" data-testid="nexora-org-restore" onClick={() => { void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, () => { restoreCanonicalObject({ workspaceId: dataObject.workspaceId, canonicalObjectId: dataObject.id }); }); }}>Restore</button>
          )}
          <button type="button" data-testid="nexora-org-assign-executive" onClick={() => { void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, () => { assignCanonicalObjectToDeck({ workspaceId: dataObject.workspaceId, canonicalObjectId: dataObject.id, deckId: "executive" }); }); }}>Show on Executive</button>
          <button type="button" data-testid="nexora-org-delete" onClick={() => { void coordinateWorkspaceMutation({ workspaceId: dataObject.workspaceId }, () => { deleteCanonicalObject({ workspaceId: dataObject.workspaceId, canonicalObjectId: dataObject.id }); }); }}>Delete</button>
        </section>
      ) : null}
      {topologyInspection ? (
        <NexoraTopologyInspection
          analysis={topologyInspection.analysis}
          selectedType={topologyInspection.selectedType}
          selectedHierarchy={topologyInspection.selectedHierarchy}
          revalidation={topologyInspection.revalidation}
          onSelect={topologyInspection.onSelect}
          onClear={topologyInspection.onClear}
        />
      ) : null}
      {relationshipInspection ? (
        <section data-testid="nexora-relationship-panel" style={{ display: "grid", gap: "0.35rem" }}>
          <strong style={{ fontSize: "0.62rem" }}>Relationships</strong>
          {relationshipInspection.authorityStatus === "corrupt" || relationshipInspection.authorityStatus === "unsupported-version" ? (
            <span data-testid="nexora-relationship-authority" data-authority-status={relationshipInspection.authorityStatus}>
              Relationship storage cannot be read. Nexora is not treating it as an empty graph.
            </span>
          ) : (
            <>
              <span data-testid="nexora-relationship-authority" data-authority-status={relationshipInspection.authorityStatus} style={{ color: cockpit.muted, fontSize: "0.58rem" }}>
                Workspace-owned. These links are not causal claims.
              </span>
              {relationshipInspection.topologyMembership ? (
                <span
                  data-testid="nexora-topology-membership"
                  data-topology-presentation={relationshipInspection.topologyMembership.presentation ?? "none"}
                  data-topology-role={relationshipInspection.topologyMembership.role}
                  data-topology-hierarchy-claim={relationshipInspection.topologyMembership.hierarchyClaim ? "true" : "false"}
                >
                  Configured layout: {relationshipInspection.topologyMembership.presentation ?? "none"}. Role: {relationshipInspection.topologyMembership.role}. {relationshipInspection.topologyMembership.explanation}
                  {relationshipInspection.topologyMembership.hierarchyClaim ? "" : " Organizational hierarchy is not claimed from this presentation."}
                </span>
              ) : null}
              {relationshipInspection.relationships.length === 0 ? (
                <span data-testid="nexora-relationship-empty">No canonical relationships for this object.</span>
              ) : relationshipInspection.relationships.map((relationship) => {
                const source = relationshipInspection.candidates.find((candidate) => candidate.objectId === relationship.sourceObjectId);
                const target = relationshipInspection.candidates.find((candidate) => candidate.objectId === relationship.targetObjectId);
                const otherId = relationship.sourceObjectId === dataObject.id
                  ? relationship.targetObjectId
                  : relationship.sourceObjectId;
                const other = relationshipInspection.candidates.find((candidate) => candidate.objectId === otherId);
                return (
                  <span key={relationship.relationshipId} data-testid={`nexora-relationship-row-${relationship.relationshipId}`} data-relationship-id={relationship.relationshipId} data-relationship-type={relationship.relationshipType} data-relationship-status={relationship.status} data-relationship-direction={relationship.direction} data-relationship-origin={relationship.provenance.origin} data-relationship-source={relationship.sourceObjectId} data-relationship-target={relationship.targetObjectId}>
                    {relationshipPhrase(relationship, dataObject.id)} {other?.label ?? otherId}
                    <span style={{ display: "block" }}>
                      {relationship.relationshipId} · {source?.label ?? relationship.sourceObjectId} to {target?.label ?? relationship.targetObjectId} · {relationship.direction} · {relationship.provenance.origin} · {relationship.status}
                      {relationship.relationshipType === "DEPENDS_ON" ? " · dependency, not proven causality" : ""}
                    </span>
                    <select
                      aria-label={`Relationship type ${relationship.relationshipId}`}
                      data-testid={`nexora-relationship-edit-${relationship.relationshipId}`}
                      value={relationship.relationshipType}
                      onChange={(event) => relationshipInspection.onEditType(relationship.relationshipId, event.target.value as CanonicalRelationshipType)}
                    >
                      {CANONICAL_RELATIONSHIP_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select>
                    {relationship.status === "ACTIVE" ? (
                      <button type="button" data-testid={`nexora-relationship-archive-${relationship.relationshipId}`} onClick={() => relationshipInspection.onArchive(relationship.relationshipId)}>Archive</button>
                    ) : (
                      <button type="button" data-testid={`nexora-relationship-restore-${relationship.relationshipId}`} onClick={() => relationshipInspection.onRestore(relationship.relationshipId)}>Restore</button>
                    )}
                    <button type="button" data-testid={`nexora-relationship-delete-${relationship.relationshipId}`} onClick={() => relationshipInspection.onDelete(relationship.relationshipId)}>Delete</button>
                  </span>
                );
              })}
              <form
                data-testid="nexora-relationship-create-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = event.currentTarget;
                  const target = (form.elements.namedItem("target") as HTMLSelectElement).value;
                  const type = (form.elements.namedItem("type") as HTMLSelectElement).value as CanonicalRelationshipType;
                  if (target && type) relationshipInspection.onCreate(target, type);
                }}
                style={{ display: "grid", gap: "0.25rem" }}
              >
                <select name="target" data-testid="nexora-relationship-target" defaultValue="">
                  <option value="">Select object</option>
                  {relationshipInspection.candidates.filter((candidate) => candidate.objectId !== dataObject.id).map((candidate) => (
                    <option key={candidate.objectId} value={candidate.objectId}>{candidate.label}</option>
                  ))}
                </select>
                <select name="type" data-testid="nexora-relationship-type" defaultValue="DEPENDS_ON">
                  {CANONICAL_RELATIONSHIP_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
                <button type="submit" data-testid="nexora-relationship-create">Create relationship</button>
              </form>
            </>
          )}
        </section>
      ) : null}
      {dataObject.sourceType === "csv" ? (
        <span data-testid="nexora-stage-card-csv-provenance" style={{ color: cockpit.textSoft, fontSize: "0.61rem", lineHeight: 1.42, overflowWrap: "anywhere" }}>
          {unresolved ? "Needs clarification. " : "Ready. "}
          {dataObject.relationships.length > 0
            ? `Supplies mapped data to ${dataObject.relationships.length} visible executive ${dataObject.relationships.length === 1 ? "object" : "objects"}. These links are provenance, not causality.`
            : "No supported executive relationship is claimed for this source."}
          {` ${dataObject.confirmedFieldCount} understood.`}
        </span>
      ) : null}
        </div>
      </details>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
        {dataObject.sourceType === "organizational-object" ? (
          <button
            type="button"
            data-testid="nexora-stage-object-view-kpis"
            data-canonical-object-id={dataObject.id}
            style={actionStyle}
            onClick={() => onViewObjectKpis?.(dataObject.id)}
          >
            View KPIs
          </button>
        ) : null}
        {dataObject.sourceType === "organizational-object" ? (
          <button
            type="button"
            data-testid="nexora-stage-object-analyze-kpi"
            style={actionStyle}
            onClick={() => onAskNexora("Analyze the selected KPI.", stageAskNexoraRequest(dataObject).reference)}
          >
            Analyze KPI
          </button>
        ) : (

          <button type="button" data-testid="nexora-stage-data-object-open-data" style={actionStyle} onClick={() => onOpenDataRail(dataObject.sourceId)}>Open Data</button>
        )}
        {dataObject.sourceType === "organizational-object" || dataObject.sourceType === "csv" ? (
          <button
            type="button"
            data-testid="nexora-stage-data-object-analyze"
            style={actionStyle}
            onClick={() => {
              const request = stageAskNexoraRequest(dataObject);
              onAskNexora(
                dataObject.sourceType === "csv"
                  ? `Analyze performance for ${dataObject.label}.`
                  : "Analyze the selected object.",
                request.reference,
              );
            }}
          >Analyze</button>
        ) : null}
        <button
          type="button"
          data-testid="nexora-stage-data-object-ask"
          style={actionStyle}
          onClick={() => {
            const request = stageAskNexoraRequest(dataObject);
            onAskNexora(request.utterance, request.reference);
          }}
        >Ask Nexora</button>
        <button
          type="button"
          data-testid="nexora-stage-data-object-remove-from-stage"
          aria-label="Remove from Stage. This does not delete the data source."
          style={actionStyle}
          onClick={() => onRemoveFromStage(dataObject.id)}
        >
          Remove from Stage
        </button>
      </div>
    </aside>
  );
}

function organizationalCardSummary(
  dataObject: NexoraDecisionTheatreDataObject,
  canonical: ReturnType<typeof getCanonicalObject>,
  kpiNames: readonly string[] | null,
): ReactNode {
  const line = {
    margin: 0,
    display: "grid",
    gap: "0.18rem",
    minWidth: 0,
  } as const;
  if (dataObject.sourceType === "csv") {
    return (
      <p data-testid="nexora-stage-card-summary" style={line}>
        <span style={{ color: cockpit.lowMuted, fontSize: "0.52rem", letterSpacing: "0.13em", textTransform: "uppercase" }}>CSV</span>
        <span data-testid="nexora-stage-card-csv-counts" style={{ color: cockpit.text, fontSize: "0.72rem", overflowWrap: "anywhere" }}>
          {dataObject.recordCount} rows · {dataObject.columnCount} fields
        </span>
      </p>
    );
  }
  if (dataObject.sourceType === "organizational-object") {
    const responsibility = canonical?.responsibility?.trim();
    const datasetIds = canonical?.datasetIds ?? [];
    const sourceLinks = canonical?.sourceLinks ?? [];
    const workspaceId = canonical?.workspaceId ?? dataObject.workspaceId;
    const datasetLabels = datasetIds.map((datasetId) =>
      getCsvRealDataImport(workspaceId, datasetId)?.prepared.fileName ?? datasetId);
    const datasetStatus = datasetIds.length === 0 && sourceLinks.length === 0
      ? "No Dataset linked"
      : datasetLabels.length > 0
        ? `Dataset linked · ${datasetLabels.join(", ")}`
        : `Dataset linked · ${[...new Set(sourceLinks.map((link) => link.datasetId))].join(", ")}`;
    const confirmedMeanings = datasetIds.flatMap((datasetId) => {
      const imported = getCsvRealDataImport(workspaceId, datasetId);
      return imported?.prepared.mapping.mappings.filter((entry) => entry.confirmed && !entry.ignored && entry.targetLabel).map((entry) => entry.targetLabel!) ?? [];
    });
    const meaningStatus = sourceLinks.length > 0
      ? `Confirmed row link · ${sourceLinks.map((link) => link.sourceKey).join(", ")}`
      : datasetIds.length === 0
        ? "No confirmed row link"
        : confirmedMeanings.length > 0
          ? "Confirmed Dataset meanings available. No explicit row-level relationship for this Object"
          : "Dataset meanings not confirmed. No explicit row-level relationship for this Object";
    const kpiStatus = kpiNames == null
      ? "KPI selection not reviewed"
      : kpiNames.length === 0
        ? "No approved KPIs"
        : `Approved KPIs · ${kpiNames.join(", ")}`;
    return (
      <p data-testid="nexora-stage-card-summary" style={line}>
        <span style={{ color: cockpit.lowMuted, fontSize: "0.52rem", letterSpacing: "0.13em", textTransform: "uppercase" }}>{dataObject.organizational?.objectType ?? "Object"}</span>
        <span data-testid="nexora-stage-card-responsibility" style={{ color: cockpit.text, fontSize: "0.72rem", overflowWrap: "anywhere", lineHeight: 1.35 }}>
          {responsibility ? `Responsibility · ${responsibility}` : "Responsibility · Not recorded"}
        </span>
        <span data-testid="nexora-stage-card-kpis" style={{ color: cockpit.textSoft, fontSize: "0.66rem", overflowWrap: "anywhere", lineHeight: 1.35 }}>{kpiStatus}</span>
        <span data-testid="nexora-stage-card-data-link" style={{ color: cockpit.textSoft, fontSize: "0.66rem", overflowWrap: "anywhere", lineHeight: 1.35 }}>{datasetStatus}</span>
        <span data-testid="nexora-stage-card-meaning" style={{ color: cockpit.textSoft, fontSize: "0.66rem", overflowWrap: "anywhere", lineHeight: 1.35 }}>{meaningStatus}</span>
      </p>
    );
  }
  return (
    <p data-testid="nexora-stage-card-summary" style={line}>
      <span style={{ color: cockpit.lowMuted, fontSize: "0.52rem", letterSpacing: "0.13em", textTransform: "uppercase" }}>{dataObject.decisionDomain?.kind ?? dataObject.sourceType}</span>
    </p>
  );
}
