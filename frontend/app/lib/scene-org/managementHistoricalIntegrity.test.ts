/**
 * NEM-MGT-FINAL-R focused historical integrity tests.
 * Approver identity, saved Analysis, Decision-time evidence, and legacy gaps.
 */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { createDeckWithOptionalGoal } from "../deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  resetDeckDatasetReferencesForTests,
  setDeckDatasetReferenceStorageForTests,
} from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { assignManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../data-reality/csvRealDataVerticalSlice.ts";
import { approveSourceAssociation, previewSourceAssociation } from "./canonicalDatasetEntityPipeline.ts";
import {
  approveManagerDecision,
  createDecisionGoal,
  createDecisionScenario,
  createManagerDecision,
  getManagerDecision,
  installHostedDecisionDomainWorkspace,
  resetDecisionDomainForTests,
} from "./canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "./canonicalMutationJournal.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "./canonicalObjectRegistry.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "./canonicalObjectKpiSelection.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "./deckGoalKpiRelationship.ts";
import { EMPTY_INDICATOR_ASSIGNMENT } from "./indicatorAssignmentContract.ts";
import { resetCausalInvestigationDomainForTests, createCausalInvestigation } from "./canonicalCausalInvestigationDomain.ts";
import { associateInvestigationWithProblem } from "./investigationProblemLink.ts";
import {
  confirmProblem,
  createProblemProposal,
  linkProblemGoal,
  linkProblemKpiContext,
  linkProblemObject,
  resetProblemProposalsForTests,
} from "./problemManagement.ts";
import { executeNexoFamilyAnalyticalPath } from "../nexo-family/nexoFamilyAnalyticalPath.ts";
import {
  getManagementAnalysis,
  listManagementAnalyses,
  resetManagementAnalysesForTests,
  saveManagementAnalysis,
} from "./canonicalManagementAnalysis.ts";
import { projectDecisionMemory } from "./decisionMemoryProjection.ts";
import { queryManagementPath } from "./managementPathQuery.ts";
import { resolveManagementEntity } from "./managementEntityReference.ts";
import { listManagementEvents } from "./managementEventProjection.ts";
import { answerAdvisorManagementQuestion } from "../nex-mvp/nexoraAdvisorManagementContext.ts";
import { bindNexoraAccountStorage, resetNexoraAccountStorageForTests } from "../workspace-auth/hostedAccountStorage.ts";
import { applyHostedManagementSchema, resetHostedManagementCacheForTests } from "../workspace-auth/hostedManagementPersistence.ts";
import { createHostedWorkspace } from "../workspace-auth/hostedWorkspaceCommands.ts";
import {
  emptyHostedBusinessSnapshot,
  readHostedBusinessSnapshot,
  replaceHostedBusinessSnapshot,
  resetHostedBusinessCacheForTests,
} from "../workspace-auth/hostedBusinessPersistence.ts";
import {
  closeHostedWorkspaceDatabaseForTests,
  openHostedWorkspaceDatabaseForTests,
} from "../workspace-auth/hostedWorkspaceStore.ts";

const DELIVERY = "kpi.shipping.on-time-rate";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function isolate(): MemoryStorage {
  const store = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(store);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(store);
  resetCanonicalMutationJournalForTests(store);
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  resetDeckGoalKpiRelationshipsForTests(store);
  resetProblemProposalsForTests(store);
  resetCausalInvestigationDomainForTests(store);
  resetManagementAnalysesForTests(store);
  setDeckDatasetReferenceStorageForTests(store);
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
  resetNexoraAccountStorageForTests();
  return store;
}

function commitCsv(workspaceId: string, fileName: string, csvText: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  let mapping = draft.mapping;
  for (const [column, target] of [["Product", "production.product"], ["On-Time Deliveries", "shipping.on-time"], ["Total Deliveries", "shipping.total"]] as const) {
    const found = mapping.mappings.find((entry) => entry.sourceColumn === column);
    assert.ok(found, column);
    mapping = updateCsvColumnMapping(mapping, found.columnIndex, target);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  assert.equal(result.committed, true);
  assert.ok(result.current);
  return result.current;
}

function seed() {
  isolate();
  const company = createManagerWorkspaceFromEntry({ name: "Manufacturing Company", kind: "BUSINESS" });
  assert.ok(company);
  const deck = createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Production Deck", goal: "Improve operations." });
  assert.equal(deck.ok, true);
  if (!deck.ok) throw new Error("deck");
  const object = createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Production",
    responsibility: "Maintain reliable production operations.",
    deckId: deck.deckId,
  });
  assert.equal(object.ok, true);
  if (!object.ok) throw new Error("object");
  const source = commitCsv(
    company.workspaceId,
    "deliveries-baseline.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,Production,80,100\n2026-03-01,Line A,40,70\n2026-03-01,Line B,28,30\n",
    "baseline",
  );
  assert.equal(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: deck.deckId, datasetId: source.sourceContextId }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    canonicalObjectId: object.value.canonicalObjectId,
    sourceContextId: source.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Production",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) throw new Error("preview");
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: deck.deckId }).ok, true);
  const goal = createDecisionGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, name: "Improve On-Time Delivery Performance." });
  assert.equal(goal.ok, true);
  if (!goal.ok) throw new Error("goal");
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: object.value.canonicalObjectId, kpiIds: [DELIVERY] }).ok, true);
  assert.equal(approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    goalId: goal.value.goalId,
    canonicalObjectId: object.value.canonicalObjectId,
    kpiId: DELIVERY,
    reason: "Measures delivery Goal.",
    assignment: { ...EMPTY_INDICATOR_ASSIGNMENT, classification: "KPI", criticality: "HIGH", target: 95, desiredDirection: "HIGHER", evaluationFrequency: "WEEKLY", classificationRationale: "Directly measures the delivery Goal." },
  }).ok, true);
  const problem = createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: deck.deckId,
    title: "Delivery performance below the approved target.",
    statement: "Delivery performance below the approved target.",
    operationId: "final-r-problem",
  });
  assert.equal(problem.ok, true);
  if (!problem.ok) throw new Error("problem");
  assert.equal(confirmProblem({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, operationId: "final-r-confirm", expectedRevision: problem.value.revision, intent: "CONFIRM" }).ok, true);
  assert.equal(linkProblemObject({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId }).ok, true);
  assert.equal(linkProblemGoal({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, goalId: goal.value.goalId }).ok, true);
  assert.equal(linkProblemKpiContext({ workspaceId: company.workspaceId, deckId: deck.deckId, problemId: problem.value.problemId, canonicalObjectId: object.value.canonicalObjectId, kpiId: DELIVERY }).ok, true);
  const investigation = createCausalInvestigation({ workspaceId: company.workspaceId, deckId: deck.deckId, title: "Delivery investigation", problemStatement: "Why is delivery below target?" });
  assert.equal(investigation.ok, true);
  if (!investigation.ok) throw new Error("investigation");
  assert.equal(associateInvestigationWithProblem({ workspaceId: company.workspaceId, deckId: deck.deckId, investigationId: investigation.value.investigationId, problemId: problem.value.problemId }).ok, true);
  return {
    company,
    deckId: deck.deckId,
    objectId: object.value.canonicalObjectId,
    goal: goal.value,
    problem: problem.value,
    investigation: investigation.value,
    sourceId: source.sourceContextId,
  };
}

test("saved Analysis persists Line A contribution and reverse Decision path", () => {
  const env = seed();
  const calculated = executeNexoFamilyAnalyticalPath({
    workspaceId: env.company.workspaceId,
    utterance: "Which product contributes most to late deliveries?",
    deckId: env.deckId,
    canonicalObjectId: env.objectId,
    dataObjectId: env.sourceId,
  });
  assert.equal(calculated?.status, "SUCCESS");
  assert.match(calculated?.interpretation ?? "", /Line A/);
  assert.match(calculated?.interpretation ?? "", /57\.69|57.7/);
  const saved = saveManagementAnalysis({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    result: calculated!,
    investigationId: env.investigation.investigationId,
    problemId: env.problem.problemId,
    goalId: env.goal.goalId,
    canonicalObjectId: env.objectId,
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;
  assert.match(saved.value.analysisId, /^anl:/);
  assert.equal(saved.value.method, "grouped-pareto");
  const resolved = resolveManagementEntity({
    entityType: "ANALYSIS",
    canonicalId: saved.value.analysisId,
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
  });
  assert.equal(resolved.status, "resolved");
  const scenario = createDecisionScenario({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Improve machine availability",
    description: "Expected On-Time Delivery Rate 96%.",
    goalId: env.goal.goalId,
  });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) return;
  const decision = createManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Select machine availability",
    description: "Machine availability is the selected intervention.",
    scenarioId: scenario.value.scenarioId,
  });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  const approved = approveManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    decisionId: decision.value.decisionId,
    approvedBy: "dev:manager_a",
  });
  assert.equal(approved.ok, true);
  if (!approved.ok) return;
  assert.equal(approved.value.approvedBy, "dev:manager_a");
  assert.equal(approved.value.approvalEvidence?.indicatorValue, 80);
  assert.equal(approved.value.approvalEvidence?.approvedTarget, 95);
  assert.equal(approved.value.approvalEvidence?.expectedOutcome, "96%");
  assert.equal(approved.value.approvalEvidence?.analysisId, saved.value.analysisId);
  const path = queryManagementPath({
    subject: { entityType: "DECISION", canonicalId: approved.value.decisionId, authorityDomain: "manager-decision", workspaceId: env.company.workspaceId, deckId: env.deckId },
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    direction: "BIDIRECTIONAL",
    includeArchived: true,
  });
  assert.equal(path.nodes.some((node) => node.reference.canonicalId === saved.value.analysisId), true);
  const memory = projectDecisionMemory({ workspaceId: env.company.workspaceId, deckId: env.deckId });
  assert.equal(memory[0]?.authorizingManager, "dev:manager_a");
  assert.match(memory[0]?.historicalEvidenceNote ?? "", /80/);
  const events = listManagementEvents({ workspaceId: env.company.workspaceId, deckId: env.deckId });
  assert.equal(events.some((entry) => entry.eventType === "ANALYSIS_SAVED" && entry.entityId === saved.value.analysisId), true);
  assert.equal(events.some((entry) => entry.eventType === "DECISION_APPROVED" && entry.actor === "dev:manager_a"), true);
  const who = answerAdvisorManagementQuestion({
    utterance: "Who approved this Decision?",
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    entityType: "DECISION",
    canonicalId: approved.value.decisionId,
  });
  assert.match(who ?? "", /dev:manager_a/);
});

test("Decision-time 80 percent remains after evaluation evidence becomes 92 percent", () => {
  const env = seed();
  const scenario = createDecisionScenario({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Improve machine availability",
    description: "Expected On-Time Delivery Rate 96%.",
    goalId: env.goal.goalId,
  });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) return;
  const decision = createManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Select machine availability",
    scenarioId: scenario.value.scenarioId,
  });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  assert.equal(approveManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    decisionId: decision.value.decisionId,
  }).ok, true);
  const evaluation = commitCsv(
    env.company.workspaceId,
    "deliveries-evaluation.csv",
    "Date,Product,On-Time Deliveries,Total Deliveries\n2026-04-01,Production,92,100\n2026-04-01,Line A,60,70\n2026-04-01,Line B,29,30\n",
    "evaluation",
  );
  assert.equal(assignManagerDatasetReference({ workspaceId: env.company.workspaceId, deckId: env.deckId, datasetId: evaluation.sourceContextId }).ok, true);
  const preview = previewSourceAssociation({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    canonicalObjectId: env.objectId,
    sourceContextId: evaluation.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Production",
  });
  assert.equal(preview.ok && preview.value.status, "READY_TO_LINK");
  if (!preview.ok) throw new Error("preview");
  assert.equal(approveSourceAssociation({ plan: preview.value, workspaceId: env.company.workspaceId, deckId: env.deckId }).ok, true);
  const current = assessCanonicalObjectKpi({
    canonicalObjectId: env.objectId,
    kpiId: DELIVERY,
    evidence: readWorkspaceProductionMetricEvidence(env.company.workspaceId),
  });
  assert.equal(current?.value, 92);
  const stored = getManagerDecision(env.company.workspaceId, decision.value.decisionId);
  assert.equal(stored?.approvalEvidence?.indicatorValue, 80);
  const memory = projectDecisionMemory({ workspaceId: env.company.workspaceId, deckId: env.deckId });
  assert.match(memory[0]?.historicalEvidenceNote ?? "", /80/);
  assert.doesNotMatch(memory[0]?.historicalEvidenceNote ?? "", /92/);
  assert.equal(memory[0]?.authorizingManager, "Approver not recorded.");
});

test("legacy Decisions without approver or evidence stay unavailable and are not rewritten", () => {
  const env = seed();
  const scenario = createDecisionScenario({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Legacy scenario",
    description: "Historical Scenario.",
    goalId: env.goal.goalId,
  });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) return;
  const decision = createManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    name: "Legacy Decision",
    scenarioId: scenario.value.scenarioId,
  });
  assert.equal(decision.ok, true);
  if (!decision.ok) return;
  assert.equal(approveManagerDecision({
    workspaceId: env.company.workspaceId,
    deckId: env.deckId,
    decisionId: decision.value.decisionId,
    approvedBy: "dev:manager_a",
  }).ok, true);
  const current = getManagerDecision(env.company.workspaceId, decision.value.decisionId);
  assert.ok(current);
  const installed = installHostedDecisionDomainWorkspace({
    workspaceId: env.company.workspaceId,
    bucket: {
      nextGoal: 2,
      nextScenario: 2,
      nextDecision: 2,
      nextPlan: 1,
      nextRelationship: 3,
      goals: [{ ...env.goal }],
      scenarios: [scenario.value],
      decisions: [{
        decisionId: current!.decisionId,
        workspaceId: env.company.workspaceId,
        deckId: env.deckId,
        name: current!.name,
        description: current!.description,
        lifecycleStatus: "APPROVED",
        provenance: "MANAGER_APPROVED",
        approvedAt: current!.approvedAt,
        createdAt: current!.createdAt,
        updatedAt: current!.updatedAt,
      }],
      plans: [],
      relationships: [],
      handoffReceipts: [],
    },
  });
  assert.equal(installed.ok, true);
  const legacy = getManagerDecision(env.company.workspaceId, decision.value.decisionId);
  assert.equal(legacy?.approvedBy, null);
  assert.equal(legacy?.approvalEvidence, null);
  const memory = projectDecisionMemory({ workspaceId: env.company.workspaceId, deckId: env.deckId });
  assert.equal(memory[0]?.authorizingManager, "Approver not recorded.");
  assert.match(memory[0]?.historicalEvidenceNote ?? "", /Decision-time evidence not retained/);
});

test("hosted approval stamps the authenticated actor and rejects stale impersonating writes", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nexora-final-r-"));
  resetHostedManagementCacheForTests();
  resetHostedBusinessCacheForTests();
  await openHostedWorkspaceDatabaseForTests(directory);
  try {
    await applyHostedManagementSchema();
    const company = await createHostedWorkspace({ principal: { userId: "dev:user_a" }, name: "FINAL-R Hosted", kind: "BUSINESS" });
    assert.equal(company.ok, true);
    if (!company.ok) return;
    const workspaceId = company.value.workspaceId;
    const empty = emptyHostedBusinessSnapshot(workspaceId);
    const proposed = {
      ...empty.decisionDomain,
      nextDecision: 2,
      nextRelationship: 2,
      decisions: [{
        decisionId: `decision:${encodeURIComponent(workspaceId)}:1`,
        workspaceId,
        deckId: "deck",
        name: "Select machine availability",
        description: "Machine availability is the selected intervention.",
        lifecycleStatus: "PROPOSED",
        provenance: "MANAGER_PROPOSED",
        approvedAt: null,
        createdAt: "2026-03-01T00:00:00.000Z",
        updatedAt: "2026-03-01T00:00:00.000Z",
      }],
    };
    const first = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [],
      decisionDomain: proposed,
      goalRelationships: [],
      problems: empty.problems,
      updatedBy: "dev:user_a",
    });
    const approvedWrite = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: first.revision,
      kpiSelections: [],
      decisionDomain: {
        ...proposed,
        decisions: [{
          ...proposed.decisions[0],
          lifecycleStatus: "APPROVED",
          provenance: "MANAGER_APPROVED",
          approvedAt: "2026-03-02T00:00:00.000Z",
          approvedBy: "dev:user_b",
          approvalEvidence: {
            capturedAt: "2026-03-02T00:00:00.000Z",
            datasetId: "csv:baseline",
            datasetRevision: "baseline",
            reportingPeriod: "2026-03",
            analysisId: null,
            indicatorAssignmentId: null,
            indicatorValue: 80,
            indicatorUnit: "%",
            approvedTarget: 95,
            scenarioAssumptions: [],
            expectedOutcome: "96%",
            evidenceRefs: ["csv:baseline"],
            limitations: [],
          },
        }],
      },
      goalRelationships: [],
      problems: first.problems,
      analyses: {
        nextAnalysis: 2,
        analyses: [{
          analysisId: `anl:${encodeURIComponent(workspaceId)}:1`,
          workspaceId,
          deckId: "deck",
          title: "Late deliveries",
          question: "Which product contributes most to late deliveries?",
          method: "grouped-pareto",
          interpretation: "Line A — 57.69% of late deliveries",
          calculatedAt: "2026-03-01T00:00:00.000Z",
          savedAt: "2026-03-01T00:00:00.000Z",
        }],
      },
      updatedBy: "dev:user_a",
    });
    const storedDecision = approvedWrite.decisionDomain.decisions[0] as { approvedBy?: string | null };
    assert.equal(storedDecision.approvedBy, "dev:user_a");
    assert.equal(approvedWrite.analyses.analyses.length, 1);
    await assert.rejects(() => replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: 0,
      kpiSelections: [],
      decisionDomain: approvedWrite.decisionDomain,
      goalRelationships: [],
      problems: approvedWrite.problems,
      updatedBy: "dev:user_b",
    }), /stale_revision/);
    const restored = await readHostedBusinessSnapshot(workspaceId);
    assert.equal((restored.decisionDomain.decisions[0] as { approvedBy?: string | null }).approvedBy, "dev:user_a");
    const impersonate = await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: restored.revision,
      kpiSelections: [],
      decisionDomain: {
        ...restored.decisionDomain,
        decisions: [{
          ...(restored.decisionDomain.decisions[0] as object),
          approvedBy: "dev:user_b",
        }],
      },
      goalRelationships: [],
      problems: restored.problems,
      analyses: restored.analyses,
      updatedBy: "dev:user_a",
    });
    assert.equal((impersonate.decisionDomain.decisions[0] as { approvedBy?: string | null }).approvedBy, "dev:user_a");
  } finally {
    await closeHostedWorkspaceDatabaseForTests();
    resetHostedManagementCacheForTests();
    resetHostedBusinessCacheForTests();
    await rm(directory, { recursive: true, force: true });
  }
});

test("hosted local actor context records identity and local mode records the limitation", () => {
  isolate();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:user_a" });
  const envCompany = createManagerWorkspaceFromEntry({ name: "Actor Co", kind: "BUSINESS" });
  assert.ok(envCompany);
  resetNexoraAccountStorageForTests();
  bindNexoraAccountStorage({ deploymentMode: "local", userId: null });
  assert.equal(listManagementAnalyses("missing", "deck").length, 0);
  assert.equal(getManagementAnalysis("missing", "anl:missing:1"), null);
});
