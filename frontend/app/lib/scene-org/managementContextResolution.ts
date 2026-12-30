/**
 * NEM-MGT-02 — selected-entity management context.
 * Read-only. Does not create a competing UI context store.
 */

import { listManagementEvents } from "./managementEventProjection.ts";
import { queryManagementPath } from "./managementPathQuery.ts";
import { traceManagementRecord } from "./managementTraceability.ts";
import type { ManagementEntityReference, ManagementEntityType } from "./managementEntityReference.ts";

export function resolveManagementContext(input: {
  readonly entityType: ManagementEntityType;
  readonly canonicalId: string;
  readonly workspaceId: string;
  readonly deckId: string;
}) {
  const subject: ManagementEntityReference = Object.freeze({
    entityType: input.entityType,
    canonicalId: input.canonicalId,
    authorityDomain: "unavailable",
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  const path = queryManagementPath({
    subject,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    direction: "BIDIRECTIONAL",
    includeArchived: true,
  });
  const related = (entityType: ManagementEntityType) =>
    path.nodes.filter((node) => node.reference.entityType === entityType).map((node) => node.reference);
  return Object.freeze({
    subject: path.subject,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    objects: Object.freeze(related("OBJECT")),
    goals: Object.freeze(related("GOAL")),
    indicatorAssignments: Object.freeze(related("INDICATOR_ASSIGNMENT")),
    problems: Object.freeze(related("PROBLEM")),
    investigations: Object.freeze(related("INVESTIGATION")),
    analysis: Object.freeze(related("ANALYSIS")),
    scenarios: Object.freeze(related("SCENARIO")),
    decisions: Object.freeze(related("DECISION")),
    executionPlans: Object.freeze(related("EXECUTION_PLAN")),
    actions: Object.freeze(related("ACTION")),
    results: Object.freeze(related("RESULT")),
    evidence: Object.freeze(related("EVIDENCE")),
    events: listManagementEvents({ workspaceId: input.workspaceId, deckId: input.deckId })
      .filter((event) => path.nodes.some((node) => node.reference.canonicalId === event.entityId)),
    trace: traceManagementRecord({ subject, workspaceId: input.workspaceId, deckId: input.deckId }),
    limitations: path.limitations,
  });
}
