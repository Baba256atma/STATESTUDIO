/**
 * NEM-HOST-06 — server authority for approved KPI selections, Decision Goals,
 * Goal relationships, and Canonical Problems. Browser storage is a cache only.
 */

import { createHash } from "node:crypto";

import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import type {
  HostedBusinessSnapshot,
  HostedDecisionDomainBucket,
  HostedDecisionGoalRecord,
  HostedGoalKpiRelationshipRecord,
  HostedKpiSelectionRecord,
  HostedProblemBucket,
} from "./hostedBusinessContract.ts";
import { HostedWorkspaceUnavailable, hostedWorkspaceDatabase, readHostedWorkspaceRow, type HostedSql } from "./hostedWorkspaceStore.ts";
import { isCustomerHostedWorkspaceId } from "./hostedWorkspaceId.ts";

export type {
  HostedBusinessSnapshot,
  HostedDecisionDomainBucket,
  HostedDecisionGoalRecord,
  HostedGoalKpiRelationshipRecord,
  HostedKpiSelectionRecord,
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

export function emptyHostedBusinessSnapshot(workspaceId: string): HostedBusinessSnapshot {
  return Object.freeze({
    workspaceId,
    revision: 0,
    kpiSelections: Object.freeze([]),
    decisionDomain: emptyDecisionDomain(),
    goalRelationships: Object.freeze([]),
    problems: emptyProblems(),
  });
}

function payloadHash(snapshot: Omit<HostedBusinessSnapshot, "revision">): string {
  return createHash("sha256").update(JSON.stringify({
    kpiSelections: snapshot.kpiSelections,
    decisionDomain: snapshot.decisionDomain,
    goalRelationships: snapshot.goalRelationships,
    problems: snapshot.problems,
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
  return Object.freeze({
    workspaceId,
    canonicalObjectId: value.canonicalObjectId,
    kpiIds: Object.freeze(kpiIds),
    continuity: parseContinuity(value.continuity),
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
  return Object.freeze({
    workspaceId,
    kpiSelections: Object.freeze(kpiSelections),
    decisionDomain: domain,
    goalRelationships: Object.freeze(goalRelationships),
    problems,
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
    const hash = payloadHash(nextPayload);
    const updatedAt = now.toISOString();
    return await db.transaction(async (tx) => {
      const current = await tx.query<{ revision: number | string; payload_hash: string; payload_json: string }>(
        `SELECT revision, payload_hash, payload_json FROM hosted_business_management WHERE workspace_id = $1`,
        [workspaceId],
      );
      const row = current.rows[0];
      const currentRevision = row ? Number(row.revision) || 0 : 0;
      if (row && row.payload_hash === hash && input.expectedRevision === currentRevision) {
        return snapshotFromPayload(workspaceId, currentRevision, JSON.parse(row.payload_json));
      }
      if (input.expectedRevision !== currentRevision) throw new HostedBusinessError("stale_revision");
      const revision = currentRevision + 1;
      const snapshot = Object.freeze({ ...nextPayload, revision });
      if (row) {
        await tx.query(
          `UPDATE hosted_business_management
           SET revision = $2, payload_json = $3, payload_hash = $4, updated_by = $5, updated_at = $6
           WHERE workspace_id = $1 AND revision = $7`,
          [workspaceId, revision, JSON.stringify(nextPayload), hash, input.updatedBy ?? null, updatedAt, currentRevision],
        );
      } else {
        await tx.query(
          `INSERT INTO hosted_business_management (
             workspace_id, revision, payload_json, payload_hash, updated_by, created_at, updated_at
           ) VALUES ($1, $2, $3, $4, $5, $6, $6)`,
          [workspaceId, revision, JSON.stringify(nextPayload), hash, input.updatedBy ?? null, updatedAt],
        );
      }
      await replaceIdentityRows(tx, snapshot, updatedAt);
      return snapshot;
    });
  } catch (error) {
    storeFailure(error);
  }
}
