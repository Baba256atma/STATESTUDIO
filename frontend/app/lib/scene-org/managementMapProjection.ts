/**
 * NEM-MGT-03 — Intelligent Management Map projection.
 * Visualizes NEM-MGT-02 path results. Does not persist nodes or overwrite Scene layouts.
 */

import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { listActiveDeckGoalKpiRelationships } from "./deckGoalKpiRelationship.ts";
import { queryManagementPath, type ManagementPathDirection } from "./managementPathQuery.ts";
import {
  managementEntityKey,
  parseIndicatorAssignmentId,
  type ManagementEntityReference,
  type ManagementEntityType,
} from "./managementEntityReference.ts";
import type { ManagementRelationship, ManagementRelationshipType } from "./managementRelationshipProjection.ts";

export const MANAGEMENT_MAP_NOTICE =
  "Management Map is a contextual projection of authoritative relationships. Proposed or hypothetical links are not confirmed facts." as const;

export const MANAGEMENT_RELATIONSHIP_LABELS: Readonly<Record<ManagementRelationshipType, string>> = Object.freeze({
  OBJECT_RESPONSIBLE_FOR_INDICATOR: "Measured by",
  GOAL_MEASURED_BY_INDICATOR: "Measured by",
  INDICATOR_ASSIGNMENT_REFERENCES_DEFINITION: "References",
  OBJECT_CONTRIBUTES_TO_GOAL: "Supports",
  PROBLEM_AFFECTS_OBJECT: "Affects",
  PROBLEM_THREATENS_GOAL: "Affects",
  PROBLEM_EVIDENCED_BY_INDICATOR: "Evidenced by",
  INVESTIGATION_INVESTIGATES_PROBLEM: "Investigated by",
  ANALYSIS_SUPPORTS_INVESTIGATION: "Supports",
  SCENARIO_SUPPORTS_GOAL: "Supports",
  SCENARIO_ORIGINATES_FROM_INVESTIGATION: "Addresses",
  DECISION_SELECTS_SCENARIO: "Selected by",
  EXECUTION_AUTHORIZED_BY_DECISION: "Authorizes",
  EXECUTION_TARGETS_OBJECT: "Targets",
  EXECUTION_CONTAINS_ACTION: "Contains",
  ACTION_ASSIGNED_TO_OBJECT: "Assigned to",
  ACTION_IMPLEMENTS_DECISION: "Implements",
  RESULT_EVALUATES_EXECUTION: "Evaluates",
  RESULT_MEASURES_INDICATOR: "Measures",
  RESULT_EVALUATES_GOAL: "Evaluates",
  EVIDENCE_SUPPORTS_RECORD: "Evidenced by",
});

export type ManagementMapNode = Readonly<{
  id: string;
  entityType: ManagementEntityType;
  canonicalId: string;
  label: string;
  lifecycleStatus: string | null;
  archived: boolean;
  unresolved: boolean;
  depth: number;
  x: number;
  y: number;
}>;

export type ManagementMapEdge = Readonly<{
  relationshipId: string;
  relationshipType: ManagementRelationshipType;
  label: string;
  sourceId: string;
  targetId: string;
  approvalState: string;
  provenance: ManagementRelationship["provenance"];
  unresolved: boolean;
  evidenceReady: boolean;
}>;

export type ManagementMapProjection = Readonly<{
  notice: string;
  direction: ManagementPathDirection;
  subjectId: string | null;
  nodes: readonly ManagementMapNode[];
  edges: readonly ManagementMapEdge[];
  unresolvedCount: number;
  limitations: readonly string[];
}>;

function managerFacingMapLabel(
  entityType: ManagementEntityType,
  canonicalId: string,
  fallback: string,
  workspaceId: string,
  deckId: string,
): string {
  if (entityType !== "INDICATOR_ASSIGNMENT") return fallback;
  const parsed = parseIndicatorAssignmentId(canonicalId);
  const relationship = listActiveDeckGoalKpiRelationships({ workspaceId, deckId })
    .find((entry) => entry.relationshipId === canonicalId);
  const kpiId = parsed?.kpiId
    ?? relationship?.kpiId
    ?? (fallback.includes(" · ") ? fallback.split(" · ")[0] : null)
    ?? (fallback.startsWith("kpi.") ? fallback : null);
  if (!kpiId) return fallback;
  const name = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId)?.name ?? fallback;
  const classification = relationship?.assignment.classification
    ?? (fallback.includes(" · ") ? fallback.split(" · ")[1] : null);
  return classification ? `${name} · ${classification}` : name;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function place(index: number, count: number, radius: number): Readonly<{ x: number; y: number }> {
  if (count <= 0) return Object.freeze({ x: 0, y: 0 });
  const angle = (-Math.PI / 2) + ((Math.PI * 2 * index) / count);
  return Object.freeze({ x: round(Math.cos(angle) * radius), y: round(Math.sin(angle) * radius) });
}

export function projectManagementMap(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly subject: ManagementEntityReference;
  readonly direction?: ManagementPathDirection;
  readonly entityTypes?: readonly ManagementEntityType[];
  readonly relationshipTypes?: readonly ManagementRelationshipType[];
  readonly maxDepth?: number;
  readonly includeArchived?: boolean;
}): ManagementMapProjection {
  const direction = input.direction ?? "BIDIRECTIONAL";
  const path = queryManagementPath({
    subject: input.subject,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    direction,
    entityTypes: input.entityTypes,
    relationshipTypes: input.relationshipTypes,
    maxDepth: input.maxDepth ?? 3,
    includeArchived: input.includeArchived === true,
  });
  const subjectKey = managementEntityKey(input.subject);
  const byDepth = new Map<number, typeof path.nodes[number][]>();
  for (const node of path.nodes) {
    const depth = node.depth;
    const bucket = byDepth.get(depth) ?? [];
    bucket.push(node);
    byDepth.set(depth, bucket);
  }
  const nodes: ManagementMapNode[] = [];
  for (const [depth, members] of [...byDepth.entries()].sort((left, right) => left[0] - right[0])) {
    members.forEach((node, index) => {
      const key = managementEntityKey(node.reference);
      const position = depth === 0 ? { x: 0, y: 0 } : place(index, members.length, 96 + depth * 78);
      const resolved = node.resolution.status === "resolved" ? node.resolution : null;
      nodes.push(Object.freeze({
        id: key,
        entityType: node.reference.entityType,
        canonicalId: node.reference.canonicalId,
        label: managerFacingMapLabel(
          node.reference.entityType,
          node.reference.canonicalId,
          resolved?.label ?? node.reference.canonicalId,
          input.workspaceId,
          input.deckId,
        ),
        lifecycleStatus: resolved?.lifecycleStatus ?? null,
        archived: resolved?.archived === true,
        unresolved: node.resolution.status !== "resolved",
        depth,
        x: position.x,
        y: position.y,
      }));
    });
  }
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = path.relationships.flatMap((relationship) => {
    const sourceId = managementEntityKey(relationship.source);
    const targetId = managementEntityKey(relationship.target);
    if (!nodeIds.has(sourceId) || !nodeIds.has(targetId)) return [];
    return [Object.freeze({
      relationshipId: relationship.relationshipId,
      relationshipType: relationship.relationshipType,
      label: MANAGEMENT_RELATIONSHIP_LABELS[relationship.relationshipType],
      sourceId,
      targetId,
      approvalState: relationship.approvalState,
      provenance: relationship.provenance,
      unresolved: relationship.unresolved,
      evidenceReady: relationship.evidenceRefs.length > 0,
    })];
  });
  return Object.freeze({
    notice: MANAGEMENT_MAP_NOTICE,
    direction,
    subjectId: path.subject.status === "resolved" ? subjectKey : null,
    nodes: Object.freeze(nodes),
    edges: Object.freeze(edges),
    unresolvedCount: path.unresolved.length,
    limitations: path.limitations,
  });
}
