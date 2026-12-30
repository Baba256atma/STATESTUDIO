/**
 * NEM-HOST-06 — server authority for approved KPI selections, Decision Goals,
 * Goal relationships, and Canonical Problems. Browser storage is a cache only.
 */

import { createHash } from "node:crypto";

import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { parseIndicatorAssignment, parseIndicatorAssignmentMap } from "../scene-org/indicatorAssignmentContract.ts";
import type {
  HostedBusinessSnapshot,
  HostedDecisionDomainBucket,
  HostedDecisionGoalRecord,
  HostedGoalKpiRelationshipRecord,
  HostedInvestigationBucket,
  HostedKpiSelectionRecord,
  HostedManagementActionBucket,
  HostedManagementAnalysisBucket,
  HostedManagementResultBucket,
  HostedProblemBucket,
} from "./hostedBusinessContract.ts";
import { HostedWorkspaceUnavailable, hostedWorkspaceDatabase, readHostedWorkspaceRow, type HostedSql } from "./hostedWorkspaceStore.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";

export type {
  HostedBusinessSnapshot,
  HostedDecisionDomainBucket,
  HostedDecisionGoalRecord,
  HostedGoalKpiRelationshipRecord,
  HostedInvestigationBucket,
  HostedKpiSelectionRecord,
  HostedManagementActionBucket,
  HostedManagementResultBucket,
  HostedProblemBucket,
} from "./hostedBusinessContract.ts";

export const HOSTED_BUSINESS_SCHEMA_TABLE = "hosted_business_management" as const;

export type HostedBusinessErrorCode =
  | "invalid_record"
  | "workspace_not_found"
  | "data_store_unavailable"
  | "management_schema_unavailable"
  | "stale_revision";

export class HostedBusinessError extends Error {
  readonly code: HostedBusinessErrorCode;

  constructor(code: HostedBusinessErrorCode) {
    super(code);
    this.code = code;
  }
}

export type HostedBusinessWrite = Readonly<{
  expectedRevision: number;
  kpiSelections: readonly unknown[];
  decisionDomain: unknown;
  goalRelationships: readonly unknown[];
  problems: unknown;
  investigations?: unknown;
  actions?: unknown;
  results?: unknown;
  analyses?: unknown;
  updatedBy?: string | null;
}>;

const PROBLEM_STATUSES = new Set(["PROPOSED", "CONFIRMED", "DISMISSED", "CLOSED", "REOPENED"]);
let businessSchemaReady: boolean | null = null;

function storeFailure(error: unknown): never {
  if (error instanceof HostedBusinessError) throw error;
  if (error instanceof HostedWorkspaceUnavailable) throw new HostedBusinessError("data_store_unavailable");
  throw new HostedBusinessError("data_store_unavailable");
}

function requireCustomerWorkspace(workspaceId: string): void {
  if (!isCustomerHostedWorkspaceId(workspaceId)) throw new HostedBusinessError("workspace_not_found");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function catalogIds(): ReadonlySet<string> {
  return new Set(getExecutiveOperationsKpiDefinitions().map((entry) => entry.id));
}

function emptyDecisionDomain(): HostedDecisionDomainBucket {
  return Object.freeze({
    nextGoal: 1,
    nextScenario: 1,
    nextDecision: 1,
    nextPlan: 1,
    nextRelationship: 1,
    goals: Object.freeze([]),
    scenarios: Object.freeze([]),
    decisions: Object.freeze([]),
    plans: Object.freeze([]),
    relationships: Object.freeze([]),
    handoffReceipts: Object.freeze([]),
  });
}

function emptyProblems(): HostedProblemBucket {
  return Object.freeze({
    next: 1,
    nextLink: 1,
    problems: Object.freeze([]),
    operations: Object.freeze({}),
  });
}

function emptyInvestigations(): HostedInvestigationBucket {
  return Object.freeze({
    nextInvestigation: 1,
    nextObservation: 1,
    nextHypothesis: 1,
    nextReview: 1,
    investigations: Object.freeze([]),
    observations: Object.freeze([]),
    hypotheses: Object.freeze([]),
    reviews: Object.freeze([]),
  });
}

function emptyActions(): HostedManagementActionBucket {
  return Object.freeze({ nextAction: 1, actions: Object.freeze([]) });
}

function emptyResults(): HostedManagementResultBucket {
  return Object.freeze({ nextResult: 1, results: Object.freeze([]) });
}

function emptyAnalyses(): HostedManagementAnalysisBucket {
  return Object.freeze({ nextAnalysis: 1, analyses: Object.freeze([]) });
}

export function emptyHostedBusinessSnapshot(workspaceId: string): HostedBusinessSnapshot {
  return Object.freeze({
    workspaceId,
    revision: 0,
    kpiSelections: Object.freeze([]),
    decisionDomain: emptyDecisionDomain(),
    goalRelationships: Object.freeze([]),
    problems: emptyProblems(),
    investigations: emptyInvestigations(),
    actions: emptyActions(),
    results: emptyResults(),
    analyses: emptyAnalyses(),
  });
}

function payloadHash(snapshot: Omit<HostedBusinessSnapshot, "revision">): string {
  return createHash("sha256").update(JSON.stringify({
    kpiSelections: snapshot.kpiSelections,
    decisionDomain: snapshot.decisionDomain,
    goalRelationships: snapshot.goalRelationships,
    problems: snapshot.problems,
    investigations: snapshot.investigations,
    actions: snapshot.actions,
    results: snapshot.results,
    analyses: snapshot.analyses,
  })).digest("hex");
}

function parseContinuity(value: unknown): HostedKpiSelectionRecord["continuity"] {
  if (value == null) return Object.freeze({});
  if (!isRecord(value)) throw new HostedBusinessError("invalid_record");
  const continuity: Record<string, Readonly<{ generation: number; withdrawals: number }>> = {};
  for (const [kpiId, entry] of Object.entries(value)) {
    if (!isRecord(entry) || typeof entry.generation !== "number" || typeof entry.withdrawals !== "number") {
      throw new HostedBusinessError("invalid_record");
    }
    if (!Number.isInteger(entry.generation) || !Number.isInteger(entry.withdrawals) || entry.generation < 1 || entry.withdrawals < 0) {
      throw new HostedBusinessError("invalid_record");
    }
    continuity[kpiId] = Object.freeze({ generation: entry.generation, withdrawals: entry.withdrawals });
  }
  return Object.freeze(continuity);
}

function kpiSelection(workspaceId: string, value: unknown): HostedKpiSelectionRecord {
  if (!isRecord(value) || value.workspaceId !== workspaceId) throw new HostedBusinessError("invalid_record");
  if (typeof value.canonicalObjectId !== "string" || value.canonicalObjectId.trim().length === 0) {
    throw new HostedBusinessError("invalid_record");
  }
  if (!Array.isArray(value.kpiIds)) throw new HostedBusinessError("invalid_record");
  const allowed = catalogIds();
  const kpiIds: string[] = [];
  const seen = new Set<string>();
  for (const kpiId of value.kpiIds) {
    if (typeof kpiId !== "string" || !allowed.has(kpiId) || seen.has(kpiId)) throw new HostedBusinessError("invalid_record");
    seen.add(kpiId);
    kpiIds.push(kpiId);
  }
  const assignments = parseIndicatorAssignmentMap(value.assignments, seen);
  if (assignments == null) throw new HostedBusinessError("invalid_record");
  return Object.freeze({
    workspaceId,
    canonicalObjectId: value.canonicalObjectId,
    kpiIds: Object.freeze(kpiIds),
    continuity: parseContinuity(value.continuity),
    assignments,
  });
}

function decisionGoal(workspaceId: string, value: unknown): HostedDecisionGoalRecord {
  if (!isRecord(value) || value.workspaceId !== workspaceId) throw new HostedBusinessError("invalid_record");
  if (typeof value.goalId !== "string" || typeof value.deckId !== "string" || value.deckId.trim().length === 0) {
    throw new HostedBusinessError("invalid_record");
  }
  if (typeof value.name !== "string" || typeof value.description !== "string") throw new HostedBusinessError("invalid_record");
  if (value.lifecycleStatus !== "ACTIVE" && value.lifecycleStatus !== "ARCHIVED" && value.lifecycleStatus !== "DELETED") {
    throw new HostedBusinessError("invalid_record");
  }
  if (value.provenance !== "MANAGER_DEFINED") throw new HostedBusinessError("invalid_record");
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") throw new HostedBusinessError("invalid_record");
  return Object.freeze({
    goalId: value.goalId,
    workspaceId,
    deckId: value.deckId,
    name: value.name,
    description: value.description,
    lifecycleStatus: value.lifecycleStatus,
    provenance: "MANAGER_DEFINED",
    targetValue: typeof value.targetValue === "string" ? value.targetValue : null,
    measurementUnit: typeof value.measurementUnit === "string" ? value.measurementUnit : null,
    timeHorizon: typeof value.timeHorizon === "string" ? value.timeHorizon : null,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  });
}

function decisionDomain(workspaceId: string, value: unknown): HostedDecisionDomainBucket {
  if (value == null) return emptyDecisionDomain();
  if (!isRecord(value)) throw new HostedBusinessError("invalid_record");
  const counters = ["nextGoal", "nextScenario", "nextDecision", "nextPlan", "nextRelationship"] as const;
  for (const counter of counters) {
    if (typeof value[counter] !== "number" || !Number.isInteger(value[counter]) || (value[counter] as number) < 1) {
      throw new HostedBusinessError("invalid_record");
    }
  }
  if (!Array.isArray(value.goals) || !Array.isArray(value.scenarios) || !Array.isArray(value.decisions) || !Array.isArray(value.plans) || !Array.isArray(value.relationships)) {
    throw new HostedBusinessError("invalid_record");
  }
  const goals = value.goals.map((entry) => decisionGoal(workspaceId, entry));
  const goalIds = goals.map((goal) => goal.goalId);
  if (new Set(goalIds).size !== goalIds.length) throw new HostedBusinessError("invalid_record");
  return Object.freeze({
    nextGoal: value.nextGoal as number,
    nextScenario: value.nextScenario as number,
    nextDecision: value.nextDecision as number,
    nextPlan: value.nextPlan as number,
    nextRelationship: value.nextRelationship as number,
    goals: Object.freeze(goals),
    scenarios: Object.freeze([...value.scenarios]),
    decisions: Object.freeze([...value.decisions]),
    plans: Object.freeze([...value.plans]),
    relationships: Object.freeze([...value.relationships]),
    handoffReceipts: Object.freeze(Array.isArray(value.handoffReceipts) ? [...value.handoffReceipts] : []),
  });
}

function goalRelationship(workspaceId: string, value: unknown, goalIds: ReadonlySet<string>): HostedGoalKpiRelationshipRecord {
  if (!isRecord(value) || value.workspaceId !== workspaceId) throw new HostedBusinessError("invalid_record");
  if (typeof value.relationshipId !== "string" || typeof value.deckId !== "string" || typeof value.goalId !== "string") {
    throw new HostedBusinessError("invalid_record");
  }
  if (typeof value.canonicalObjectId !== "string" || typeof value.kpiId !== "string" || typeof value.reason !== "string") {
    throw new HostedBusinessError("invalid_record");
  }
  if (typeof value.createdAt !== "string" || typeof value.updatedAt !== "string") throw new HostedBusinessError("invalid_record");
  if (!goalIds.has(value.goalId) || !catalogIds().has(value.kpiId) || value.reason.trim().length === 0) {
    throw new HostedBusinessError("invalid_record");
  }
  const assignment = parseIndicatorAssignment(value.assignment);
  if (!assignment) throw new HostedBusinessError("invalid_record");
  return Object.freeze({
    relationshipId: value.relationshipId,
    workspaceId,
    deckId: value.deckId,
    goalId: value.goalId,
    canonicalObjectId: value.canonicalObjectId,
    kpiId: value.kpiId,
    reason: value.reason,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    assignment,
  });
}

function problemRecord(workspaceId: string, value: unknown): Record<string, unknown> {
  if (!isRecord(value) || value.workspaceId !== workspaceId) throw new HostedBusinessError("invalid_record");
  if (typeof value.problemId !== "string" || typeof value.deckId !== "string" || typeof value.statement !== "string") {
    throw new HostedBusinessError("invalid_record");
  }
  if (typeof value.status !== "string" || !PROBLEM_STATUSES.has(value.status)) throw new HostedBusinessError("invalid_record");
  if (typeof value.revision !== "number" || !Number.isInteger(value.revision) || value.revision < 1) {
    throw new HostedBusinessError("invalid_record");
  }
  if (!isRecord(value.links)) throw new HostedBusinessError("invalid_record");
  return Object.freeze({ ...value, workspaceId });
}

function problemBucket(workspaceId: string, value: unknown): HostedProblemBucket {
  if (value == null) return emptyProblems();
  if (!isRecord(value) || !Array.isArray(value.problems)) throw new HostedBusinessError("invalid_record");
  if (typeof value.next !== "number" || !Number.isInteger(value.next) || value.next < 1) throw new HostedBusinessError("invalid_record");
  const nextLink = typeof value.nextLink === "number" && Number.isInteger(value.nextLink) && value.nextLink >= 1 ? value.nextLink : 1;
  const problems = value.problems.map((entry) => problemRecord(workspaceId, entry));
  const ids = problems.map((problem) => String(problem.problemId));
  if (new Set(ids).size !== ids.length) throw new HostedBusinessError("invalid_record");
  const operations = isRecord(value.operations) ? value.operations : {};
  return Object.freeze({
    next: value.next,
    nextLink,
    problems: Object.freeze(problems),
    operations: Object.freeze({ ...operations }),
  });
}

function validatedWrite(workspaceId: string, input: HostedBusinessWrite): Omit<HostedBusinessSnapshot, "revision"> {
  if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) throw new HostedBusinessError("invalid_record");
  const kpiSelections = input.kpiSelections.map((entry) => kpiSelection(workspaceId, entry));
  const objectIds = kpiSelections.map((entry) => entry.canonicalObjectId);
  if (new Set(objectIds).size !== objectIds.length) throw new HostedBusinessError("invalid_record");
  const domain = decisionDomain(workspaceId, input.decisionDomain);
  const goalIds = new Set(domain.goals.map((goal) => goal.goalId));
  const goalRelationships = input.goalRelationships.map((entry) => goalRelationship(workspaceId, entry, goalIds));
  const relationshipIds = goalRelationships.map((entry) => entry.relationshipId);
  if (new Set(relationshipIds).size !== relationshipIds.length) throw new HostedBusinessError("invalid_record");
  const problems = problemBucket(workspaceId, input.problems);
  const investigations = investigationBucket(workspaceId, input.investigations);
  const actions = actionBucket(workspaceId, input.actions);
  const results = resultBucket(workspaceId, input.results);
  const analyses = analysisBucket(workspaceId, input.analyses);
  return Object.freeze({
    workspaceId,
    kpiSelections: Object.freeze(kpiSelections),
    decisionDomain: domain,
    goalRelationships: Object.freeze(goalRelationships),
    problems,
    investigations,
    actions,
    results,
    analyses,
  });
}

function analysisBucket(workspaceId: string, value: unknown): HostedManagementAnalysisBucket {
  if (value == null) return emptyAnalyses();
  if (!isRecord(value) || typeof value.nextAnalysis !== "number" || !Number.isInteger(value.nextAnalysis) || value.nextAnalysis < 1 || !Array.isArray(value.analyses)) {
    throw new HostedBusinessError("invalid_record");
  }
  const analyses = value.analyses.map((entry) => {
    if (!isRecord(entry) || entry.workspaceId !== workspaceId || typeof entry.analysisId !== "string" || !entry.analysisId.startsWith("anl:")) {
      throw new HostedBusinessError("invalid_record");
    }
    return Object.freeze({ ...entry, workspaceId });
  });
  return Object.freeze({ nextAnalysis: value.nextAnalysis, analyses: Object.freeze(analyses) });
}

function stampDecisionApprovals(
  domain: HostedDecisionDomainBucket,
  stored: HostedBusinessSnapshot | null,
  actorId: string | null,
): HostedDecisionDomainBucket {
  const previous = new Map(
    (stored?.decisionDomain.decisions ?? []).flatMap((entry) => {
      if (!isRecord(entry) || typeof entry.decisionId !== "string") return [];
      return [[entry.decisionId, entry] as const];
    }),
  );
  const decisions = domain.decisions.map((entry) => {
    if (!isRecord(entry) || typeof entry.decisionId !== "string") return entry;
    const prior = previous.get(entry.decisionId);
    if (entry.lifecycleStatus === "APPROVED" && prior?.lifecycleStatus !== "APPROVED") {
      return Object.freeze({
        ...entry,
        approvedBy: actorId,
        approvalActorLimitation: actorId ? null : "Approving actor identity was unavailable.",
      });
    }
    if (entry.lifecycleStatus === "APPROVED" && prior?.lifecycleStatus === "APPROVED") {
      return Object.freeze({
        ...entry,
        approvedBy: typeof prior.approvedBy === "string" ? prior.approvedBy : null,
        approvalActorLimitation: typeof prior.approvalActorLimitation === "string" ? prior.approvalActorLimitation : null,
        approvalEvidence: prior.approvalEvidence ?? entry.approvalEvidence ?? null,
        approvedAt: typeof prior.approvedAt === "string" ? prior.approvedAt : entry.approvedAt,
      });
    }
    return entry;
  });
  return Object.freeze({ ...domain, decisions: Object.freeze(decisions) });
}

function actionBucket(workspaceId: string, value: unknown): HostedManagementActionBucket {
  if (value == null) return emptyActions();
  if (!isRecord(value) || typeof value.nextAction !== "number" || !Number.isInteger(value.nextAction) || value.nextAction < 1 || !Array.isArray(value.actions)) {
    throw new HostedBusinessError("invalid_record");
  }
  const actions = value.actions.map((entry) => {
    if (!isRecord(entry) || entry.workspaceId !== workspaceId || typeof entry.actionId !== "string" || !entry.actionId.startsWith("act:")) {
      throw new HostedBusinessError("invalid_record");
    }
    return Object.freeze({ ...entry, workspaceId });
  });
  return Object.freeze({ nextAction: value.nextAction, actions: Object.freeze(actions) });
}

function resultBucket(workspaceId: string, value: unknown): HostedManagementResultBucket {
  if (value == null) return emptyResults();
  if (!isRecord(value) || typeof value.nextResult !== "number" || !Number.isInteger(value.nextResult) || value.nextResult < 1 || !Array.isArray(value.results)) {
    throw new HostedBusinessError("invalid_record");
  }
  const results = value.results.map((entry) => {
    if (!isRecord(entry) || entry.workspaceId !== workspaceId || typeof entry.resultId !== "string" || !entry.resultId.startsWith("res:")) {
      throw new HostedBusinessError("invalid_record");
    }
    return Object.freeze({ ...entry, workspaceId });
  });
  return Object.freeze({ nextResult: value.nextResult, results: Object.freeze(results) });
}

function investigationBucket(workspaceId: string, value: unknown): HostedInvestigationBucket {
  if (value == null) return emptyInvestigations();
  if (!isRecord(value) || !Array.isArray(value.investigations)) throw new HostedBusinessError("invalid_record");
  for (const counter of ["nextInvestigation", "nextObservation", "nextHypothesis", "nextReview"] as const) {
    if (typeof value[counter] !== "number" || !Number.isInteger(value[counter]) || (value[counter] as number) < 1) {
      throw new HostedBusinessError("invalid_record");
    }
  }
  const investigations = value.investigations.map((entry) => {
    if (!isRecord(entry) || entry.workspaceId !== workspaceId || typeof entry.investigationId !== "string") {
      throw new HostedBusinessError("invalid_record");
    }
    if (entry.problemId != null && (typeof entry.problemId !== "string" || !entry.problemId.startsWith("prb_"))) {
      throw new HostedBusinessError("invalid_record");
    }
    return Object.freeze({ ...entry, workspaceId });
  });
  return Object.freeze({
    nextInvestigation: value.nextInvestigation as number,
    nextObservation: value.nextObservation as number,
    nextHypothesis: value.nextHypothesis as number,
    nextReview: value.nextReview as number,
    investigations: Object.freeze(investigations),
    observations: Object.freeze(Array.isArray(value.observations) ? value.observations : []),
    hypotheses: Object.freeze(Array.isArray(value.hypotheses) ? value.hypotheses : []),
    reviews: Object.freeze(Array.isArray(value.reviews) ? value.reviews : []),
  });
}

export function resetHostedBusinessCacheForTests(): void {
  businessSchemaReady = null;
}

export async function hostedBusinessSchemaPresent(db?: HostedSql): Promise<boolean> {
  if (businessSchemaReady === true) return true;
  const sql = db ?? await hostedWorkspaceDatabase();
  const result = await sql.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'hosted_business_management'
     ) AS present`,
  );
  const present = result.rows[0]?.present === true || result.rows[0]?.present === "t" || result.rows[0]?.present === 1 || result.rows[0]?.present === "1";
  if (present) businessSchemaReady = true;
  return present;
}

async function requireSchema(db: HostedSql): Promise<void> {
  if (!(await hostedBusinessSchemaPresent(db))) throw new HostedBusinessError("management_schema_unavailable");
}

function snapshotFromPayload(workspaceId: string, revision: number, payload: unknown): HostedBusinessSnapshot {
  if (!isRecord(payload)) throw new HostedBusinessError("invalid_record");
  const write = validatedWrite(workspaceId, {
    expectedRevision: revision,
    kpiSelections: Array.isArray(payload.kpiSelections) ? payload.kpiSelections : [],
    decisionDomain: payload.decisionDomain ?? emptyDecisionDomain(),
    goalRelationships: Array.isArray(payload.goalRelationships) ? payload.goalRelationships : [],
    problems: payload.problems ?? emptyProblems(),
    investigations: payload.investigations ?? emptyInvestigations(),
    actions: payload.actions ?? emptyActions(),
    results: payload.results ?? emptyResults(),
    analyses: payload.analyses ?? emptyAnalyses(),
  });
  return Object.freeze({ ...write, revision });
}

export async function readHostedBusinessSnapshot(workspaceId: string): Promise<HostedBusinessSnapshot> {
  try {
    requireCustomerWorkspace(workspaceId);
    const workspace = await readHostedWorkspaceRow(workspaceId);
    if (!workspace) throw new HostedBusinessError("workspace_not_found");
    const db = await hostedWorkspaceDatabase();
    await requireSchema(db);
    const result = await db.query<{ revision: number | string; payload_json: string }>(
      `SELECT revision, payload_json FROM hosted_business_management WHERE workspace_id = $1`,
      [workspaceId],
    );
    const row = result.rows[0];
    if (!row) return emptyHostedBusinessSnapshot(workspaceId);
    return snapshotFromPayload(workspaceId, Number(row.revision) || 0, JSON.parse(row.payload_json));
  } catch (error) {
    storeFailure(error);
  }
}

async function replaceIdentityRows(
  tx: HostedSql,
  snapshot: HostedBusinessSnapshot,
  updatedAt: string,
): Promise<void> {
  await tx.query(`DELETE FROM hosted_kpi_selection WHERE workspace_id = $1`, [snapshot.workspaceId]);
  for (const record of snapshot.kpiSelections) {
    await tx.query(
      `INSERT INTO hosted_kpi_selection (workspace_id, canonical_object_id, record_json, revision, updated_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [snapshot.workspaceId, record.canonicalObjectId, JSON.stringify(record), snapshot.revision, updatedAt],
    );
  }
  await tx.query(`DELETE FROM hosted_decision_goal WHERE workspace_id = $1`, [snapshot.workspaceId]);
  for (const goal of snapshot.decisionDomain.goals) {
    await tx.query(
      `INSERT INTO hosted_decision_goal (workspace_id, goal_id, deck_id, record_json, revision, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [snapshot.workspaceId, goal.goalId, goal.deckId, JSON.stringify(goal), snapshot.revision, updatedAt],
    );
  }
  await tx.query(`DELETE FROM hosted_goal_kpi_relationship WHERE workspace_id = $1`, [snapshot.workspaceId]);
  for (const relationship of snapshot.goalRelationships) {
    await tx.query(
      `INSERT INTO hosted_goal_kpi_relationship (
         workspace_id, relationship_id, deck_id, goal_id, canonical_object_id, kpi_id, record_json, revision, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        snapshot.workspaceId,
        relationship.relationshipId,
        relationship.deckId,
        relationship.goalId,
        relationship.canonicalObjectId,
        relationship.kpiId,
        JSON.stringify(relationship),
        snapshot.revision,
        updatedAt,
      ],
    );
  }
  await tx.query(`DELETE FROM hosted_problem WHERE workspace_id = $1`, [snapshot.workspaceId]);
  for (const problem of snapshot.problems.problems) {
    const record = problem as { problemId: string; deckId: string; status: string; revision: number };
    await tx.query(
      `INSERT INTO hosted_problem (workspace_id, problem_id, deck_id, status, record_json, revision, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [snapshot.workspaceId, record.problemId, record.deckId, record.status, JSON.stringify(problem), record.revision, updatedAt],
    );
  }
}

export async function replaceHostedBusinessSnapshot(
  workspaceId: string,
  input: HostedBusinessWrite,
  now = new Date(),
): Promise<HostedBusinessSnapshot> {
  try {
    requireCustomerWorkspace(workspaceId);
    const workspace = await readHostedWorkspaceRow(workspaceId);
    if (!workspace) throw new HostedBusinessError("workspace_not_found");
    const db = await hostedWorkspaceDatabase();
    await requireSchema(db);
    const nextPayload = validatedWrite(workspaceId, input);
    const updatedAt = now.toISOString();
    return await db.transaction(async (tx) => {
      const current = await tx.query<{ revision: number | string; payload_hash: string; payload_json: string }>(
        `SELECT revision, payload_hash, payload_json FROM hosted_business_management WHERE workspace_id = $1`,
        [workspaceId],
      );
      const row = current.rows[0];
      const currentRevision = row ? Number(row.revision) || 0 : 0;
      const stored = row ? snapshotFromPayload(workspaceId, currentRevision, JSON.parse(row.payload_json)) : null;
      const preserved = Object.freeze({
        ...nextPayload,
        investigations: input.investigations == null && stored ? stored.investigations : nextPayload.investigations,
        actions: input.actions == null && stored ? stored.actions : nextPayload.actions,
        results: input.results == null && stored ? stored.results : nextPayload.results,
        analyses: input.analyses == null && stored ? stored.analyses : nextPayload.analyses,
        decisionDomain: stampDecisionApprovals(
          input.decisionDomain == null && stored ? stored.decisionDomain : nextPayload.decisionDomain,
          stored,
          input.updatedBy ?? null,
        ),
      });
      const preservedHash = payloadHash(preserved);
      if (row && row.payload_hash === preservedHash && input.expectedRevision === currentRevision) {
        return snapshotFromPayload(workspaceId, currentRevision, JSON.parse(row.payload_json));
      }
      if (input.expectedRevision !== currentRevision) throw new HostedBusinessError("stale_revision");
      const revision = currentRevision + 1;
      const snapshot = Object.freeze({ ...preserved, revision });
      if (row) {
        await tx.query(
          `UPDATE hosted_business_management
           SET revision = $2, payload_json = $3, payload_hash = $4, updated_by = $5, updated_at = $6
           WHERE workspace_id = $1 AND revision = $7`,
          [workspaceId, revision, JSON.stringify(preserved), preservedHash, input.updatedBy ?? null, updatedAt, currentRevision],
        );
      } else {
        await tx.query(
          `INSERT INTO hosted_business_management (
             workspace_id, revision, payload_json, payload_hash, updated_by, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $6)`,
          [workspaceId, revision, JSON.stringify(preserved), preservedHash, input.updatedBy ?? null, updatedAt],
        );
      }
      await replaceIdentityRows(tx, snapshot, updatedAt);
      return snapshot;
    });
  } catch (error) {
    storeFailure(error);
  }
}
