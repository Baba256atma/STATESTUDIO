/**
 * NEM-HOST-02 — additive membership schema.
 *
 * This SQL is not applied by ordinary database open.
 * Production application requires a separate authorized rollout.
 */

export const HOSTED_MEMBERSHIP_SCHEMA_VERSION = "NEM-HOST-02.1" as const;

export const HOSTED_WORKSPACE_MEMBERSHIP_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS hosted_workspace_membership (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  user_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('OWNER', 'ADMINISTRATOR', 'MANAGER', 'ANALYST', 'VIEWER', 'CONSULTANT')),
  status text NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE', 'REVOKED')),
  revision integer NOT NULL,
  granted_by_user_id text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  revoked_at timestamptz,
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX IF NOT EXISTS hosted_workspace_membership_user_idx
  ON hosted_workspace_membership (user_id, status);
`;
