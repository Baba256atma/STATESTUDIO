/**
 * NEM-MGT-02 — Management Path projection.
 * Traverses authoritative relationships. Does not persist a Path database.
 */

import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import {
  managementEntityKey,
  parseIndicatorAssignmentId,
  resolveManagementEntity,
  type ManagementEntityReference,
  type ManagementEntityResolution,
  type ManagementEntityType,
} from "./managementEntityReference.ts";
import {
  listManagementRelationships,
  type ManagementRelationship,
  type ManagementRelationshipType,
} from "./managementRelationshipProjection.ts";

export type ManagementPathDirection = "FORWARD" | "REVERSE" | "BIDIRECTIONAL";

export type ManagementPathQuery = Readonly<{
  subject: ManagementEntityReference;
  workspaceId: string;
  deckId: string;
  direction?: ManagementPathDirection;
  relationshipTypes?: readonly ManagementRelationshipType[];
  entityTypes?: readonly ManagementEntityType[];
  approvalStates?: readonly string[];
  includeArchived?: boolean;
  maxDepth?: number;
}>;

export type ManagementPathNode = Readonly<{
  reference: ManagementEntityReference;
  resolution: ManagementEntityResolution;
  depth: number;
}>;

export type ManagementPathResult = Readonly<{
  subject: ManagementEntityResolution;
  nodes: readonly ManagementPathNode[];
  relationships: readonly ManagementRelationship[];
  unresolved: readonly ManagementRelationship[];
  limitations: readonly string[];
}>;

const LIFECYCLE_ENDS: Readonly<Record<ManagementRelationshipType, Readonly<{
  upstream: "source" | "target";
  downstream: "source" | "target";
}>>> = Object.freeze({
  OBJECT_RESPONSIBLE_FOR_INDICATOR: Object.freeze({ upstream: "source", downstream: "target" }),
  GOAL_MEASURED_BY_INDICATOR: Object.freeze({ upstream: "source", downstream: "target" }),
  INDICATOR_ASSIGNMENT_REFERENCES_DEFINITION: Object.freeze({ upstream: "source", downstream: "target" }),
  OBJECT_CONTRIBUTES_TO_GOAL: Object.freeze({ upstream: "source", downstream: "target" }),
  PROBLEM_AFFECTS_OBJECT: Object.freeze({ upstream: "target", downstream: "source" }),
  PROBLEM_THREATENS_GOAL: Object.freeze({ upstream: "target", downstream: "source" }),
  PROBLEM_EVIDENCED_BY_INDICATOR: Object.freeze({ upstream: "target", downstream: "source" }),
  INVESTIGATION_INVESTIGATES_PROBLEM: Object.freeze({ upstream: "target", downstream: "source" }),
  ANALYSIS_SUPPORTS_INVESTIGATION: Object.freeze({ upstream: "target", downstream: "source" }),
  SCENARIO_SUPPORTS_GOAL: Object.freeze({ upstream: "target", downstream: "source" }),
  SCENARIO_ORIGINATES_FROM_INVESTIGATION: Object.freeze({ upstream: "target", downstream: "source" }),
  DECISION_SELECTS_SCENARIO: Object.freeze({ upstream: "target", downstream: "source" }),
  EXECUTION_AUTHORIZED_BY_DECISION: Object.freeze({ upstream: "target", downstream: "source" }),
  EXECUTION_TARGETS_OBJECT: Object.freeze({ upstream: "target", downstream: "source" }),
  EXECUTION_CONTAINS_ACTION: Object.freeze({ upstream: "source", downstream: "target" }),
  ACTION_ASSIGNED_TO_OBJECT: Object.freeze({ upstream: "target", downstream: "source" }),
  ACTION_IMPLEMENTS_DECISION: Object.freeze({ upstream: "target", downstream: "source" }),
  RESULT_EVALUATES_EXECUTION: Object.freeze({ upstream: "target", downstream: "source" }),
  RESULT_MEASURES_INDICATOR: Object.freeze({ upstream: "target", downstream: "source" }),
  RESULT_EVALUATES_GOAL: Object.freeze({ upstream: "target", downstream: "source" }),
  EVIDENCE_SUPPORTS_RECORD: Object.freeze({ upstream: "source", downstream: "target" }),
});

function neighbors(
  current: ManagementEntityReference,
  relationships: readonly ManagementRelationship[],
  direction: ManagementPathDirection,
): readonly { relationship: ManagementRelationship; next: ManagementEntityReference }[] {
  const key = managementEntityKey(current);
  const hits: { relationship: ManagementRelationship; next: ManagementEntityReference }[] = [];
  for (const relationship of relationships) {
    const ends = LIFECYCLE_ENDS[relationship.relationshipType];
    const upstream = relationship[ends.upstream];
    const downstream = relationship[ends.downstream];
    const upstreamKey = managementEntityKey(upstream);
    const downstreamKey = managementEntityKey(downstream);
    if (direction !== "REVERSE" && upstreamKey === key) hits.push({ relationship, next: downstream });
    if (direction !== "FORWARD" && downstreamKey === key) hits.push({ relationship, next: upstream });
  }
  const unique = new Map<string, { relationship: ManagementRelationship; next: ManagementEntityReference }>();
  for (const hit of hits) unique.set(`${hit.relationship.relationshipId}:${managementEntityKey(hit.next)}`, hit);
  return [...unique.values()];
}

export function queryManagementPath(input: ManagementPathQuery): ManagementPathResult {
  const direction = input.direction ?? "BIDIRECTIONAL";
  const maxDepth = Math.max(1, Math.min(input.maxDepth ?? 6, 8));
  const subject = resolveManagementEntity({
    entityType: input.subject.entityType,
    canonicalId: input.subject.canonicalId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
  });
  const limitations: string[] = [];
  if (subject.status !== "resolved") limitations.push(subject.reason);
  if (input.subject.workspaceId !== input.workspaceId) {
    limitations.push("Subject Workspace does not match the query Workspace.");
  }

  const all = listManagementRelationships({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    includeArchived: input.includeArchived === true,
  })
    .filter((relationship) => relationship.workspaceId === input.workspaceId)
    .filter((relationship) => input.relationshipTypes == null || input.relationshipTypes.includes(relationship.relationshipType))
    .filter((relationship) => input.approvalStates == null || input.approvalStates.includes(relationship.approvalState));

  const nodes = new Map<string, ManagementPathNode>();
  const used = new Map<string, ManagementRelationship>();
  const queue: { reference: ManagementEntityReference; depth: number }[] = [{ reference: input.subject, depth: 0 }];
  nodes.set(managementEntityKey(input.subject), Object.freeze({ reference: input.subject, resolution: subject, depth: 0 }));

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.depth >= maxDepth) continue;
    for (const hit of neighbors(current.reference, all, direction)) {
      used.set(hit.relationship.relationshipId, hit.relationship);
      if (input.entityTypes && !input.entityTypes.includes(hit.next.entityType) && managementEntityKey(hit.next) !== managementEntityKey(input.subject)) {
        continue;
      }
      if (
        hit.next.entityType === "GOAL"
        && hit.next.canonicalId !== input.subject.canonicalId
        && input.subject.entityType !== "OBJECT"
        && hit.relationship.relationshipType !== "PROBLEM_THREATENS_GOAL"
        && hit.relationship.relationshipType !== "SCENARIO_SUPPORTS_GOAL"
        && hit.relationship.relationshipType !== "RESULT_EVALUATES_GOAL"
        && hit.relationship.relationshipType !== "GOAL_MEASURED_BY_INDICATOR"
      ) {
        continue;
      }
      if (input.subject.entityType === "GOAL" && hit.next.entityType === "GOAL" && hit.next.canonicalId !== input.subject.canonicalId) {
        continue;
      }
      if (input.subject.entityType === "GOAL" && hit.next.entityType === "INDICATOR_ASSIGNMENT") {
        const parsed = parseIndicatorAssignmentId(hit.next.canonicalId);
        const link = listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })
          .find((entry) => entry.relationshipId === hit.next.canonicalId || (parsed?.goalId != null && entry.goalId === parsed.goalId && entry.canonicalObjectId === parsed.canonicalObjectId && entry.kpiId === parsed.kpiId));
        if (link && link.goalId !== input.subject.canonicalId) continue;
      }
      if (
        current.reference.entityType === "INDICATOR_DEFINITION"
        && hit.next.entityType === "INDICATOR_ASSIGNMENT"
        && input.subject.entityType !== "INDICATOR_DEFINITION"
        && input.subject.entityType !== "INDICATOR_ASSIGNMENT"
      ) {
        continue;
      }
      if (
        current.reference.entityType === "INDICATOR_DEFINITION"
        && hit.next.entityType === "PROBLEM"
        && input.subject.entityType === "GOAL"
      ) {
        continue;
      }
      if (input.subject.entityType === "GOAL" && hit.next.entityType === "PROBLEM") {
        const threatensSubject = all.some((relationship) =>
          relationship.relationshipType === "PROBLEM_THREATENS_GOAL"
          && relationship.source.canonicalId === hit.next.canonicalId
          && relationship.target.canonicalId === input.subject.canonicalId);
        if (!threatensSubject) continue;
      }
      const key = managementEntityKey(hit.next);
      if (nodes.has(key)) continue;
      const resolution = resolveManagementEntity({
        entityType: hit.next.entityType,
        canonicalId: hit.next.canonicalId,
        workspaceId: input.workspaceId,
        deckId: input.deckId,
      });
      if (!input.includeArchived && resolution.status === "resolved" && resolution.archived && key !== managementEntityKey(input.subject)) {
        nodes.set(key, Object.freeze({ reference: hit.next, resolution, depth: current.depth + 1 }));
        continue;
      }
      nodes.set(key, Object.freeze({ reference: hit.next, resolution, depth: current.depth + 1 }));
      queue.push({ reference: hit.next, depth: current.depth + 1 });
    }
  }

  const relationships = [...used.values()].sort((left, right) => left.relationshipId.localeCompare(right.relationshipId));
  const unresolved = relationships.filter((entry) => entry.unresolved);
  if (unresolved.length > 0) limitations.push("One or more relationships could not be fully resolved.");
  limitations.push("Strategy records remain unavailable. Action and Result records are projected from the execution lifecycle stores.");
  limitations.push("CC:10 / CC:11 records are alternative representations and are not merged by name.");

  return Object.freeze({
    subject,
    nodes: Object.freeze([...nodes.values()].sort((left, right) =>
      left.depth - right.depth || managementEntityKey(left.reference).localeCompare(managementEntityKey(right.reference)))),
    relationships: Object.freeze(relationships),
    unresolved: Object.freeze(unresolved),
    limitations: Object.freeze(limitations),
  });
}
