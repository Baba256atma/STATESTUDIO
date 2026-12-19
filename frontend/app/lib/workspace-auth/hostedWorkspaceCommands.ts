/**
 * HOSTED-MVP:2 — create and read hosted workspaces.
 *
 * ownerUserId always comes from the authenticated principal.
 */

import { randomBytes } from "node:crypto";

import type { NexoraPrincipal } from "@/app/lib/auth/nexoraPrincipal.ts";
import { isManagerWorkspaceKind } from "@/app/lib/workspace/workspaceRegistryContract.ts";

import { authorizeNexoraWorkspace, type WorkspaceAuthorization } from "./authorizeNexoraWorkspace.ts";
import {
  assessHostedDescription,
  ensureHostedExecutiveDeck,
  hostedManagementSchemaPresent,
  withWorkspaceDescription,
  writeWorkspaceDescription,
} from "./hostedManagementPersistence.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";
import type { HostedWorkspace, HostedWorkspaceKind } from "./hostedWorkspaceRecord.ts";
import { HostedWorkspaceUnavailable, insertHostedWorkspace, listHostedWorkspaces } from "./hostedWorkspaceStore.ts";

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

export async function createHostedWorkspace(input: {
  readonly principal: NexoraPrincipal | null;
  readonly name: unknown;
  readonly kind: unknown;
  readonly description?: unknown;
}): Promise<HostedWorkspaceCommandResult<HostedWorkspace>> {
  if (!input.principal?.userId) return Object.freeze({ ok: false, outcome: "NOT_AUTHENTICATED" });
  const name = assessHostedWorkspaceName(input.name);
  const description = assessHostedDescription(input.description);
  if (!name || !isManagerWorkspaceKind(input.kind) || !description.ok) return Object.freeze({ ok: false, outcome: "INVALID" });
  if (description.value != null && !(await hostedManagementSchemaPresent())) {
    return Object.freeze({ ok: false, outcome: "SCHEMA_UNAVAILABLE" });
  }
  const kind: HostedWorkspaceKind = input.kind;
  try {
    let workspaceId = createHostedWorkspaceId();
    if (!isCustomerHostedWorkspaceId(workspaceId)) workspaceId = createHostedWorkspaceId();
    const createdAt = new Date().toISOString();
    const workspace = await insertHostedWorkspace({
      workspaceId,
      ownerUserId: input.principal.userId,
      name,
      kind,
      createdAt,
    });
    if (workspace.ownerUserId !== input.principal.userId) {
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
        actorUserId: input.principal.userId,
        createdAt,
      });
    }
    return Object.freeze({ ok: true, value: await withWorkspaceDescription(workspace) });
  } catch (error) {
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
