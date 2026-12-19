/**
 * HOSTED-MVP:2 — the only workspace authorization authority.
 *
 * A caller-supplied workspace id is not ownership.
 */

import type { NexoraPrincipal } from "@/app/lib/auth/nexoraPrincipal.ts";

import type { HostedWorkspace } from "./hostedWorkspaceRecord.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";
import { readHostedMembership } from "./hostedWorkspaceMembership.ts";
import { HostedWorkspaceUnavailable, readHostedWorkspaceRow } from "./hostedWorkspaceStore.ts";

export type HostedWorkspaceCapability =
  | "WORKSPACE_READ"
  | "WORKSPACE_DELETE"
  | "DATASET"
  | "SCENE"
  | "DECISION"
  | "EXECUTION"
  | "ADVISOR";

export type WorkspaceAuthorization =
  | Readonly<{
      outcome: "AUTHORIZED";
      workspace: HostedWorkspace;
      actorUserId: string;
      role: "OWNER";
    }>
  | Readonly<{ outcome: "NOT_AUTHENTICATED" }>
  | Readonly<{ outcome: "NOT_AUTHORIZED" }>
  | Readonly<{ outcome: "WORKSPACE_NOT_FOUND" }>
  | Readonly<{ outcome: "UNAVAILABLE" }>;

/**
 * Only OWNER currently receives hosted customer permissions.
 * Other stored roles stay inactive until a later phase grants them explicitly.
 */
export function hostedRoleAllows(
  role: string,
  capability: HostedWorkspaceCapability,
): boolean {
  return role === "OWNER" && capability.length > 0;
}

export async function authorizeNexoraWorkspace(input: {
  readonly principal: NexoraPrincipal | null;
  readonly workspaceId: string;
  readonly capability?: HostedWorkspaceCapability;
}): Promise<WorkspaceAuthorization> {
  if (!input.principal?.userId) return Object.freeze({ outcome: "NOT_AUTHENTICATED" });
  if (!isCustomerHostedWorkspaceId(input.workspaceId)) {
    return Object.freeze({ outcome: "WORKSPACE_NOT_FOUND" });
  }
  try {
    const workspace = await readHostedWorkspaceRow(input.workspaceId);
    if (!workspace) return Object.freeze({ outcome: "WORKSPACE_NOT_FOUND" });
    const capability = input.capability ?? "WORKSPACE_READ";
    if (workspace.ownerUserId === input.principal.userId && hostedRoleAllows("OWNER", capability)) {
      return Object.freeze({
        outcome: "AUTHORIZED",
        workspace,
        actorUserId: input.principal.userId,
        role: "OWNER",
      });
    }
    // Read membership so a lookup failure cannot become access.
    // Non-owner roles stay unauthorized until a later phase grants them.
    await readHostedMembership(input.workspaceId, input.principal.userId);
    return Object.freeze({ outcome: "NOT_AUTHORIZED" });
  } catch (error) {
    if (error instanceof HostedWorkspaceUnavailable) return Object.freeze({ outcome: "UNAVAILABLE" });
    return Object.freeze({ outcome: "UNAVAILABLE" });
  }
}

export function logWorkspaceAuthorization(input: {
  readonly route: string;
  readonly outcome: WorkspaceAuthorization["outcome"] | "INVALID";
  readonly userId: string | null;
  readonly workspaceId: string | null;
}): void {
  console.info(
    `nexora_workspace_auth route=${input.route} outcome=${input.outcome} user=${input.userId ?? "anonymous"} workspace=${input.workspaceId ?? "none"}`,
  );
}
