/**
 * NEM-HOST-04 — durable canonical Objects, Deck participation, and Dataset links.
 *
 * Dataset bytes stay in hosted_data_source. Object rows store identity and
 * managerial text only. Schema preparation is explicit.
 */

import {
  CANONICAL_OBJECT_SCHEMA_VERSION,
  CANONICAL_OBJECT_TYPES,
  validCanonicalResponsibility,
  validateCanonicalObjectAttributes,
  type CanonicalObjectLifecycle,
  type CanonicalObjectProvenance,
  type CanonicalObjectReconciliation,
  type CanonicalObjectType,
} from "../scene-org/canonicalObjectRegistry.ts";
import { assessHostedDescription } from "./hostedManagementPersistence.ts";
import type { HostedManagementResult } from "./hostedManagementPersistence.ts";
import { HostedWorkspaceUnavailable, hostedWorkspaceDatabase, type HostedSql } from "./hostedWorkspaceStore.ts";

export const HOSTED_OBJECT_NAME_LIMIT = 80;
export const HOSTED_OBJECT_DESCRIPTION_LIMIT = 2000;

export type HostedCanonicalObjectRecord = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  displayName: string;
  objectType: CanonicalObjectType;
  description: string | null;
  responsibility: string | null;
  attributes: Readonly<Record<string, string | number | boolean>>;
  provenance: CanonicalObjectProvenance;
  lifecycleStatus: CanonicalObjectLifecycle;
  reconciliationStatus: CanonicalObjectReconciliation;
  schemaVersion: typeof CANONICAL_OBJECT_SCHEMA_VERSION;
  revision: number;
  deckIds: readonly string[];
  datasetIds: readonly string[];
  createdAt: string;
  updatedAt: string;
}>;

export type HostedDeckObjectLink = Readonly<{
  workspaceId: string;
  deckId: string;
  canonicalObjectId: string;
  revision: number;
  createdAt: string;
}>;

export type HostedObjectDatasetLink = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  sourceId: string;
  revision: number;
  createdAt: string;
}>;

type ObjectRow = {
  workspace_id: string;
  canonical_object_id: string;
  display_name: string;
  object_type: string;
  description: string | null;
  responsibility: string | null;
  attributes_json: string;
  provenance: string;
  lifecycle_status: string;
  reconciliation_status: string;
  schema_version: number | string;
  revision: number | string;
  created_at: Date | string;
  updated_at: Date | string;
};

let objectSchemaReady: boolean | null = null;

function timestamp(value: Date | string): string {
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new HostedWorkspaceUnavailable();
  return parsed.toISOString();
}

function truthy(value: unknown): boolean {
  return value === true || value === "t" || value === 1 || value === "1";
}

export function resetHostedObjectCacheForTests(): void {
  objectSchemaReady = null;
}

export async function hostedObjectSchemaPresent(db?: HostedSql): Promise<boolean> {
  if (objectSchemaReady === true) return true;
  const sql = db ?? await hostedWorkspaceDatabase();
  const result = await sql.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'hosted_canonical_object'
     ) AS present`,
  );
  const present = truthy(result.rows[0]?.present);
  if (present) objectSchemaReady = true;
  return present;
}

export function assessHostedObjectName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > HOSTED_OBJECT_NAME_LIMIT) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

export function assessHostedObjectDescription(value: unknown): { ok: true; value: string | null } | { ok: false } {
  return assessHostedDescription(value);
}

export function assessHostedResponsibility(value: unknown, required: boolean): { ok: true; value: string | null } | { ok: false } {
  if (value == null || value === "") return required ? { ok: false } : { ok: true, value: null };
  if (typeof value !== "string" || !validCanonicalResponsibility(value)) return { ok: false };
  return { ok: true, value: value.trim() };
}

export function assessHostedObjectType(value: unknown): CanonicalObjectType | null {
  return typeof value === "string" && (CANONICAL_OBJECT_TYPES as readonly string[]).includes(value)
    ? value as CanonicalObjectType
    : null;
}

function parseAttributes(objectType: CanonicalObjectType, raw: string): Readonly<Record<string, string | number | boolean>> {
  try {
    const parsed = validateCanonicalObjectAttributes(objectType, JSON.parse(raw) as unknown);
    if (!parsed.ok) throw new HostedWorkspaceUnavailable();
    return parsed.value;
  } catch (error) {
    if (error instanceof HostedWorkspaceUnavailable) throw error;
    throw new HostedWorkspaceUnavailable();
  }
}

async function relationshipIds(db: HostedSql, workspaceId: string, canonicalObjectId: string): Promise<{
  deckIds: readonly string[];
  datasetIds: readonly string[];
}> {
  const decks = await db.query<{ deck_id: string }>(
    `SELECT deck_id FROM hosted_deck_object
     WHERE workspace_id = $1 AND canonical_object_id = $2
     ORDER BY created_at ASC, deck_id ASC`,
    [workspaceId, canonicalObjectId],
  );
  const datasets = await db.query<{ source_id: string }>(
    `SELECT source_id FROM hosted_object_dataset
     WHERE workspace_id = $1 AND canonical_object_id = $2
     ORDER BY created_at ASC, source_id ASC`,
    [workspaceId, canonicalObjectId],
  );
  return {
    deckIds: Object.freeze(decks.rows.map((row) => row.deck_id)),
    datasetIds: Object.freeze(datasets.rows.map((row) => row.source_id)),
  };
}

async function objectRecord(db: HostedSql, row: ObjectRow): Promise<HostedCanonicalObjectRecord> {
  const objectType = assessHostedObjectType(row.object_type);
  if (!objectType) throw new HostedWorkspaceUnavailable();
  const links = await relationshipIds(db, row.workspace_id, row.canonical_object_id);
  return Object.freeze({
    workspaceId: row.workspace_id,
    canonicalObjectId: row.canonical_object_id,
    displayName: row.display_name,
    objectType,
    description: row.description == null || row.description === "" ? null : row.description,
    responsibility: row.responsibility == null || row.responsibility === "" ? null : row.responsibility,
    attributes: parseAttributes(objectType, row.attributes_json),
    provenance: row.provenance as CanonicalObjectProvenance,
    lifecycleStatus: row.lifecycle_status as CanonicalObjectLifecycle,
    reconciliationStatus: row.reconciliation_status as CanonicalObjectReconciliation,
    schemaVersion: CANONICAL_OBJECT_SCHEMA_VERSION,
    revision: Number(row.revision) || 0,
    deckIds: links.deckIds,
    datasetIds: links.datasetIds,
    createdAt: timestamp(row.created_at),
    updatedAt: timestamp(row.updated_at),
  });
}

const OBJECT_SELECT = `SELECT workspace_id, canonical_object_id, display_name, object_type, description, responsibility,
  attributes_json, provenance, lifecycle_status, reconciliation_status, schema_version, revision, created_at, updated_at
  FROM hosted_canonical_object`;

export async function listHostedCanonicalObjects(workspaceId: string): Promise<readonly HostedCanonicalObjectRecord[]> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedObjectSchemaPresent(db))) return Object.freeze([]);
  const result = await db.query<ObjectRow>(
    `${OBJECT_SELECT} WHERE workspace_id = $1 AND lifecycle_status <> 'DELETED'
     ORDER BY created_at ASC, canonical_object_id ASC`,
    [workspaceId],
  );
  const records: HostedCanonicalObjectRecord[] = [];
  for (const row of result.rows) records.push(await objectRecord(db, row));
  return Object.freeze(records);
}

export async function readHostedCanonicalObject(workspaceId: string, canonicalObjectId: string): Promise<HostedCanonicalObjectRecord | null> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedObjectSchemaPresent(db))) return null;
  const result = await db.query<ObjectRow>(
    `${OBJECT_SELECT} WHERE workspace_id = $1 AND canonical_object_id = $2`,
    [workspaceId, canonicalObjectId],
  );
  return result.rows[0] ? objectRecord(db, result.rows[0]) : null;
}

export async function listHostedDeckObjects(workspaceId: string): Promise<readonly HostedDeckObjectLink[]> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedObjectSchemaPresent(db))) return Object.freeze([]);
  const result = await db.query<{
    workspace_id: string;
    deck_id: string;
    canonical_object_id: string;
    revision: number | string;
    created_at: Date | string;
  }>(
    `SELECT workspace_id, deck_id, canonical_object_id, revision, created_at
     FROM hosted_deck_object WHERE workspace_id = $1
     ORDER BY deck_id ASC, canonical_object_id ASC`,
    [workspaceId],
  );
  return Object.freeze(result.rows.map((row) => Object.freeze({
    workspaceId: row.workspace_id,
    deckId: row.deck_id,
    canonicalObjectId: row.canonical_object_id,
    revision: Number(row.revision) || 0,
    createdAt: timestamp(row.created_at),
  })));
}

export async function listHostedObjectDatasets(workspaceId: string): Promise<readonly HostedObjectDatasetLink[]> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedObjectSchemaPresent(db))) return Object.freeze([]);
  const result = await db.query<{
    workspace_id: string;
    canonical_object_id: string;
    source_id: string;
    revision: number | string;
    created_at: Date | string;
  }>(
    `SELECT workspace_id, canonical_object_id, source_id, revision, created_at
     FROM hosted_object_dataset WHERE workspace_id = $1
     ORDER BY canonical_object_id ASC, source_id ASC`,
    [workspaceId],
  );
  return Object.freeze(result.rows.map((row) => Object.freeze({
    workspaceId: row.workspace_id,
    canonicalObjectId: row.canonical_object_id,
    sourceId: row.source_id,
    revision: Number(row.revision) || 0,
    createdAt: timestamp(row.created_at),
  })));
}

async function nextCanonicalObjectId(tx: HostedSql, workspaceId: string): Promise<string> {
  await tx.query(
    `INSERT INTO hosted_canonical_object_counter (workspace_id, next_number)
     VALUES ($1, 1) ON CONFLICT (workspace_id) DO NOTHING`,
    [workspaceId],
  );
  const updated = await tx.query<{ assigned: number | string }>(
    `UPDATE hosted_canonical_object_counter
     SET next_number = next_number + 1
     WHERE workspace_id = $1
     RETURNING next_number - 1 AS assigned`,
    [workspaceId],
  );
  const assigned = Number(updated.rows[0]?.assigned);
  if (!Number.isInteger(assigned) || assigned < 1) throw new HostedWorkspaceUnavailable();
  return `org:${encodeURIComponent(workspaceId)}:o${assigned}`;
}

async function readReceipt(tx: HostedSql, operationId: string): Promise<{
  workspaceId: string;
  actorUserId: string;
  payloadHash: string;
  resultJson: string;
} | null> {
  const existing = await tx.query<{
    workspace_id: string;
    actor_user_id: string;
    payload_hash: string;
    result_json: string;
  }>(
    `SELECT workspace_id, actor_user_id, payload_hash, result_json
     FROM hosted_operation_receipt WHERE operation_id = $1`,
    [operationId],
  );
  const receipt = existing.rows[0];
  if (!receipt) return null;
  return {
    workspaceId: receipt.workspace_id,
    actorUserId: receipt.actor_user_id,
    payloadHash: receipt.payload_hash,
    resultJson: receipt.result_json,
  };
}

export async function insertHostedCanonicalObject(input: {
  readonly workspaceId: string;
  readonly displayName: string;
  readonly objectType: CanonicalObjectType;
  readonly description: string | null;
  readonly responsibility: string | null;
  readonly attributes: Readonly<Record<string, string | number | boolean>>;
  readonly deckId: string | null;
  readonly actorUserId: string;
  readonly createdAt: string;
  readonly operationId: string | null;
  readonly payloadHash: string | null;
}): Promise<HostedManagementResult<HostedCanonicalObjectRecord>> {
  const db = await hostedWorkspaceDatabase();
  try {
    const created = await db.transaction(async (tx) => {
      if (input.operationId && input.payloadHash) {
        const receipt = await readReceipt(tx, input.operationId);
        if (receipt) {
          if (receipt.actorUserId !== input.actorUserId || receipt.workspaceId !== input.workspaceId || receipt.payloadHash !== input.payloadHash) {
            return null;
          }
          return JSON.parse(receipt.resultJson) as HostedCanonicalObjectRecord;
        }
      }
      if (input.deckId) {
        const deck = await tx.query<{ status: string }>(
          `SELECT status FROM hosted_deck WHERE workspace_id = $1 AND deck_id = $2`,
          [input.workspaceId, input.deckId],
        );
        if (!deck.rows[0] || deck.rows[0].status !== "ACTIVE") throw new Error("deck-missing");
      }
      const canonicalObjectId = await nextCanonicalObjectId(tx, input.workspaceId);
      await tx.query(
        `INSERT INTO hosted_canonical_object (
           workspace_id, canonical_object_id, display_name, object_type, description, responsibility,
           attributes_json, provenance, lifecycle_status, reconciliation_status, schema_version, revision,
           created_by, updated_by, created_at, updated_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'MANAGER_CREATED', 'ACTIVE', 'NONE', $8, 1, $9, $9, $10, $10)`,
        [
          input.workspaceId,
          canonicalObjectId,
          input.displayName,
          input.objectType,
          input.description,
          input.responsibility,
          JSON.stringify(input.attributes),
          CANONICAL_OBJECT_SCHEMA_VERSION,
          input.actorUserId,
          input.createdAt,
        ],
      );
      if (input.deckId) {
        await tx.query(
          `INSERT INTO hosted_deck_object (workspace_id, deck_id, canonical_object_id, revision, created_by, created_at)
           VALUES ($1, $2, $3, 1, $4, $5)`,
          [input.workspaceId, input.deckId, canonicalObjectId, input.actorUserId, input.createdAt],
        );
      }
      const loaded = await tx.query<ObjectRow>(
        `${OBJECT_SELECT} WHERE workspace_id = $1 AND canonical_object_id = $2`,
        [input.workspaceId, canonicalObjectId],
      );
      if (!loaded.rows[0]) throw new HostedWorkspaceUnavailable();
      const record = await objectRecord(tx, loaded.rows[0]);
      if (input.operationId && input.payloadHash) {
        await tx.query(
          `INSERT INTO hosted_operation_receipt (
             operation_id, workspace_id, actor_user_id, payload_hash, result_json, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [input.operationId, input.workspaceId, input.actorUserId, input.payloadHash, JSON.stringify(record), input.createdAt],
        );
      }
      return record;
    });
    if (!created) return Object.freeze({ ok: false, outcome: "CONFLICT" });
    return Object.freeze({ ok: true, value: created });
  } catch (error) {
    if (error instanceof Error && error.message === "deck-missing") {
      return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
    }
    if (input.operationId && input.payloadHash) {
      const replay = await readOperationReceiptSafe(input.operationId);
      if (replay && replay.actorUserId === input.actorUserId && replay.workspaceId === input.workspaceId && replay.payloadHash === input.payloadHash) {
        return Object.freeze({ ok: true, value: JSON.parse(replay.resultJson) as HostedCanonicalObjectRecord });
      }
      if (replay) return Object.freeze({ ok: false, outcome: "CONFLICT" });
    }
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

async function readOperationReceiptSafe(operationId: string) {
  const { readOperationReceipt } = await import("./hostedManagementPersistence.ts");
  return readOperationReceipt(operationId);
}

export async function updateHostedCanonicalObject(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly displayName: string | null;
  readonly description: string | null | undefined;
  readonly responsibility: string | null | undefined;
  readonly expectedRevision: number;
  readonly actorUserId: string;
  readonly updatedAt: string;
}): Promise<HostedManagementResult<HostedCanonicalObjectRecord>> {
  const current = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!current || current.lifecycleStatus === "DELETED") return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
  if (current.revision !== input.expectedRevision) return Object.freeze({ ok: false, outcome: "CONFLICT" });
  const displayName = input.displayName ?? current.displayName;
  const description = input.description === undefined ? current.description : input.description;
  const responsibility = input.responsibility === undefined ? current.responsibility : input.responsibility;
  if (displayName === current.displayName && description === current.description && responsibility === current.responsibility) {
    return Object.freeze({ ok: true, value: current });
  }
  const db = await hostedWorkspaceDatabase();
  const updated = await db.query<{ revision: number | string }>(
    `UPDATE hosted_canonical_object
     SET display_name = $1, description = $2, responsibility = $3, revision = revision + 1, updated_by = $4, updated_at = $5
     WHERE workspace_id = $6 AND canonical_object_id = $7 AND revision = $8
     RETURNING revision`,
    [displayName, description, responsibility, input.actorUserId, input.updatedAt, input.workspaceId, input.canonicalObjectId, input.expectedRevision],
  );
  if (!updated.rows[0]) return Object.freeze({ ok: false, outcome: "CONFLICT" });
  const loaded = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!loaded) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  return Object.freeze({ ok: true, value: loaded });
}

export async function assignHostedDeckObject(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly canonicalObjectId: string;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedManagementResult<HostedDeckObjectLink>> {
  const object = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!object || object.lifecycleStatus !== "ACTIVE") return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
  const db = await hostedWorkspaceDatabase();
  const deck = await db.query<{ status: string }>(
    `SELECT status FROM hosted_deck WHERE workspace_id = $1 AND deck_id = $2`,
    [input.workspaceId, input.deckId],
  );
  if (!deck.rows[0] || deck.rows[0].status !== "ACTIVE") return Object.freeze({ ok: false, outcome: "DECK_NOT_FOUND" });
  const existing = (await listHostedDeckObjects(input.workspaceId))
    .find((link) => link.deckId === input.deckId && link.canonicalObjectId === input.canonicalObjectId);
  if (existing) return Object.freeze({ ok: true, value: existing });
  await db.query(
    `INSERT INTO hosted_deck_object (workspace_id, deck_id, canonical_object_id, revision, created_by, created_at)
     VALUES ($1, $2, $3, 1, $4, $5)
     ON CONFLICT (workspace_id, deck_id, canonical_object_id) DO NOTHING`,
    [input.workspaceId, input.deckId, input.canonicalObjectId, input.actorUserId, input.createdAt],
  );
  const loaded = (await listHostedDeckObjects(input.workspaceId))
    .find((link) => link.deckId === input.deckId && link.canonicalObjectId === input.canonicalObjectId);
  if (!loaded) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  return Object.freeze({ ok: true, value: loaded });
}

export async function removeHostedDeckObject(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly canonicalObjectId: string;
}): Promise<HostedManagementResult<null>> {
  const object = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!object) return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
  const db = await hostedWorkspaceDatabase();
  await db.query(
    `DELETE FROM hosted_deck_object
     WHERE workspace_id = $1 AND deck_id = $2 AND canonical_object_id = $3`,
    [input.workspaceId, input.deckId, input.canonicalObjectId],
  );
  return Object.freeze({ ok: true, value: null });
}

export async function assignHostedObjectDataset(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: string;
  readonly actorUserId: string;
  readonly createdAt: string;
}): Promise<HostedManagementResult<HostedObjectDatasetLink>> {
  const object = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!object || object.lifecycleStatus !== "ACTIVE") return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
  const db = await hostedWorkspaceDatabase();
  const dataset = await db.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM hosted_data_source WHERE workspace_id = $1 AND source_id = $2
     ) AS present`,
    [input.workspaceId, input.sourceId],
  );
  if (!truthy(dataset.rows[0]?.present)) return Object.freeze({ ok: false, outcome: "DATASET_NOT_FOUND" });
  const existing = (await listHostedObjectDatasets(input.workspaceId))
    .find((link) => link.canonicalObjectId === input.canonicalObjectId && link.sourceId === input.sourceId);
  if (existing) return Object.freeze({ ok: true, value: existing });
  await db.query(
    `INSERT INTO hosted_object_dataset (workspace_id, canonical_object_id, source_id, revision, created_by, created_at)
     VALUES ($1, $2, $3, 1, $4, $5)
     ON CONFLICT (workspace_id, canonical_object_id, source_id) DO NOTHING`,
    [input.workspaceId, input.canonicalObjectId, input.sourceId, input.actorUserId, input.createdAt],
  );
  const loaded = (await listHostedObjectDatasets(input.workspaceId))
    .find((link) => link.canonicalObjectId === input.canonicalObjectId && link.sourceId === input.sourceId);
  if (!loaded) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  return Object.freeze({ ok: true, value: loaded });
}

export async function removeHostedObjectDataset(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
  readonly sourceId: string;
}): Promise<HostedManagementResult<null>> {
  const object = await readHostedCanonicalObject(input.workspaceId, input.canonicalObjectId);
  if (!object) return Object.freeze({ ok: false, outcome: "OBJECT_NOT_FOUND" });
  const db = await hostedWorkspaceDatabase();
  await db.query(
    `DELETE FROM hosted_object_dataset
     WHERE workspace_id = $1 AND canonical_object_id = $2 AND source_id = $3`,
    [input.workspaceId, input.canonicalObjectId, input.sourceId],
  );
  return Object.freeze({ ok: true, value: null });
}
