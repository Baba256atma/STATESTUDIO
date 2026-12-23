/**
 * NEM-HOST-03 — durable Workspace descriptions, Decks, and Deck Dataset links.
 *
 * Dataset rows stay in hosted_data_source. A Deck stores a reference only.
 * Schema preparation is explicit. Ordinary reads do not create Decks.
 */

import { createHash, randomBytes } from "node:crypto";

import { NEXORA_EXECUTIVE_DECK_ID, type NexoraDeckKind, type NexoraDeckStatus } from "../deck/nexoraDeckIdentityContract.ts";
import { NEXORA_EXECUTIVE_DECK_NAME } from "../deck/nexoraDeckRegistry.ts";
import { authorizeNexoraWorkspace } from "./authorizeNexoraWorkspace.ts";
import { HOSTED_BUSINESS_SCHEMA_SQL, HOSTED_MANAGEMENT_SCHEMA_SQL, HOSTED_OBJECT_SCHEMA_SQL } from "./hostedManagementSchema.ts";
import type { HostedWorkspace } from "./hostedWorkspaceRecord.ts";
import { HostedWorkspaceUnavailable, hostedWorkspaceDatabase, type HostedSql } from "./hostedWorkspaceStore.ts";
import type { NexoraPrincipal } from "../auth/nexoraPrincipal.ts";

export const HOSTED_DESCRIPTION_LIMIT = 2000;
export const HOSTED_DECK_NAME_LIMIT = 80;

export type HostedDeckRecord = Readonly<{
  workspaceId: string;
  deckId: string;
  name: string;
  description: string | null;
  kind: NexoraDeckKind;
  status: NexoraDeckStatus;
  revision: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}>;

export type HostedDeckDatasetLink = Readonly<{
  workspaceId: string;
  deckId: string;
  sourceId: string;
  revision: number;
  createdAt: string;
}>;

export type HostedManagementOutcome =
  | "AUTHORIZED"
  | "NOT_AUTHENTICATED"
  | "NOT_AUTHORIZED"
  | "WORKSPACE_NOT_FOUND"
  | "UNAVAILABLE"
  | "INVALID"
  | "CONFLICT"
  | "SCHEMA_UNAVAILABLE"
  | "DECK_NOT_FOUND"
  | "DATASET_NOT_FOUND"
  | "OBJECT_NOT_FOUND";

export type HostedManagementResult<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; outcome: Exclude<HostedManagementOutcome, "AUTHORIZED"> }>;

let schemaReady: boolean | null = null;

function timestamp(value: Date | string): string {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new HostedWorkspaceUnavailable();
  return parsed.toISOString();
}

function truthy(value: unknown): boolean {
  return value === true || value === "t" || value === 1 || value === "1";
}

export function resetHostedManagementCacheForTests(): void {
  schemaReady = null;
  void import("./hostedObjectPersistence.ts").then((module) => module.resetHostedObjectCacheForTests());
}

export function assessHostedDescription(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value == null) return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > HOSTED_DESCRIPTION_LIMIT) return { ok: false };
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(trimmed)) return { ok: false };
  return { ok: true, value: trimmed };
}

export function assessHostedDeckName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > HOSTED_DECK_NAME_LIMIT) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

export function createHostedDeckId(): string {
  return `dk_${randomBytes(12).toString("base64url")}`;
}

export function hostedOperationHash(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

async function applySql(sql: HostedSql, source: string): Promise<void> {
  for (const statement of source.split(";")) {
    const text = statement.trim();
    if (text.length > 0) await sql.query(text);
  }
}

export async function applyHostedManagementSchema(db?: HostedSql): Promise<void> {
  const sql = db ?? await hostedWorkspaceDatabase();
  await applySql(sql, HOSTED_MANAGEMENT_SCHEMA_SQL);
  await applySql(sql, HOSTED_OBJECT_SCHEMA_SQL);
  await applySql(sql, HOSTED_BUSINESS_SCHEMA_SQL);
  schemaReady = true;
}

export async function hostedManagementSchemaPresent(db?: HostedSql): Promise<boolean> {
  if (schemaReady === true) return true;
  const sql = db ?? await hostedWorkspaceDatabase();
  const result = await sql.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'hosted_deck'
     ) AS present`,
  );
  const present = truthy(result.rows[0]?.present);
  if (present) schemaReady = true;
  return present;
}

export async function readWorkspaceDescription(workspaceId: string): Promise<{ description: string | null; metadataRevision: number }> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return { description: null, metadataRevision: 0 };
  const result = await db.query<{ description: string | null; metadata_revision: number | string }>(
    `SELECT description, metadata_revision FROM hosted_workspace WHERE workspace_id = $1`,
    [workspaceId],
  );
  const row = result.rows[0];
  if (!row) return { description: null, metadataRevision: 0 };
  return {
    description: row.description == null || row.description === "" ? null : row.description,
    metadataRevision: Number(row.metadata_revision) || 0,
  };
}

export async function withWorkspaceDescription(workspace: HostedWorkspace): Promise<HostedWorkspace> {
  const meta = await readWorkspaceDescription(workspace.workspaceId);
  return Object.freeze({ ...workspace, description: meta.description, metadataRevision: meta.metadataRevision });
}

export async function writeWorkspaceDescription(input: {
  readonly workspaceId: string;
  readonly description: string | null;
  readonly expectedRevision: number | null;
  readonly updatedAt: string;
}): Promise<HostedManagementResult<{ description: string | null; metadataRevision: number }>> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  const current = await readWorkspaceDescription(input.workspaceId);
  if (input.expectedRevision != null && input.expectedRevision !== current.metadataRevision) {
    return Object.freeze({ ok: false, outcome: "CONFLICT" });
  }
  if (current.description === input.description) {
    return Object.freeze({ ok: true, value: current });
  }
  const nextRevision = current.metadataRevision + 1;
  const updated = await db.query<{ metadata_revision: number | string }>(
    `UPDATE hosted_workspace
     SET description = $1, metadata_revision = $2, updated_at = $3
     WHERE workspace_id = $4 AND metadata_revision = $5
     RETURNING metadata_revision`,
    [input.description, nextRevision, input.updatedAt, input.workspaceId, current.metadataRevision],
  );
  if (!updated.rows[0]) return Object.freeze({ ok: false, outcome: "CONFLICT" });
  return Object.freeze({ ok: true, value: { description: input.description, metadataRevision: nextRevision } });
}

type DeckRow = {
  workspace_id: string;
  deck_id: string;
  name: string;
  description: string | null;
  kind: string;
  status: string;
  revision: number | string;
  sort_order: number | string;
  created_at: Date | string;
  updated_at: Date | string;
};

function deckRecord(row: DeckRow): HostedDeckRecord {
  if (row.kind !== "EXECUTIVE" && row.kind !== "DEPARTMENT" && row.kind !== "FUNCTIONAL") {
    throw new HostedWorkspaceUnavailable();
  }
  if (row.status !== "ACTIVE" && row.status !== "ARCHIVED") throw new HostedWorkspaceUnavailable();
  return Object.freeze({
    workspaceId: row.workspace_id,
    deckId: row.deck_id,
    name: row.name,
    description: row.description == null || row.description === "" ? null : row.description,
    kind: row.kind,
    status: row.status,
    revision: Number(row.revision) || 0,
    sortOrder: Number(row.sort_order) || 0,
    createdAt: timestamp(row.created_at),
    updatedAt: timestamp(row.updated_at),
  });
}

export async function listHostedDecks(workspaceId: string): Promise<readonly HostedDeckRecord[]> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return Object.freeze([]);
  const result = await db.query<DeckRow>(
    `SELECT workspace_id, deck_id, name, description, kind, status, revision, sort_order, created_at, updated_at
     FROM hosted_deck
     WHERE workspace_id = $1
     ORDER BY sort_order ASC, created_at ASC, deck_id ASC`,
    [workspaceId],
  );
  return Object.freeze(result.rows.map(deckRecord));
}

export async function readHostedDeck(workspaceId: string, deckId: string): Promise<HostedDeckRecord | null> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return null;
  const result = await db.query<DeckRow>(
    `SELECT workspace_id, deck_id, name, description, kind, status, revision, sort_order, created_at, updated_at
     FROM hosted_deck
     WHERE workspace_id = $1 AND deck_id = $2`,
    [workspaceId, deckId],
  );
  return result.rows[0] ? deckRecord(result.rows[0]) : null;
}

/**
 * Creates the canonical Executive Deck once for a new Workspace.
 * Repeated calls return the existing row. Ordinary reads do not call this.
 */
export async function ensureHostedExecutiveDeck(input: {
  readonly workspaceId: string;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedDeckRecord | null> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return null;
  await db.query(
    `INSERT INTO hosted_deck (
       workspace_id, deck_id, name, description, kind, status, revision, sort_order,
       created_by, updated_by, created_at, updated_at
     ) VALUES ($1, $2, $3, NULL, 'EXECUTIVE', 'ACTIVE', 1, 0, $4, $4, $5, $5)
     ON CONFLICT (workspace_id, deck_id) DO NOTHING`,
    [input.workspaceId, NEXORA_EXECUTIVE_DECK_ID, NEXORA_EXECUTIVE_DECK_NAME, input.actorUserId, input.createdAt],
  );
  return readHostedDeck(input.workspaceId, NEXORA_EXECUTIVE_DECK_ID);
}

/**
 * Authorized first-access initialization for an eligible hosted Workspace.
 * Does not overwrite an existing Executive row. Incompatible identity conflicts.
 */
export async function initializeHostedExecutiveDeck(input: {
  readonly workspaceId: string;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  if (!(await hostedManagementSchemaPresent())) return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  const existing = await readHostedDeck(input.workspaceId, NEXORA_EXECUTIVE_DECK_ID);
  if (existing) {
    if (existing.kind !== "EXECUTIVE") return Object.freeze({ ok: false, outcome: "CONFLICT" });
    return Object.freeze({ ok: true, value: existing });
  }
  const created = await ensureHostedExecutiveDeck(input);
  if (!created) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  if (created.kind !== "EXECUTIVE") return Object.freeze({ ok: false, outcome: "CONFLICT" });
  return Object.freeze({ ok: true, value: created });
}

async function insertHostedDeckOn(db: HostedSql, input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name: string;
  readonly description: string | null;
  readonly kind: NexoraDeckKind;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<void> {
  const order = await db.query<{ next_order: number | string }>(
    `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM hosted_deck WHERE workspace_id = $1`,
    [input.workspaceId],
  );
  await db.query(
    `INSERT INTO hosted_deck (
       workspace_id, deck_id, name, description, kind, status, revision, sort_order,
       created_by, updated_by, created_at, updated_at
     ) VALUES ($1, $2, $3, $4, $5, 'ACTIVE', 1, $6, $7, $7, $8, $8)`,
    [
      input.workspaceId,
      input.deckId,
      input.name,
      input.description,
      input.kind,
      Number(order.rows[0]?.next_order) || 1,
      input.actorUserId,
      input.createdAt,
    ],
  );
}

export async function insertHostedDeck(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name: string;
  readonly description: string | null;
  readonly kind: NexoraDeckKind;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedDeckRecord> {
  const db = await hostedWorkspaceDatabase();
  await insertHostedDeckOn(db, input);
  const loaded = await readHostedDeck(input.workspaceId, input.deckId);
  if (!loaded) throw new HostedWorkspaceUnavailable();
  return loaded;
}

/**
 * Deck row and operation receipt commit together.
 * A lost client response can replay the receipt without creating a second Deck.
 */
export async function insertHostedDeckWithReceipt(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name: string;
  readonly description: string | null;
  readonly kind: NexoraDeckKind;
  readonly actorUserId: string;
  readonly createdAt: string;
  readonly operationId: string;
  readonly payloadHash: string;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  const db = await hostedWorkspaceDatabase();
  try {
    const created = await db.transaction(async (tx) => {
      const existing = await tx.query<{
        workspace_id: string;
        actor_user_id: string;
        payload_hash: string;
        result_json: string;
      }>(
        `SELECT workspace_id, actor_user_id, payload_hash, result_json
         FROM hosted_operation_receipt WHERE operation_id = $1`,
        [input.operationId],
      );
      const receipt = existing.rows[0];
      if (receipt) {
        if (receipt.actor_user_id !== input.actorUserId || receipt.workspace_id !== input.workspaceId || receipt.payload_hash !== input.payloadHash) {
          return null;
        }
        return JSON.parse(receipt.result_json) as HostedDeckRecord;
      }
      await insertHostedDeckOn(tx, input);
      const loaded = await tx.query<DeckRow>(
        `SELECT workspace_id, deck_id, name, description, kind, status, revision, sort_order, created_at, updated_at
         FROM hosted_deck WHERE workspace_id = $1 AND deck_id = $2`,
        [input.workspaceId, input.deckId],
      );
      if (!loaded.rows[0]) throw new HostedWorkspaceUnavailable();
      const record = deckRecord(loaded.rows[0]);
      await tx.query(
        `INSERT INTO hosted_operation_receipt (
           operation_id, workspace_id, actor_user_id, payload_hash, result_json, created_at
         ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [input.operationId, input.workspaceId, input.actorUserId, input.payloadHash, JSON.stringify(record), input.createdAt],
      );
      return record;
    });
    if (!created) return Object.freeze({ ok: false, outcome: "CONFLICT" });
    return Object.freeze({ ok: true, value: created });
  } catch {
    const replay = await readOperationReceipt(input.operationId);
    if (replay && replay.actorUserId === input.actorUserId && replay.workspaceId === input.workspaceId && replay.payloadHash === input.payloadHash) {
      return Object.freeze({ ok: true, value: JSON.parse(replay.resultJson) as HostedDeckRecord });
    }
    if (replay) return Object.freeze({ ok: false, outcome: "CONFLICT" });
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function updateHostedDeckMetadata(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly name: string | null;
  readonly description: string | null | undefined;
  readonly expectedRevision: number;
  readonly actorUserId: string;
  readonly updatedAt: string;
}): Promise<HostedManagementResult<HostedDeckRecord>> {
  const current = await readHostedDeck(input.workspaceId, input.deckId);
  if (!current) return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
  if (current.revision !== input.expectedRevision) return Object.freeze({ ok: false, outcome: "CONFLICT" });
  const name = input.name ?? current.name;
  if (current.kind === "EXECUTIVE" && name !== current.name) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  const description = input.description === undefined ? current.description : input.description;
  if (name === current.name && description === current.description) {
    return Object.freeze({ ok: true, value: current });
  }
  const db = await hostedWorkspaceDatabase();
  const updated = await db.query<{ revision: number | string }>(
    `UPDATE hosted_deck
     SET name = $1, description = $2, revision = revision + 1, updated_by = $3, updated_at = $4
     WHERE workspace_id = $5 AND deck_id = $6 AND revision = $7
     RETURNING revision`,
    [name, description, input.actorUserId, input.updatedAt, input.workspaceId, input.deckId, input.expectedRevision],
  );
  if (!updated.rows[0]) return Object.freeze({ ok: false, outcome: "CONFLICT" });
  const loaded = await readHostedDeck(input.workspaceId, input.deckId);
  if (!loaded) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  return Object.freeze({ ok: true, value: loaded });
}

export async function listHostedDeckDatasets(workspaceId: string, deckId?: string): Promise<readonly HostedDeckDatasetLink[]> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return Object.freeze([]);
  const result = deckId
    ? await db.query<{ workspace_id: string; deck_id: string; source_id: string; revision: number | string; created_at: Date | string }>(
      `SELECT workspace_id, deck_id, source_id, revision, created_at
       FROM hosted_deck_dataset
       WHERE workspace_id = $1 AND deck_id = $2
       ORDER BY created_at ASC, source_id ASC`,
      [workspaceId, deckId],
    )
    : await db.query<{ workspace_id: string; deck_id: string; source_id: string; revision: number | string; created_at: Date | string }>(
      `SELECT workspace_id, deck_id, source_id, revision, created_at
       FROM hosted_deck_dataset
       WHERE workspace_id = $1
       ORDER BY deck_id ASC, source_id ASC`,
      [workspaceId],
    );
  return Object.freeze(result.rows.map((row) => Object.freeze({
    workspaceId: row.workspace_id,
    deckId: row.deck_id,
    sourceId: row.source_id,
    revision: Number(row.revision) || 0,
    createdAt: timestamp(row.created_at),
  })));
}

export async function hostedDatasetExists(workspaceId: string, sourceId: string): Promise<boolean> {
  const db = await hostedWorkspaceDatabase();
  const result = await db.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM hosted_data_source WHERE workspace_id = $1 AND source_id = $2
     ) AS present`,
    [workspaceId, sourceId],
  );
  return truthy(result.rows[0]?.present);
}

export async function assignHostedDeckDataset(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly sourceId: string;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedManagementResult<HostedDeckDatasetLink>> {
  const deck = await readHostedDeck(input.workspaceId, input.deckId);
  if (!deck || deck.status !== "ACTIVE") return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
  if (!(await hostedDatasetExists(input.workspaceId, input.sourceId))) {
    return Object.freeze({ ok: false, outcome: "DATASET_NOT_FOUND" });
  }
  const existing = (await listHostedDeckDatasets(input.workspaceId, input.deckId))
    .find((link) => link.sourceId === input.sourceId);
  if (existing) return Object.freeze({ ok: true, value: existing });
  const db = await hostedWorkspaceDatabase();
  await db.query(
    `INSERT INTO hosted_deck_dataset (workspace_id, deck_id, source_id, revision, created_by, created_at)
     VALUES ($1, $2, $3, 1, $4, $5)
     ON CONFLICT (workspace_id, deck_id, source_id) DO NOTHING`,
    [input.workspaceId, input.deckId, input.sourceId, input.actorUserId, input.createdAt],
  );
  const loaded = (await listHostedDeckDatasets(input.workspaceId, input.deckId))
    .find((link) => link.sourceId === input.sourceId);
  if (!loaded) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  return Object.freeze({ ok: true, value: loaded });
}

export async function removeHostedDeckDataset(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly sourceId: string;
}): Promise<HostedManagementResult<null>> {
  const deck = await readHostedDeck(input.workspaceId, input.deckId);
  if (!deck) return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
  const db = await hostedWorkspaceDatabase();
  await db.query(
    `DELETE FROM hosted_deck_dataset
     WHERE workspace_id = $1 AND deck_id = $2 AND source_id = $3`,
    [input.workspaceId, input.deckId, input.sourceId],
  );
  if (!(await hostedDatasetExists(input.workspaceId, input.sourceId))) {
    return Object.freeze({ ok: false, outcome: "DATASET_NOT_FOUND" });
  }
  return Object.freeze({ ok: true, value: null });
}

export async function readOperationReceipt(operationId: string): Promise<{
  workspaceId: string;
  actorUserId: string;
  payloadHash: string;
  resultJson: string;
} | null> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedManagementSchemaPresent(db))) return null;
  const result = await db.query<{
    workspace_id: string;
    actor_user_id: string;
    payload_hash: string;
    result_json: string;
  }>(
    `SELECT workspace_id, actor_user_id, payload_hash, result_json
     FROM hosted_operation_receipt WHERE operation_id = $1`,
    [operationId],
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    workspaceId: row.workspace_id,
    actorUserId: row.actor_user_id,
    payloadHash: row.payload_hash,
    resultJson: row.result_json,
  };
}

export async function writeOperationReceipt(input: {
  readonly operationId: string;
  readonly workspaceId: string;
  readonly actorUserId: string;
  readonly payloadHash: string;
  readonly resultJson: string;
  readonly createdAt: string;
}): Promise<void> {
  const db = await hostedWorkspaceDatabase();
  await db.query(
    `INSERT INTO hosted_operation_receipt (
       operation_id, workspace_id, actor_user_id, payload_hash, result_json, created_at
     ) VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (operation_id) DO NOTHING`,
    [input.operationId, input.workspaceId, input.actorUserId, input.payloadHash, input.resultJson, input.createdAt],
  );
}

export async function authorizeHostedManagement(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedManagementResult<{ actorUserId: string }>> {
  const authorization = await authorizeNexoraWorkspace(input);
  if (authorization.outcome !== "AUTHORIZED") {
    return Object.freeze({ ok: false, outcome: authorization.outcome });
  }
  return Object.freeze({ ok: true, value: { actorUserId: authorization.actorUserId } });
}
