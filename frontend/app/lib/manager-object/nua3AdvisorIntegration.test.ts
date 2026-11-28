/**
 * NUA-3 — the committed canonical subject reaches the Advisor narrative,
 * breadcrumb, and follow-up answers.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { createManagerDeck, ensureManagerExecutiveDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "../data-reality/csvRealDataVerticalSlice.ts";
import { adviseCanonicalObjectResponsibility, readWorkspaceProductionMetricEvidence } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { projectManagerObjectConversationalSubjects } from "./managerObjectCatalog.ts";
import { activateManagerObjectFromClick, createEmptyManagerObjectSession } from "./managerObjectActive.ts";
import {
  alignExecutiveInteractionToCatalog,
  buildNexoraMVPAdvisorContextBridge,
  createInitialNexoraMVPObjectInteractionState,
  deriveNexoraMVPStageInteractionPresentation,
  focusSuppliedInteractionSubject,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { deriveNexoraMVPPresentationViewModel } from "../nex-mvp/nexoraMVPPresentationState.ts";
import { deriveNexoraMVPExecutiveIntelligenceContext, resolveNexoraMVPExecutiveIntelligence } from "../nex-mvp/nexoraMVPExecutiveIntelligence.ts";
import { composeNexoraProfessionalAdvisorPresentation } from "../nex-mvp/nexoraMVPProfessionalAdvisorPresentation.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  createCanonicalObject,
  deleteCanonicalObject,
  presentCanonicalObjectForStage,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import {
  createDecisionGoal,
  createDecisionScenario,
  createManagerDecision,
  getManagerDecision,
  resetDecisionDomainForTests,
} from "../scene-org/canonicalDecisionDomain.ts";
import { presentDecisionNodeForStage, projectDecisionSolar } from "../scene-org/decisionSolarProjection.ts";
import { followUpSubjectReference, stageAskNexoraRequest } from "./nexoraSubjectReference.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";

const PLAN_KPI = "kpi.production.plan-attainment";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

afterEach(() => {
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetCanonicalObjectsForTests(null);
  resetCanonicalObjectKpiSelectionsForTests(null);
  resetCanonicalMutationJournalForTests(null);
  resetDecisionDomainForTests(null);
});

function isolate() {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetDecisionDomainForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

function workspace(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  assert.ok(created);
  setActiveWorkspace(created.workspaceId);
  ensureManagerExecutiveDeck(created.workspaceId);
  return created.workspaceId;
}

function object(
  workspaceId: string,
  displayName: string,
  responsibility: string,
  objectType: "PRODUCT" | "ORGANIZATION_UNIT" = "PRODUCT",
) {
  const created = createCanonicalObject({
    workspaceId,
    objectType,
    displayName,
    responsibility,
    now: "2026-11-16T00:00:00.000Z",
  });
  if (!created.ok) assert.fail(created.reason);
  return created.value;
}

function approve(workspaceId: string, canonicalObjectId: string, kpiIds: readonly string[]) {
  const saved = saveCanonicalObjectKpiSelection({ workspaceId, canonicalObjectId, kpiIds });
  assert.equal(saved.ok, true, saved.ok ? "" : saved.reason);
}

function ask(input: {
  workspaceId: string;
  utterance: string;
  focusedId?: string | null;
  focusedLabel?: string | null;
  activeObjectId?: string | null;
  reference?: ReturnType<typeof stageAskNexoraRequest>["reference"] | null;
}) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  const focused = input.focusedId
    ? focusSuppliedInteractionSubject(runtime, {
      id: input.focusedId,
      kind: "object",
      label: input.focusedLabel ?? input.focusedId,
    })
    : runtime;
  const session = input.activeObjectId
    ? activateManagerObjectFromClick(createEmptyManagerObjectSession(), input.activeObjectId)
    : createEmptyManagerObjectSession();
  return executeNexoraConversationalExperience({
    utterance: input.utterance,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: focused,
    catalog,
    advisorDataWorkspaceId: input.workspaceId,
    subjectReference: input.reference ?? null,
    previousManagerObjectSession: session,
    messageIdSeed: input.utterance,
  });
}

function visibleSubject(state: ReturnType<typeof focusSuppliedInteractionSubject>) {
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const aligned = alignExecutiveInteractionToCatalog(state, catalog);
  const presentation = deriveNexoraMVPStageInteractionPresentation(aligned, catalog);
  const bridge = buildNexoraMVPAdvisorContextBridge(aligned, presentation);
  const view = deriveNexoraMVPPresentationViewModel({
    presentationState: aligned.presentationState,
    workspace: aligned.workspace,
    environmentIntent: aligned.environmentIntent,
    subjectId: aligned.focusedSubject?.id ?? null,
    subjectKind: aligned.focusedSubject?.kind ?? null,
    subjectLabel: aligned.focusedSubject?.label ?? null,
  });
  const context = deriveNexoraMVPExecutiveIntelligenceContext({
    advisorBridge: bridge,
    presentationViewModel: view,
    focusedSubject: aligned.focusedSubject,
    selectedSubject: aligned.selectedSubject,
    breadcrumb: presentation.breadcrumb,
    catalogObjects: catalog.objects,
  });
  const applied = resolveNexoraMVPExecutiveIntelligence(context);
  const narrative = composeNexoraProfessionalAdvisorPresentation({
    advisor: applied.advisor,
    insight: applied.insight,
    intelligence: context,
    advisorBridge: bridge,
    restrictAttentionToCatalog: true,
  });
  return {
    aligned,
    breadcrumb: presentation.breadcrumb.map((entry) => entry.label),
    narrative,
  };
}

test("A/B — Show Producs keeps the canonical subject in the narrative and breadcrumb", () => {
  isolate();
  const workspaceId = workspace("NUA Advisor Subject");
  const producs = object(workspaceId, "Producs", "Meets the production plan");
  const shown = ask({ workspaceId, utterance: "Show Producs." });
  assert.equal(shown.shouldCommitRuntime, true);
  assert.equal(shown.nextRuntimeState.focusedSubject?.id, producs.canonicalObjectId);
  const visible = visibleSubject(shown.nextRuntimeState);
  assert.equal(visible.aligned.mode, "object-focused");
  assert.equal(visible.aligned.focusedSubject?.id, producs.canonicalObjectId);
  assert.equal(visible.narrative.isOverview, false);
  assert.equal(visible.narrative.currentSubjectId, producs.canonicalObjectId);
  assert.equal(visible.narrative.currentSubjectLabel, "Producs");
  assert.equal(visible.narrative.situation?.includes("There is no explicit subject"), false);
  assert.ok(visible.breadcrumb.includes("Producs"));
  assert.equal(visible.breadcrumb[0], "Overview");
});

test("C — Explain names the requested Object and leaves the current Stage focus", () => {
  isolate();
  const workspaceId = workspace("NUA Explain Focus");
  const producs = object(workspaceId, "Producs", "Makes the finished product");
  const plant = object(workspaceId, "Plant Cell", "Runs the plant operation", "ORGANIZATION_UNIT");
  const explained = ask({
    workspaceId,
    utterance: "Explain Producs.",
    focusedId: plant.canonicalObjectId,
    focusedLabel: "Plant Cell",
  });
  assert.match(explained.response, /Producs is a PRODUCT Object/);
  assert.equal(explained.response.includes("Plant Cell is a"), false);
  assert.equal(explained.nextRuntimeState.focusedSubject?.id, plant.canonicalObjectId);
  assert.equal(explained.shouldCommitRuntime, false);
  const visible = visibleSubject(explained.nextRuntimeState);
  assert.equal(visible.narrative.currentSubjectLabel, "Plant Cell");
  assert.ok(visible.breadcrumb.includes("Plant Cell"));
  assert.equal(stageAskNexoraRequest(presentCanonicalObjectForStage(producs)).utterance, "Explain Producs.");
});

test("D/E — responsibility and KPI selection stay on the saved record", () => {
  isolate();
  const workspaceId = workspace("NUA Saved Records");
  const producs = object(workspaceId, "Producs", "Meets the production plan");
  const unreviewed = ask({
    workspaceId,
    utterance: "What are its KPIs?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(unreviewed.response, /has not been reviewed/);
  assert.equal(unreviewed.response.includes("Approved KPIs"), false);
  approve(workspaceId, producs.canonicalObjectId, []);
  const empty = ask({
    workspaceId,
    utterance: "What are its KPIs?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(empty.response, /no KPIs approved/);
  approve(workspaceId, producs.canonicalObjectId, [PLAN_KPI]);
  const responsibility = ask({
    workspaceId,
    utterance: "What are its responsibilities?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(responsibility.response, /Responsibility for Producs: Meets the production plan/);
  assert.equal(responsibility.response.includes("Approved KPIs"), false);
  const kpis = ask({
    workspaceId,
    utterance: "What are its KPIs?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(kpis.response, /Approved KPIs for Producs: Production Plan Attainment/);
  const explained = ask({
    workspaceId,
    utterance: "Explain Producs.",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(explained.response, /Suggested by Advisor and not approved|Approved KPIs for Producs: Production Plan Attainment/);
  assert.match(explained.response, /Meets the production plan/);
});

test("F — confirmed source links stay distinct from missing metric evidence", () => {
  isolate();
  const workspaceId = workspace("NUA Evidence");
  const producs = object(workspaceId, "Producs", "Meets the production plan");
  approve(workspaceId, producs.canonicalObjectId, [PLAN_KPI]);
  const missing = ask({
    workspaceId,
    utterance: "Which data supports these KPIs?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(missing.response, /No confirmed source link is saved for Producs/);
  assert.equal(missing.response.includes("%"), false);
  const csvText = "Date,Product,Planned_Production,Actual_Production\n2026-11-02,Producs,200,140\n";
  const input = Object.freeze({
    workspaceId,
    fileName: "production.csv",
    fileSize: csvText.length,
    csvText,
    importId: "production-csv",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  assert.equal(associateCanonicalObjectSource({
    workspaceId,
    canonicalObjectId: producs.canonicalObjectId,
    datasetId: committed.current!.sourceContextId,
    sourceKey: "Producs",
  }).ok, true);
  const guidance = adviseCanonicalObjectResponsibility({
    canonicalObjectId: producs.canonicalObjectId,
    displayName: "Producs",
    objectType: "PRODUCT",
    responsibility: "Meets the production plan",
    evidence: readWorkspaceProductionMetricEvidence(workspaceId),
  }).suggestions.find((suggestion) => suggestion.kpiId === PLAN_KPI);
  const supported = ask({
    workspaceId,
    utterance: "Which data supports these KPIs?",
    focusedId: producs.canonicalObjectId,
    focusedLabel: "Producs",
  });
  assert.match(supported.response, /Confirmed source links for Producs: Producs/);
  assert.equal(supported.response.includes("%"), false);
  if (guidance?.readiness === "ready") {
    assert.match(supported.response, /ready for calculation from confirmed evidence/);
  } else if (guidance?.readiness === "awaiting-confirmation") {
    assert.match(supported.response, /awaiting confirmation/);
  } else if (guidance?.readiness === "missing") {
    assert.match(supported.response, /awaiting data/);
  } else if (guidance?.readiness === "broader-scope") {
    assert.match(supported.response, /not linked to this Object/);
  } else {
    assert.match(supported.response, /did not produce a calculation|does not cover it/);
  }
});

test("H/K — an explicit name beats focus, and a deleted Object is not reused", () => {
  isolate();
  const workspaceId = workspace("NUA Continuity");
  const alpha = object(workspaceId, "Alpha Cell", "Runs the first cell", "ORGANIZATION_UNIT");
  const beta = object(workspaceId, "Beta Cell", "Runs the second cell", "ORGANIZATION_UNIT");
  approve(workspaceId, beta.canonicalObjectId, [PLAN_KPI]);
  const named = ask({
    workspaceId,
    utterance: "What are Beta Cell KPIs?",
    focusedId: alpha.canonicalObjectId,
    focusedLabel: "Alpha Cell",
  });
  assert.match(named.response, /Approved KPIs for Beta Cell/);
  assert.equal(named.nextRuntimeState.focusedSubject?.id, alpha.canonicalObjectId);
  const follow = ask({
    workspaceId,
    utterance: "What are its responsibilities?",
    focusedId: beta.canonicalObjectId,
    focusedLabel: "Beta Cell",
    activeObjectId: beta.canonicalObjectId,
  });
  assert.match(follow.response, /Responsibility for Beta Cell: Runs the second cell/);
  assert.equal(deleteCanonicalObject({
    workspaceId,
    canonicalObjectId: beta.canonicalObjectId,
    now: "2026-11-16T00:00:00.000Z",
  }).ok, true);
  const stale = ask({
    workspaceId,
    utterance: "What are its KPIs?",
    focusedId: beta.canonicalObjectId,
    focusedLabel: "Beta Cell",
  });
  assert.match(stale.response, /no longer available/);
  const other = workspace("NUA Other Company");
  const foreign = ask({
    workspaceId: other,
    utterance: "Explain Alpha Cell.",
  });
  assert.equal(foreign.response.includes("Runs the first cell"), false);
});

test("J — Goal, Scenario, and Decision questions keep their existing replies", () => {
  isolate();
  const workspaceId = workspace("NUA Decisions");
  const goal = createDecisionGoal({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    name: "Ship Goal",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(goal.ok, true, goal.ok ? "" : goal.reason);
  if (!goal.ok) return;
  const scenario = createDecisionScenario({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    name: "Ship Scenario",
    goalId: goal.value.goalId,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(scenario.ok, true, scenario.ok ? "" : scenario.reason);
  if (!scenario.ok) return;
  const decision = createManagerDecision({
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    name: "Ship Decision",
    scenarioId: scenario.value.scenarioId,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(decision.ok, true, decision.ok ? "" : decision.reason);
  if (!decision.ok) return;
  const goalReply = ask({
    workspaceId,
    utterance: "Explain Ship Goal.",
    reference: {
      workspaceId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
      kind: "management-subject",
      sourceId: goal.value.goalId,
      label: "Ship Goal",
      intent: "explain",
    },
  });
  const scenarioReply = ask({
    workspaceId,
    utterance: "Explain Ship Scenario.",
    reference: {
      workspaceId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
      kind: "scenario",
      sourceId: scenario.value.scenarioId,
      label: "Ship Scenario",
      intent: "explain",
    },
  });
  const decisionReply = ask({
    workspaceId,
    utterance: "Explain Ship Decision.",
    reference: {
      workspaceId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
      kind: "decision",
      sourceId: decision.value.decisionId,
      label: "Ship Decision",
      intent: "explain",
    },
  });
  assert.match(goalReply.response, /Ship Goal is a management subject/);
  assert.match(scenarioReply.response, /Ship Scenario is a scenario/);
  assert.match(decisionReply.response, /Ship Decision is a decision/);
  assert.equal(decisionReply.shouldCommitRuntime, false);
  const layout = projectDecisionSolar({ workspaceId, deckId: NEXORA_EXECUTIVE_DECK_ID });
  const expectedKind = { GOAL: "management-subject", SCENARIO: "scenario", DECISION: "decision" } as const;
  for (const kind of ["GOAL", "SCENARIO", "DECISION"] as const) {
    const node = layout.nodes.find((entry) => entry.kind === kind);
    assert.ok(node, kind);
    if (!node) continue;
    const request = stageAskNexoraRequest(presentDecisionNodeForStage({ workspaceId, node, related: [] }));
    assert.equal(request.reference.kind, expectedKind[kind]);
    assert.equal(request.reference.sourceId, node.id);
    assert.equal(request.utterance, `Explain ${node.name}.`);
    const card = ask({ workspaceId, utterance: request.utterance, reference: request.reference });
    assert.match(card.response, new RegExp(node.name));
    assert.equal(card.shouldCommitRuntime, false);
  }
  const decisionNode = layout.nodes.find((entry) => entry.kind === "DECISION");
  assert.ok(decisionNode);
  if (!decisionNode) return;
  const cardReference = stageAskNexoraRequest(presentDecisionNodeForStage({
    workspaceId,
    node: decisionNode,
    related: [],
  })).reference;
  const continued = followUpSubjectReference({
    utterance: "Explain it.",
    remembered: cardReference,
    workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  });
  assert.equal(continued?.sourceId, decision.value.decisionId);
  const follow = ask({ workspaceId, utterance: "Explain it.", reference: continued });
  assert.match(follow.response, /Ship Decision is a decision/);
  assert.equal(follow.shouldCommitRuntime, false);
  const department = createManagerDeck({ workspaceId, name: "Finance", kind: "DEPARTMENT" });
  assert.equal(department.ok, true);
  if (!department.ok) return;
  assert.equal(followUpSubjectReference({
    utterance: "Explain it.",
    remembered: cardReference,
    workspaceId,
    deckId: department.value.deckId,
  }), null);
  assert.equal(followUpSubjectReference({
    utterance: "Explain it.",
    remembered: cardReference,
    workspaceId: "other-company",
    deckId: NEXORA_EXECUTIVE_DECK_ID,
  }), null);
  assert.equal(getManagerDecision(workspaceId, decision.value.decisionId)?.lifecycleStatus, "PROPOSED");
});
