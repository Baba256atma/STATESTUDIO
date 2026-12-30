/**
 * NEM-MGT-03 / NEM-IND-02 — Performance Solar projection.
 * Rings group approved contextual classifications. They are not a quota.
 * Does not create indicators or replace Organizational Solar.
 */

import { listContextualIndicatorCards, type ContextualIndicatorCard, type ExecutiveManagementSubject } from "./executiveManagementSubject.ts";
import { resolveManagementContext } from "./managementContextResolution.ts";

export const PERFORMANCE_SOLAR_NOTICE =
  "Performance Solar groups Indicator Assignments by approved contextual classification. Ring order is the selected framework, not a ranking of importance." as const;

export const PERFORMANCE_SOLAR_RINGS = Object.freeze([
  { ringId: "KPI", label: "KPI", classification: "KPI" },
  { ringId: "PI", label: "PI", classification: "PI" },
  { ringId: "RI", label: "RI", classification: "RI" },
  { ringId: "KRI", label: "KRI", classification: "KRI" },
] as const);

export type PerformanceSolarNode = Readonly<{
  assignmentId: string;
  name: string;
  classification: string;
  performanceStatus: ContextualIndicatorCard["performanceStatus"];
  approved: boolean;
  x: number;
  y: number;
  ringId: string;
}>;

export type PerformanceSolarProjection = Readonly<{
  notice: string;
  supported: boolean;
  limitation: string | null;
  center: Readonly<{ label: string; entityType: string; canonicalId: string }> | null;
  rings: readonly Readonly<{
    ringId: string;
    label: string;
    radius: number;
    assignmentIds: readonly string[];
  }>[];
  unclassified: readonly ContextualIndicatorCard[];
  nodes: readonly PerformanceSolarNode[];
  cards: readonly ContextualIndicatorCard[];
}>;

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function place(index: number, count: number, radius: number): Readonly<{ x: number; y: number }> {
  if (count <= 0) return Object.freeze({ x: 0, y: 0 });
  const angle = (-Math.PI / 2) + ((Math.PI * 2 * index) / Math.max(count, 1));
  return Object.freeze({ x: round(Math.cos(angle) * radius), y: round(Math.sin(angle) * radius) });
}

export function projectPerformanceSolar(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly subject: ExecutiveManagementSubject | null;
}): PerformanceSolarProjection {
  if (!input.subject) {
    return Object.freeze({
      notice: PERFORMANCE_SOLAR_NOTICE,
      supported: false,
      limitation: "Select an Object, Goal, or Problem to view Performance Solar.",
      center: null,
      rings: Object.freeze([]),
      unclassified: Object.freeze([]),
      nodes: Object.freeze([]),
      cards: Object.freeze([]),
    });
  }
  if (input.subject.entityType === "PROBLEM") {
    const context = resolveManagementContext({
      entityType: "PROBLEM",
      canonicalId: input.subject.canonicalId,
      workspaceId: input.workspaceId,
      deckId: input.deckId,
    });
    if (context.indicatorAssignments.length === 0) {
      return Object.freeze({
        notice: PERFORMANCE_SOLAR_NOTICE,
        supported: false,
        limitation: "This Problem has no verified Indicator relationships.",
        center: Object.freeze({
          label: input.subject.label,
          entityType: input.subject.entityType,
          canonicalId: input.subject.canonicalId,
        }),
        rings: Object.freeze([]),
        unclassified: Object.freeze([]),
        nodes: Object.freeze([]),
        cards: Object.freeze([]),
      });
    }
  } else if (input.subject.entityType !== "OBJECT" && input.subject.entityType !== "GOAL" && input.subject.entityType !== "INDICATOR_ASSIGNMENT") {
    return Object.freeze({
      notice: PERFORMANCE_SOLAR_NOTICE,
      supported: false,
      limitation: "Performance Solar is available for an Object, Goal, or Problem with verified Indicator relationships.",
      center: Object.freeze({
        label: input.subject.label,
        entityType: input.subject.entityType,
        canonicalId: input.subject.canonicalId,
      }),
      rings: Object.freeze([]),
      unclassified: Object.freeze([]),
      nodes: Object.freeze([]),
      cards: Object.freeze([]),
    });
  }

  const cards = listContextualIndicatorCards({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    subject: input.subject,
  });
  const approved = cards.filter((card) => card.approved);
  const unclassified = approved.filter((card) => card.classificationDisplay === "UNCLASSIFIED");
  const rings = PERFORMANCE_SOLAR_RINGS.map((ring, index) => {
    const members = approved.filter((card) => card.classificationDisplay === ring.classification);
    return Object.freeze({
      ringId: ring.ringId,
      label: ring.label,
      radius: 70 + index * 48,
      assignmentIds: Object.freeze(members.map((card) => card.assignmentId)),
    });
  });
  const nodes: PerformanceSolarNode[] = [];
  for (const ring of rings) {
    const members = approved.filter((card) => ring.assignmentIds.includes(card.assignmentId));
    members.forEach((card, index) => {
      const position = place(index, members.length, ring.radius);
      nodes.push(Object.freeze({
        assignmentId: card.assignmentId,
        name: card.name,
        classification: card.classification,
        performanceStatus: card.performanceStatus,
        approved: card.approved,
        x: position.x,
        y: position.y,
        ringId: ring.ringId,
      }));
    });
  }
  return Object.freeze({
    notice: PERFORMANCE_SOLAR_NOTICE,
    supported: true,
    limitation: cards.length === 0 ? "No Indicator Assignments are related to this subject." : null,
    center: Object.freeze({
      label: input.subject.label,
      entityType: input.subject.entityType,
      canonicalId: input.subject.canonicalId,
    }),
    rings: Object.freeze(rings),
    unclassified: Object.freeze(unclassified),
    nodes: Object.freeze(nodes),
    cards: Object.freeze(cards),
  });
}
