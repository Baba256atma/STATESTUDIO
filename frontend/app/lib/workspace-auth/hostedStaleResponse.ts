/**
 * NEM-HOST-02 — reject a hosted response that belongs to a previous account
 * or a previous workspace selection.
 */

export function hostedResponseStillCurrent(input: {
  readonly startedGeneration: number;
  readonly currentGeneration: number;
  readonly startedWorkspaceId: string;
  readonly currentWorkspaceId: string;
  readonly startedUserId: string | null;
  readonly currentUserId: string | null;
}): boolean {
  return input.startedGeneration === input.currentGeneration
    && input.startedWorkspaceId === input.currentWorkspaceId
    && input.startedUserId === input.currentUserId
    && input.currentUserId != null;
}
