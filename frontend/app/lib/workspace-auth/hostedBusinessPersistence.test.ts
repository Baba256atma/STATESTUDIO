/**
 * NEM-HOST-06 focused Hosted business persistence tests.
 * Isolated PGlite. Synthetic identities. No production database.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { createCanonicalObject, resetCanonicalObjectsForTests } from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectIndicatorAssignment,
  getCanonicalObjectKpiSelection,
  installHostedCanonicalObjectKpiSelections,
  listCanonicalObjectKpiSelectionRecords,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { EMPTY_INDICATOR_ASSIGNMENT } from "../scene-org/indicatorAssignmentContract.ts";
import {
  createDecisionGoal,
  exportDecisionDomainWorkspace,
  installHostedDecisionDomainWorkspace,
  listDecisionGoals,
  renameDecisionGoal,
  resetDecisionDomainForTests,
} from "../scene-org/canonicalDecisionDomain.ts";
import {
  approveDeckGoalKpiRelationship,
  installHostedDeckGoalKpiRelationships,
  listActiveDeckGoalKpiRelationships,
  listStoredDeckGoalKpiRelationships,
  resetDeckGoalKpiRelationshipsForTests,
} from "../scene-org/deckGoalKpiRelationship.ts";
import {
  closeProblem,
  confirmProblem,
  createProblemProposal,
  exportProblemWorkspace,
  installHostedProblemWorkspace,
  linkProblemKpiContext,
  linkProblemObject,
  listProblemsByLifecycle,
  resetProblemProposalsForTests,
} from "../scene-org/problemManagement.ts";
import { resetCausalInvestigationDomainForTests } from "../scene-org/canonicalCausalInvestigationDomain.ts";
import { createManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, upsertWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { executeNexoFamilyAnalyticalPath } from "../nexo-family/nexoFamilyAnalyticalPath.ts";
import { MANUFACTURING_REPLACEMENT_CSV, PRODUCTION_HISTORY_CSV } from "../nexo-family/nexoFamilyBusinessFixtures.ts";
import { HOSTED_BUSINESS_SCHEMA_SQL, HOSTED_MANAGEMENT_SCHEMA_SQL, HOSTED_OBJECT_SCHEMA_SQL } from "./hostedManagementSchema.ts";
import { applyHostedManagementSchema, resetHostedManagementCacheForTests } from "./hostedManagementPersistence.ts";
import { createHostedWorkspace } from "./hostedWorkspaceCommands.ts";
import { authorizeNexoraWorkspace } from "./authorizeNexoraWorkspace.ts";
import { getHostedBusiness } from "./hostedBusinessHttp.ts";
import { bindNexoraAccountStorage, nexoraAccountStorageGeneration, resetNexoraAccountStorageForTests } from "./hostedAccountStorage.ts";
import {
  confirmHostedLegacyBusinessRecords,
  hostedBusinessLegacyPending,
  hostedBusinessRevisionKnown,
  hydrateHostedBusinessManagement,
  persistHostedBusinessIfRequired,
} from "./hostedBusinessClient.ts";
import {
  emptyHostedBusinessSnapshot,
  hostedBusinessSchemaPresent,
  readHostedBusinessSnapshot,
  replaceHostedBusinessSnapshot,
  resetHostedBusinessCacheForTests,
} from "./hostedBusinessPersistence.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  failHostedWorkspaceDatabaseForTests,
  hostedWorkspaceDatabase,
  openHostedWorkspaceDatabaseForTests,
} from "./hostedWorkspaceStore.ts";

const userA = Object.freeze({ userId: "dev:host06_a" });
const userB = Object.freeze({ userId: "dev:host06_b" });
const ATTAINMENT = "kpi.production.plan-attainment";
const VARIANCE = "kpi.production.variance";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

async function applySql(source: string): Promise<void> {
  const db = await hostedWorkspaceDatabase();
  for (const statement of source.split(";")) {
    const text = statement.trim();
    if (text.length > 0) await db.query(text);
  }
}

async function withDatabase(run: () => Promise<void>): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "nexora-host06-"));
  resetHostedManagementCacheForTests();
  resetHostedBusinessCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await run();
  } finally {
    failHostedWorkspaceDatabaseForTests(false);
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    resetHostedBusinessCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
}

function isolateDomain(): MemoryStorage {
  const store = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(store);
  resetDeckRegistryForTests();
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  resetDecisionDomainForTests(store);
  resetDeckGoalKpiRelationshipsForTests(store);
  resetProblemProposalsForTests(store);
  resetCausalInvestigationDomainForTests(store);
  return store;
}

function localCompany(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  return created!;
}

test("T39 fresh database migration creates HOST-06 tables without dropping prior records", async () => {
  await withDatabase(async () => {
    assert.equal(await hostedBusinessSchemaPresent(), false);
    await applyHostedManagementSchema();
    await applyHostedManagementSchema();
    assert.equal(await hostedBusinessSchemaPresent(), true);
    const db = await hostedWorkspaceDatabase();
    for (const table of ["hosted_business_management", "hosted_kpi_selection", "hosted_decision_goal", "hosted_goal_kpi_relationship", "hosted_problem", "hosted_deck", "hosted_canonical_object"]) {
      const present = await db.query<{ present: boolean | string }>(
        `SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = $1) AS present`,
        [table],
      );
      assert.equal(present.rows[0]?.present === true || present.rows[0]?.present === "t", true, table);
    }
  });
});

test("T40 existing schema upgrade preserves Hosted company records", async () => {
  await withDatabase(async () => {
    await applySql(HOSTED_MANAGEMENT_SCHEMA_SQL);
    await applySql(HOSTED_OBJECT_SCHEMA_SQL);
    const company = await createHostedWorkspace({ principal: userA, name: "Upgrade Company", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    assert.equal(await hostedBusinessSchemaPresent(), false);
    await applySql(HOSTED_BUSINESS_SCHEMA_SQL);
    resetHostedBusinessCacheForTests();
    assert.equal(await hostedBusinessSchemaPresent(), true);
    const snapshot = await readHostedBusinessSnapshot(company.value.workspaceId);
    assert.equal(snapshot.revision, 0);
    assert.equal(snapshot.kpiSelections.length, 0);
    const db = await hostedWorkspaceDatabase();
    const row = await db.query<{ name: string }>(`SELECT name FROM hosted_workspace WHERE workspace_id = $1`, [company.value.workspaceId]);
    assert.equal(row.rows[0]?.name, "Upgrade Company");
  });
});

test("T01-T06 T20 KPI selections persist, restore, isolate, and reject stale writes", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const companyA = await createHostedWorkspace({ principal: userA, name: "KPI Company", kind: "BUSINESS" });
    const companyB = await createHostedWorkspace({ principal: userB, name: "Other Company", kind: "BUSINESS" });
    assert.equal(companyA.ok && companyB.ok, true);
    if (!companyA.ok || !companyB.ok) return;
    const anonymous = await getHostedBusiness(companyA.value.workspaceId);
    assert.equal(anonymous.status, 401);
    const denied = await authorizeNexoraWorkspace({ principal: userB, workspaceId: companyA.value.workspaceId });
    assert.notEqual(denied.outcome, "AUTHORIZED");

    const first = await replaceHostedBusinessSnapshot(companyA.value.workspaceId, {
      expectedRevision: 0,
      kpiSelections: [{
        workspaceId: companyA.value.workspaceId,
        canonicalObjectId: "obj-line",
        kpiIds: [ATTAINMENT, VARIANCE],
        continuity: { [ATTAINMENT]: { generation: 1, withdrawals: 0 }, [VARIANCE]: { generation: 1, withdrawals: 0 } },
      }],
      decisionDomain: emptyHostedBusinessSnapshot(companyA.value.workspaceId).decisionDomain,
      goalRelationships: [],
      problems: emptyHostedBusinessSnapshot(companyA.value.workspaceId).problems,
      updatedBy: userA.userId,
    });
    assert.equal(first.revision, 1);
    assert.deepEqual(first.kpiSelections[0]?.kpiIds, [ATTAINMENT, VARIANCE]);

    const restored = await readHostedBusinessSnapshot(companyA.value.workspaceId);
    assert.equal(restored.revision, 1);
    assert.equal(restored.kpiSelections[0]?.canonicalObjectId, "obj-line");
    assert.equal(restored.kpiSelections[0]?.kpiIds.length, 2);

    const duplicate = await replaceHostedBusinessSnapshot(companyA.value.workspaceId, {
      expectedRevision: 1,
      kpiSelections: restored.kpiSelections,
      decisionDomain: restored.decisionDomain,
      goalRelationships: restored.goalRelationships,
      problems: restored.problems,
    });
    assert.equal(duplicate.revision, 1);
    assert.equal(duplicate.kpiSelections.length, 1);

    const removed = await replaceHostedBusinessSnapshot(companyA.value.workspaceId, {
      expectedRevision: 1,
      kpiSelections: [{
        workspaceId: companyA.value.workspaceId,
        canonicalObjectId: "obj-line",
        kpiIds: [ATTAINMENT],
        continuity: { [ATTAINMENT]: { generation: 1, withdrawals: 0 }, [VARIANCE]: { generation: 1, withdrawals: 1 } },
      }],
      decisionDomain: restored.decisionDomain,
      goalRelationships: [],
      problems: restored.problems,
    });
    assert.deepEqual(removed.kpiSelections[0]?.kpiIds, [ATTAINMENT]);

    await assert.rejects(
      () => replaceHostedBusinessSnapshot(companyA.value.workspaceId, {
        expectedRevision: 1,
        kpiSelections: removed.kpiSelections,
        decisionDomain: removed.decisionDomain,
        goalRelationships: [],
        problems: removed.problems,
      }),
      /stale_revision/,
    );

    const foreign = await readHostedBusinessSnapshot(companyB.value.workspaceId);
    assert.equal(foreign.kpiSelections.length, 0);
    await assert.rejects(() => readHostedBusinessSnapshot(DEMO_WORKSPACE_ID), /workspace_not_found/);
  });
});

test("T07-T16 Goal, relationship, and Problem records persist with deck isolation", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: userA, name: "Goal Company", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const workspaceId = company.value.workspaceId;
    const goal = {
      goalId: `goal:${workspaceId}:1`,
      workspaceId,
      deckId: "deck-production",
      name: "Hold attainment",
      description: "Keep the line on plan",
      lifecycleStatus: "ACTIVE" as const,
      provenance: "MANAGER_DEFINED" as const,
      targetValue: "90",
      measurementUnit: "%",
      timeHorizon: "2026-11",
      createdAt: "2026-12-23T00:00:00.000Z",
      updatedAt: "2026-12-23T00:00:00.000Z",
    };
    const otherGoal = { ...goal, goalId: `goal:${workspaceId}:2`, deckId: "deck-finance", name: "Hold cost" };
    const saved = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [{
        workspaceId,
        canonicalObjectId: "obj-line",
        kpiIds: [ATTAINMENT],
        continuity: { [ATTAINMENT]: { generation: 1, withdrawals: 0 } },
      }],
      decisionDomain: {
        nextGoal: 3,
        nextScenario: 1,
        nextDecision: 1,
        nextPlan: 1,
        nextRelationship: 1,
        goals: [goal, otherGoal],
        scenarios: [],
        decisions: [],
        plans: [],
        relationships: [],
        handoffReceipts: [],
      },
      goalRelationships: [{
        relationshipId: `dgkr:${workspaceId}:1`,
        workspaceId,
        deckId: "deck-production",
        goalId: goal.goalId,
        canonicalObjectId: "obj-line",
        kpiId: ATTAINMENT,
        reason: "Approved attainment indicator.",
        createdAt: goal.createdAt,
        updatedAt: goal.updatedAt,
      }],
      problems: {
        next: 2,
        nextLink: 3,
        problems: [{
          schemaVersion: 1,
          problemId: `prb_${workspaceId}_1`,
          workspaceId,
          deckId: "deck-production",
          title: "Shortfall",
          statement: "Actual output is below plan.",
          description: "Review the line.",
          source: "MANAGER_REPORTED",
          status: "PROPOSED",
          revision: 1,
          links: { objects: [], kpiContexts: [], goals: [], keyResults: [], evidence: [], investigations: [], scenarios: [], decisions: [] },
          createdAt: goal.createdAt,
          updatedAt: goal.updatedAt,
        }],
        operations: {},
      },
    });
    assert.equal(saved.decisionDomain.goals.length, 2);
    assert.equal(saved.goalRelationships.length, 1);
    assert.equal(saved.problems.problems.length, 1);

    const edited = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: saved.revision,
      kpiSelections: saved.kpiSelections,
      decisionDomain: {
        ...saved.decisionDomain,
        goals: saved.decisionDomain.goals.map((entry) => entry.goalId === goal.goalId ? { ...entry, name: "Hold attainment this month", updatedAt: "2026-12-23T01:00:00.000Z" } : entry),
      },
      goalRelationships: saved.goalRelationships,
      problems: {
        ...saved.problems,
        problems: saved.problems.problems.map((entry) => {
          const problem = entry as { status: string };
          return { ...problem, status: "CONFIRMED", revision: 2 };
        }),
      },
    });
    const restored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(restored.decisionDomain.goals.find((entry) => entry.goalId === goal.goalId)?.name, "Hold attainment this month");
    assert.equal(restored.decisionDomain.goals.filter((entry) => entry.deckId === "deck-finance").length, 1);
    assert.equal((restored.problems.problems[0] as { status: string }).status, "CONFIRMED");
    assert.equal(edited.revision, 2);

    const archived = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: restored.revision,
      kpiSelections: restored.kpiSelections,
      decisionDomain: restored.decisionDomain,
      goalRelationships: restored.goalRelationships,
      problems: {
        ...restored.problems,
        problems: restored.problems.problems.map((entry) => ({ ...(entry as object), status: "CLOSED", revision: 3 })),
      },
    });
    assert.equal((archived.problems.problems[0] as { status: string }).status, "CLOSED");
    assert.equal(archived.kpiSelections[0]?.kpiIds[0], ATTAINMENT);
  });
});

test("T17-T19 T21-T24 T27 independent restore, isolation, demo refusal, and store failure", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: userA, name: "Restore Company", kind: "BUSINESS" });
    const project = await createHostedWorkspace({ principal: userA, name: "Restore Project", kind: "PROJECT" });
    assert.equal(company.ok && project.ok, true);
    if (!company.ok || !project.ok) return;
    const saved = await replaceHostedBusinessSnapshot(company.value.workspaceId, {
      expectedRevision: 0,
      kpiSelections: [{
        workspaceId: company.value.workspaceId,
        canonicalObjectId: "obj-a",
        kpiIds: [ATTAINMENT],
        continuity: {},
      }],
      decisionDomain: emptyHostedBusinessSnapshot(company.value.workspaceId).decisionDomain,
      goalRelationships: [],
      problems: emptyHostedBusinessSnapshot(company.value.workspaceId).problems,
    });
    const restored = await readHostedBusinessSnapshot(company.value.workspaceId);
    assert.equal(restored.kpiSelections[0]?.canonicalObjectId, "obj-a");
    const projectSnapshot = await readHostedBusinessSnapshot(project.value.workspaceId);
    assert.equal(projectSnapshot.kpiSelections.length, 0);
    failHostedWorkspaceDatabaseForTests(true);
    await assert.rejects(() => readHostedBusinessSnapshot(company.value.workspaceId), /data_store_unavailable/);
    failHostedWorkspaceDatabaseForTests(false);
    assert.equal(saved.revision, 1);
  });
});

test("T05 T06 T28-T31 local domain restore keeps suggestions unapproved and Local compatibility", () => {
  isolateDomain();
  const workspace = localCompany("Local HOST-06 Company");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  const object = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Line",
    responsibility: "Produce planned output",
    deckId: deck.value.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, object.value.canonicalObjectId), null);
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [ATTAINMENT, VARIANCE],
  });
  assert.equal(saved.ok, true);
  const exported = listCanonicalObjectKpiSelectionRecords(workspace.workspaceId);
  resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
  assert.equal(getCanonicalObjectKpiSelection(workspace.workspaceId, object.value.canonicalObjectId), null);
  assert.equal(installHostedCanonicalObjectKpiSelections({ workspaceId: workspace.workspaceId, selections: exported }).ok, true);
  assert.deepEqual([...(getCanonicalObjectKpiSelection(workspace.workspaceId, object.value.canonicalObjectId)?.kpiIds ?? [])].sort(), [ATTAINMENT, VARIANCE].sort());

  const goal = createDecisionGoal({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, name: "Hold plan" });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  const renamed = renameDecisionGoal({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, goalId: goal.value.goalId, name: "Hold plan this month" });
  assert.equal(renamed.ok, true);
  const bucket = exportDecisionDomainWorkspace(workspace.workspaceId);
  resetDecisionDomainForTests(new MemoryStorage());
  assert.equal(listDecisionGoals(workspace.workspaceId, deck.value.deckId).length, 0);
  assert.equal(installHostedDecisionDomainWorkspace({ workspaceId: workspace.workspaceId, bucket }).ok, true);
  assert.equal(listDecisionGoals(workspace.workspaceId, deck.value.deckId)[0]?.name, "Hold plan this month");

  const approved = approveDeckGoalKpiRelationship({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    goalId: goal.value.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: ATTAINMENT,
    reason: "Approved attainment indicator.",
  });
  assert.equal(approved.ok, true);
  const relationships = listStoredDeckGoalKpiRelationships(workspace.workspaceId);
  resetDeckGoalKpiRelationshipsForTests(new MemoryStorage());
  assert.equal(installHostedDeckGoalKpiRelationships({ workspaceId: workspace.workspaceId, relationships }).ok, true);
  assert.equal(listActiveDeckGoalKpiRelationships({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId }).length, 1);

  const problem = createProblemProposal({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    title: "Shortfall",
    statement: "Actual output is below plan.",
    operationId: "create-1",
  });
  assert.equal(problem.ok, true);
  if (!problem.ok) return;
  assert.equal(linkProblemObject({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId }).ok, true);
  assert.equal(linkProblemKpiContext({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId, kpiId: ATTAINMENT }).ok, true);
  const linked = exportProblemWorkspace(workspace.workspaceId).problems.find((entry) => entry.problemId === problem.value.problemId);
  assert.ok(linked);
  const confirmed = confirmProblem({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    problemId: problem.value.problemId,
    operationId: "confirm-1",
    expectedRevision: linked!.revision,
    intent: "CONFIRM",
  });
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  const closed = closeProblem({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    problemId: problem.value.problemId,
    operationId: "close-1",
    expectedRevision: confirmed.value.revision,
    intent: "CLOSE",
    reason: "The line recovered.",
  });
  assert.equal(closed.ok, true);
  const problemBucket = exportProblemWorkspace(workspace.workspaceId);
  resetProblemProposalsForTests(new MemoryStorage());
  assert.equal(installHostedProblemWorkspace({ workspaceId: workspace.workspaceId, bucket: problemBucket }).ok, true);
  const history = listProblemsByLifecycle(workspace.workspaceId, deck.value.deckId, "HISTORICAL");
  assert.equal(history.ok && history.value.length, 1);
  const pending = listProblemsByLifecycle(workspace.workspaceId, deck.value.deckId, "PENDING");
  assert.equal(pending.ok && pending.value.length, 0);

  upsertWorkspace({
    workspaceId: DEMO_WORKSPACE_ID,
    workspaceName: "Demo",
    status: "active",
    createdAt: "2026-12-23T00:00:00.000Z",
    updatedAt: "2026-12-23T00:00:00.000Z",
    lastOpenedAt: "2026-12-23T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  const demoSave = saveCanonicalObjectKpiSelection({
    workspaceId: DEMO_WORKSPACE_ID,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [ATTAINMENT],
  });
  assert.equal(demoSave.ok, false);
});

test("T32-T36 analytical integrity remains after restored approvals", async () => {
  isolateDomain();
  const { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } = await import("../data-reality/csvRealDataImportStore.ts");
  const { interpretCsvSemantics } = await import("../data-reality/csvSemanticUnderstanding.ts");
  const { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings, updateCsvColumnMapping } = await import("../data-reality/csvRealDataVerticalSlice.ts");
  const { assignManagerDatasetReference } = await import("../deck/nexoraDeckDatasetReferenceAuthority.ts");
  const { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } = await import("../deck/nexoraDeckDatasetReferenceRegistry.ts");
  const { assignCanonicalObjectToDeck, linkCanonicalObjectDataset } = await import("../scene-org/canonicalObjectRegistry.ts");
  const { setActiveWorkspace } = await import("../workspace/workspaceRegistryStore.ts");
  resetCsvRealDataImportStoreForTests();
  const store = isolateDomain();
  setDeckDatasetReferenceStorageForTests(store);
  resetDeckDatasetReferencesForTests();

  const run = (csvText: string, name: string) => {
    const workspace = localCompany(name);
    const input = {
      workspaceId: workspace.workspaceId,
      fileName: "production.csv",
      fileSize: csvText.length,
      csvText,
      importId: "production.csv",
      importedAt: "2026-11-16T00:00:00.000Z",
    };
    const parse = parseCsvDeterministically(csvText);
    let mapping = interpretCsvSemantics({
      input,
      parse,
      structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
    });
    for (const columnName of ["Date", "Product", "Planned_Production", "Actual_Production", "Defective_Units", "Operating_Cost", "Overtime_Hours"]) {
      const column = mapping.mappings.find((entry) => entry.sourceColumn === columnName);
      if (!column?.targetId) throw new Error(columnName);
      mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
    }
    const prepared = prepareCsvRealDataImport(input, mapping);
    assert.equal(prepared.ready, true, prepared.errors.join("\n"));
    setActiveWorkspace(workspace.workspaceId);
    const committed = commitPreparedCsvRealDataImport({
      prepared,
      expectedWorkspaceId: workspace.workspaceId,
      mode: "new",
      committedAt: "2026-11-16T00:00:00.000Z",
    });
    assert.equal(committed.committed, true, committed.reason);
    const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
    assert.equal(deck.ok, true);
    if (!deck.ok || !committed.current) throw new Error("setup");
    assignManagerDatasetReference({ workspaceId: workspace.workspaceId, deckId: deck.value.deckId, datasetId: committed.current.sourceContextId });
    const object = createCanonicalObject({
      workspaceId: workspace.workspaceId,
      objectType: "ORGANIZATION_UNIT",
      displayName: "Pilot Production Line",
      responsibility: "Produce planned output",
    });
    assert.equal(object.ok, true);
    if (!object.ok) throw new Error("object");
    linkCanonicalObjectDataset({ workspaceId: workspace.workspaceId, canonicalObjectId: object.value.canonicalObjectId, datasetId: committed.current.sourceContextId });
    assignCanonicalObjectToDeck({ workspaceId: workspace.workspaceId, canonicalObjectId: object.value.canonicalObjectId, deckId: deck.value.deckId });
    saveCanonicalObjectKpiSelection({ workspaceId: workspace.workspaceId, canonicalObjectId: object.value.canonicalObjectId, kpiIds: [ATTAINMENT] });
    return { workspace, deck: deck.value, object: object.value };
  };

  const sameDay = run(MANUFACTURING_REPLACEMENT_CSV, "HOST06 same-day");
  const trend = executeNexoFamilyAnalyticalPath({
    workspaceId: sameDay.workspace.workspaceId,
    utterance: "Show the production trend.",
    deckId: sameDay.deck.deckId,
    canonicalObjectId: sameDay.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(trend?.status, "INSUFFICIENT_DATA");
  const forecast = executeNexoFamilyAnalyticalPath({
    workspaceId: sameDay.workspace.workspaceId,
    utterance: "Forecast actual production.",
    deckId: sameDay.deck.deckId,
    canonicalObjectId: sameDay.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(forecast?.status, "INSUFFICIENT_DATA");
  const attainment = executeNexoFamilyAnalyticalPath({
    workspaceId: sameDay.workspace.workspaceId,
    utterance: "Compare actual production with planned production.",
    deckId: sameDay.deck.deckId,
    canonicalObjectId: sameDay.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(attainment?.result?.status, "known");
  if (attainment?.result?.status === "known") assert.equal(attainment.result.value, 90);

  const history = run(PRODUCTION_HISTORY_CSV, "HOST06 history");
  const historyTrend = executeNexoFamilyAnalyticalPath({
    workspaceId: history.workspace.workspaceId,
    utterance: "Show the production trend.",
    deckId: history.deck.deckId,
    canonicalObjectId: history.object.canonicalObjectId,
    dataObjectId: null,
  });
  assert.equal(historyTrend?.status, "SUCCESS");
});

test("T28 T29 legacy browser records stay local until confirmation and lose to server conflicts", async () => {
  isolateDomain();
  resetNexoraAccountStorageForTests();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:host06_a" });
  const workspaceId = "ws_aaaaaaaaaaaaaaaaaaaaaa";
  upsertWorkspace({
    workspaceId,
    workspaceName: "Legacy HOST-06 Company",
    status: "active",
    createdAt: "2026-12-23T00:00:00.000Z",
    updatedAt: "2026-12-23T00:00:00.000Z",
    lastOpenedAt: "2026-12-23T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  const object = createCanonicalObject({
    workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Legacy Line",
    responsibility: "Produce planned output",
  });
  assert.equal(object.ok, true);
  if (!object.ok) return;
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiIds: [ATTAINMENT],
  }).ok, true);

  const originalFetch = globalThis.fetch;
  const empty = emptyHostedBusinessSnapshot(workspaceId);
  let putCount = 0;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "PUT") {
      putCount += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { kpiSelections?: unknown };
      return new Response(JSON.stringify({ ...empty, revision: 1, kpiSelections: body.kpiSelections ?? [] }), { status: 200 });
    }
    return new Response(JSON.stringify(empty), { status: 200 });
  }) as typeof fetch;

  try {
    const pending = await hydrateHostedBusinessManagement({ workspaceId, generation: nexoraAccountStorageGeneration() });
    assert.equal(pending, "legacy-pending");
    assert.equal(hostedBusinessLegacyPending(workspaceId), true);
    assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, object.value.canonicalObjectId)?.kpiIds, [ATTAINMENT]);
    assert.equal(putCount, 0);

    const confirmed = await confirmHostedLegacyBusinessRecords(workspaceId);
    assert.equal(confirmed.ok, true);
    assert.equal(putCount, 1);
    assert.equal(hostedBusinessLegacyPending(workspaceId), false);

    resetCanonicalObjectKpiSelectionsForTests(new MemoryStorage());
    assert.equal(saveCanonicalObjectKpiSelection({
      workspaceId,
      canonicalObjectId: object.value.canonicalObjectId,
      kpiIds: [ATTAINMENT],
    }).ok, true);
    globalThis.fetch = (async () => new Response(JSON.stringify({
      ...empty,
      revision: 2,
      kpiSelections: [{
        workspaceId,
        canonicalObjectId: object.value.canonicalObjectId,
        kpiIds: [VARIANCE],
        continuity: { [VARIANCE]: { generation: 1, withdrawals: 0 } },
      }],
    }), { status: 200 })) as typeof fetch;
    const conflict = await hydrateHostedBusinessManagement({ workspaceId, generation: nexoraAccountStorageGeneration() });
    assert.equal(conflict, "conflict");
    assert.deepEqual(getCanonicalObjectKpiSelection(workspaceId, object.value.canonicalObjectId)?.kpiIds, [VARIANCE]);
  } finally {
    globalThis.fetch = originalFetch;
    resetNexoraAccountStorageForTests();
  }
});

test("HOST-07 Problem persist waits for Hosted revision hydration", async () => {
  isolateDomain();
  resetNexoraAccountStorageForTests();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:host06_a" });
  const workspaceId = "ws_bbbbbbbbbbbbbbbbbbbbbb";
  const originalFetch = globalThis.fetch;
  let putCount = 0;
  let putRevision: number | null = null;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "PUT") {
      putCount += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { expectedRevision?: number };
      putRevision = body.expectedRevision ?? null;
      return new Response(JSON.stringify({
        ...emptyHostedBusinessSnapshot(workspaceId),
        revision: (body.expectedRevision ?? 0) + 1,
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      ...emptyHostedBusinessSnapshot(workspaceId),
      revision: 3,
    }), { status: 200 });
  }) as typeof fetch;
  try {
    assert.equal(hostedBusinessRevisionKnown(workspaceId), false);
    const blocked = await persistHostedBusinessIfRequired(workspaceId);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.error, "hydration_pending");
    assert.equal(putCount, 0);

    const hydrated = await hydrateHostedBusinessManagement({ workspaceId, generation: nexoraAccountStorageGeneration() });
    assert.equal(hydrated, "installed");
    assert.equal(hostedBusinessRevisionKnown(workspaceId), true);
    const saved = await persistHostedBusinessIfRequired(workspaceId);
    assert.equal(saved.ok, true);
    assert.equal(putCount, 1);
    assert.equal(putRevision, 3);
  } finally {
    globalThis.fetch = originalFetch;
    resetNexoraAccountStorageForTests();
  }
});

test("FINAL-R overlapping Hosted persists wait so approved writes keep the current revision", async () => {
  isolateDomain();
  resetNexoraAccountStorageForTests();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:host06_a" });
  const workspaceId = "ws_cccccccccccccccccccccc";
  const originalFetch = globalThis.fetch;
  const expectedRevisions: number[] = [];
  let revision = 3;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "PUT") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { expectedRevision?: number };
      expectedRevisions.push(body.expectedRevision ?? -1);
      await new Promise((resolve) => setTimeout(resolve, 30));
      if (body.expectedRevision !== revision) {
        return new Response(JSON.stringify({ error: "stale_revision" }), { status: 409 });
      }
      revision += 1;
      return new Response(JSON.stringify({
        ...emptyHostedBusinessSnapshot(workspaceId),
        revision,
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      ...emptyHostedBusinessSnapshot(workspaceId),
      revision,
    }), { status: 200 });
  }) as typeof fetch;
  try {
    const hydrated = await hydrateHostedBusinessManagement({ workspaceId, generation: nexoraAccountStorageGeneration() });
    assert.equal(hydrated, "installed");
    const [first, second] = await Promise.all([
      persistHostedBusinessIfRequired(workspaceId),
      persistHostedBusinessIfRequired(workspaceId),
    ]);
    assert.equal(first.ok, true);
    assert.equal(second.ok, true);
    assert.deepEqual(expectedRevisions, [3, 4]);
    assert.equal(revision, 5);
  } finally {
    globalThis.fetch = originalFetch;
    resetNexoraAccountStorageForTests();
  }
});

test("IND-01 hosted classification persists independently and legacy records stay unclassified", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: userA, name: "IND-01 Hosted", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const workspaceId = company.value.workspaceId;
    const delivery = "kpi.shipping.on-time-rate";
    const goalA = {
      goalId: `goal:${workspaceId}:1`,
      workspaceId,
      deckId: "deck-production",
      name: "Improve On-Time Delivery Performance.",
      description: "",
      lifecycleStatus: "ACTIVE" as const,
      provenance: "MANAGER_DEFINED" as const,
      targetValue: "95",
      measurementUnit: "%",
      timeHorizon: "2026-12",
      createdAt: "2026-12-29T00:00:00.000Z",
      updatedAt: "2026-12-29T00:00:00.000Z",
    };
    const goalB = { ...goalA, goalId: `goal:${workspaceId}:2`, name: "Report Monthly Delivery Results." };
    const saved = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [{
        workspaceId,
        canonicalObjectId: "obj-production",
        kpiIds: [delivery],
        continuity: { [delivery]: { generation: 1, withdrawals: 0 } },
        assignments: {
          [delivery]: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "PI", criticality: "MEDIUM" },
        },
      }],
      decisionDomain: {
        nextGoal: 3,
        nextScenario: 1,
        nextDecision: 1,
        nextPlan: 1,
        nextRelationship: 1,
        goals: [goalA, goalB],
        scenarios: [],
        decisions: [],
        plans: [],
        relationships: [],
        handoffReceipts: [],
      },
      goalRelationships: [
        {
          relationshipId: `dgkr:${workspaceId}:1`,
          workspaceId,
          deckId: "deck-production",
          goalId: goalA.goalId,
          canonicalObjectId: "obj-production",
          kpiId: delivery,
          reason: "Measures delivery performance.",
          createdAt: goalA.createdAt,
          updatedAt: goalA.updatedAt,
          assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", criticality: "HIGH", target: 95, desiredDirection: "HIGHER", evaluationFrequency: "WEEKLY" },
        },
        {
          relationshipId: `dgkr:${workspaceId}:2`,
          workspaceId,
          deckId: "deck-production",
          goalId: goalB.goalId,
          canonicalObjectId: "obj-production",
          kpiId: delivery,
          reason: "Reports monthly delivery results.",
          createdAt: goalB.createdAt,
          updatedAt: goalB.updatedAt,
          assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "RI", evaluationFrequency: "MONTHLY" },
        },
      ],
      problems: emptyHostedBusinessSnapshot(workspaceId).problems,
    });
    const restored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(saved.revision, 1);
    assert.equal((restored.kpiSelections[0]?.assignments as { [key: string]: { classification: string } })[delivery].classification, "PI");
    assert.equal((restored.goalRelationships[0]?.assignment as { classification: string }).classification, "KPI");
    assert.equal((restored.goalRelationships[1]?.assignment as { classification: string }).classification, "RI");

    isolateDomain();
    assert.equal(installHostedCanonicalObjectKpiSelections({ workspaceId, selections: restored.kpiSelections }).ok, true);
    assert.equal(getCanonicalObjectIndicatorAssignment(workspaceId, "obj-production", delivery)?.classification, "PI");
    assert.equal(installHostedDeckGoalKpiRelationships({ workspaceId, relationships: restored.goalRelationships }).ok, true);
    assert.equal(listStoredDeckGoalKpiRelationships(workspaceId)[0]?.assignment.classification, "KPI");
    assert.equal(listStoredDeckGoalKpiRelationships(workspaceId)[1]?.assignment.classification, "RI");

    const legacy = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: restored.revision,
      kpiSelections: [{
        workspaceId,
        canonicalObjectId: "obj-production",
        kpiIds: [delivery],
        continuity: { [delivery]: { generation: 1, withdrawals: 0 } },
      }],
      decisionDomain: restored.decisionDomain,
      goalRelationships: [{
        relationshipId: `dgkr:${workspaceId}:1`,
        workspaceId,
        deckId: "deck-production",
        goalId: goalA.goalId,
        canonicalObjectId: "obj-production",
        kpiId: delivery,
        reason: "Legacy link.",
        createdAt: goalA.createdAt,
        updatedAt: goalA.updatedAt,
      }],
      problems: restored.problems,
    });
    const legacyRestored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(legacy.revision, 2);
    assert.equal((legacyRestored.goalRelationships[0]?.assignment as { classification: string | null }).classification, null);
  });
});

test("MGT-02 hosted investigation problem links persist and legacy snapshots stay readable", async () => {
  await withDatabase(async () => {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: userA, name: "MGT-02 Hosted", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const workspaceId = company.value.workspaceId;
    const investigationId = `cause:${encodeURIComponent(workspaceId)}:1`;
    const saved = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [],
      decisionDomain: emptyHostedBusinessSnapshot(workspaceId).decisionDomain,
      goalRelationships: [],
      problems: {
        next: 2,
        nextLink: 1,
        problems: [{
          schemaVersion: 1,
          problemId: `prb_${workspaceId}_1`,
          workspaceId,
          deckId: "deck-production",
          title: "Delivery",
          statement: "Delivery performance below the approved target.",
          description: null,
          source: "MANAGER_REPORTED",
          status: "CONFIRMED",
          evidenceStatus: "MISSING",
          detectedAt: null,
          confirmedAt: "2026-12-29T00:00:00.000Z",
          confirmedByLabel: null,
          ownerLabel: null,
          severity: null,
          urgency: null,
          closureReason: null,
          dismissalReason: null,
          reopenReason: null,
          dismissedAt: null,
          closedAt: null,
          reopenedAt: null,
          outcomeVerified: false,
          revision: 2,
          lifecycle: [],
          links: { objects: [], kpiContexts: [], goals: [], keyResults: [], evidence: [], investigations: [investigationId], scenarios: [], decisions: [] },
          createdAt: "2026-12-29T00:00:00.000Z",
          updatedAt: "2026-12-29T00:00:00.000Z",
        }],
        operations: {},
      },
      investigations: {
        nextInvestigation: 2,
        nextObservation: 1,
        nextHypothesis: 1,
        nextReview: 1,
        investigations: [{
          investigationId,
          workspaceId,
          deckId: "deck-production",
          title: "Delivery investigation",
          problemStatement: "Delivery performance below the approved target.",
          problemId: `prb_${workspaceId}_1`,
          lifecycleStatus: "DRAFT",
          provenance: "MANAGER_DECLARED",
          createdAt: "2026-12-29T00:00:00.000Z",
          updatedAt: "2026-12-29T00:00:00.000Z",
        }],
        observations: [],
        hypotheses: [],
        reviews: [],
      },
    });
    const restored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(saved.revision, 1);
    assert.equal((restored.investigations.investigations[0] as { problemId: string }).problemId, `prb_${workspaceId}_1`);
    const other = await createHostedWorkspace({ principal: userB, name: "MGT-02 Other", kind: "BUSINESS" });
    assert.equal(other.ok, true);
    if (!other.ok) return;
    assert.equal((await authorizeNexoraWorkspace({ principal: userB, workspaceId })).outcome, "NOT_AUTHORIZED");

    const omitted = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: restored.revision,
      kpiSelections: [],
      decisionDomain: restored.decisionDomain,
      goalRelationships: [],
      problems: { ...restored.problems, next: restored.problems.next },
    });
    const omittedRestored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal(omitted.revision, restored.revision);
    assert.equal(omittedRestored.investigations.investigations.length, 1);
    assert.equal((omittedRestored.investigations.investigations[0] as { problemId: string }).problemId, `prb_${workspaceId}_1`);
  });
});
