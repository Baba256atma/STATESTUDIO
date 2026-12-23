/**
 * NEM-HOST-03 — browser client for hosted Deck authority.
 * Account generation is checked before a response is installed.
 */

import { installHostedWorkspaceDatasetReferences } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { installHostedDeckProjection, upsertDeckProjection } from "../deck/nexoraDeckRegistry.ts";
import { NEXORA_EXECUTIVE_DECK_ID, type NexoraDeckRecord } from "../deck/nexoraDeckIdentityContract.ts";
import { coordinateWorkspaceMutation } from "../workspace/workspaceAuthorityFence.ts";
import { hostedAccountStorageUserId, nexoraAccountStorageGeneration } from "./hostedAccountStorage.ts";
import { hostedResponseStillCurrent } from "./hostedStaleResponse.ts";
import type { HostedDeckDatasetLink, HostedDeckRecord } from "./hostedManagementPersistence.ts";

function deckProjection(deck: HostedDeckRecord): NexoraDeckRecord {
  return Object.freeze({
    workspaceId: deck.workspaceId,
    deckId: deck.deckId,
    name: deck.name,
    kind: deck.kind,
    status: deck.status,
    createdAt: deck.createdAt,
    updatedAt: deck.updatedAt,
  });
}

function relationshipLinks(value: unknown, workspaceId: string): readonly HostedDeckDatasetLink[] | "missing" | "malformed" {
  if (value === undefined) return "missing";
  if (!Array.isArray(value)) return "malformed";
  const links: HostedDeckDatasetLink[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return "malformed";
    const link = entry as Partial<HostedDeckDatasetLink>;
    if (typeof link.workspaceId !== "string" || typeof link.deckId !== "string" || typeof link.sourceId !== "string") {
      return "malformed";
    }
    if (link.workspaceId !== workspaceId) return "malformed";
    if (link.deckId.trim().length === 0 || link.sourceId.trim().length === 0) return "malformed";
    links.push(Object.freeze({
      workspaceId: link.workspaceId,
      deckId: link.deckId,
      sourceId: link.sourceId,
      revision: typeof link.revision === "number" ? link.revision : 0,
      createdAt: typeof link.createdAt === "string" ? link.createdAt : "",
    }));
  }
  return Object.freeze(links);
}

export async function hydrateHostedDecks(input: {
  readonly workspaceId: string;
  readonly generation: number;
  readonly currentWorkspaceId?: () => string;
}): Promise<"installed" | "stale" | "unavailable" | "schema-unavailable"> {
  const userId = hostedAccountStorageUserId();
  const liveWorkspaceId = () => input.currentWorkspaceId?.() ?? input.workspaceId;
  const response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/decks`, { cache: "no-store" });
  if (!hostedResponseStillCurrent({
    startedGeneration: input.generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: liveWorkspaceId(),
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return "stale";
  if (response.status === 503) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    return body?.error === "management_schema_unavailable" ? "schema-unavailable" : "unavailable";
  }
  if (!response.ok) return "unavailable";
  const body = await response.json().catch(() => null) as { decks?: unknown; relationships?: unknown } | null;
  if (!hostedResponseStillCurrent({
    startedGeneration: input.generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: liveWorkspaceId(),
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return "stale";
  if (!body || !Array.isArray(body.decks)) return "unavailable";
  const relationships = relationshipLinks(body.relationships, input.workspaceId);
  if (relationships === "malformed") return "unavailable";
  const decks = body.decks as HostedDeckRecord[];
  const installed = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () => {
    const projectionInstalled = installHostedDeckProjection({ workspaceId: input.workspaceId, decks: decks.map(deckProjection) });
    if (!projectionInstalled.ok) return false;
    if (relationships === "missing") return true;
    return installHostedWorkspaceDatasetReferences({
      workspaceId: input.workspaceId,
      relationships: relationships.map((link) => ({ deckId: link.deckId, datasetId: link.sourceId })),
    }).ok;
  }).catch(() => false);
  if (!installed) return "unavailable";
  if (!decks.some((deck) => deck.deckId === NEXORA_EXECUTIVE_DECK_ID)) {
    const initialized = await initializeHostedExecutiveDeckFromBrowser(input);
    if (initialized === "stale") return "stale";
    if (initialized !== "installed") return initialized;
  }
  return "installed";
}

async function initializeHostedExecutiveDeckFromBrowser(input: {
  readonly workspaceId: string;
  readonly generation: number;
  readonly currentWorkspaceId?: () => string;
}): Promise<"installed" | "stale" | "unavailable" | "schema-unavailable"> {
  const userId = hostedAccountStorageUserId();
  const liveWorkspaceId = () => input.currentWorkspaceId?.() ?? input.workspaceId;
  const response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/decks/executive`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!hostedResponseStillCurrent({
    startedGeneration: input.generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: liveWorkspaceId(),
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return "stale";
  if (response.status === 503) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    return body?.error === "management_schema_unavailable" ? "schema-unavailable" : "unavailable";
  }
  if (!response.ok) return "unavailable";
  const body = await response.json().catch(() => null) as { deck?: HostedDeckRecord } | null;
  if (!hostedResponseStillCurrent({
    startedGeneration: input.generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: liveWorkspaceId(),
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return "stale";
  if (!body?.deck) return "unavailable";
  const upserted = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () => upsertDeckProjection(deckProjection(body.deck!)));
  return upserted.ok ? "installed" : "unavailable";
}

export async function createHostedDeckFromBrowser(input: {
  readonly workspaceId: string;
  readonly name: string;
  readonly description: string;
  readonly operationId: string;
}): Promise<{ ok: true; deck: HostedDeckRecord } | { ok: false; error: string }> {
  const generation = nexoraAccountStorageGeneration();
  const userId = hostedAccountStorageUserId();
  const response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/decks`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: input.name,
      description: input.description,
      kind: "DEPARTMENT",
      operationId: input.operationId,
    }),
  });
  const body = await response.json().catch(() => null) as { deck?: HostedDeckRecord; error?: string } | null;
  if (!hostedResponseStillCurrent({
    startedGeneration: generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: input.workspaceId,
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return { ok: false, error: "stale" };
  if (!response.ok || !body?.deck) return { ok: false, error: body?.error ?? "deck_unavailable" };
  const upserted = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () => upsertDeckProjection(deckProjection(body.deck!)));
  if (!upserted.ok) return { ok: false, error: "deck_unavailable" };
  return { ok: true, deck: body.deck };
}

export async function updateHostedDeckFromBrowser(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name?: string;
  readonly description?: string;
  readonly expectedRevision: number;
}): Promise<{ ok: true; deck: HostedDeckRecord } | { ok: false; error: string }> {
  const generation = nexoraAccountStorageGeneration();
  const userId = hostedAccountStorageUserId();
  const response = await fetch(`/api/nexora/workspaces/${encodeURIComponent(input.workspaceId)}/decks/${encodeURIComponent(input.deckId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: input.name,
      description: input.description,
      expectedRevision: input.expectedRevision,
    }),
  });
  const body = await response.json().catch(() => null) as { deck?: HostedDeckRecord; error?: string } | null;
  if (!hostedResponseStillCurrent({
    startedGeneration: generation,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: input.workspaceId,
    currentWorkspaceId: input.workspaceId,
    startedUserId: userId,
    currentUserId: hostedAccountStorageUserId(),
  })) return { ok: false, error: "stale" };
  if (!response.ok || !body?.deck) return { ok: false, error: body?.error ?? "deck_unavailable" };
  const upserted = await coordinateWorkspaceMutation({ workspaceId: input.workspaceId }, () => upsertDeckProjection(deckProjection(body.deck!)));
  if (!upserted.ok) return { ok: false, error: "deck_unavailable" };
  return { ok: true, deck: body.deck };
}
