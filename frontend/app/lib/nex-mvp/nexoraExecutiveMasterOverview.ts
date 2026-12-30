/**
 * NEM-UI-02A — Executive Overview presentation projection.
 * Reads approved KPI selections, Goal links, Problem links, and existing
 * KPI assessment. Does not calculate a second KPI authority.
 */

import {
  assessCanonicalObjectKpi,
  readWorkspaceProductionMetricEvidence,
} from "../data-reality/canonicalObjectKpiGuidance.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { listDecisionGoals } from "../scene-org/canonicalDecisionDomain.ts";
import { listDeckCanonicalObjects } from "../scene-org/canonicalObjectRegistry.ts";
import { listCanonicalObjectKpiSelectionRecords } from "../scene-org/canonicalObjectKpiSelection.ts";
import { listCanonicalRelationships } from "../scene-org/canonicalRelationshipGraph.ts";
import { listActiveDeckGoalKpiRelationships } from "../scene-org/deckGoalKpiRelationship.ts";
import { listCanonicalProblems } from "../scene-org/problemManagement.ts";

export type ExecutiveOverviewKpiStatus =
  | "undetermined"
  | "missing-evidence"
  | "awaiting-approval"
  | "not-calculated"
  | "ready";

export type ExecutiveOverviewKpiCard = Readonly<{
  kpiId: string;
  canonicalObjectId: string;
  objectName: string;
  name: string;
  value: number | null;
  unit: string | null;
  reportingPeriod: string | null;
  status: ExecutiveOverviewKpiStatus;
  statusLabel: string;
  evidenceLabel: string;
  rankReason: "goal" | "problem" | "deck-object";
}>;

export type ExecutiveOverviewProjection = Readonly<{
  heading: string;
  greeting: string;
  relationshipHeading: string;
  relationshipsEstablished: boolean;
  objectCount: number;
  cards: readonly ExecutiveOverviewKpiCard[];
  emptyGuidance: string | null;
}>;

const KPI_CARD_LIMIT = 3;

export function executiveOverviewHeading(deckName: string | null | undefined): string {
  const name = deckName?.trim() ?? "";
  if (!name || /^executive$/i.test(name)) return "Executive Overview";
  if (/overview$/i.test(name)) return name;
  return `${name} Overview`;
}

export function executiveOverviewGreeting(input: {
  readonly managerName?: string | null;
  readonly hour?: number;
}): string {
  const hour = input.hour ?? new Date().getHours();
  const salutation = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = input.managerName?.trim() ?? "";
  if (!name || name.includes("@")) return `${salutation}.`;
  const first = name.split(/\s+/).filter(Boolean)[0] ?? name;
  return `${salutation}, ${first}.`;
}

export function executiveRelationshipHeading(deckName: string | null | undefined): string {
  const name = (deckName ?? "").toLowerCase();
  if (/\bfinanc/.test(name)) return "Financial relationships";
  if (/\bproduction|\bmanufactur|\boperations/.test(name)) return "Production relationships";
  if (/\bproject/.test(name)) return "Project relationships";
  return "Business relationships";
}

export function formatExecutiveKpiValue(value: number, unit: string | null): string {
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (!unit) return formatted;
  if (unit === "%") return `${formatted}%`;
  return `${formatted} ${unit}`;
}

function kpiName(kpiId: string): string {
  return getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId)?.name ?? kpiId;
}

function statusFromAssessment(readiness: string, value: number | null): {
  status: ExecutiveOverviewKpiStatus;
  statusLabel: string;
  evidenceLabel: string;
} {
  if (readiness === "ready" && value != null) {
    return { status: "ready", statusLabel: "Calculated", evidenceLabel: "Evidence available" };
  }
  if (readiness === "awaiting-confirmation") {
    return { status: "awaiting-approval", statusLabel: "Awaiting confirmation", evidenceLabel: "Meaning confirmation required" };
  }
  if (readiness === "not-calculated") {
    return { status: "not-calculated", statusLabel: "Not calculated", evidenceLabel: "Insufficient history" };
  }
  if (readiness === "broader-scope" || readiness === "missing") {
    return { status: "missing-evidence", statusLabel: "", evidenceLabel: "Evidence required" };
  }
  return { status: "undetermined", statusLabel: "", evidenceLabel: "Evidence required" };
}

export function projectExecutiveOverview(input: {
  readonly workspaceId: string;
  readonly deckId: string | null;
  readonly deckName: string | null;
  readonly managerName?: string | null;
  readonly hour?: number;
}): ExecutiveOverviewProjection {
  const heading = executiveOverviewHeading(input.deckName);
  const greeting = executiveOverviewGreeting({ managerName: input.managerName, hour: input.hour });
  const relationshipHeading = executiveRelationshipHeading(input.deckName);
  if (!input.workspaceId || !input.deckId) {
    return Object.freeze({
      heading,
      greeting,
      relationshipHeading,
      relationshipsEstablished: false,
      objectCount: 0,
      cards: Object.freeze([]),
      emptyGuidance: "Select a Company or Project to open the Executive Overview.",
    });
  }

  const objects = listDeckCanonicalObjects(input.workspaceId, input.deckId);
  const objectName = new Map(objects.map((object) => [object.canonicalObjectId, object.displayName]));
  const objectIds = new Set(objects.map((object) => object.canonicalObjectId));
  const evidence = readWorkspaceProductionMetricEvidence(input.workspaceId);
  const ranked: Array<{ kpiId: string; canonicalObjectId: string; rankReason: ExecutiveOverviewKpiCard["rankReason"]; order: number }> = [];
  const seen = new Set<string>();

  const push = (kpiId: string, canonicalObjectId: string, rankReason: ExecutiveOverviewKpiCard["rankReason"]) => {
    const key = `${canonicalObjectId}:${kpiId}`;
    if (seen.has(key) || !objectIds.has(canonicalObjectId)) return;
    seen.add(key);
    ranked.push({ kpiId, canonicalObjectId, rankReason, order: ranked.length });
  };

  const goals = listDecisionGoals(input.workspaceId, input.deckId);
  const activeGoalIds = new Set(goals.filter((goal) => goal.lifecycleStatus === "ACTIVE").map((goal) => goal.goalId));
  for (const relationship of listActiveDeckGoalKpiRelationships({ workspaceId: input.workspaceId, deckId: input.deckId })) {
    if (activeGoalIds.size > 0 && !activeGoalIds.has(relationship.goalId)) continue;
    push(relationship.kpiId, relationship.canonicalObjectId, "goal");
  }

  const problems = listCanonicalProblems(input.workspaceId, input.deckId);
  if (problems.ok) {
    for (const problem of problems.value) {
      if (problem.status !== "CONFIRMED" && problem.status !== "REOPENED") continue;
      for (const link of problem.links.kpiContexts) {
        if (link.lifecycle !== "ACTIVE") continue;
        push(link.kpiId, link.canonicalObjectId, "problem");
      }
    }
  }

  for (const selection of listCanonicalObjectKpiSelectionRecords(input.workspaceId)) {
    if (!objectIds.has(selection.canonicalObjectId)) continue;
    for (const kpiId of selection.kpiIds) {
      push(kpiId, selection.canonicalObjectId, "deck-object");
    }
  }

  const cards = ranked.slice(0, KPI_CARD_LIMIT).map((entry) => {
    const assessed = assessCanonicalObjectKpi({
      canonicalObjectId: entry.canonicalObjectId,
      kpiId: entry.kpiId,
      evidence,
    });
    const value = assessed?.value ?? null;
    const readiness = assessed?.readiness ?? "missing";
    const presentation = statusFromAssessment(readiness, value);
    return Object.freeze({
      kpiId: entry.kpiId,
      canonicalObjectId: entry.canonicalObjectId,
      objectName: objectName.get(entry.canonicalObjectId) ?? "Object",
      name: assessed?.name ?? kpiName(entry.kpiId),
      value,
      unit: assessed?.unit ?? getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === entry.kpiId)?.unit ?? null,
      reportingPeriod: assessed?.reportingMonth ?? null,
      status: presentation.status,
      statusLabel: presentation.statusLabel,
      evidenceLabel: presentation.evidenceLabel,
      rankReason: entry.rankReason,
    });
  });

  const relationships = listCanonicalRelationships(input.workspaceId).filter((relationship) =>
    relationship.status === "ACTIVE" &&
    objectIds.has(relationship.sourceObjectId) &&
    objectIds.has(relationship.targetObjectId),
  );

  let emptyGuidance: string | null = null;
  if (objects.length === 0 && cards.length === 0) {
    emptyGuidance = `Welcome to your ${heading}. Start by connecting your business data or defining the Objects you want to manage.`;
  } else if (cards.length === 0) {
    emptyGuidance = "Approve KPIs for the active Goal or Deck Objects to see management indicators here.";
  }

  return Object.freeze({
    heading,
    greeting,
    relationshipHeading,
    relationshipsEstablished: relationships.length > 0,
    objectCount: objects.length,
    cards: Object.freeze(cards),
    emptyGuidance,
  });
}
