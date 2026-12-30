/**
 * NEM-HOST-06 — browser client for Hosted KPI, Goal, relationship, and Problem authority.
 * Server records replace stale browser records for the same workspace.
 */

import {
  exportDecisionDomainWorkspace,
  installHostedDecisionDomainWorkspace,
} from "../scene-org/canonicalDecisionDomain.ts";
import {
  installHostedCanonicalObjectKpiSelections,
  listCanonicalObjectKpiSelectionRecords,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import {
  installHostedDeckGoalKpiRelationships,
  listStoredDeckGoalKpiRelationships,
} from "../scene-org/deckGoalKpiRelationship.ts";
import {
  exportProblemWorkspace,
  installHostedProblemWorkspace,
} from "../scene-org/problemManagement.ts";
import {
  exportCausalInvestigationWorkspace,
  installHostedCausalInvestigationWorkspace,
} from "../scene-org/canonicalCausalInvestigationDomain.ts";
import {
  exportManagementActionWorkspace,
  installHostedManagementActionWorkspace,
} from "../scene-org/canonicalManagementAction.ts";
import {
  exportManagementResultWorkspace,
  installHostedManagementResultWorkspace,
} from "../scene-org/canonicalManagementResult.ts";
import {
  exportManagementAnalysisWorkspace,
  installHostedManagementAnalysisWorkspace,
} from "../scene-org/canonicalManagementAnalysis.ts";
import { isProtectedDemoWorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import { hostedAccountStorageUserId, nexoraAccountStorageGeneration, nexoraHostedBrowserPersistenceActive } from "./hostedAccountStorage.ts";
import { hostedResponseStillCurrent } from "./hostedStaleResponse.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";
import type { HostedBusinessSnapshot } from "./hostedBusinessContract.ts";

export type HostedBusinessHydration =
  | "installed"
  | "legacy-pending"
  | "conflict"
  | "stale"
  | "unavailable"
  | "schema-unavailable";

export type HostedBusinessCommitResult =
  | Readonly<{ ok: true; snapshot: HostedBusinessSnapshot }>
  | Readonly<{ ok: false; error: string }>;

const revisions = new Map<string, number>();
const legacyPending = new Map<string, boolean>();
let hostedCommitTail: Promise<unknown> = Promise.resolve();

function stillCurrent(input: {
  readonly generation: number;
  readonly workspaceId: string;
  readonly userId: string | null;
  readonly currentWorkspaceId?: () => string;
}): boolean {
  return hostedResponseStillCurrent({
    startedGeneration: input.generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: input.currentWorkspaceId?.() ?? input.workspaceId,
    startedUserId: input.userId,
    currentUserId: hostedAccountStorageUserId(),
  });
}

export function hostedBusinessPersistenceRequired(workspaceId: string): boolean {
  return nexoraHostedBrowserPersistenceActive()
    && isCustomerHostedWorkspaceId(workspaceId)
    && !isProtectedDemoWorkspaceId(workspaceId);
}

export function hostedBusinessRevision(workspaceId: string): number {
  return revisions.get(workspaceId) ?? 0;
}

export function hostedBusinessRevisionKnown(workspaceId: string): boolean {
  return revisions.has(workspaceId);
}

export function hostedBusinessLegacyPending(workspaceId: string): boolean {
  return legacyPending.get(workspaceId) === true;
}

function localHasWorkspaceRecords(workspaceId: string): boolean {
  return listCanonicalObjectKpiSelectionRecords(workspaceId).length > 0
    || exportDecisionDomainWorkspace(workspaceId).goals.length > 0
    || listStoredDeckGoalKpiRelationships(workspaceId).length > 0
    || exportProblemWorkspace(workspaceId).problems.length > 0
    || exportCausalInvestigationWorkspace(workspaceId).investigations.length > 0
    || exportManagementActionWorkspace(workspaceId).actions.length > 0
    || exportManagementResultWorkspace(workspaceId).results.length > 0
    || exportManagementAnalysisWorkspace(workspaceId).analyses.length > 0;
}

function serverHasRecords(snapshot: HostedBusinessSnapshot): boolean {
  return snapshot.kpiSelections.length > 0
    || snapshot.decisionDomain.goals.length > 0
    || snapshot.goalRelationships.length > 0
    || snapshot.problems.problems.length > 0
    || (snapshot.investigations?.investigations.length ?? 0) > 0
    || (snapshot.actions?.actions.length ?? 0) > 0
    || (snapshot.results?.results.length ?? 0) > 0
    || (snapshot.analyses?.analyses.length ?? 0) > 0;
}

function installSnapshot(snapshot: HostedBusinessSnapshot): boolean {
  const kpi = installHostedCanonicalObjectKpiSelections({
    workspaceId: snapshot.workspaceId,
    selections: snapshot.kpiSelections,
  });
  if (!kpi.ok) return false;
  const goals = installHostedDecisionDomainWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.decisionDomain,
  });
  if (!goals.ok) return false;
  const relationships = installHostedDeckGoalKpiRelationships({
    workspaceId: snapshot.workspaceId,
    relationships: snapshot.goalRelationships,
  });
  if (!relationships.ok) return false;
  const problems = installHostedProblemWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.problems,
  });
  if (!problems.ok) return false;
  const investigations = installHostedCausalInvestigationWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.investigations ?? null,
  });
  if (!investigations.ok) return false;
  const actions = installHostedManagementActionWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.actions ?? { nextAction: 1, actions: [] },
  });
  if (!actions.ok) return false;
  const results = installHostedManagementResultWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.results ?? { nextResult: 1, results: [] },
  });
  if (!results.ok) return false;
  const analyses = installHostedManagementAnalysisWorkspace({
    workspaceId: snapshot.workspaceId,
    bucket: snapshot.analyses ?? { nextAnalysis: 1, analyses: [] },
  });
  return analyses.ok;
}

function currentWrite(workspaceId: string) {
  return {
    expectedRevision: hostedBusinessRevision(workspaceId),
    kpiSelections: listCanonicalObjectKpiSelectionRecords(workspaceId),
    decisionDomain: exportDecisionDomainWorkspace(workspaceId),
    goalRelationships: listStoredDeckGoalKpiRelationships(workspaceId),
    problems: exportProblemWorkspace(workspaceId),
    investigations: exportCausalInvestigationWorkspace(workspaceId),
    actions: exportManagementActionWorkspace(workspaceId),
    results: exportManagementResultWorkspace(workspaceId),
    analyses: exportManagementAnalysisWorkspace(workspaceId),
  };
}

async function readSnapshot(workspaceId: string): Promise<HostedBusinessSnapshot | { error: string; status: number }> {
  const response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(workspaceId)}/management`, { cache: "no-store" });
  const body = await response.json().catch(() => ({})) as HostedBusinessSnapshot & { error?: string };
  if (!response.ok) return { error: body.error ?? "data_store_unavailable", status: response.status };
  if (typeof body.revision !== "number" || !Array.isArray(body.kpiSelections) || !body.decisionDomain || !Array.isArray(body.goalRelationships) || !body.problems) {
    return { error: "invalid_record", status: 500 };
  }
  return body;
}

export async function hydrateHostedBusinessManagement(input: {
  readonly workspaceId: string;
  readonly generation: number;
  readonly currentWorkspaceId?: () => string;
}): Promise<HostedBusinessHydration> {
  const userId = hostedAccountStorageUserId();
  let loaded: HostedBusinessSnapshot | { error: string; status: number };
  try {
    loaded = await readSnapshot(input.workspaceId);
  } catch {
    return stillCurrent({ ...input, userId }) ? "unavailable" : "stale";
  }
  if (!stillCurrent({ ...input, userId })) return "stale";
  if ("error" in loaded) {
    return loaded.error === "management_schema_unavailable" ? "schema-unavailable" : "unavailable";
  }
  revisions.set(input.workspaceId, loaded.revision);
  const localPresent = localHasWorkspaceRecords(input.workspaceId);
  if (!serverHasRecords(loaded) && localPresent) {
    legacyPending.set(input.workspaceId, true);
    return "legacy-pending";
  }
  if (serverHasRecords(loaded) && localPresent) {
    const local = currentWrite(input.workspaceId);
    const conflict = JSON.stringify({
      kpiSelections: local.kpiSelections,
      goals: local.decisionDomain.goals,
      goalRelationships: local.goalRelationships,
      problems: local.problems.problems,
      investigations: local.investigations.investigations,
      actions: local.actions.actions,
      results: local.results.results,
      analyses: local.analyses.analyses,
    }) !== JSON.stringify({
      kpiSelections: loaded.kpiSelections,
      goals: loaded.decisionDomain.goals,
      goalRelationships: loaded.goalRelationships,
      problems: loaded.problems.problems,
      investigations: loaded.investigations?.investigations ?? [],
      actions: loaded.actions?.actions ?? [],
      results: loaded.results?.results ?? [],
      analyses: loaded.analyses?.analyses ?? [],
    });
    if (!installSnapshot(loaded)) return "unavailable";
    legacyPending.set(input.workspaceId, false);
    return conflict ? "conflict" : "installed";
  }
  if (!installSnapshot(loaded)) return "unavailable";
  legacyPending.set(input.workspaceId, false);
  return "installed";
}

async function commitHostedBusinessManagementNow(workspaceId: string): Promise<HostedBusinessCommitResult> {
  if (!hostedBusinessPersistenceRequired(workspaceId)) {
    return { ok: false, error: "data_store_unavailable" };
  }
  const generation = nexoraAccountStorageGeneration();
  const userId = hostedAccountStorageUserId();
  let response: Response;
  try {
    response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(workspaceId)}/management`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(currentWrite(workspaceId)),
    });
  } catch {
    return { ok: false, error: "data_store_unavailable" };
  }
  const body = await response.json().catch(() => ({})) as HostedBusinessSnapshot & { error?: string };
  if (!stillCurrent({ generation, workspaceId, userId })) return { ok: false, error: "stale" };
  if (response.status === 409) {
    await hydrateHostedBusinessManagement({ workspaceId, generation });
    return { ok: false, error: "stale_revision" };
  }
  if (!response.ok || typeof body.revision !== "number") {
    return { ok: false, error: body.error ?? "data_store_unavailable" };
  }
  revisions.set(workspaceId, body.revision);
  if (!installSnapshot(body)) return { ok: false, error: "invalid_record" };
  legacyPending.set(workspaceId, false);
  return { ok: true, snapshot: body };
}

export async function commitHostedBusinessManagement(workspaceId: string): Promise<HostedBusinessCommitResult> {
  const run = hostedCommitTail.then(
    () => commitHostedBusinessManagementNow(workspaceId),
    () => commitHostedBusinessManagementNow(workspaceId),
  );
  hostedCommitTail = run.then(() => undefined, () => undefined);
  return run;
}

export async function ensureHostedBusinessHydrated(workspaceId: string): Promise<HostedBusinessHydration | "local"> {
  if (!hostedBusinessPersistenceRequired(workspaceId)) return "local";
  if (revisions.has(workspaceId) && legacyPending.get(workspaceId) !== true) return "installed";
  return hydrateHostedBusinessManagement({
    workspaceId,
    generation: nexoraAccountStorageGeneration(),
  });
}

export async function persistHostedBusinessIfRequired(workspaceId: string): Promise<HostedBusinessCommitResult | { ok: true }> {
  if (!hostedBusinessPersistenceRequired(workspaceId)) return { ok: true };
  if (!revisions.has(workspaceId)) return { ok: false, error: "hydration_pending" };
  return commitHostedBusinessManagement(workspaceId);
}

export async function confirmHostedLegacyBusinessRecords(workspaceId: string): Promise<HostedBusinessCommitResult> {
  if (!hostedBusinessLegacyPending(workspaceId)) return { ok: false, error: "invalid_record" };
  if (isProtectedDemoWorkspaceId(workspaceId) || !isCustomerHostedWorkspaceId(workspaceId)) {
    return { ok: false, error: "invalid_record" };
  }
  return commitHostedBusinessManagement(workspaceId);
}

export function hostedBusinessSaveMessage(error: string): string {
  if (error === "stale_revision") return "Your business information has changed. Refresh before saving again.";
  if (error === "authentication_required") return "Sign in again to save this business record.";
  if (error === "management_schema_unavailable") return "Hosted business storage is not prepared yet. The change was not saved.";
  if (error === "stale") return "The save response belonged to a previous account or Workspace and was ignored.";
  if (error === "hydration_pending") return "Hosted business records are still loading. Your input has been preserved. Please retry.";
  if (error === "legacy-pending") return "Confirm the local business records before saving this change.";
  if (error === "unavailable" || error === "data_store_unavailable") return "The persistence service is unavailable. Your input has been preserved. Please retry.";
  return "The Hosted save failed. Your input is still here. Retry to save it on the server.";
}
