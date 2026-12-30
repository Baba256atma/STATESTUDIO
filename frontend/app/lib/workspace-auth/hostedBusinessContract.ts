/**
 * NEM-HOST-06 — shared Hosted business snapshot contract.
 * Safe for browser and server modules.
 */

import type { IndicatorManagementAssignment } from "../scene-org/indicatorAssignmentContract.ts";

export type HostedKpiSelectionRecord = Readonly<{
  workspaceId: string;
  canonicalObjectId: string;
  kpiIds: readonly string[];
  continuity: Readonly<Record<string, Readonly<{ generation: number; withdrawals: number }>>>;
  assignments?: Readonly<Record<string, IndicatorManagementAssignment>>;
}>;

export type HostedDecisionGoalRecord = Readonly<{
  goalId: string;
  workspaceId: string;
  deckId: string;
  name: string;
  description: string;
  lifecycleStatus: "ACTIVE" | "ARCHIVED" | "DELETED";
  provenance: "MANAGER_DEFINED";
  targetValue: string | null;
  measurementUnit: string | null;
  timeHorizon: string | null;
  createdAt: string;
  updatedAt: string;
}>;

export type HostedDecisionDomainBucket = Readonly<{
  nextGoal: number;
  nextScenario: number;
  nextDecision: number;
  nextPlan: number;
  nextRelationship: number;
  goals: readonly HostedDecisionGoalRecord[];
  scenarios: readonly unknown[];
  decisions: readonly unknown[];
  plans: readonly unknown[];
  relationships: readonly unknown[];
  handoffReceipts: readonly unknown[];
}>;

export type HostedGoalKpiRelationshipRecord = Readonly<{
  relationshipId: string;
  workspaceId: string;
  deckId: string;
  goalId: string;
  canonicalObjectId: string;
  kpiId: string;
  reason: string;
  createdAt: string;
  updatedAt: string;
  assignment?: IndicatorManagementAssignment;
}>;

export type HostedProblemBucket = Readonly<{
  next: number;
  nextLink: number;
  problems: readonly unknown[];
  operations: Readonly<Record<string, unknown>>;
}>;

export type HostedInvestigationBucket = Readonly<{
  nextInvestigation: number;
  nextObservation: number;
  nextHypothesis: number;
  nextReview: number;
  investigations: readonly unknown[];
  observations: readonly unknown[];
  hypotheses: readonly unknown[];
  reviews: readonly unknown[];
}>;

export type HostedManagementActionBucket = Readonly<{
  nextAction: number;
  actions: readonly unknown[];
}>;

export type HostedManagementResultBucket = Readonly<{
  nextResult: number;
  results: readonly unknown[];
}>;

export type HostedManagementAnalysisBucket = Readonly<{
  nextAnalysis: number;
  analyses: readonly unknown[];
}>;

export type HostedBusinessSnapshot = Readonly<{
  workspaceId: string;
  revision: number;
  kpiSelections: readonly HostedKpiSelectionRecord[];
  decisionDomain: HostedDecisionDomainBucket;
  goalRelationships: readonly HostedGoalKpiRelationshipRecord[];
  problems: HostedProblemBucket;
  investigations: HostedInvestigationBucket;
  actions: HostedManagementActionBucket;
  results: HostedManagementResultBucket;
  analyses: HostedManagementAnalysisBucket;
}>;
