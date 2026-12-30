/**
 * NEM-MGT-04 — Interactive Management Timeline projection.
 * Uses Historical Truth events and planned Action due dates.
 * Does not persist a second event store or replace analytical time series.
 */

import { listManagementActions, evaluateActionSchedule } from "./canonicalManagementAction.ts";
import { listExecutionPlans } from "./canonicalDecisionDomain.ts";
import { listManagementEvents, type ManagementEvent } from "./managementEventProjection.ts";
import { resolveManagementEntity, type ManagementEntityType } from "./managementEntityReference.ts";
import { queryManagementPath } from "./managementPathQuery.ts";

export type TimelineHorizon = "PAST" | "PRESENT" | "FUTURE";

export type ManagementTimelineItem = Readonly<{
  id: string;
  title: string;
  eventType: string;
  timestamp: string | null;
  horizon: TimelineHorizon;
  actor: string | null;
  entityType: string;
  entityId: string;
  subjectLabel: string;
  previousState: string | null;
  newState: string | null;
  provenance: "RECORDED" | "RECONSTRUCTED" | "PLANNED";
  evidenceRefs: readonly string[];
  overdue: boolean;
}>;

function todayIso(now?: string): string {
  return (now ?? new Date().toISOString()).slice(0, 10);
}

function horizonFor(timestamp: string | null, today: string, planned: boolean): TimelineHorizon {
  if (planned) return "FUTURE";
  if (!timestamp) return "PRESENT";
  const day = timestamp.slice(0, 10);
  if (day < today) return "PAST";
  if (day === today) return "PRESENT";
  return "FUTURE";
}

export function projectManagementTimeline(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly entityType?: string | null;
  readonly canonicalId?: string | null;
  readonly eventType?: string | null;
  readonly from?: string | null;
  readonly to?: string | null;
  readonly now?: string;
}): readonly ManagementTimelineItem[] {
  const today = todayIso(input.now);
  const events = listManagementEvents({ workspaceId: input.workspaceId, deckId: input.deckId });
  const items: ManagementTimelineItem[] = events.map((entry: ManagementEvent) => {
    const resolved = resolveManagementEntity({
      entityType: entry.entityType as never,
      canonicalId: entry.entityId,
      workspaceId: input.workspaceId,
      deckId: input.deckId,
    });
    return Object.freeze({
      id: entry.eventId,
      title: entry.eventType.replaceAll("_", " "),
      eventType: entry.eventType,
      timestamp: entry.timestamp,
      horizon: horizonFor(entry.timestamp, today, false),
      actor: entry.actor,
      entityType: entry.entityType,
      entityId: entry.entityId,
      subjectLabel: resolved.status === "resolved" ? resolved.label : "Referenced record is unavailable.",
      previousState: entry.previousState,
      newState: entry.newState,
      provenance: entry.provenance,
      evidenceRefs: entry.evidenceRefs,
      overdue: false,
    });
  });

  for (const action of listManagementActions(input.workspaceId, input.deckId)) {
    if (!action.dueDate || action.lifecycleStatus === "COMPLETED" || action.lifecycleStatus === "CANCELLED") continue;
    const schedule = evaluateActionSchedule(action, today);
    items.push(Object.freeze({
      id: `planned:action-due:${action.actionId}:${action.dueDate}`,
      title: `Action due · ${action.title}`,
      eventType: "ACTION_DUE",
      timestamp: `${action.dueDate}T00:00:00.000Z`,
      horizon: "FUTURE",
      actor: action.assignedPerson,
      entityType: "ACTION",
      entityId: action.actionId,
      subjectLabel: action.title,
      previousState: null,
      newState: action.lifecycleStatus,
      provenance: "PLANNED",
      evidenceRefs: action.evidenceRefs,
      overdue: schedule === "OVERDUE",
    }));
  }

  for (const plan of listExecutionPlans(input.workspaceId, input.deckId)) {
    if (!plan.targetCompletionDate || plan.lifecycleStatus === "COMPLETED" || plan.lifecycleStatus === "CANCELLED" || plan.lifecycleStatus === "ARCHIVED" || plan.lifecycleStatus === "DELETED") continue;
    items.push(Object.freeze({
      id: `planned:plan-due:${plan.planId}:${plan.targetCompletionDate}`,
      title: `Execution Plan review · ${plan.name}`,
      eventType: "EXECUTION_PLAN_DUE",
      timestamp: `${plan.targetCompletionDate}T00:00:00.000Z`,
      horizon: "FUTURE",
      actor: plan.responsiblePerson,
      entityType: "EXECUTION_PLAN",
      entityId: plan.planId,
      subjectLabel: plan.name,
      previousState: null,
      newState: plan.lifecycleStatus,
      provenance: "PLANNED",
      evidenceRefs: Object.freeze([]),
      overdue: plan.targetCompletionDate < today,
    }));
  }

  const relatedIds = new Set<string>();
  if (input.canonicalId) {
    relatedIds.add(input.canonicalId);
    if (input.entityType) {
      const path = queryManagementPath({
        subject: {
          entityType: input.entityType as ManagementEntityType,
          canonicalId: input.canonicalId,
          authorityDomain: "unavailable",
          workspaceId: input.workspaceId,
          deckId: input.deckId,
        },
        workspaceId: input.workspaceId,
        deckId: input.deckId,
        direction: "BIDIRECTIONAL",
        includeArchived: true,
      });
      for (const node of path.nodes) relatedIds.add(node.reference.canonicalId);
    }
  }

  return Object.freeze(items
    .filter((item) => relatedIds.size === 0 || relatedIds.has(item.entityId) || (input.entityType == null && input.canonicalId == null))
    .filter((item) => relatedIds.size > 0 || input.entityType == null || item.entityType === input.entityType)
    .filter((item) => input.eventType == null || item.eventType === input.eventType)
    .filter((item) => input.from == null || (item.timestamp != null && item.timestamp.slice(0, 10) >= input.from))
    .filter((item) => input.to == null || (item.timestamp != null && item.timestamp.slice(0, 10) <= input.to))
    .sort((left, right) => {
      if (left.timestamp == null && right.timestamp == null) return left.id.localeCompare(right.id);
      if (left.timestamp == null) return 1;
      if (right.timestamp == null) return -1;
      return left.timestamp.localeCompare(right.timestamp) || left.id.localeCompare(right.id);
    }));
}
