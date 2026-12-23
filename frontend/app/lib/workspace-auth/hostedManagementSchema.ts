/**
 * NEM-HOST-03 — additive hosted management schema.
 *
 * Ordinary application startup does not apply this SQL.
 * Preparation is explicit and repeatable.
 */

export const HOSTED_MANAGEMENT_SCHEMA_VERSION = "NEM-HOST-03.1" as const;
export const HOSTED_OBJECT_SCHEMA_VERSION = "NEM-HOST-04.1" as const;
export const HOSTED_BUSINESS_SCHEMA_VERSION = "NEM-HOST-06.1" as const;

export const HOSTED_MANAGEMENT_SCHEMA_SQL = `
ALTER TABLE hosted_workspace ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE hosted_workspace ADD COLUMN IF NOT EXISTS metadata_revision integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS hosted_deck (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  deck_id text NOT NULL,
  name text NOT NULL,
  description text,
  kind text NOT NULL CHECK (kind IN ('EXECUTIVE', 'DEPARTMENT', 'FUNCTIONAL')),
  status text NOT NULL CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  revision integer NOT NULL,
  sort_order integer NOT NULL,
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, deck_id)
);
CREATE INDEX IF NOT EXISTS hosted_deck_workspace_idx
  ON hosted_deck (workspace_id, sort_order, deck_id);
CREATE TABLE IF NOT EXISTS hosted_deck_dataset (
  workspace_id text NOT NULL,
  deck_id text NOT NULL,
  source_id text NOT NULL,
  revision integer NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, deck_id, source_id),
  FOREIGN KEY (workspace_id, deck_id)
    REFERENCES hosted_deck (workspace_id, deck_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, source_id)
    REFERENCES hosted_data_source (workspace_id, source_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hosted_deck_dataset_source_idx
  ON hosted_deck_dataset (workspace_id, source_id, deck_id);
CREATE TABLE IF NOT EXISTS hosted_operation_receipt (
  operation_id text PRIMARY KEY,
  workspace_id text NOT NULL,
  actor_user_id text NOT NULL,
  payload_hash text NOT NULL,
  result_json text NOT NULL,
  created_at timestamptz NOT NULL
);
`;

/**
 * NEM-HOST-04.1 — additive canonical Object, Deck participation, and Dataset links.
 * Ordinary application startup does not apply this SQL.
 */
export const HOSTED_OBJECT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS hosted_canonical_object_counter (
  workspace_id text PRIMARY KEY REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  next_number integer NOT NULL
);
CREATE TABLE IF NOT EXISTS hosted_canonical_object (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  canonical_object_id text NOT NULL,
  display_name text NOT NULL,
  object_type text NOT NULL CHECK (object_type IN ('ORGANIZATION_UNIT', 'MACHINE', 'PERSON_ROLE', 'ACTIVITY', 'RESOURCE', 'PROJECT', 'PRODUCT')),
  description text,
  responsibility text,
  attributes_json text NOT NULL,
  provenance text NOT NULL CHECK (provenance IN ('MANAGER_CREATED', 'VERIFIED_DATASET_MAPPING', 'MANAGER_APPROVED_PROPOSAL')),
  lifecycle_status text NOT NULL CHECK (lifecycle_status IN ('ACTIVE', 'ARCHIVED', 'DELETED')),
  reconciliation_status text NOT NULL CHECK (reconciliation_status IN ('NONE', 'CURRENT', 'MISSING_FROM_SOURCE', 'PENDING_REVIEW')),
  schema_version integer NOT NULL,
  revision integer NOT NULL,
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, canonical_object_id)
);
CREATE INDEX IF NOT EXISTS hosted_canonical_object_workspace_idx
  ON hosted_canonical_object (workspace_id, lifecycle_status, display_name);
CREATE TABLE IF NOT EXISTS hosted_deck_object (
  workspace_id text NOT NULL,
  deck_id text NOT NULL,
  canonical_object_id text NOT NULL,
  revision integer NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, deck_id, canonical_object_id),
  FOREIGN KEY (workspace_id, deck_id)
    REFERENCES hosted_deck (workspace_id, deck_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, canonical_object_id)
    REFERENCES hosted_canonical_object (workspace_id, canonical_object_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hosted_deck_object_object_idx
  ON hosted_deck_object (workspace_id, canonical_object_id, deck_id);
CREATE TABLE IF NOT EXISTS hosted_object_dataset (
  workspace_id text NOT NULL,
  canonical_object_id text NOT NULL,
  source_id text NOT NULL,
  revision integer NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, canonical_object_id, source_id),
  FOREIGN KEY (workspace_id, canonical_object_id)
    REFERENCES hosted_canonical_object (workspace_id, canonical_object_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, source_id)
    REFERENCES hosted_data_source (workspace_id, source_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hosted_object_dataset_source_idx
  ON hosted_object_dataset (workspace_id, source_id, canonical_object_id);
`;

/**
 * NEM-HOST-06.1 — additive Hosted authority for approved KPI selections,
 * Decision Goals, Goal relationships, and Canonical Problems.
 * Ordinary application startup does not apply this SQL.
 */
export const HOSTED_BUSINESS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS hosted_business_management (
  workspace_id text PRIMARY KEY REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  revision integer NOT NULL,
  payload_json text NOT NULL,
  payload_hash text NOT NULL,
  updated_by text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS hosted_business_management_updated_idx
  ON hosted_business_management (updated_at);
CREATE TABLE IF NOT EXISTS hosted_kpi_selection (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  canonical_object_id text NOT NULL,
  record_json text NOT NULL,
  revision integer NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, canonical_object_id)
);
CREATE TABLE IF NOT EXISTS hosted_decision_goal (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  goal_id text NOT NULL,
  deck_id text NOT NULL,
  record_json text NOT NULL,
  revision integer NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, goal_id)
);
CREATE INDEX IF NOT EXISTS hosted_decision_goal_deck_idx
  ON hosted_decision_goal (workspace_id, deck_id, goal_id);
CREATE TABLE IF NOT EXISTS hosted_goal_kpi_relationship (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  relationship_id text NOT NULL,
  deck_id text NOT NULL,
  goal_id text NOT NULL,
  canonical_object_id text NOT NULL,
  kpi_id text NOT NULL,
  record_json text NOT NULL,
  revision integer NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, relationship_id),
  UNIQUE (workspace_id, deck_id, goal_id, canonical_object_id, kpi_id)
);
CREATE INDEX IF NOT EXISTS hosted_goal_kpi_relationship_deck_idx
  ON hosted_goal_kpi_relationship (workspace_id, deck_id, goal_id);
CREATE TABLE IF NOT EXISTS hosted_problem (
  workspace_id text NOT NULL REFERENCES hosted_workspace (workspace_id) ON DELETE CASCADE,
  problem_id text NOT NULL,
  deck_id text NOT NULL,
  status text NOT NULL,
  record_json text NOT NULL,
  revision integer NOT NULL,
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (workspace_id, problem_id)
);
CREATE INDEX IF NOT EXISTS hosted_problem_deck_idx
  ON hosted_problem (workspace_id, deck_id, status);
`;
