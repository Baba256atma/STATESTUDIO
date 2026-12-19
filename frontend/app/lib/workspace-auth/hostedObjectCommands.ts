/**
 * NEM-HOST-04 — authorized canonical Object operations.
 */

import type { NexoraPrincipal } from "@/app/lib/auth/nexoraPrincipal.ts";
import { validateCanonicalObjectAttributes } from "@/app/lib/scene-org/canonicalObjectRegistry.ts";

import {
  authorizeHostedManagement,
  hostedManagementSchemaPresent,
  hostedOperationHash,
  type HostedManagementResult,
} from "./hostedManagementPersistence.ts";
import {
  assessHostedObjectDescription,
  assessHostedObjectName,
  assessHostedObjectType,
  assessHostedResponsibility,
  assignHostedDeckObject,
  assignHostedObjectDataset,
  hostedObjectSchemaPresent,
  insertHostedCanonicalObject,
  listHostedCanonicalObjects,
  listHostedDeckObjects,
  listHostedObjectDatasets,
  readHostedCanonicalObject,
  removeHostedDeckObject,
  removeHostedObjectDataset,
  updateHostedCanonicalObject,
  type HostedCanonicalObjectRecord,
  type HostedDeckObjectLink,
  type HostedObjectDatasetLink,
} from "./hostedObjectPersistence.ts";

function rejectedOwner(body: object): boolean {
  return ["ownerUserId", "userId", "accountId"].some((field) => Object.prototype.hasOwnProperty.call(body, field));
}

export function hostedObjectBodyRejected(body: object): boolean {
  return rejectedOwner(body);
}

async function ready(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<{ actorUserId: string }>> {
  const authorized = await authorizeHostedManagement(input);
  if (!authorized.ok) return authorized;
  if (!(await hostedManagementSchemaPresent()) || !(await hostedObjectSchemaPresent())) {
    return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  }
  return authorized;
}

function operationIdOf(value: unknown): string | null | "invalid" {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return "invalid";
  const operationId = value.trim();
  if (operationId.length === 0) return null;
  if (operationId.length > 80 || !/^[A-Za-z0-9:_-]+$/.test(operationId)) return "invalid";
  return operationId;
}

export async function listAuthorizedHostedObjects(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<Readonly<{
  objects: readonly HostedCanonicalObjectRecord[];
  deckRelationships: readonly HostedDeckObjectLink[];
  datasetRelationships: readonly HostedObjectDatasetLink[];
}>>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return Object.freeze({
      ok: true,
      value: Object.freeze({
        objects: await listHostedCanonicalObjects(input.workspaceId),
        deckRelationships: await listHostedDeckObjects(input.workspaceId),
        datasetRelationships: await listHostedObjectDatasets(input.workspaceId),
      }),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function readAuthorizedHostedObject(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
}): Promise<HostedManagementResult<HostedCanonicalObjectRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    const object = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
    if (!object || object.lifecycleStatus === "DELETED") return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
    return Object.freeze({ ok: true, value: object });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function createAuthorizedHostedObject(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly displayName: unknown;
  readonly objectType: unknown;
  readonly description: unknown;
  readonly responsibility: unknown;
  readonly attributes: unknown;
  readonly deckId: unknown;
  readonly operationId: unknown;
}): Promise<HostedManagementResult<HostedCanonicalObjectRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  const displayName = assessHostedObjectName(input.displayName);
  const objectType = assessHostedObjectType(input.objectType);
  const description = assessHostedObjectDescription(input.description);
  const responsibility = assessHostedResponsibility(input.responsibility, true);
  const attributes = validateCanonicalObjectAttributes(objectType ?? "ORGANIZATION_UNIT", input.attributes ?? {});
  const operationId = operationIdOf(input.operationId);
  const deckId = input.deckId == null || input.deckId === ""
    ? null
    : typeof input.deckId === "string" && input.deckId.trim().length > 0 && input.deckId.trim().length <= 80
      ? input.deckId.trim()
      : "invalid";
  if (!displayName || !objectType || !description.ok || !responsibility.ok || !attributes.ok || operationId === "invalid" || deckId === "invalid") {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  const payloadHash = hostedOperationHash({
    workspaceId: input.workspaceId,
    displayName,
    objectType,
    description: description.value,
    responsibility: responsibility.value,
    attributes: attributes.value,
    deckId,
  });
  try {
    return await insertHostedCanonicalObject({
      workspaceId: input.workspaceId,
      displayName,
      objectType,
      description: description.value,
      responsibility: responsibility.value,
      attributes: attributes.value,
      deckId,
      actorUserId: authorized.value.actorUserId,
      createdAt: new Date().toISOString(),
      operationId,
      payloadHash: operationId ? payloadHash : null,
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function updateAuthorizedHostedObject(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly displayName: unknown;
  readonly description: unknown;
  readonly responsibility: unknown;
  readonly expectedRevision: unknown;
}): Promise<HostedManagementResult<HostedCanonicalObjectRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (typeof input.expectedRevision !== "number" || !Number.isInteger(input.expectedRevision)) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  const displayName = input.displayName === undefined ? null : assessHostedObjectName(input.displayName);
  if (input.displayName !== undefined && !displayName) return Object.freeze({ ok: false, outcome: "INVALID" });
  const description = input.description === undefined ? undefined : assessHostedObjectDescription(input.description);
  if (description && !description.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  const responsibility = input.responsibility === undefined ? undefined : assessHostedResponsibility(input.responsibility, true);
  if (responsibility && !responsibility.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  try {
    return await updateHostedCanonicalObject({
      workspaceId: input.workspaceId,
      canonicalObjectId: input.canonicalObjectId,
      displayName,
      description: description && description.ok ? description.value : undefined,
      responsibility: responsibility && responsibility.ok ? responsibility.value : undefined,
      expectedRevision: input.expectedRevision,
      actorUserId: authorized.value.actorUserId,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function assignAuthorizedDeckObject(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly deckId: unknown;
}): Promise<HostedManagementResult<HostedDeckObjectLink>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (typeof input.deckId !== "string" || input.deckId.trim().length === 0) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  try {
    return await assignHostedDeckObject({
      workspaceId: input.workspaceId,
      deckId: input.deckId.trim(),
      canonicalObjectId: input.canonicalObjectId,
      actorUserId: authorized.value.actorUserId,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function removeAuthorizedDeckObject(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly deckId: string;
}): Promise<HostedManagementResult<null>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return await removeHostedDeckObject(input);
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function assignAuthorizedObjectDataset(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: unknown;
}): Promise<HostedManagementResult<HostedObjectDatasetLink>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (typeof input.sourceId !== "string" || input.sourceId.trim().length === 0 || input.sourceId.length > 120) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  try {
    return await assignHostedObjectDataset({
      workspaceId: input.workspaceId,
      canonicalObjectId: input.canonicalObjectId,
      sourceId: input.sourceId.trim(),
      actorUserId: authorized.value.actorUserId,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function removeAuthorizedObjectDataset(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: string;
}): Promise<HostedManagementResult<null>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return await removeHostedObjectDataset(input);
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}
