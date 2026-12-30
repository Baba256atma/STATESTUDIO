/**
 * NEM-MGT-FINAL-R — resolve the authorizing actor for Decision approval.
 * Hosted identity comes from the signed-in account. Local mode records the
 * limitation when no verified local actor exists. Client-supplied names are not trusted.
 */

import { hostedAccountStorageUserId, nexoraHostedBrowserPersistenceActive } from "../workspace-auth/hostedAccountStorage.ts";

export type ManagementApprovalActor = Readonly<{
  actorId: string | null;
  limitation: string | null;
}>;

export function resolveManagementApprovalActor(): ManagementApprovalActor {
  if (nexoraHostedBrowserPersistenceActive()) {
    const actorId = hostedAccountStorageUserId();
    if (actorId) return Object.freeze({ actorId, limitation: null });
    return Object.freeze({
      actorId: null,
      limitation: "Hosted approving actor identity is unavailable.",
    });
  }
  return Object.freeze({
    actorId: null,
    limitation: "Local mode has no verified actor identity.",
  });
}

export function presentDecisionApprover(actorId: string | null | undefined): string {
  return actorId && actorId.trim() ? actorId.trim() : "Approver not recorded.";
}
