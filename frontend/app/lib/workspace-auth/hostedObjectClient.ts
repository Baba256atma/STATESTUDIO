/**
 * NEM-HOST-04 — browser client for hosted canonical Object authority.
 * Account generation is checked before a response is installed.
 */

import {
  CANONICAL_OBJECT_SCHEMA_VERSION,
  installHostedCanonicalObjects,
  upsertHostedCanonicalObject,
  type CanonicalOrganizationalObject,
} from "../scene-org/canonicalObjectRegistry.ts";
import { hostedAccountStorageUserId, nexoraAccountStorageGeneration } from "./hostedAccountStorage.ts";
import { hostedResponseStillCurrent } from "./hostedStaleResponse.ts";
import type {
  HostedCanonicalObjectRecord,
  HostedDeckObjectLink,
  HostedObjectDatasetLink,
} from "./hostedObjectPersistence.ts";
import { coordinateWorkspaceMutation } from "../workspace/workspaceAuthorityFence.ts";

function projection(record: HostedCanonicalObjectRecord): CanonicalOrganizationalObject {
  return Object.freeze({
    schemaVersion: CANONICAL_OBJECT_SCHEMA_VERSION,
    workspaceId: record.workspaceId,
    canonicalObjectId: record.canonicalObjectId,
    objectType: record.objectType,
    displayName: record.displayName,
    attributes: record.attributes,
    provenance: record.provenance,
    lifecycleStatus: record.lifecycleStatus,
    reconciliationStatus: record.reconciliationStatus,
    deckIds: Object.freeze([...record.deckIds]),
    sourceLinks: Object.freeze([]),
    datasetIds: Object.freeze([...record.datasetIds]),
    description: record.description,
    responsibility: record.responsibility,
    revision: record.revision,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}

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

function objectList(value: unknown, workspaceId: string): readonly CanonicalOrganizationalObject[] | "malformed" {
  if (!Array.isArray(value)) return "malformed";
  const objects: CanonicalOrganizationalObject[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return "malformed";
    const record = entry as Partial<HostedCanonicalObjectRecord>;
    if (record.workspaceId !== workspaceId || typeof record.canonicalObjectId !== "string") return "malformed";
    if (typeof record.displayName !== "string" || typeof record.objectType !== "string") return "malformed";
    if (!Array.isArray(record.deckIds) || !Array.isArray(record.datasetIds)) return "malformed";
    objects.push(projection(record as HostedCanonicalObjectRecord));
  }
  return Object.freeze(objects);
}

export async function hydrateHostedCanonicalObjects(input: {
  readonly workspaceId: string;
  readonly generation: number;
  readonly currentWorkspaceId?: () => string;
}): Promise<"installed" | "stale" | "unavailable" | "schema-unavailable"> {
  const userId = hostedAccountStorageUserId();
  let response: Response;
  try {
    response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects`, { cache: "no-store" });
  } catch {
    return stillCurrent({ ...input, userId }) ? "unavailable" : "stale";
  }
  if (!stillCurrent({ ...input, userId })) return "stale";
  if (response.status === 503) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    return body?.error === "management_schema_unavailable" ? "schema-unavailable" : "unavailable";
  }
  if (!response.ok) return "unavailable";
  const body = await response.json().catch(() => null) as {
    objects?: unknown;
    deckRelationships?: unknown;
    datasetRelationships?: unknown;
  } | null;
  if (!stillCurrent({ ...input, userId })) return "stale";
  if (!body) return "unavailable";
  const objects = objectList(body.objects, input.workspaceId);
  if (objects === "malformed") return "unavailable";
  if (!Array.isArray(body.deckRelationships) || !Array.isArray(body.datasetRelationships)) return "unavailable";
  const installed = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () =>
    installHostedCanonicalObjects({ workspaceId: input.workspaceId, objects }),
  ).catch(() => ({ ok: false as const, reason: "invalid-workspace" as const }));
  return installed.ok ? "installed" : "unavailable";
}

async function mutateObject(input: {
  readonly workspaceId: string;
  readonly path: string;
  readonly method: string;
  readonly body?: unknown;
}): Promise<{ ok: true; object: HostedCanonicalObjectRecord } | { ok: false; error: string }> {
  const generation = nexoraAccountStorageGeneration();
  const userId = hostedAccountStorageUserId();
  let response: Response;
  try {
    response = await fetch(input.path, {
      method: input.method,
      headers: input.body === undefined ? undefined : { "content-type": "application/json" },
      body: input.body === undefined ? undefined : JSON.stringify(input.body),
    });
  } catch {
    return stillCurrent({ generation, workspaceId: input.workspaceId, userId })
      ? { ok: false, error: "object_unavailable" }
      : { ok: false, error: "stale" };
  }
  const body = await response.json().catch(() => null) as { object?: HostedCanonicalObjectRecord; error?: string } | null;
  if (!stillCurrent({ generation, workspaceId: input.workspaceId, userId })) return { ok: false, error: "stale" };
  if (response.status === 409) return { ok: false, error: "revision_conflict" };
  if (!response.ok || !body?.object) return { ok: false, error: body?.error ?? "object_unavailable" };
  const upserted = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () =>
    upsertHostedCanonicalObject(projection(body.object!)),
  ).catch(() => ({ ok: false as const, reason: "invalid-workspace" as const }));
  if (!upserted.ok) return { ok: false, error: "object_unavailable" };
  return { ok: true, object: body.object };
}

export async function createHostedCanonicalObjectFromBrowser(input: {
  readonly workspaceId: string;
  readonly displayName: string;
  readonly objectType: string;
  readonly description: string;
  readonly responsibility: string;
  readonly deckId: string | null;
  readonly operationId: string;
}): Promise<{ ok: true; object: HostedCanonicalObjectRecord } | { ok: false; error: string }> {
  return mutateObject({
    workspaceId: input.workspaceId,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects`,
    method: "POST",
    body: {
      displayName: input.displayName,
      objectType: input.objectType,
      description: input.description,
      responsibility: input.responsibility,
      deckId: input.deckId,
      operationId: input.operationId,
    },
  });
}

export async function updateHostedCanonicalObjectFromBrowser(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly displayName?: string;
  readonly description?: string | null;
  readonly responsibility?: string;
  readonly expectedRevision: number;
}): Promise<{ ok: true; object: HostedCanonicalObjectRecord } | { ok: false; error: string }> {
  return mutateObject({
    workspaceId: input.workspaceId,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects/${encodeURIComponent(input.canonicalObjectId)}`,
    method: "PATCH",
    body: {
      displayName: input.displayName,
      description: input.description,
      responsibility: input.responsibility,
      expectedRevision: input.expectedRevision,
    },
  });
}

async function mutateRelationship(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly path: string;
  readonly method: string;
  readonly body?: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const generation = nexoraAccountStorageGeneration();
  const userId = hostedAccountStorageUserId();
  let response: Response;
  try {
    response = await fetch(input.path, {
      method: input.method,
      headers: input.body === undefined ? undefined : { "content-type": "application/json" },
      body: input.body === undefined ? undefined : JSON.stringify(input.body),
    });
  } catch {
    return stillCurrent({ generation, workspaceId: input.workspaceId, userId })
      ? { ok: false, error: "object_unavailable" }
      : { ok: false, error: "stale" };
  }
  const body = await response.json().catch(() => null) as { error?: string } | null;
  if (!stillCurrent({ generation, workspaceId: input.workspaceId, userId })) return { ok: false, error: "stale" };
  if (!response.ok) return { ok: false, error: body?.error ?? "object_unavailable" };
  const hydrated = await hydrateHostedCanonicalObjects({
    workspaceId: input.workspaceId,
    generation,
  });
  if (hydrated !== "installed") return { ok: false, error: hydrated };
  return { ok: true };
}

export async function assignHostedObjectDeckFromBrowser(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly deckId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutateRelationship({
    workspaceId: input.workspaceId,
    canonicalObjectId: input.canonicalObjectId,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects/${encodeURIComponent(input.canonicalObjectId)}/decks`,
    method: "POST",
    body: { deckId: input.deckId },
  });
}

export async function removeHostedObjectDeckFromBrowser(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly deckId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutateRelationship({
    ...input,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects/${encodeURIComponent(input.canonicalObjectId)}/decks/${encodeURIComponent(input.deckId)}`,
    method: "DELETE",
  });
}

export async function linkHostedObjectDatasetFromBrowser(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutateRelationship({
    workspaceId: input.workspaceId,
    canonicalObjectId: input.canonicalObjectId,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects/${encodeURIComponent(input.canonicalObjectId)}/datasets`,
    method: "POST",
    body: { sourceId: input.sourceId },
  });
}

export async function unlinkHostedObjectDatasetFromBrowser(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  return mutateRelationship({
    ...input,
    path: `/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/objects/${encodeURIComponent(input.canonicalObjectId)}/datasets/${encodeURIComponent(input.sourceId)}`,
    method: "DELETE",
  });
}

export type { HostedCanonicalObjectRecord, HostedDeckObjectLink, HostedObjectDatasetLink };
