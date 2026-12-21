/**
 * HOSTED-MVP:2 — create and read hosted workspaces.
 *
 * ownerUserId always comes from the authenticated principal.
 */

import { randomBytes } from "node:crypto";

import type { NexoraPrincipal } from "@/app/lib/auth/nexoraPrincipal.ts";
import { isManagerWorkspaceKind } from "@/app/lib/workspace/workspaceRegistryContract.ts";

import { authorizeNexoraWorkspace, type WorkspaceAuthorization } from "./authorizeNexoraWorkspace.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "@/app/lib/deck/nexoraDeckIdentityContract.ts";
import { NEXORA_EXECUTIVE_DECK_NAME } from "@/app/lib/deck/nexoraDeckRegistry.ts";

import {
  assessHostedDescription,
  ensureHostedExecutiveDeck,
  hostedManagementSchemaPresent,
  hostedOperationHash,
  readOperationReceipt,
  withWorkspaceDescription,
  writeWorkspaceDescription,
} from "./hostedManagementPersistence.ts";
import { insertHostedOwnerMembership } from "./hostedWorkspaceMembership.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";
import type { HostedWorkspace, HostedWorkspaceKind } from "./hostedWorkspaceRecord.ts";
import {
  HostedWorkspaceUnavailable,
  hostedWorkspaceDatabase,
  insertHostedWorkspace,
  listHostedWorkspaces,
  readHostedWorkspaceRow,
} from "./hostedWorkspaceStore.ts";

const NAME_LIMIT = 80;
const REJECTED_OWNER_FIELDS = ["ownerUserId", "userId", "accountId"] as const;

export type HostedWorkspaceCommandResult<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; outcome: Exclude<WorkspaceAuthorization["outcome"], "AUTHORIZED"> | "INVALID" | "CONFLICT" | "SCHEMA_UNAVAILABLE" }>;

export function hostedWorkspaceCreationRejected(body: object): boolean {
  return REJECTED_OWNER_FIELDS.some((field) => Object.prototype.hasOwnProperty.call(body, field));
}

export function assessHostedWorkspaceName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > NAME_LIMIT) return null;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  return trimmed;
}

export function createHostedWorkspaceId(): string {
  return `ws_${randomBytes(16).toString("base64url")}`;
}

function assessHostedOperationId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const operationId = value.trim();
  if (operationId.length < 1 || operationId.length > 80 || !/^[A-Za-z0-9:_-]+$/.test(operationId)) return null;
  return operationId;
}

async function replayHostedWorkspaceCreation(input: {
  readonly operationId: string;
  readonly actorUserId: string;
  readonly payloadHash: string;
}): Promise<HostedWorkspaceCommandResult<HostedWorkspace> | null> {
  const receipt = await readOperationReceipt(input.operationId);
  if (!receipt) return null;
  if (receipt.actorUserId !== input.actorUserId || receipt.payloadHash !== input.payloadHash) {
    return Object.freeze({ ok: false, outcome: "CONFLICT" });
  }
  const workspace = await readHostedWorkspaceRow(receipt.workspaceId);
  if (!workspace || workspace.ownerUserId !== input.actorUserId) {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
  return Object.freeze({ ok: true, value: await withWorkspaceDescription(workspace) });
}

export async function createHostedWorkspace(input: {
  readonly principal: NexoraPrincipal | null;
  readonly name: unknown;
  readonly kind: unknown;
  readonly description?: unknown;
  readonly operationId?: unknown;
}): Promise<HostedWorkspaceCommandResult<HostedWorkspace>> {
  if (!input.principal?.userId) return Object.freeze({ ok: false, outcome: "NOT_AUTHENTICATED" });
  const actorUserId = input.principal.userId;
  const name = assessHostedWorkspaceName(input.name);
  const description = assessHostedDescription(input.description);
  if (!name || !isManagerWorkspaceKind(input.kind) || !description.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  const operationId = input.operationId == null || input.operationId === ""
    ? null
    : assessHostedOperationId(input.operationId);
  if (input.operationId != null && input.operationId !== "" && !operationId) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  if (description.value != null && !(await hostedManagementSchemaPresent())) {
    return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  }
  if (operationId && !(await hostedManagementSchemaPresent())) {
    return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  }
  const kind: HostedWorkspaceKind = input.kind;
  const payloadHash = hostedOperationHash({ name, kind, description: description.value });
  try {
    if (operationId) {
      const replay = await replayHostedWorkspaceCreation({
        operationId,
        actorUserId,
        payloadHash,
      });
      if (replay) return replay;
    }
    let workspaceId = createHostedWorkspaceId();
    if (!isCustomerHostedWorkspaceId(workspaceId)) workspaceId = createHostedWorkspaceId();
    const createdAt = new Date().toISOString();
    if (operationId) {
      const db = await hostedWorkspaceDatabase();
      const created = await db.transaction(async (tx) => {
        const existing = await tx.query<{
          workspace_id: string;
          actor_user_id: string;
          payload_hash: string;
        }>(
          `SELECT workspace_id, actor_user_id, payload_hash
           FROM hosted_operation_receipt WHERE operation_id = $1`,
          [operationId],
        );
        const receipt = existing.rows[0];
        if (receipt) {
          if (receipt.actor_user_id !== actorUserId || receipt.payload_hash !== payloadHash) {
            return { conflict: true as const };
          }
          return { workspaceId: receipt.workspace_id };
        }
        await tx.query(
          `INSERT INTO hosted_workspace (workspace_id, owner_user_id, name, kind, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5)`,
          [workspaceId, actorUserId, name, kind, createdAt],
        );
        await insertHostedOwnerMembership({
          workspaceId,
          ownerUserId: actorUserId,
          createdAt,
          db: tx,
        });
        if (description.value != null) {
          await tx.query(
            `UPDATE hosted_workspace
             SET description = $1, metadata_revision = 1, updated_at = $2
             WHERE workspace_id = $3`,
            [description.value, createdAt, workspaceId],
          );
        }
        await tx.query(
          `INSERT INTO hosted_deck (
             workspace_id, deck_id, name, description, kind, status, revision, sort_order,
             created_by, updated_by, created_at, updated_at
           ) VALUES ($1, $2, $3, NULL, 'EXECUTIVE', 'ACTIVE', 1, 0, $4, $4, $5, $5)
           ON CONFLICT (workspace_id, deck_id) DO NOTHING`,
          [workspaceId, NEXORA_EXECUTIVE_DECK_ID, NEXORA_EXECUTIVE_DECK_NAME, actorUserId, createdAt],
        );
        await tx.query(
          `INSERT INTO hosted_operation_receipt (
             operation_id, workspace_id, actor_user_id, payload_hash, result_json, created_at
           ) VALUES ($1, $2, $3, $4, $5, $6)`,
          [operationId, workspaceId, actorUserId, payloadHash, JSON.stringify({ workspaceId }), createdAt],
        );
        return { workspaceId };
      });
      if ("conflict" in created) return Object.freeze({ ok: false, outcome: "CONFLICT" });
      const workspace = await readHostedWorkspaceRow(created.workspaceId);
      if (!workspace || workspace.ownerUserId !== actorUserId) {
        return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
      }
      return Object.freeze({ ok: true, value: await withWorkspaceDescription(workspace) });
    }
    const workspace = await insertHostedWorkspace({
      workspaceId,
      ownerUserId: actorUserId,
      name,
      kind,
      createdAt,
    });
    if (workspace.ownerUserId !== actorUserId) {
      return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
    }
    if (await hostedManagementSchemaPresent()) {
      if (description.value != null) {
        const stored = await writeWorkspaceDescription({
          workspaceId,
          description: description.value,
          expectedRevision: 0,
          updatedAt: createdAt,
        });
        if (!stored.ok) return Object.freeze({ ok: false, outcome: stored.outcome === "CONFLICT" ? "CONFLICT" : "UNAVAILABLE" });
      }
      await ensureHostedExecutiveDeck({
        workspaceId,
        actorUserId,
        createdAt,
      });
    }
    return Object.freeze({ ok: true, value: await withWorkspaceDescription(workspace) });
  } catch (error) {
    if (operationId) {
      const replay = await replayHostedWorkspaceCreation({
        operationId,
        actorUserId,
        payloadHash,
      }).catch(() => null);
      if (replay) return replay;
    }
    if (error instanceof HostedWorkspaceUnavailable) return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function listOwnedHostedWorkspaces(
  principal: NexoraPrincipal | null,
): Promise<HostedWorkspaceCommandResult<readonly HostedWorkspace[]>> {
  if (!principal?.userId) return Object.freeze({ ok: false, outcome: "NOT_AUTHENTICATED" });
  try {
    const listed = await listHostedWorkspaces(principal.userId);
    return Object.freeze({ ok: true, value: await Promise.all(listed.map((workspace) => withWorkspaceDescription(workspace))) });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}

export async function readAuthorizedHostedWorkspace(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
}): Promise<HostedWorkspaceCommandResult<HostedWorkspace>> {
  const authorization = await authorizeNexoraWorkspace(input);
  if (authorization.outcome !== "AUTHORIZED") return Object.freeze({ ok: false, outcome: authorization.outcome });
  return Object.freeze({ ok: true, value: await withWorkspaceDescription(authorization.workspace) });
}

export async function updateHostedWorkspaceDescription(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly description: unknown;
  readonly expectedRevision: unknown;
}): Promise<HostedWorkspaceCommandResult<HostedWorkspace>> {
  const authorization = await authorizeNexoraWorkspace({
    principal: input.principal,
    workspaceId: input.workspaceId,
  });
  if (authorization.outcome !== "AUTHORIZED") return Object.freeze({ ok: false, outcome: authorization.outcome });
  const description = assessHostedDescription(input.description);
  if (!description.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  if (input.expectedRevision != null && (typeof input.expectedRevision !== "number" || !Number.isInteger(input.expectedRevision) || input.expectedRevision < 0)) {
    return Object.freeze({ ok: false, outcome: "INVALID" });
  }
  try {
    const stored = await writeWorkspaceDescription({
      workspaceId: input.workspaceId,
      description: description.value,
      expectedRevision: typeof input.expectedRevision === "number" ? input.expectedRevision : null,
      updatedAt: new Date().toISOString(),
    });
    if (!stored.ok) {
      if (stored.outcome === "CONFLICT") return Object.freeze({ ok: false, outcome: "CONFLICT" });
      if (stored.outcome === "SCHEMA_UNAVAILABLE") return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
      return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
    }
    return Object.freeze({
      ok: true,
      value: Object.freeze({
        ...authorization.workspace,
        description: stored.value.description,
        metadataRevision: stored.value.metadataRevision,
      }),
    });
  } catch {
    return Object.freeze({ ok: false, outcome: "UNAVAILABLE" });
  }
}
