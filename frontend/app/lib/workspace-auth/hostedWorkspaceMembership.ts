/**
 * NEM-HOST-02 — membership persistence.
 *
 * owner_user_id remains the only Workspace owner authority.
 * A membership row never replaces that pointer.
 */

import { HostedWorkspaceUnavailable, hostedWorkspaceDatabase, type HostedSql } from "./hostedWorkspaceStore.ts";
import { HOSTED_WORKSPACE_MEMBERSHIP_SCHEMA_SQL } from "./hostedWorkspaceMembershipSchema.ts";

export const HOSTED_MEMBERSHIP_ROLES = Object.freeze([
  "OWNER",
  "ADMINISTRATOR",
  "MANAGER",
  "ANALYST",
  "VIEWER",
  "CONSULTANT",
] as const);

export type HostedMembershipRole = (typeof HOSTED_MEMBERSHIP_ROLES)[number];
export type HostedMembershipStatus = "ACTIVE" | "INACTIVE" | "REVOKED";

export type HostedWorkspaceMembership = Readonly<{
  workspaceId: string;
  userId: string;
  role: HostedMembershipRole;
  status: HostedMembershipStatus;
  revision: number;
  grantedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
  revokedAt: string | null;
}>;

type MembershipRow = {
  workspace_id: string;
  user_id: string;
  role: string;
  status: string;
  revision: number;
  granted_by_user_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
  revoked_at: Date | string | null;
};

function timestamp(value: Date | string | null): string | null {
  if (value == null) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new HostedWorkspaceUnavailable();
  return parsed.toISOString();
}

function record(row: MembershipRow): HostedWorkspaceMembership {
  if (!HOSTED_MEMBERSHIP_ROLES.includes(row.role as HostedMembershipRole)) {
    throw new HostedWorkspaceUnavailable();
  }
  if (row.status !== "ACTIVE" && row.status !== "INACTIVE" && row.status !== "REVOKED") {
    throw new HostedWorkspaceUnavailable();
  }
  const createdAt = timestamp(row.created_at);
  const updatedAt = timestamp(row.updated_at);
  if (!createdAt || !updatedAt) throw new HostedWorkspaceUnavailable();
  return Object.freeze({
    workspaceId: row.workspace_id,
    userId: row.user_id,
    role: row.role as HostedMembershipRole,
    status: row.status,
    revision: Number(row.revision),
    grantedByUserId: row.granted_by_user_id,
    createdAt,
    updatedAt,
    revokedAt: timestamp(row.revoked_at),
  });
}

export async function hostedMembershipTablePresent(db?: HostedSql): Promise<boolean> {
  const sql = db ?? await hostedWorkspaceDatabase();
  const result = await sql.query<{ present: boolean | string | number }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.tables
       WHERE table_name = 'hosted_workspace_membership'
     ) AS present`,
  );
  const value = result.rows[0]?.present;
  return value === true || value === "t" || value === 1 || value === "1";
}

/** Explicit additive preparation. Not called by ordinary application startup. */
export async function applyHostedMembershipSchema(db?: HostedSql): Promise<void> {
  const sql = db ?? await hostedWorkspaceDatabase();
  for (const statement of HOSTED_WORKSPACE_MEMBERSHIP_SCHEMA_SQL.split(";")) {
    const text = statement.trim();
    if (text.length > 0) await sql.query(text);
  }
}

export async function readHostedMembership(
  workspaceId: string,
  userId: string,
): Promise<HostedWorkspaceMembership | null> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedMembershipTablePresent(db))) return null;
  const result = await db.query<MembershipRow>(
    `SELECT workspace_id, user_id, role, status, revision, granted_by_user_id, created_at, updated_at, revoked_at
     FROM hosted_workspace_membership
     WHERE workspace_id = $1 AND user_id = $2`,
    [workspaceId, userId],
  );
  const row = result.rows[0];
  return row ? record(row) : null;
}

export async function insertHostedOwnerMembership(input: {
  readonly workspaceId: string;
  readonly ownerUserId: string;
  readonly createdAt: string;
  readonly db?: HostedSql;
}): Promise<void> {
  const db = input.db ?? await hostedWorkspaceDatabase();
  if (!(await hostedMembershipTablePresent(db))) return;
  await db.query(
    `INSERT INTO hosted_workspace_membership (
       workspace_id, user_id, role, status, revision, granted_by_user_id, created_at, updated_at, revoked_at
     ) VALUES ($1, $2, 'OWNER', 'ACTIVE', 1, $2, $3, $3, NULL)
     ON CONFLICT (workspace_id, user_id) DO NOTHING`,
    [input.workspaceId, input.ownerUserId, input.createdAt],
  );
}

/** Test and future administration seam. Not exposed as a public route. */
export async function writeHostedMembershipForTests(input: {
  readonly workspaceId: string;
  readonly userId: string;
  readonly role: HostedMembershipRole;
  readonly status: HostedMembershipStatus;
  readonly grantedByUserId: string;
}): Promise<void> {
  const db = await hostedWorkspaceDatabase();
  if (!(await hostedMembershipTablePresent(db))) throw new HostedWorkspaceUnavailable();
  const now = new Date().toISOString();
  await db.query(
    `INSERT INTO hosted_workspace_membership (
       workspace_id, user_id, role, status, revision, granted_by_user_id, created_at, updated_at, revoked_at
     ) VALUES ($1, $2, $3, $4, 1, $5, $6, $6, $7)
     ON CONFLICT (workspace_id, user_id) DO UPDATE SET
       role = EXCLUDED.role,
       status = EXCLUDED.status,
       revision = hosted_workspace_membership.revision + 1,
       updated_at = EXCLUDED.updated_at,
       revoked_at = EXCLUDED.revoked_at`,
    [
      input.workspaceId,
      input.userId,
      input.role,
      input.status,
      input.grantedByUserId,
      now,
      input.status === "REVOKED" ? now : null,
    ],
  );
}
