"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { listManagerDeckDatasetIds } from "@/app/lib/deck/nexoraDeckDatasetReferenceAuthority";
import {
  getDeckDatasetReferenceSnapshot,
  subscribeDeckDatasetReferences,
} from "@/app/lib/deck/nexoraDeckDatasetReferenceRegistry";
import {
  assignCanonicalObjectToDeck,
  CANONICAL_OBJECT_TYPES,
  canonicalObjectRevision,
  createCanonicalObject,
  getCanonicalObject,
  linkCanonicalObjectDataset,
  listCanonicalObjects,
  removeCanonicalObjectFromDeck,
  renameCanonicalObject,
  subscribeCanonicalObjects,
  unlinkCanonicalObjectDataset,
  updateCanonicalObjectDescription,
  updateCanonicalObjectResponsibility,
  validCanonicalResponsibility,
  type CanonicalObjectType,
} from "@/app/lib/scene-org/canonicalObjectRegistry";
import { listWorkspaceDecks } from "@/app/lib/deck/nexoraDeckRegistry";
import { managerFacingObjectTypeLabel } from "@/app/lib/spatial-presentation/executiveStageObjectExperience";
import {
  assignHostedObjectDeckFromBrowser,
  createHostedCanonicalObjectFromBrowser,
  hydrateHostedCanonicalObjects,
  linkHostedObjectDatasetFromBrowser,
  removeHostedObjectDeckFromBrowser,
  unlinkHostedObjectDatasetFromBrowser,
  updateHostedCanonicalObjectFromBrowser,
} from "@/app/lib/workspace-auth/hostedObjectClient";
import { nexoraAccountStorageGeneration } from "@/app/lib/workspace-auth/hostedAccountStorage";
import { ensureHostedBusinessHydrated, hostedBusinessPersistenceRequired, hostedBusinessSaveMessage, persistHostedBusinessIfRequired } from "@/app/lib/workspace-auth/hostedBusinessClient";
import {
  adviseCanonicalObjectResponsibility,
  preselectResponsibilityKpis,
  readWorkspaceProductionMetricEvidence,
  relateDecisionGoalToResponsibilityKpis,
} from "@/app/lib/data-reality/canonicalObjectKpiGuidance";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions";
import {
  OVERDUE_PAYABLES_KPI_ID,
  assessOverduePayablesReadiness,
  overduePayablesReadinessRevision,
  subscribeOverduePayablesReadiness,
} from "@/app/lib/data-reality/accountsPayableKpiFormula";
import {
  canonicalObjectKpiSelectionRevision,
  getCanonicalObjectKpiSelection,
  saveCanonicalObjectKpiSelection,
  subscribeCanonicalObjectKpiSelections,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import {
  decisionDomainRevision,
  listDecisionGoals,
  subscribeDecisionDomain,
} from "@/app/lib/scene-org/canonicalDecisionDomain";
import {
  approveDeckGoalKpiRelationship,
  deckGoalKpiRelationshipRevision,
  listActiveDeckGoalKpiRelationships,
  subscribeDeckGoalKpiRelationships,
  updateDeckGoalKpiAssignment,
} from "@/app/lib/scene-org/deckGoalKpiRelationship";
import {
  getCanonicalObjectIndicatorAssignment,
  saveCanonicalObjectIndicatorAssignment,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection";
import { EMPTY_INDICATOR_ASSIGNMENT, classificationLabel, type IndicatorManagementAssignment } from "@/app/lib/scene-org/indicatorAssignmentContract";
import { assessResolvedIndicatorPerformance } from "@/app/lib/scene-org/indicatorAssignmentResolution";
import { suggestIndicatorClassification } from "@/app/lib/data-reality/indicatorClassificationGuidance";
import { NexoraIndicatorAssignmentEditor } from "./NexoraIndicatorAssignmentEditor";
import { getWorkspaceById } from "@/app/lib/workspace/workspaceRegistryStore";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";
import {
  runFencedWorkspaceMutation,
  WORKSPACE_UNAVAILABLE_MESSAGE,
  workspaceAuthorityFailureMessage,
} from "@/app/lib/workspace/workspaceAuthorityFence";

function sourceAssociationMessage(reason: string): string {
  if (reason === "stale-dataset") return "The dataset changed after the preview. Preview the source link again.";
  if (reason === "stale-registry") return "The Object changed after the preview. Preview the source link again.";
  if (reason === "conflict" || reason === "IDENTITY_CONFLICT") return "Another Object already owns that source record.";
  if (reason === "invalid-attribute" || reason === "INVALID_SOURCE") return "That source record is not in the selected dataset.";
  if (reason === "wrong-deck" || reason === "UNAUTHORIZED") return "That dataset is not assigned to this Deck.";
  if (reason === "ALREADY_LINKED") return "This Object is already linked to that source record.";
  if (reason === "ATTRIBUTE_CONFLICT") return "The source record conflicts with a saved Object attribute. Review the conflict before approving.";
  if (reason === "READY_TO_LINK") return "Ready to link. Approve the source link to save it.";
  if (reason === "corrupt" || reason === "unsupported-version") return "The source-link record could not be saved. The Object was not changed.";
  return workspaceAuthorityFailureMessage(reason) ?? reason;
}
import {
  approveCommittedDatasetEntities,
  approveSourceAssociation,
  previewCommittedDatasetEntities,
  previewSourceAssociation,
  readCommittedDatasetSnapshot,
  type EntityReconciliationPlan,
  type SourceLinkPlan,
} from "@/app/lib/scene-org/canonicalDatasetEntityPipeline";
import { listCanonicalMutations, canonicalMutationJournalStatus } from "@/app/lib/scene-org/canonicalMutationJournal";

type Props = Readonly<{
  workspaceId: string;
  deckId: string;
  deckName?: string;
  /** Workspace-scoped committed files already read by the shell. The control filters them to this Deck. */
  committedDatasets?: readonly { sourceContextId: string; fileName: string }[];
  hosted?: boolean;
  onInspect: (canonicalObjectId: string) => void;
  kpiFocus?: Readonly<{ canonicalObjectId: string; request: number }> | null;
  onAdvisorSelection?: (canonicalObjectId: string | null) => void;
}>;

function hostedObjectMessage(error: string): string {
  if (error === "revision_conflict") return "This Object changed in another session. Reload the current Object before saving.";
  if (error === "management_schema_unavailable") return "Organizational Objects are unavailable until hosted Object storage is prepared.";
  if (error === "authentication_required") return "Sign in again to change this Object.";
  if (error === "stale") return "The Object response belonged to a previous account or Workspace and was ignored.";
  if (error === "object_unavailable") return "The Object save could not be confirmed. Retry to recover the same Object, or reload the current Object.";
  return "The Object could not be saved. The previous server value was kept.";
}

/** Manager creation and approved mapping of a committed Dataset. Preview writes nothing. */
export function NexoraOrganizationalObjectControls({ workspaceId, deckId, deckName, committedDatasets = [], hosted = false, onInspect, kpiFocus = null, onAdvisorSelection }: Props) {
  const revision = useSyncExternalStore(subscribeCanonicalObjects, canonicalObjectRevision, () => 0);
  const referenceVersion = useSyncExternalStore(
    subscribeDeckDatasetReferences,
    () => getDeckDatasetReferenceSnapshot().references.length,
    () => 0,
  );
  const objects = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus !== "DELETED");
  const workspaceLabel = getWorkspaceById(workspaceId)?.workspaceName ?? workspaceId;
  const deckLabel = deckName?.trim() || deckId;
  const authorizedDatasetIds = new Set(listManagerDeckDatasetIds(workspaceId, deckId));
  const datasets = committedDatasets.filter((dataset) => authorizedDatasetIds.has(dataset.sourceContextId));
  void referenceVersion;
  void revision;
  const [adding, setAdding] = useState(false);
  const [showOnDeck, setShowOnDeck] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameName, setRenameName] = useState("");
  const [objectType, setObjectType] = useState<CanonicalObjectType>("MACHINE");
  const [displayName, setDisplayName] = useState("");
  const [responsibility, setResponsibility] = useState("");
  const [description, setDescription] = useState("");
  const [linkSourceId, setLinkSourceId] = useState("");
  const [targetDeckId, setTargetDeckId] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(kpiFocus?.canonicalObjectId ?? null);
  const [appliedFocusRequest, setAppliedFocusRequest] = useState<number | null>(kpiFocus?.request ?? null);
  if (kpiFocus != null && kpiFocus.request !== appliedFocusRequest) {
    setAppliedFocusRequest(kpiFocus.request);
    setSelectedId(kpiFocus.canonicalObjectId);
  }
  const visibleSelectedId = objects.some((object) => object.canonicalObjectId === selectedId) ? selectedId : null;
  useEffect(() => {
    onAdvisorSelection?.(visibleSelectedId);
    return () => onAdvisorSelection?.(null);
  }, [onAdvisorSelection, visibleSelectedId]);
  useEffect(() => {
    if (!kpiFocus || visibleSelectedId !== kpiFocus.canonicalObjectId || typeof document === "undefined") return;
    document.getElementById(`nexora-org-kpi-section-${kpiFocus.canonicalObjectId}`)?.scrollIntoView({ block: "nearest" });
  }, [kpiFocus, visibleSelectedId]);
  const [editingResponsibilityId, setEditingResponsibilityId] = useState<string | null>(null);
  const [responsibilityDraft, setResponsibilityDraft] = useState("");
  const [editRevision, setEditRevision] = useState<number | null>(null);
  const [sourceContextId, setSourceContextId] = useState("");
  const [sourceKeyColumn, setSourceKeyColumn] = useState("");
  const [displayNameColumn, setDisplayNameColumn] = useState("");
  const [attributeColumn, setAttributeColumn] = useState("");
  const [plan, setPlan] = useState<EntityReconciliationPlan | null>(null);
  const [linkObjectId, setLinkObjectId] = useState("");
  const [linkDatasetId, setLinkDatasetId] = useState("");
  const [linkKeyColumn, setLinkKeyColumn] = useState("");
  const [linkSourceKey, setLinkSourceKey] = useState("");
  const [linkPlan, setLinkPlan] = useState<SourceLinkPlan | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const createOperationId = useRef<string | null>(null);
  const snapshot = sourceContextId ? readCommittedDatasetSnapshot(workspaceId, sourceContextId) : null;
  const linkSnapshot = linkDatasetId ? readCommittedDatasetSnapshot(workspaceId, linkDatasetId) : null;
  const linkColumns = linkSnapshot?.ok ? linkSnapshot.value.columns : [];
  const linkRows = linkSnapshot?.ok ? linkSnapshot.value.rows : [];
  const linkObject = linkObjectId ? getCanonicalObject(workspaceId, linkObjectId) : null;
  const columns = snapshot?.ok ? snapshot.value.columns : [];
  const recovery = listCanonicalMutations().filter((operation) =>
    operation.status === "PREPARED" || operation.status === "APPLYING" || operation.status === "RECOVERY_REQUIRED").length;

  function report(result: { ok: true; value: { displayName: string } } | { ok: false; reason: string }, success: string) {
    const unavailable = result.ok ? null : workspaceAuthorityFailureMessage(result.reason);
    if (unavailable) window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: unavailable }));
    setMessage(result.ok ? success : unavailable ?? result.reason);
  }

  function changeExisting(
    success: string,
    change: () => { ok: true; value: { displayName: string } } | { ok: false; reason: string },
    onOk?: () => void,
  ) {
    void runFencedWorkspaceMutation(workspaceId, () => {
      const result = change();
      report(result, success);
      if (result.ok) onOk?.();
    }).catch(() => {
      window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: WORKSPACE_UNAVAILABLE_MESSAGE }));
      setMessage(WORKSPACE_UNAVAILABLE_MESSAGE);
    });
  }

  function changeHosted(success: string, change: () => Promise<{ ok: true } | { ok: false; error: string }>, onOk?: () => void) {
    void runFencedWorkspaceMutation(workspaceId, async () => {
      const result = await change();
      if (!result.ok) {
        setMessage(hostedObjectMessage(result.error));
        return;
      }
      setMessage(success);
      onOk?.();
    }).catch(() => {
      setMessage(hostedObjectMessage("object_unavailable"));
    });
  }

  return (
    <section
      data-testid="nexora-org-panel"
      data-canonical-recovery={canonicalMutationJournalStatus()}
      data-canonical-recovery-pending={recovery}
      data-workspace-id={workspaceId}
      data-deck-id={deckId}
      data-hosted={hosted ? "true" : "false"}
      style={{ display: "grid", gap: "0.75rem", padding: "0.85rem", color: cockpit.text }}
    >
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "0.5rem" }}>
        <strong style={{ fontSize: "0.74rem", letterSpacing: "0.12em", textTransform: "uppercase" }}>Organizational objects</strong>
        <span data-testid="nexora-org-count" style={{ color: cockpit.muted, fontSize: "0.68rem" }}>{objects.length}</span>
      </header>
      <p data-testid="nexora-org-workspace" style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem" }}>
        Workspace · {workspaceLabel}
      </p>
      {objects.length === 0 ? (
        <p data-testid="nexora-org-empty" style={{ margin: 0, color: cockpit.textSoft, fontSize: "0.72rem", lineHeight: 1.45 }}>
          No organizational objects have been created yet. Add one by name. A file is not required.
        </p>
      ) : (
        <ul data-testid="nexora-org-list" style={{ listStyle: "none", margin: 0, padding: 0, display: "grid" }}>
          {objects.map((object) => {
            const onDeck = object.deckIds.includes(deckId);
            const renaming = renamingId === object.canonicalObjectId;
            return (
              <li key={object.canonicalObjectId} data-testid={`nexora-org-row-${object.canonicalObjectId}`} data-on-deck={onDeck ? "true" : "false"} style={{ display: "grid", gap: "0.35rem", borderBottom: `1px solid ${cockpit.border}`, padding: "0.45rem 0" }}>
                <button
                  type="button"
                  data-testid={`nexora-org-inspect-${object.canonicalObjectId}`}
                  onClick={() => {
                    setSelectedId(object.canonicalObjectId);
                    onInspect(object.canonicalObjectId);
                  }}
                  style={{ width: "100%", textAlign: "left", background: "transparent", color: cockpit.text, border: 0, font: "inherit", padding: 0, cursor: "pointer" }}
                >
                  <span style={{ display: "block" }}>{object.displayName}</span>
                  <span style={{ display: "block", color: cockpit.muted, fontSize: "0.62rem" }}>
                    {managerFacingObjectTypeLabel(object.objectType)} · {onDeck ? `On ${deckLabel}` : "Not on this Deck"}
                  </span>
                </button>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {onDeck ? (
                    <button
                      type="button"
                      data-testid={`nexora-org-row-remove-${object.canonicalObjectId}`}
                      onClick={() => hosted
                        ? changeHosted(`Removed ${object.displayName} from ${deckLabel}`, () => removeHostedObjectDeckFromBrowser({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          deckId,
                        }))
                        : changeExisting(`Removed ${object.displayName} from ${deckLabel}`, () => removeCanonicalObjectFromDeck({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          deckId,
                        }))}
                      style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                    >
                      Remove from {deckLabel}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid={`nexora-org-row-show-${object.canonicalObjectId}`}
                      onClick={() => hosted
                        ? changeHosted(`Showing ${object.displayName} on ${deckLabel}`, () => assignHostedObjectDeckFromBrowser({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          deckId,
                        }))
                        : changeExisting(`Showing ${object.displayName} on ${deckLabel}`, () => assignCanonicalObjectToDeck({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          deckId,
                        }))}
                      style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                    >
                      Show on {deckLabel}
                    </button>
                  )}
                  {renaming ? (
                    <form
                      data-testid={`nexora-org-row-rename-form-${object.canonicalObjectId}`}
                      onSubmit={(event) => {
                        event.preventDefault();
                        const nextName = renameName.trim();
                        if (!nextName) return;
                        if (hosted) {
                          changeHosted(`Renamed to ${nextName}`, async () => {
                            const updated = await updateHostedCanonicalObjectFromBrowser({
                              workspaceId,
                              canonicalObjectId: object.canonicalObjectId,
                              displayName: nextName,
                              expectedRevision: editRevision ?? object.revision,
                            });
                            return updated.ok ? { ok: true } : updated;
                          }, () => {
                            setRenamingId(null);
                            setRenameName("");
                          });
                          return;
                        }
                        changeExisting(`Renamed to ${nextName}`, () => renameCanonicalObject({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          displayName: nextName,
                        }), () => {
                          setRenamingId(null);
                          setRenameName("");
                        });
                      }}
                      style={{ display: "flex", gap: "0.3rem", alignItems: "center" }}
                    >
                      <input
                        data-testid={`nexora-org-row-rename-name-${object.canonicalObjectId}`}
                        value={renameName}
                        onChange={(event) => setRenameName(event.target.value)}
                        aria-label={`New name for ${object.displayName}`}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.4rem" }}
                      />
                      <button type="submit" data-testid={`nexora-org-row-rename-confirm-${object.canonicalObjectId}`} disabled={!renameName.trim()} style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.accentSoft, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}>
                        Rename
                      </button>
                      <button
                        type="button"
                        data-testid={`nexora-org-row-rename-cancel-${object.canonicalObjectId}`}
                        onClick={() => { setRenamingId(null); setRenameName(""); }}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      data-testid={`nexora-org-row-rename-${object.canonicalObjectId}`}
                      onClick={() => { setRenamingId(object.canonicalObjectId); setRenameName(object.displayName); setEditRevision(object.revision); setMessage(null); }}
                      style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                    >
                      Rename
                    </button>
                  )}
                </div>
                {visibleSelectedId === object.canonicalObjectId ? (
                  <ObjectResponsibilityGuidance
                    key={`${workspaceId}:${object.canonicalObjectId}`}
                    workspaceId={workspaceId}
                    deckId={deckId}
                    onDeck={onDeck}
                    object={object}
                    editing={editingResponsibilityId === object.canonicalObjectId}
                    draft={responsibilityDraft}
                    onEdit={() => {
                      setEditingResponsibilityId(object.canonicalObjectId);
                      setResponsibilityDraft(object.responsibility ?? "");
                      setEditRevision(object.revision);
                    }}
                    onDraft={setResponsibilityDraft}
                    onCancel={() => setEditingResponsibilityId(null)}
                    onSave={() => hosted
                      ? changeHosted(`Saved responsibility for ${object.displayName}`, async () => {
                        const updated = await updateHostedCanonicalObjectFromBrowser({
                          workspaceId,
                          canonicalObjectId: object.canonicalObjectId,
                          responsibility: responsibilityDraft,
                          expectedRevision: editRevision ?? object.revision,
                        });
                        return updated.ok ? { ok: true } : updated;
                      }, () => setEditingResponsibilityId(null))
                      : changeExisting(`Saved responsibility for ${object.displayName}`, () => updateCanonicalObjectResponsibility({
                        workspaceId,
                        canonicalObjectId: object.canonicalObjectId,
                        responsibility: responsibilityDraft,
                      }), () => setEditingResponsibilityId(null))}
                  />
                ) : null}
                {visibleSelectedId === object.canonicalObjectId ? (
                  <div data-testid={`nexora-org-relationships-${object.canonicalObjectId}`} style={{ display: "grid", gap: "0.35rem" }}>
                    <p data-testid={`nexora-org-description-${object.canonicalObjectId}`} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>
                      {object.description ?? "No description yet"}
                    </p>
                    <p data-testid={`nexora-org-decks-${object.canonicalObjectId}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.64rem" }}>
                      Available in Decks · {object.deckIds.join(", ") || "none"}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                      <select
                        data-testid={`nexora-org-deck-choice-${object.canonicalObjectId}`}
                        value={targetDeckId}
                        onChange={(event) => setTargetDeckId(event.target.value)}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem" }}
                      >
                        <option value="">Add to Deck</option>
                        {listWorkspaceDecks(workspaceId).filter((deck) => deck.status === "ACTIVE" && !object.deckIds.includes(deck.deckId)).map((deck) => (
                          <option key={deck.deckId} value={deck.deckId}>{deck.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        data-testid={`nexora-org-add-deck-${object.canonicalObjectId}`}
                        disabled={!targetDeckId}
                        onClick={() => hosted
                          ? changeHosted(`Added ${object.displayName} to the selected Deck`, () => assignHostedObjectDeckFromBrowser({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            deckId: targetDeckId,
                          }), () => setTargetDeckId(""))
                          : changeExisting(`Added ${object.displayName} to the selected Deck`, () => assignCanonicalObjectToDeck({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            deckId: targetDeckId,
                          }), () => setTargetDeckId(""))}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                      >
                        Add to Deck
                      </button>
                    </div>
                    <p data-testid={`nexora-org-datasets-${object.canonicalObjectId}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.64rem" }}>
                      Related data sources · {object.datasetIds.map((id) => committedDatasets.find((dataset) => dataset.sourceContextId === id)?.fileName ?? id).join(", ") || "No data source linked yet"}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                      <select
                        data-testid={`nexora-org-dataset-choice-${object.canonicalObjectId}`}
                        value={linkSourceId}
                        onChange={(event) => setLinkSourceId(event.target.value)}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem" }}
                      >
                        <option value="">Link data source</option>
                        {committedDatasets.filter((dataset) => !object.datasetIds.includes(dataset.sourceContextId)).map((dataset) => (
                          <option key={dataset.sourceContextId} value={dataset.sourceContextId}>{dataset.fileName} · {dataset.sourceContextId}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        data-testid={`nexora-org-link-dataset-${object.canonicalObjectId}`}
                        disabled={!linkSourceId}
                        onClick={() => hosted
                          ? changeHosted(`Linked data source to ${object.displayName}`, () => linkHostedObjectDatasetFromBrowser({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            sourceId: linkSourceId,
                          }), () => setLinkSourceId(""))
                          : changeExisting(`Linked data source to ${object.displayName}`, () => linkCanonicalObjectDataset({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            datasetId: linkSourceId,
                          }), () => setLinkSourceId(""))}
                        style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                      >
                        Link data source
                      </button>
                    </div>
                    {object.datasetIds.map((sourceId) => (
                      <button
                        key={sourceId}
                        type="button"
                        data-testid={`nexora-org-unlink-dataset-${object.canonicalObjectId}-${sourceId}`}
                        onClick={() => hosted
                          ? changeHosted(`Removed link from ${object.displayName}`, () => unlinkHostedObjectDatasetFromBrowser({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            sourceId,
                          }))
                          : changeExisting(`Removed link from ${object.displayName}`, () => unlinkCanonicalObjectDataset({
                            workspaceId,
                            canonicalObjectId: object.canonicalObjectId,
                            datasetId: sourceId,
                          }))}
                        style={{ justifySelf: "start", font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                      >
                        Remove link · {committedDatasets.find((dataset) => dataset.sourceContextId === sourceId)?.fileName ?? sourceId}
                      </button>
                    ))}
                    {hosted ? (
                      <button
                        type="button"
                        data-testid={`nexora-org-reload-${object.canonicalObjectId}`}
                        onClick={() => {
                          void hydrateHostedCanonicalObjects({
                            workspaceId,
                            generation: nexoraAccountStorageGeneration(),
                          }).then((result) => {
                            setMessage(result === "installed" ? `Reloaded ${object.displayName}` : hostedObjectMessage(result));
                          });
                        }}
                        style={{ justifySelf: "start", font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}
                      >
                        Reload current Object
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {adding ? (
        <form
          data-testid="nexora-org-create-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!displayName.trim() || !validCanonicalResponsibility(responsibility)) return;
            void runFencedWorkspaceMutation(workspaceId, async () => {
              if (hosted) {
                createOperationId.current ??= `obj_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
                const created = await createHostedCanonicalObjectFromBrowser({
                  workspaceId,
                  objectType,
                  displayName,
                  description,
                  responsibility,
                  deckId: showOnDeck ? deckId : null,
                  operationId: createOperationId.current,
                });
                setMessage(created.ok ? `Created ${created.object.displayName}` : hostedObjectMessage(created.error));
                if (created.ok) {
                  createOperationId.current = null;
                  setSelectedId(created.object.canonicalObjectId);
                  setDisplayName("");
                  setDescription("");
                  setResponsibility("");
                  setShowOnDeck(false);
                  setAdding(false);
                }
                return;
              }
              const created = createCanonicalObject({
                workspaceId,
                objectType,
                displayName,
                description,
                responsibility,
                deckId: showOnDeck ? deckId : null,
              });
              const unavailable = created.ok ? null : workspaceAuthorityFailureMessage(created.reason);
              if (unavailable) window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: unavailable }));
              setMessage(created.ok ? `Created ${created.value.displayName}` : unavailable ?? created.reason);
              if (created.ok) {
                setSelectedId(created.value.canonicalObjectId);
                setDisplayName("");
                setDescription("");
                setResponsibility("");
                setShowOnDeck(false);
                setAdding(false);
              }
            }).catch(() => {
              if (hosted) {
                setMessage(hostedObjectMessage("object_unavailable"));
                return;
              }
              window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: WORKSPACE_UNAVAILABLE_MESSAGE }));
              setMessage(WORKSPACE_UNAVAILABLE_MESSAGE);
            });
          }}
          style={{ display: "grid", gap: "0.45rem", border: `1px solid ${cockpit.border}`, borderRadius: cockpit.radius.md, padding: "0.65rem" }}
        >
          <span style={{ color: cockpit.lowMuted, fontSize: "0.58rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>Add object</span>
          <p data-testid="nexora-org-create-workspace" style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>Owning workspace · {workspaceLabel}</p>
          <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
            Type
            <select data-testid="nexora-org-create-type" value={objectType} onChange={(event) => setObjectType(event.target.value as CanonicalObjectType)} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem" }}>
              {CANONICAL_OBJECT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
            Name
            <input data-testid="nexora-org-create-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Display name" style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem" }} />
          </label>
          <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
            Description
            <textarea data-testid="nexora-org-create-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={2} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem" }} />
          </label>
          <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
            Responsibility
            <span style={{ color: cockpit.muted, fontSize: "0.62rem" }}>What result is this Object responsible for?</span>
            <textarea data-testid="nexora-org-create-responsibility" value={responsibility} onChange={(event) => setResponsibility(event.target.value)} rows={3} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem" }} />
          </label>
          <label style={{ display: "flex", gap: "0.4rem", alignItems: "center", color: cockpit.text, fontSize: "0.68rem" }}>
            <input data-testid="nexora-org-show-on-deck" type="checkbox" checked={showOnDeck} onChange={(event) => setShowOnDeck(event.target.checked)} />
            Show on {deckLabel}
          </label>
          <div style={{ display: "flex", gap: "0.4rem" }}>
            <button type="submit" data-testid="nexora-org-create" disabled={!displayName.trim() || !validCanonicalResponsibility(responsibility)} style={{ font: "inherit", fontSize: "0.68rem", color: cockpit.text, background: cockpit.accentSoft, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.3rem 0.5rem", cursor: "pointer" }}>
              Create object
            </button>
            <button
              type="button"
              data-testid="nexora-org-cancel"
              onClick={() => {
                createOperationId.current = null;
                setAdding(false);
                setDisplayName("");
                setDescription("");
                setResponsibility("");
                setShowOnDeck(false);
                setMessage(null);
              }}
              style={{ font: "inherit", fontSize: "0.68rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.3rem 0.5rem", cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" data-testid="nexora-org-add" onClick={() => { setShowOnDeck(false); setMessage(null); setAdding(true); }} style={{ justifySelf: "start", font: "inherit", fontSize: "0.72rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem 0.55rem", cursor: "pointer" }}>
          + Add object
        </button>
      )}
      <details data-testid="nexora-org-dataset-mapping">
        <summary style={{ cursor: "pointer", color: cockpit.muted, fontSize: "0.66rem" }}>Map from a committed dataset</summary>
        <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.45rem" }}>
      <label>
        Committed dataset
        <select
          data-testid="nexora-org-dataset"
          value={sourceContextId}
          onChange={(event) => {
            setSourceContextId(event.target.value);
            setPlan(null);
          }}
        >
          <option value="">Select a committed dataset</option>
          {datasets.map((dataset) => (
            <option key={dataset.sourceContextId} value={dataset.sourceContextId}>{dataset.fileName}</option>
          ))}
        </select>
      </label>
      <p data-testid="nexora-org-dataset-columns">{columns.join("|")}</p>
      <p data-testid="nexora-org-dataset-row-count">{snapshot?.ok ? snapshot.value.rowCount : 0}</p>
      <label>
        Stable source key
        <select data-testid="nexora-org-source-key" value={sourceKeyColumn} onChange={(event) => setSourceKeyColumn(event.target.value)}>
          <option value="">Column</option>
          {columns.map((column) => <option key={column} value={column}>{column}</option>)}
        </select>
      </label>
      <label>
        Display name
        <select data-testid="nexora-org-display-name" value={displayNameColumn} onChange={(event) => setDisplayNameColumn(event.target.value)}>
          <option value="">Column</option>
          {columns.map((column) => <option key={column} value={column}>{column}</option>)}
        </select>
      </label>
      <label>
        Capacity column
        <select data-testid="nexora-org-attribute-column" value={attributeColumn} onChange={(event) => setAttributeColumn(event.target.value)}>
          <option value="">None</option>
          {columns.map((column) => <option key={column} value={column}>{column}</option>)}
        </select>
      </label>
      <button
        type="button"
        data-testid="nexora-org-mapping-preview"
        onClick={() => {
          const result = previewCommittedDatasetEntities({
            workspaceId,
            sourceContextId,
            deckId,
            mapping: {
              objectType: "MACHINE",
              sourceKeyColumn,
              displayNameColumn,
              attributeColumns: attributeColumn ? { [attributeColumn]: "capacityPerHour" } : {},
            },
          });
          setPlan(result.ok ? result.value : null);
          setMessage(result.ok
            ? `Preview ${result.value.preview.proposed.length} proposed, ${result.value.preview.updates.length} updates, ${result.value.preview.missing.length} missing`
            : result.reason);
        }}
      >
        Preview mapping
      </button>
      {plan ? (
        <p
          data-testid="nexora-org-mapping-preview-result"
          data-proposed-count={plan.preview.proposed.length}
          data-missing-count={plan.preview.missing.length}
          data-update-count={plan.preview.updates.length}
          data-dataset-fingerprint={plan.datasetFingerprint}
        >
          Proposed {plan.preview.proposed.map((row) => row.sourceKey).join("|")}
          {" · "}Updates {plan.preview.updates.map((row) => row.sourceKey).join("|")}
          {" · "}Missing {plan.preview.missing.map((row) => row.sourceKey).join("|")}
        </p>
      ) : null}
      <button
        type="button"
        data-testid="nexora-org-mapping-approve"
        disabled={plan == null}
        onClick={() => {
          if (!plan) return;
          const currentPlan = plan;
          void runFencedWorkspaceMutation(workspaceId, () => {
            const applied = approveCommittedDatasetEntities({ plan: currentPlan, workspaceId, deckId });
            setMessage(applied.ok ? "Approved mapping" : sourceAssociationMessage(applied.reason));
            if (applied.ok) setPlan(null);
          }).catch(() => setMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
        }}
      >
        Approve mapping
      </button>
      <strong>Source associations</strong>
      <label>
        Canonical object
        <select data-testid="nexora-org-link-object" value={linkObjectId} onChange={(event) => { setLinkObjectId(event.target.value); setLinkPlan(null); }}>
          <option value="">Select an object</option>
          {objects.map((object) => <option key={object.canonicalObjectId} value={object.canonicalObjectId}>{object.displayName}</option>)}
        </select>
      </label>
      <p data-testid="nexora-org-link-current">{linkObject ? `${linkObject.displayName} · ${linkObject.canonicalObjectId} · ${linkObject.objectType} · ${linkObject.sourceLinks.map((link) => `${link.datasetId}/${link.sourceKey}`).join(" | ") || "none"}` : "No object selected"}</p>
      <label>
        Link dataset
        <select data-testid="nexora-org-link-dataset" value={linkDatasetId} onChange={(event) => { setLinkDatasetId(event.target.value); setLinkPlan(null); }}>
          <option value="">Select a committed dataset</option>
          {datasets.map((dataset) => <option key={dataset.sourceContextId} value={dataset.sourceContextId}>{dataset.fileName}</option>)}
        </select>
      </label>
      <p data-testid="nexora-org-link-columns">{linkColumns.join("|")}</p>
      <label>
        Source key column
        <select data-testid="nexora-org-link-key-column" value={linkKeyColumn} onChange={(event) => { setLinkKeyColumn(event.target.value); setLinkPlan(null); }}>
          <option value="">Column</option>
          {linkColumns.map((column) => <option key={column} value={column}>{column}</option>)}
        </select>
      </label>
      <label>
        Source record
        <select data-testid="nexora-org-link-source-key" value={linkSourceKey} onChange={(event) => { setLinkSourceKey(event.target.value); setLinkPlan(null); }}>
          <option value="">Record</option>
          {linkRows.map((row) => {
            const key = linkKeyColumn ? row[linkKeyColumn] ?? "" : "";
            return <option key={key} value={key}>{key}</option>;
          })}
        </select>
      </label>
      <button
        type="button"
        data-testid="nexora-org-link-preview"
        onClick={() => {
          const result = previewSourceAssociation({
            workspaceId,
            deckId,
            canonicalObjectId: linkObjectId,
            sourceContextId: linkDatasetId,
            sourceKeyColumn: linkKeyColumn,
            sourceKey: linkSourceKey,
            displayNameColumn: linkColumns.includes("machine_name") ? "machine_name" : undefined,
            attributeColumns: linkColumns.includes("capacity") ? { capacity: "capacityPerHour" } : {},
          });
          setLinkPlan(result.ok ? result.value : null);
          setMessage(sourceAssociationMessage(result.ok ? result.value.status : result.reason));
        }}
      >
        Preview source link
      </button>
      {linkPlan ? (
        <p data-testid="nexora-org-link-preview-result" data-link-status={linkPlan.status} data-link-fingerprint={linkPlan.datasetFingerprint} data-canonical-object-id={linkPlan.canonicalObjectId}>
          {linkPlan.displayName} · {linkPlan.canonicalObjectId} · {linkPlan.sourceKey} · {linkPlan.importId}
          {linkPlan.attributeConflicts.length > 0 ? ` · Conflict ${linkPlan.attributeConflicts.map((conflict) => `${conflict.attribute} ${conflict.canonicalValue} vs ${conflict.sourceValue}`).join(", ")}` : ""}
        </p>
      ) : null}
      <button
        type="button"
        data-testid="nexora-org-link-approve"
        disabled={linkPlan == null || linkPlan.status === "IDENTITY_CONFLICT" || linkPlan.status === "UNAUTHORIZED" || linkPlan.status === "INVALID_SOURCE"}
        onClick={() => {
          if (!linkPlan) return;
          const currentPlan = linkPlan;
          void runFencedWorkspaceMutation(workspaceId, () => {
            const applied = approveSourceAssociation({ plan: currentPlan, workspaceId, deckId });
            setMessage(applied.ok ? "Approved source link" : sourceAssociationMessage(applied.reason));
            if (applied.ok) setLinkPlan(null);
          }).catch(() => setMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
        }}
      >
        Approve source link
      </button>
      <button type="button" data-testid="nexora-org-link-cancel" onClick={() => setLinkPlan(null)}>Cancel source link</button>
        </div>
      </details>
      {message ? <p data-testid="nexora-org-message">{message}</p> : null}
    </section>
  );
}

function kpiEvidenceStatus(readiness: "ready" | "missing" | "awaiting-confirmation" | "broader-scope" | "not-calculated" | undefined): string {
  if (readiness === "ready") return "Ready to calculate";
  if (readiness === "missing") return "Evidence missing";
  if (readiness === "awaiting-confirmation") return "Awaiting confirmation";
  if (readiness === "broader-scope") return "Evidence is broader than this Object";
  if (readiness === "not-calculated") return "Inputs linked, not calculated";
  return "Evidence status unavailable";
}

function sameKpiIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((kpiId) => right.includes(kpiId));
}

function goalRelationshipMessage(reason: string): string {
  if (reason === "kpi-not-approved") return "Save this KPI on the Object before approving the goal relationship.";
  if (reason === "inactive-goal" || reason === "wrong-deck") return "That goal is not an active goal on this Deck.";
  if (reason === "out-of-scope") return "This Object is not on this Deck.";
  return workspaceAuthorityFailureMessage(reason) ?? "The goal relationship was not saved.";
}

function ObjectResponsibilityGuidance({
  workspaceId,
  deckId,
  onDeck,
  object,
  editing,
  draft,
  onEdit,
  onDraft,
  onCancel,
  onSave,
}: {
  workspaceId: string;
  deckId: string;
  onDeck: boolean;
  object: { canonicalObjectId: string; displayName: string; objectType: string; responsibility: string | null };
  editing: boolean;
  draft: string;
  onEdit: () => void;
  onDraft: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const selectionRevision = useSyncExternalStore(subscribeCanonicalObjectKpiSelections, canonicalObjectKpiSelectionRevision, () => 0);
  const overdueRevision = useSyncExternalStore(subscribeOverduePayablesReadiness, overduePayablesReadinessRevision, () => 0);
  const decisionRevision = useSyncExternalStore(subscribeDecisionDomain, decisionDomainRevision, () => 0);
  const relationshipRevision = useSyncExternalStore(subscribeDeckGoalKpiRelationships, deckGoalKpiRelationshipRevision, () => 0);
  void selectionRevision;
  void overdueRevision;
  void decisionRevision;
  void relationshipRevision;
  const activeGoals = listDecisionGoals(workspaceId, deckId).filter((goal) => goal.lifecycleStatus === "ACTIVE" && goal.deckId === deckId);
  const [chosenGoalId, setChosenGoalId] = useState("");
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: object.canonicalObjectId,
    displayName: object.displayName,
    objectType: object.objectType,
    responsibility: object.responsibility,
    evidence: readWorkspaceProductionMetricEvidence(workspaceId),
  });
  const selectedGoal = activeGoals.length === 1
    ? activeGoals[0]
    : activeGoals.find((goal) => goal.goalId === chosenGoalId) ?? null;
  const goalRelations = selectedGoal && onDeck
    ? relateDecisionGoalToResponsibilityKpis({ goalName: selectedGoal.name, suggestions: guidance.suggestions })
    : [];
  const activeRelationships = listActiveDeckGoalKpiRelationships({
    workspaceId,
    deckId,
    canonicalObjectId: object.canonicalObjectId,
  });
  const approved = getCanonicalObjectKpiSelection(workspaceId, object.canonicalObjectId);
  const [kpiDraft, setKpiDraft] = useState<readonly string[] | null>(null);
  const [dismissedIds, setDismissedIds] = useState<readonly string[]>([]);
  const [manualIds, setManualIds] = useState<readonly string[]>([]);
  const [catalogKpiId, setCatalogKpiId] = useState("");
  const [selectionMessage, setSelectionMessage] = useState<string | null>(null);
  const [assignmentDrafts, setAssignmentDrafts] = useState<Record<string, IndicatorManagementAssignment>>({});
  const [goalAssignmentDrafts, setGoalAssignmentDrafts] = useState<Record<string, IndicatorManagementAssignment>>({});
  const suggestionIdList = guidance.suggestions.map((entry) => entry.kpiId);
  const proposed = preselectResponsibilityKpis({
    reviewed: approved != null,
    ambiguous: guidance.question != null,
    suggestionIds: suggestionIdList,
    draft: kpiDraft,
    dismissedKpiIds: dismissedIds,
  });
  const checked = proposed ?? approved?.kpiIds ?? [];
  const dirty = proposed != null && !sameKpiIds(proposed, approved?.kpiIds ?? []);
  const catalog = getExecutiveOperationsKpiDefinitions();
  const suggestionIds = new Set(suggestionIdList);
  const visibleIds = [...new Set([
    ...guidance.suggestions.map((entry) => entry.kpiId),
    ...(approved?.kpiIds ?? []),
    ...manualIds,
    ...checked,
  ])];
  const buttonStyle = { font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" } as const;

  function toggleKpi(kpiId: string) {
    const removing = checked.includes(kpiId);
    setKpiDraft(removing ? checked.filter((entry) => entry !== kpiId) : [...checked, kpiId]);
    setDismissedIds((current) => removing
      ? (current.includes(kpiId) ? current : [...current, kpiId])
      : current.filter((entry) => entry !== kpiId));
    setSelectionMessage(null);
  }

  const approvedNames = approved?.kpiIds.map((kpiId) => {
    const definition = catalog.find((entry) => entry.id === kpiId);
    const suggestion = guidance.suggestions.find((entry) => entry.kpiId === kpiId);
    const evidence = kpiId === OVERDUE_PAYABLES_KPI_ID
      ? assessOverduePayablesReadiness({ workspaceId, canonicalObjectId: object.canonicalObjectId }).text
      : kpiEvidenceStatus(suggestion?.readiness);
    return { kpiId, name: definition?.name ?? kpiId, evidence };
  }) ?? [];
  return (
    <div data-testid={`nexora-org-advice-${object.canonicalObjectId}`} style={{ display: "grid", gap: "0.35rem" }}>
      <section id={`nexora-org-kpi-section-${object.canonicalObjectId}`} data-testid={`nexora-org-kpi-review-${object.canonicalObjectId}`} style={{ display: "grid", gap: "0.25rem" }}>
        {approved == null ? (
          <p data-testid="nexora-org-kpi-none" style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem", lineHeight: 1.4 }}>
            No KPI has been approved for {object.displayName}. KPI selection has not been reviewed. Use the selection below to choose and save KPIs.
          </p>
        ) : approved.kpiIds.length === 0 ? (
          <p data-testid="nexora-org-kpi-none" style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem", lineHeight: 1.4 }}>
            No KPI has been approved for {object.displayName}. The selection was reviewed and none were approved. Use the selection below to choose and save KPIs.
          </p>
        ) : (
          <ul data-testid="nexora-org-kpi-approved" style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: "0.2rem" }}>
            {approvedNames.map((entry) => {
              const approvedAssignment = getCanonicalObjectIndicatorAssignment(workspaceId, object.canonicalObjectId, entry.kpiId) ?? EMPTY_INDICATOR_ASSIGNMENT;
              const draft = assignmentDrafts[entry.kpiId] ?? approvedAssignment;
              const suggestion = suggestIndicatorClassification({
                kpiId: entry.kpiId,
                kpiName: entry.name,
                objectResponsibility: object.responsibility,
                goalName: selectedGoal?.name,
                goalRelated: Boolean(selectedGoal && goalRelations.some((relation) => relation.kpiId === entry.kpiId)),
              });
              const performance = assessResolvedIndicatorPerformance({
                workspaceId,
                canonicalObjectId: object.canonicalObjectId,
                kpiId: entry.kpiId,
                evidence: readWorkspaceProductionMetricEvidence(workspaceId),
              });
              return (
              <li key={entry.kpiId} data-testid={`nexora-org-kpi-approved-${entry.kpiId}`} style={{ color: cockpit.text, fontSize: "0.68rem", lineHeight: 1.4 }}>
                {entry.name} · {entry.evidence}
                <span data-testid={`nexora-org-kpi-classification-${entry.kpiId}`} data-classification={approvedAssignment.classification ?? "UNCLASSIFIED"} title="Approved classification. Unclassified means the manager has not approved a classification.">
                  {" "}· Approved {classificationLabel(approvedAssignment.classification)}
                </span>
                <span data-testid={`nexora-org-kpi-performance-${entry.kpiId}`}> · {performance.evaluation.status.replaceAll("_", " ").toLowerCase()}</span>
                <NexoraIndicatorAssignmentEditor
                  kpiId={entry.kpiId}
                  assignment={draft}
                  suggestedClassification={suggestion.suggestedClassification}
                  suggestedRationale={suggestion.rationale}
                  onChange={(next) => setAssignmentDrafts((current) => ({ ...current, [entry.kpiId]: next }))}
                />
                <button
                  type="button"
                  data-testid={`nexora-org-kpi-assignment-save-${entry.kpiId}`}
                  onClick={() => {
                    void runFencedWorkspaceMutation(workspaceId, async () => {
                      const saved = saveCanonicalObjectIndicatorAssignment({
                        workspaceId,
                        canonicalObjectId: object.canonicalObjectId,
                        kpiId: entry.kpiId,
                        assignment: draft,
                      });
                      if (!saved.ok) {
                        setSelectionMessage("Indicator assignment was not saved.");
                        return;
                      }
                      if (hostedBusinessPersistenceRequired(workspaceId)) {
                        const persisted = await persistHostedBusinessIfRequired(workspaceId);
                        if (!persisted.ok) {
                          setSelectionMessage(hostedBusinessSaveMessage(persisted.error));
                          return;
                        }
                      }
                      setAssignmentDrafts((current) => {
                        const next = { ...current };
                        delete next[entry.kpiId];
                        return next;
                      });
                      setSelectionMessage("Saved indicator assignment");
                    }).catch(() => setSelectionMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
                  }}
                  style={buttonStyle}
                >
                  Save assignment
                </button>
                <button
                  type="button"
                  data-testid={`nexora-org-kpi-assignment-cancel-${entry.kpiId}`}
                  onClick={() => setAssignmentDrafts((current) => {
                    const next = { ...current };
                    delete next[entry.kpiId];
                    return next;
                  })}
                  style={buttonStyle}
                >
                  Cancel assignment edit
                </button>
              </li>
              );
            })}
          </ul>
        )}
      </section>
      <p data-testid={`nexora-org-responsibility-${object.canonicalObjectId}`} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>
        Responsibility · {object.responsibility ?? "Not recorded"}
      </p>
      <section data-testid="nexora-goal-kpi" style={{ display: "grid", gap: "0.25rem" }}>
        {activeGoals.length === 0 ? (
          <p data-testid="nexora-goal-kpi-none" style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.4 }}>
            This Deck has no active goal. KPI guidance uses the responsibility recorded for this Object.
          </p>
        ) : (
          <>
            {activeGoals.length === 1 ? (
              <p data-testid="nexora-goal-kpi-context" style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem" }}>
                Decision goal · {activeGoals[0]?.name}
              </p>
            ) : (
              <label style={{ display: "grid", gap: "0.15rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
                Decision goal
                <select data-testid="nexora-goal-kpi-choice" value={chosenGoalId} onChange={(event) => setChosenGoalId(event.target.value)} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem" }}>
                  <option value="">Select a goal</option>
                  {activeGoals.map((goal) => <option key={goal.goalId} value={goal.goalId}>{goal.name}</option>)}
                </select>
              </label>
            )}
            {!onDeck ? (
              <p data-testid="nexora-goal-kpi-scope" style={{ margin: 0, color: cockpit.text, fontSize: "0.66rem" }}>
                This Object is not on this Deck, so a goal relationship cannot be approved here.
              </p>
            ) : selectedGoal && goalRelations.length === 0 ? (
              <p data-testid="nexora-goal-kpi-unidentified" style={{ margin: 0, color: cockpit.text, fontSize: "0.66rem", lineHeight: 1.4 }}>
                A goal-related KPI has not been identified for “{selectedGoal.name}”.
              </p>
            ) : goalRelations.map((relation) => {
              const savedOnObject = approved?.kpiIds.includes(relation.kpiId) === true;
              const activeLink = activeRelationships.find((entry) => entry.goalId === selectedGoal?.goalId && entry.kpiId === relation.kpiId);
              return (
                <div key={relation.kpiId} data-testid={`nexora-goal-kpi-match-${relation.kpiId}`} data-relevance="related" data-approval={activeLink ? "approved" : "pending"} data-readiness={relation.readiness} style={{ display: "grid", gap: "0.15rem" }}>
                  <p data-testid={`nexora-goal-kpi-name-${relation.kpiId}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem" }}>{relation.kpiName}</p>
                  <p data-testid={`nexora-goal-kpi-reason-${relation.kpiId}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.66rem", lineHeight: 1.4 }}>{activeLink?.reason ?? relation.reason}</p>
                  <p data-testid={`nexora-goal-kpi-readiness-${relation.kpiId}`} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>{kpiEvidenceStatus(relation.readiness)}</p>
                  <p data-testid={`nexora-goal-kpi-state-${relation.kpiId}`} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>
                    {activeLink ? "Approved for this goal." : savedOnObject ? "Relevant. Not approved for this goal." : "Relevant. Approve the KPI on this Object before linking it to the goal."}
                  </p>
                  {(() => {
                    const suggestion = suggestIndicatorClassification({
                      kpiId: relation.kpiId,
                      kpiName: relation.kpiName,
                      objectResponsibility: object.responsibility,
                      goalName: selectedGoal?.name,
                      goalRelated: true,
                    });
                    const approvedAssignment = activeLink?.assignment ?? EMPTY_INDICATOR_ASSIGNMENT;
                    const draft = goalAssignmentDrafts[`${selectedGoal?.goalId}:${relation.kpiId}`] ?? approvedAssignment;
                    return (
                      <>
                        <p data-testid={`nexora-goal-kpi-classification-${relation.kpiId}`} data-classification={activeLink ? (approvedAssignment.classification ?? "UNCLASSIFIED") : (suggestion.suggestedClassification ?? "UNCLASSIFIED")} data-approval={activeLink ? "approved" : "suggested"} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>
                          {activeLink ? `Approved classification ${classificationLabel(approvedAssignment.classification)}` : `Suggested classification ${suggestion.suggestedClassification ?? "Unclassified"}`}
                        </p>
                        <NexoraIndicatorAssignmentEditor
                          kpiId={`goal-${relation.kpiId}`}
                          assignment={draft}
                          suggestedClassification={suggestion.suggestedClassification}
                          suggestedRationale={suggestion.rationale}
                          onChange={(next) => setGoalAssignmentDrafts((current) => ({ ...current, [`${selectedGoal?.goalId}:${relation.kpiId}`]: next }))}
                        />
                        {activeLink ? (
                          <button
                            type="button"
                            data-testid={`nexora-goal-kpi-assignment-save-${relation.kpiId}`}
                            onClick={() => {
                              if (!selectedGoal) return;
                              void runFencedWorkspaceMutation(workspaceId, async () => {
                                const saved = updateDeckGoalKpiAssignment({
                                  workspaceId,
                                  deckId,
                                  goalId: selectedGoal.goalId,
                                  canonicalObjectId: object.canonicalObjectId,
                                  kpiId: relation.kpiId,
                                  assignment: draft,
                                });
                                if (!saved.ok) {
                                  setSelectionMessage("Goal indicator assignment was not saved.");
                                  return;
                                }
                                if (hostedBusinessPersistenceRequired(workspaceId)) {
                                  const persisted = await persistHostedBusinessIfRequired(workspaceId);
                                  if (!persisted.ok) {
                                    setSelectionMessage(hostedBusinessSaveMessage(persisted.error));
                                    return;
                                  }
                                }
                                setGoalAssignmentDrafts((current) => {
                                  const next = { ...current };
                                  delete next[`${selectedGoal.goalId}:${relation.kpiId}`];
                                  return next;
                                });
                                setSelectionMessage("Saved goal indicator assignment");
                              }).catch(() => setSelectionMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
                            }}
                            style={buttonStyle}
                          >
                            Save goal assignment
                          </button>
                        ) : null}
                        {activeLink ? (
                          <button
                            type="button"
                            data-testid={`nexora-goal-kpi-assignment-cancel-${relation.kpiId}`}
                            onClick={() => setGoalAssignmentDrafts((current) => {
                              const next = { ...current };
                              delete next[`${selectedGoal?.goalId}:${relation.kpiId}`];
                              return next;
                            })}
                            style={buttonStyle}
                          >
                            Cancel goal assignment edit
                          </button>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              );
            })}
            {activeRelationships.filter((entry) => entry.goalId !== selectedGoal?.goalId).map((entry) => (
              <p key={entry.relationshipId} data-testid={`nexora-goal-kpi-active-${entry.relationshipId}`} data-approval="approved" style={{ margin: 0, color: cockpit.text, fontSize: "0.66rem", lineHeight: 1.4 }}>
                Approved for this goal. {entry.reason}
              </p>
            ))}
          </>
        )}
      </section>
      {guidance.question ? (
        <p data-testid={`nexora-org-responsibility-question-${object.canonicalObjectId}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem" }}>{guidance.question}</p>
      ) : null}
      {visibleIds.map((kpiId) => {
        const suggestion = guidance.suggestions.find((entry) => entry.kpiId === kpiId);
        const definition = catalog.find((entry) => entry.id === kpiId);
        const manual = !suggestion && manualIds.includes(kpiId);
        const retained = !suggestion && !manual;
        return (
          <label key={kpiId} data-testid={`nexora-org-kpi-${kpiId}`} data-readiness={suggestion?.readiness ?? "retained"} data-checked={checked.includes(kpiId) ? "true" : "false"} style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.35rem", color: cockpit.text, fontSize: "0.68rem" }}>
            <input
              type="checkbox"
              data-testid={`nexora-org-kpi-check-${kpiId}`}
              checked={checked.includes(kpiId)}
              onChange={() => toggleKpi(kpiId)}
            />
            <span>
              <strong>{definition?.name ?? kpiId}</strong>
              {manual ? <span data-testid={`nexora-org-kpi-manual-${kpiId}`} style={{ display: "block", color: cockpit.muted }}>Added from catalog</span> : null}
              {retained ? <span data-testid={`nexora-org-kpi-retained-${kpiId}`} style={{ display: "block", color: cockpit.muted }}>Previously approved</span> : null}
              {suggestion ? <span data-testid={`nexora-org-kpi-reason-${kpiId}`} style={{ display: "block" }}>{suggestion.reason}</span> : null}
            </span>
          </label>
        );
      })}
      {guidance.uncovered.map((entry) => (
        <p key={entry.label} data-testid={`nexora-org-uncovered-${entry.label}`} style={{ margin: 0, color: cockpit.text, fontSize: "0.68rem" }}>{entry.explanation}</p>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
        <button type="button" data-testid="nexora-org-kpi-select-all" onClick={() => { setDismissedIds((current) => current.filter((entry) => !suggestionIds.has(entry))); setKpiDraft([...new Set([...checked, ...suggestionIds])]); setSelectionMessage(null); }} style={buttonStyle}>
          Select all suggested KPIs
        </button>
        <button type="button" data-testid="nexora-org-kpi-clear" onClick={() => { setDismissedIds((current) => [...new Set([...current, ...suggestionIds])]); setKpiDraft([]); setSelectionMessage(null); }} style={buttonStyle}>
          Clear selection
        </button>
        <button
          type="button"
          data-testid="nexora-org-kpi-save"
          onClick={() => {
            void runFencedWorkspaceMutation(workspaceId, async () => {
              const hydrated = await ensureHostedBusinessHydrated(workspaceId);
              if (hydrated !== "local" && hydrated !== "installed" && hydrated !== "conflict") {
                setSelectionMessage(hostedBusinessSaveMessage(hydrated === "legacy-pending" ? "legacy-pending" : hydrated === "schema-unavailable" ? "management_schema_unavailable" : hydrated === "stale" ? "stale" : "unavailable"));
                return;
              }
              const saved = saveCanonicalObjectKpiSelection({
                workspaceId,
                canonicalObjectId: object.canonicalObjectId,
                kpiIds: checked,
              });
              const unavailable = saved.ok ? null : workspaceAuthorityFailureMessage(saved.reason);
              if (unavailable) window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: unavailable }));
              if (!saved.ok) {
                setSelectionMessage(unavailable ?? "KPI selection was not saved. Your choices are still here. Try saving again.");
                return;
              }
              if (hostedBusinessPersistenceRequired(workspaceId)) {
                setSelectionMessage("Saving KPI selection");
                const persisted = await persistHostedBusinessIfRequired(workspaceId);
                if (!persisted.ok) {
                  setSelectionMessage(hostedBusinessSaveMessage(persisted.error));
                  return;
                }
              }
              setKpiDraft(null);
              setSelectionMessage("Saved KPI selection");
            }).catch(() => {
              window.dispatchEvent(new CustomEvent("nexora-workspace-unavailable", { detail: WORKSPACE_UNAVAILABLE_MESSAGE }));
              setSelectionMessage(WORKSPACE_UNAVAILABLE_MESSAGE);
            });
          }}
          style={{ ...buttonStyle, background: cockpit.accentSoft }}
        >
          Save KPI selection
        </button>
        {goalRelations.map((relation) => {
          const savedOnObject = approved?.kpiIds.includes(relation.kpiId) === true;
          const activeLink = activeRelationships.some((entry) => entry.goalId === selectedGoal?.goalId && entry.kpiId === relation.kpiId);
          return (
            <button
              key={relation.kpiId}
              type="button"
              data-testid={`nexora-goal-kpi-approve-${relation.kpiId}`}
              disabled={!savedOnObject || activeLink || selectedGoal == null}
              onClick={() => {
                if (!selectedGoal) return;
                void runFencedWorkspaceMutation(workspaceId, async () => {
                  const hydrated = await ensureHostedBusinessHydrated(workspaceId);
                  if (hydrated !== "local" && hydrated !== "installed" && hydrated !== "conflict") {
                    setSelectionMessage(hostedBusinessSaveMessage(hydrated === "legacy-pending" ? "legacy-pending" : hydrated === "schema-unavailable" ? "management_schema_unavailable" : hydrated === "stale" ? "stale" : "unavailable"));
                    return;
                  }
                  const saved = approveDeckGoalKpiRelationship({
                    workspaceId,
                    deckId,
                    goalId: selectedGoal.goalId,
                    canonicalObjectId: object.canonicalObjectId,
                    kpiId: relation.kpiId,
                    reason: relation.reason,
                    assignment: goalAssignmentDrafts[`${selectedGoal.goalId}:${relation.kpiId}`] ?? EMPTY_INDICATOR_ASSIGNMENT,
                  });
                  if (!saved.ok) {
                    setSelectionMessage(goalRelationshipMessage(saved.reason));
                    return;
                  }
                  if (hostedBusinessPersistenceRequired(workspaceId)) {
                    const persisted = await persistHostedBusinessIfRequired(workspaceId);
                    if (!persisted.ok) {
                      setSelectionMessage(hostedBusinessSaveMessage(persisted.error));
                      return;
                    }
                  }
                  setSelectionMessage("Approved goal relationship");
                }).catch(() => setSelectionMessage(WORKSPACE_UNAVAILABLE_MESSAGE));
              }}
              style={buttonStyle}
            >
              Approve goal relationship
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", alignItems: "center" }}>
        <label style={{ display: "grid", gap: "0.15rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
          Add from KPI catalog
          <select data-testid="nexora-org-kpi-catalog" value={catalogKpiId} onChange={(event) => setCatalogKpiId(event.target.value)} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem" }}>
            <option value="">Choose a KPI</option>
            {catalog.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
        <button
          type="button"
          data-testid="nexora-org-kpi-add"
          disabled={catalogKpiId.length === 0}
          onClick={() => {
            if (!catalogKpiId) return;
            setManualIds((current) => current.includes(catalogKpiId) ? current : [...current, catalogKpiId]);
            setDismissedIds((current) => current.filter((entry) => entry !== catalogKpiId));
            setKpiDraft(checked.includes(catalogKpiId) ? checked : [...checked, catalogKpiId]);
            setSelectionMessage(null);
          }}
          style={buttonStyle}
        >
          Add from KPI catalog
        </button>
      </div>
      <p data-testid="nexora-org-kpi-status" data-reviewed={approved ? "true" : "false"} data-dirty={dirty ? "true" : "false"} style={{ margin: 0, color: cockpit.muted, fontSize: "0.64rem" }}>
        {selectionMessage ?? (dirty ? "Unsaved KPI selection" : approved == null ? "KPI selection has not been reviewed" : approved.kpiIds.length === 0 ? "Reviewed · no KPIs selected" : "Saved KPI selection")}
      </p>
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!validCanonicalResponsibility(draft)) return;
            onSave();
          }}
          style={{ display: "grid", gap: "0.3rem" }}
        >
          <label style={{ display: "grid", gap: "0.2rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
            Responsibility
            <span>What result is this Object responsible for?</span>
            <textarea data-testid={`nexora-org-responsibility-draft-${object.canonicalObjectId}`} value={draft} onChange={(event) => onDraft(event.target.value)} rows={3} style={{ font: "inherit", color: cockpit.text, background: cockpit.graphite, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.35rem" }} />
          </label>
          <div style={{ display: "flex", gap: "0.3rem" }}>
            <button type="submit" data-testid={`nexora-org-responsibility-save-${object.canonicalObjectId}`} disabled={!validCanonicalResponsibility(draft)} style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: cockpit.accentSoft, border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}>
              Save responsibility
            </button>
            <button type="button" data-testid={`nexora-org-responsibility-cancel-${object.canonicalObjectId}`} onClick={onCancel} style={{ font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" data-testid={`nexora-org-responsibility-edit-${object.canonicalObjectId}`} onClick={onEdit} style={{ justifySelf: "start", font: "inherit", fontSize: "0.66rem", color: cockpit.text, background: "transparent", border: `1px solid ${cockpit.border}`, borderRadius: "0.3rem", padding: "0.28rem 0.45rem", cursor: "pointer" }}>
          Edit responsibility
        </button>
      )}
    </div>
  );
}
