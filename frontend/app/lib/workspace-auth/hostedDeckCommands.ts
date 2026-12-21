/**
 * NEM-HOST-03 — authorized Deck and Deck Dataset operations.
 */

import type { NexoraPrincipal } from "@/app/lib/auth/nexoraPrincipal.ts";
import { NEXORA_DECK_KINDS, type NexoraDeckKind } from "@/app/lib/deck/nexoraDeckIdentityContract.ts";

import {
  assessHostedDeckName,
  assessHostedDescription,
  assignHostedDeckDataset,
  authorizeHostedManagement,
  createHostedDeckId,
  hostedManagementSchemaPresent,
  hostedOperationHash,
  initializeHostedExecutiveDeck,
  insertHostedDeck,
  insertHostedDeckWithReceipt,
  listHostedDeckDatasets,
  listHostedDecks,
  readHostedDeck,
  removeHostedDeckDataset,
  updateHostedDeckMetadata,
  type HostedDeckDatasetLink,
  type HostedDeckRecord,
  type HostedManagementResult,
} from "./hostedManagementPersistence.ts";

function rejectedOwner(body: object): boolean {
  return ["ownerUserId", "userId", "accountId"].some((field) => Object.prototype.hasOwnProperty.call(body, field));
}

export function hostedDeckBodyRejected(body: object): boolean {
  return rejectedOwner(body);
}

async function ready(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<{ actorUserId: string }>> {
  const authorized = await authorizeHostedManagement(input);
  if (!authorized.ok) return authorized;
  if (!(await hostedManagementSchemaPresent())) return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  return authorized;
}

export async function listAuthorizedHostedDecks(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<readonly HostedDeckRecord[]>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return Object.freeze({ ok: true, value: await listHostedDecks(input.workspaceId) });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function initializeAuthorizedHostedExecutiveDeck(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return await initializeHostedExecutiveDeck({
      workspaceId: input.workspaceId,
      actorUserId: authorized.value.actorUserId,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function createAuthorizedHostedDeck(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly name: unknown;
  readonly description: unknown;
  readonly kind: unknown;
  readonly operationId: unknown;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  const name = assessHostedDeckName(input.name);
  const description = assessHostedDescription(input.description);
  const kind = typeof input.kind === "string" && (NEXORA_DECK_KINDS as readonly string[]).includes(input.kind)
    ? input.kind as NexoraDeckKind
    : "DEPARTMENT";
  if (!name || !description.ok || kind === "EXECUTIVE") return Object.freeze({ ok: false, outcome: "INVALID" });
  const operationId = typeof input.operationId === "string" ? input.operationId.trim() : "";
  if (operationId.length > 0 && (operationId.length > 80 || !/^[A-Za-z0-9:_-]+$/.test(operationId))) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  const payloadHash = hostedOperationHash({ workspaceId: input.workspaceId, name, description: description.value, kind });
  try {
    const createdAt = new Date().toISOString();
    let deckId = createHostedDeckId();
    if (deckId === "executive") deckId = createHostedDeckId();
    if (operationId) {
      return await insertHostedDeckWithReceipt({
        workspaceId: input.workspaceId,
        deckId,
        name,
        description: description.value,
        kind,
        actorUserId: authorized.value.actorUserId,
        createdAt,
        operationId,
        payloadHash,
      });
    }
    const created = await insertHostedDeck({
      workspaceId: input.workspaceId,
      deckId,
      name,
      description: description.value,
      kind,
      actorUserId: authorized.value.actorUserId,
      createdAt,
    });
    return Object.freeze({ ok: true, value: created });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function updateAuthorizedHostedDeck(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name: unknown;
  readonly description: unknown;
  readonly expectedRevision: unknown;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (typeof input.expectedRevision !== "number" || !Number.isInteger(input.expectedRevision)) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  const name = input.name === undefined ? null : assessHostedDeckName(input.name);
  if (input.name !== undefined && !name) return Object.freeze({ ok: false, outcome: "INVALID" });
  const description = input.description === undefined ? undefined : assessHostedDescription(input.description);
  if (description && !description.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  try {
    return await updateHostedDeckMetadata({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      name,
      description: description && description.ok ? description.value : undefined,
      expectedRevision: input.expectedRevision,
      actorUserId: authorized.value.actorUserId,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function listAuthorizedDeckDatasets(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly deckId: string | null;
}): Promise<HostedManagementResult<readonly HostedDeckDatasetLink[]>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (input.deckId) {
    const deck = await readHostedDeck(input.workspaceId, input.deckId);
    if (!deck) return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
  }
  try {
    return Object.freeze({ ok: true, value: await listHostedDeckDatasets(input.workspaceId, input.deckId ?? undefined) });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function assignAuthorizedDeckDataset(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly deckId: string;
  readonly sourceId: unknown;
}): Promise<HostedManagementResult<HostedDeckDatasetLink>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  if (typeof input.sourceId !== "string" || input.sourceId.trim().length === 0 || input.sourceId.length > 120) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  try {
    return await assignHostedDeckDataset({
      workspaceId: input.workspaceId,
      deckId: input.deckId,
      sourceId: input.sourceId.trim(),
      actorUserId: authorized.value.actorUserId,
      createdAt: new Date().toISOString(),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function removeAuthorizedDeckDataset(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly deckId: string;
  readonly sourceId: string;
}): Promise<HostedManagementResult<null>> {
  const authorized = await ready(input);
  if (!authorized.ok) return authorized;
  try {
    return await removeHostedDeckDataset(input);
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}
