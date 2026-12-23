/**
 * NF-04 — NexoPareto calculation, admission, and Advisor integration.
 */
import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { executeNexoraConversationalExperience } from "../conversational-control/conversationalExperienceOrchestrator.ts";
import { assignManagerDatasetReference, removeManagerDatasetReference } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createManagerDeck, selectManagerDeck } from "../deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../deck/nexoraDeckDatasetReferenceRegistry.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "../deck/nexoraDeckRegistry.ts";
import {
  commitPreparedCsvRealDataImport,
  getCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../data-reality/csvSemanticUnderstanding.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import { createEmptyManagerObjectSession } from "../manager-object/managerObjectActive.ts";
import { projectManagerObjectConversationalSubjects } from "../manager-object/managerObjectCatalog.ts";
import { answerAdvisorDataInquiry, emptyAdvisorDataDialogue } from "../manager-object/nexoraAdvisorDataInquiry.ts";
import { routeNexoFamilyAdvisorInquiry } from "./nexoFamilyAdvisorRoute.ts";
import {
  createInitialNexoraMVPObjectInteractionState,
  getDefaultNexoraMVPObjectInteractionCatalog,
} from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { resetCanonicalMutationJournalForTests } from "../scene-org/canonicalMutationJournal.ts";
import {
  associateCanonicalObjectSource,
  createCanonicalObject,
  deleteCanonicalObject,
  listCanonicalObjects,
  resetCanonicalObjectsForTests,
} from "../scene-org/canonicalObjectRegistry.ts";
import {
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "../scene-org/canonicalObjectKpiSelection.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "../workspace/workspaceRegistryStore.ts";
import { directNexoParetoPresentation } from "../director/nexoParetoDirectorPresentation.ts";
import { NexoraParetoDirectorSurface, NexoraParetoVisualView, paretoCategoryAxis } from "../../executive/nex-mvp/stage/NexoraParetoVisualView.tsx";
import { answerCanonicalSubjectTurn } from "../manager-object/nexoraSubjectReference.ts";
import { buildNexoFamilyAdvisorContext } from "./nexoFamilyAdvisorRoute.ts";
import {
  admitNexoFamilyAnalyticalRequest,
  listNexoFamilyCapabilities,
} from "./nexoFamilyBoundary.ts";
import {
  calculateNexoPareto,
  formatAnalyticalPercent,
  NEXO_PARETO_ENGINE_IMPLEMENTED,
} from "./nexoParetoEngine.ts";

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
});

function isolate(): void {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetCsvRealDataImportStoreForTests();
}

function company(name: string) {
  const created = createManagerWorkspaceFromEntry({ name, kind: "BUSINESS" });
  if (!created) throw new Error(name);
  return created;
}

const MANY = `Date,Product,Planned_Production,Actual_Production,Defective_Units
2026-11-01,Product A,100,90,8
2026-11-01,Product B,200,180,3
2026-11-01,Product C,150,140,1
2026-11-02,Product A,120,100,5
2026-11-02,Product B,220,200,4
`;

function commitMapped(workspaceId: string, csvText: string, fileName: string, importId: string, confirm: readonly string[]) {
  const input = Object.freeze({
    workspaceId,
    fileName,
    fileSize: csvText.length,
    csvText,
    importId,
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  let mapping = interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  });
  for (const name of confirm) {
    const column = mapping.mappings.find((entry) => entry.sourceColumn === name);
    if (!column?.targetId) throw new Error(name);
    mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  setActiveWorkspace(workspaceId);
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true, committed.reason);
  return committed.current!;
}

function ask(workspaceId: string, utterance: string, focusedId: string) {
  return answerAdvisorDataInquiry({
    workspaceId,
    utterance,
    dialogue: emptyAdvisorDataDialogue,
    nexoRoutingContext: buildNexoFamilyAdvisorContext({
      workspaceId,
      focusedSubject: { id: focusedId, kind: "object", label: "Focused" },
    }),
  });
}

test("NF04-T12 T16 T17 T18 T19 T20 T33 T35 T36 T37 Pareto math is deterministic", () => {
  const observations = [
    { group: "Product A", value: 8, recordId: "row-2" },
    { group: "Product B", value: 3, recordId: "row-3" },
    { group: "Product C", value: 1, recordId: "row-4" },
    { group: "Product A", value: 5, recordId: "row-5" },
    { group: "Product B", value: 4, recordId: "row-6" },
  ];
  const result = calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations,
  });
  const again = calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations,
  });
  assert.deepEqual(result, again);
  assert.equal(result.total, 21);
  assert.deepEqual(result.groups.map((group) => group.contribution), [13, 7, 1]);
  assert.deepEqual(result.groups.map((group) => formatAnalyticalPercent(group.contributionPercent ?? 0)), ["61.90%", "33.33%", "4.76%"]);
  assert.deepEqual(result.groups.map((group) => formatAnalyticalPercent(group.cumulativePercent ?? 0)), ["61.90%", "95.24%", "100.00%"]);
  assert.deepEqual(result.groups.filter((group) => group.reachesThreshold).map((group) => group.displayValue), ["Product A", "Product B"]);
  assert.equal(result.calculatesKpi, false);
  const zeros = calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations: [{ group: "Product A", value: 0, recordId: "row-2" }],
  });
  assert.equal(zeros.status, "no-contribution");
  assert.equal(zeros.groups[0]?.contributionPercent, null);
  const tied = calculateNexoPareto({
    dimensionTargetId: "organization.department",
    dimensionLabel: "Department",
    measureTargetId: "cost.operating",
    measureLabel: "Operating Cost",
    unit: "USD",
    observations: [
      { group: "Beta", value: 10, recordId: "row-2" },
      { group: "Alpha", value: 10, recordId: "row-3" },
    ],
  });
  assert.deepEqual(tied.groups.map((group) => group.displayValue), ["Alpha", "Beta"]);
  assert.ok(tied.limitations.includes("tied-contribution"));
  const decimal = calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations: [
      { group: "A", value: 1.25, recordId: "row-2" },
      { group: "B", value: 2.5, recordId: "row-3" },
    ],
  });
  assert.equal(decimal.total, 3.75);
  assert.equal(calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations,
    thresholdPercent: 0,
  }).status, "refused");
  assert.equal(calculateNexoPareto({
    dimensionTargetId: "production.product",
    dimensionLabel: "Product",
    measureTargetId: "production.defective",
    measureLabel: "Defective Units",
    unit: null,
    observations: [],
  }).status, "refused");
  assert.equal(decimal.groups[0]?.contribution, 2.5);
  const zeroView = renderToStaticMarkup(createElement(NexoraParetoVisualView, {
    presentation: directNexoParetoPresentation(presentFor(zeros))!,
  }));
  assert.match(zeroView, /data-pareto-rendered="false"/);
  assert.match(zeroView, /No positive contribution/);
  assert.doesNotMatch(zeroView, /NaN|Infinity|data-testid="nexora-pareto-line-point"/);
  const long = calculateNexoPareto({
    dimensionTargetId: "organization.department",
    dimensionLabel: "Department",
    measureTargetId: "cost.operating",
    measureLabel: "Operating Cost",
    unit: "USD",
    observations: [
      { group: "North Regional Administration Office", value: 4, recordId: "row-2" },
      ...Array.from({ length: 11 }, (_, index) => ({ group: `Group ${index + 1}`, value: 1, recordId: `row-${index + 3}` })),
    ],
  });
  const many = renderToStaticMarkup(createElement(NexoraParetoVisualView, {
    presentation: directNexoParetoPresentation(presentFor(long))!,
  }));
  assert.equal((many.match(/data-testid="nexora-pareto-bar"/g) ?? []).length, 12);
  assert.match(many, /North Regional Administration Office/);
  const pareto = listNexoFamilyCapabilities().find((record) => record.capabilityId === "NexoPareto");
  assert.equal(pareto?.calculationImplemented, true);
  assert.equal(pareto?.directorPresentationAvailable, true);
  assert.equal(pareto?.engineImplemented, false);
  assert.equal(pareto?.executionEligible, false);
  assert.equal(listNexoFamilyCapabilities().filter((record) => record.capabilityId !== "NexoPareto").every((record) => record.calculationImplemented === false && record.executionEligible === false), true);
  const capability = routeNexoFamilyAdvisorInquiry({
    workspaceId: "nf04v-capability",
    utterance: "Can Nexora perform Pareto analysis?",
    dialogue: emptyAdvisorDataDialogue,
  });
  assert.match(capability?.text ?? "", /contribution ranking can be calculated/);
  assert.match(capability?.text ?? "", /does not approve a decision/);
  assert.equal(capability?.nexoFamilyRoute.executionSucceeded, false);
  assert.equal(capability?.nexoFamilyRoute.paretoResult, null);
  assert.doesNotMatch(capability?.text ?? "", /not an executable/);
});

function presentFor(result: ReturnType<typeof calculateNexoPareto>) {
  return directNexoParetoPresentation({
    source: "nexo-pareto-result",
    recalculates: false,
    rendered: false,
    status: result.status,
    workspaceId: null,
    deckId: null,
    datasetId: null,
    importId: null,
    canonicalObjectId: null,
    dimensionLabel: result.dimensionLabel,
    measureLabel: result.measureLabel,
    unit: result.unit,
    timeScope: null,
    thresholdPercent: result.thresholdPercent,
    total: result.total,
    limitations: result.limitations,
    bars: result.groups.map((group) => ({
      label: group.displayValue,
      rank: group.rank,
      contribution: group.contribution,
      contributionPercent: group.contributionPercent,
      cumulativePercent: group.cumulativePercent,
      reachesThreshold: group.reachesThreshold,
      recordIds: group.recordIds,
    })),
  });
}

test("NF04-T01 T09 T10 T11 T21 T46 T49 T50 T51 T53 T54 a committed multi-product file is calculated once", () => {
  isolate();
  const workspace = company("NF04 Production");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Production", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const imported = commitMapped(workspace.workspaceId, MANY, "many.csv", "import-many", ["Product"]);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  assert.equal(imported.prepared.handoff?.dataset.records.find((record) => record.metricKey === "defectiveUnits"), undefined);
  const before = JSON.stringify(getCsvRealDataImport(workspace.workspaceId, imported.sourceContextId));
  const beforeObjects = listCanonicalObjects(workspace.workspaceId).length;
  const answer = ask(workspace.workspaceId, "Which products contribute most to defective units?", imported.sourceContextId);
  const result = answer?.nexoFamilyRoute?.paretoResult;
  const presentation = answer?.nexoFamilyRoute?.paretoPresentation;
  assert.equal(answer?.nexoFamilyRoute?.executionEligible, true);
  assert.equal(answer?.nexoFamilyRoute?.executionSucceeded, true);
  assert.equal(result?.dimensionTargetId, "production.product");
  assert.equal(result?.measureTargetId, "production.defective");
  assert.equal(result?.total, 21);
  assert.deepEqual(result?.groups.map((group) => [group.displayValue, group.contribution, group.recordIds.join(",")]), [
    ["Product A", 13, "row-2,row-5"],
    ["Product B", 7, "row-3,row-6"],
    ["Product C", 1, "row-4"],
  ]);
  assert.equal(presentation?.recalculates, false);
  assert.equal(presentation?.rendered, false);
  assert.deepEqual(presentation?.bars.map((bar) => [bar.contribution, bar.contributionPercent, bar.cumulativePercent, bar.recordIds]), result?.groups.map((group) => [group.contribution, group.contributionPercent, group.cumulativePercent, group.recordIds]));
  assert.match(answer?.text ?? "", /21/);
  assert.match(answer?.text ?? "", /61\.90%/);
  assert.match(answer?.text ?? "", /descriptive contribution evidence/);
  assert.doesNotMatch(answer?.text ?? "", /caused the|discontinue|inefficient/);
  assert.equal(JSON.stringify(getCsvRealDataImport(workspace.workspaceId, imported.sourceContextId)), before);
  assert.equal(listCanonicalObjects(workspace.workspaceId).length, beforeObjects);
  assert.equal(listNexoFamilyCapabilities().filter((record) => record.capabilityId !== "NexoPareto").every((record) => record.executionEligible === false), true);
  assert.equal(listNexoFamilyCapabilities().find((record) => record.capabilityId === "NexoPareto")?.executionEligible, false);
  assert.equal(NEXO_PARETO_ENGINE_IMPLEMENTED, true);
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const turn = executeNexoraConversationalExperience({
    utterance: `Which products contribute most to defective units? ${imported.sourceContextId}`,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: createInitialNexoraMVPObjectInteractionState({
      workspace: "overview",
      presentationState: "minimum",
      environmentIntent: "neutral",
    }),
    catalog,
    advisorDataWorkspaceId: workspace.workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: "nf04",
  });
  assert.match(turn.response, /61\.90%/);
  assert.deepEqual(turn.paretoDirectorPresentation?.bars.map((bar) => bar.contribution), [13, 7, 1]);
  assert.equal(turn.paretoDirectorPresentation?.rendered, false);
  const directed = directNexoParetoPresentation(presentation ?? null);
  assert.equal(directed?.rendererId, "nexora-pareto-visual");
  assert.equal(directed?.rendered, false);
  assert.equal(directed?.recalculates, false);
  const html = renderToStaticMarkup(createElement(NexoraParetoVisualView, { presentation: directed! }));
  assert.match(html, /data-pareto-rendered="true"/);
  assert.match(html, /data-pareto-contribution="13"/);
  assert.match(html, /data-pareto-contribution="7"/);
  assert.match(html, /data-pareto-contribution="1"/);
  assert.match(html, /61\.90%/);
  assert.match(html, /95\.24%/);
  assert.match(html, /100\.00%/);
  assert.match(html, /data-pareto-primary-baseline="0"/);
  assert.match(html, /data-pareto-primary-max="13"/);
  assert.match(html, /data-pareto-secondary-baseline="0%"/);
  assert.match(html, /data-pareto-secondary-max="100%"/);
  assert.match(html, /data-pareto-threshold-line="80"/);
  assert.match(html, /Cumulative contribution/);
  assert.match(html, /row-2, row-5/);
  const surface = renderToStaticMarkup(createElement(NexoraParetoDirectorSurface, {
    presentation: directed!,
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
  }));
  assert.match(surface, /data-pareto-rendered="true"/);
  assert.equal(removeManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: imported.sourceContextId,
  }).ok, true);
  const detachedSurface = renderToStaticMarkup(createElement(NexoraParetoDirectorSurface, {
    presentation: directed!,
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
  }));
  assert.match(detachedSurface, /data-pareto-stale="true"/);
  assert.match(detachedSurface, /data-pareto-rendered="false"/);
  const stale = renderToStaticMarkup(createElement(NexoraParetoDirectorSurface, {
    presentation: directed!,
    workspaceId: "other-workspace",
    deckId: null,
  }));
  assert.match(stale, /data-pareto-rendered="false"/);
  assert.match(stale, /data-pareto-stale="true"/);
  assert.equal(directNexoParetoPresentation(null), null);
});

test("NF04-T22 T23 T24 T38 T39 T42 T52 T55 Department, object scope, time, and KPI publication stay distinct", () => {
  isolate();
  const workspace = company("NF04 Scope");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Cost", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const cost = commitMapped(
    workspace.workspaceId,
    "Department,Operating Cost\nProduction,5000\nMaintenance,2500\nLogistics,1500\nAdministration,1000\n",
    "cost.csv",
    "import-cost",
    ["Department"],
  );
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: cost.sourceContextId,
  }).ok, true);
  const departments = ask(workspace.workspaceId, "Which departments contribute most to operating costs?", cost.sourceContextId);
  assert.equal(departments?.nexoFamilyRoute?.paretoResult?.dimensionTargetId, "organization.department");
  assert.equal(departments?.nexoFamilyRoute?.paretoResult?.total, 10000);
  assert.deepEqual(departments?.nexoFamilyRoute?.paretoResult?.groups.filter((group) => group.reachesThreshold).map((group) => group.displayValue), ["Production", "Maintenance", "Logistics"]);
  const departmentChart = directNexoParetoPresentation(departments?.nexoFamilyRoute?.paretoPresentation ?? null);
  const departmentHtml = renderToStaticMarkup(createElement(NexoraParetoVisualView, { presentation: departmentChart! }));
  assert.match(departmentHtml, /data-pareto-renderer="nexora-pareto-visual"/);
  assert.match(departmentHtml, /data-pareto-contribution="5000"/);
  assert.match(departmentHtml, /data-pareto-unit="USD"/);
  assert.match(departmentHtml, /Administration/);
  const single = "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Product A,200,140,1\n";
  const input = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "single.csv",
    fileSize: single.length,
    csvText: single,
    importId: "import-single",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse: parseCsvDeterministically(single),
    structural: suggestCsvColumnMappings(parseCsvDeterministically(single).columns, "import-single"),
  }));
  assert.equal(prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment")?.value, 70);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Line A",
    deckId: deck.value.deckId,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  assert.equal(saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }).ok, true);
  const production = commitMapped(workspace.workspaceId, MANY, "many.csv", "import-many", ["Product"]);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: production.sourceContextId,
  }).ok, true);
  assert.equal(associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: production.sourceContextId,
    sourceKey: "Product A",
  }).ok, true);
  const scoped = ask(workspace.workspaceId, "Which products contribute most to defective units?", created.value.canonicalObjectId);
  assert.equal(scoped?.nexoFamilyRoute?.paretoResult?.total, 13);
  assert.deepEqual(scoped?.nexoFamilyRoute?.paretoResult?.groups.map((group) => group.displayValue), ["Product A"]);
  assert.match(scoped?.text ?? "", /not a comparison across groups/);
  const scopedHtml = renderToStaticMarkup(createElement(NexoraParetoVisualView, {
    presentation: directNexoParetoPresentation(scoped?.nexoFamilyRoute?.paretoPresentation ?? null)!,
  }));
  assert.match(scopedHtml, /not a comparison across groups/);
  assert.doesNotMatch(scopedHtml, /Product B/);
  const scopedDirected = directNexoParetoPresentation(scoped?.nexoFamilyRoute?.paretoPresentation ?? null);
  const scopedSurface = renderToStaticMarkup(createElement(NexoraParetoDirectorSurface, {
    presentation: scopedDirected!,
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
  }));
  assert.match(scopedSurface, /data-pareto-rendered="true"/);
  assert.equal(deleteCanonicalObject({ workspaceId: workspace.workspaceId, canonicalObjectId: created.value.canonicalObjectId }).ok, true);
  const deletedSurface = renderToStaticMarkup(createElement(NexoraParetoDirectorSurface, {
    presentation: scopedDirected!,
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
  }));
  assert.match(deletedSurface, /data-pareto-stale="true"/);
  const namedDeleted = routeNexoFamilyAdvisorInquiry({
    workspaceId: workspace.workspaceId,
    utterance: "Which products contribute most to defective units for Line A?",
    dialogue: emptyAdvisorDataDialogue,
    routingContext: buildNexoFamilyAdvisorContext({
      workspaceId: workspace.workspaceId,
      focusedSubject: { id: production.sourceContextId, kind: "object", label: "many.csv" },
    }),
  });
  assert.equal(namedDeleted?.nexoFamilyRoute.executionSucceeded, false);
  assert.equal(namedDeleted?.nexoFamilyRoute.paretoResult, null);
  assert.match(namedDeleted?.text ?? "", /no longer an active Object/);
  const dated = ask(workspace.workspaceId, "Which products contribute most to defective units during 2026-11-01?", production.sourceContextId);
  assert.equal(dated?.nexoFamilyRoute?.paretoResult?.total, 12);
  const datedHtml = renderToStaticMarkup(createElement(NexoraParetoVisualView, {
    presentation: directNexoParetoPresentation(dated?.nexoFamilyRoute?.paretoPresentation ?? null)!,
  }));
  assert.match(datedHtml, /data-pareto-total="12"/);
  assert.match(datedHtml, /2026-11-01/);
  const unresolved = ask(workspace.workspaceId, "Show a Pareto analysis of defective units over the last six months.", production.sourceContextId);
  assert.equal(unresolved?.nexoFamilyRoute?.executionSucceeded ?? false, false);
  const ambiguous = commitMapped(
    workspace.workspaceId,
    "Date,Product,Department,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Product A,Cutting,10,9,1\n",
    "both.csv",
    "import-both",
    ["Product", "Department"],
  );
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: ambiguous.sourceContextId,
  }).ok, true);
  const unnamed = ask(workspace.workspaceId, "Show a Pareto analysis of defective units.", ambiguous.sourceContextId);
  assert.ok(unnamed?.nexoFamilyRoute?.evidence?.limitations.includes("ambiguous-grouping"));
  assert.equal(unnamed?.nexoFamilyRoute?.executionSucceeded, false);
  const replaced = commitPreparedCsvRealDataImport({
    prepared: prepareCsvRealDataImport(
      Object.freeze({
        workspaceId: workspace.workspaceId,
        fileName: "many.csv",
        fileSize: MANY.length,
        csvText: MANY.replace(",8\n", ",80\n"),
        importId: "import-replaced",
        importedAt: "2026-11-17T00:00:00.000Z",
      }),
      updateCsvColumnMapping(interpretCsvSemantics({
        input: Object.freeze({
          workspaceId: workspace.workspaceId,
          fileName: "many.csv",
          fileSize: 1,
          csvText: MANY,
          importId: "import-replaced",
          importedAt: "2026-11-17T00:00:00.000Z",
        }),
        parse: parseCsvDeterministically(MANY.replace(",8\n", ",80\n")),
        structural: suggestCsvColumnMappings(parseCsvDeterministically(MANY.replace(",8\n", ",80\n")).columns, "import-replaced"),
      }), parseCsvDeterministically(MANY).columns.find((column) => column.name === "Product")!.index, "production.product"),
    ),
    expectedWorkspaceId: workspace.workspaceId,
    mode: "replace",
    committedAt: "2026-11-17T00:00:00.000Z",
  });
  assert.equal(replaced.committed, true, replaced.reason);
  const current = ask(workspace.workspaceId, "Which products contribute most to defective units?", production.sourceContextId);
  assert.equal(current?.nexoFamilyRoute?.evidence?.importId, "import-replaced");
  assert.notEqual(current?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.deepEqual(getCanonicalObjectKpiSelection(workspace.workspaceId, created.value.canonicalObjectId)?.kpiIds, ["kpi.production.plan-attainment"]);
  const deleted = ask(workspace.workspaceId, "Which products contribute most to defective units?", created.value.canonicalObjectId);
  assert.equal(deleted?.nexoFamilyRoute?.executionSucceeded, false);
  assert.equal(removeManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: production.sourceContextId,
  }).ok, true);
  const detached = ask(workspace.workspaceId, "Which products contribute most to defective units?", production.sourceContextId);
  assert.equal(detached?.nexoFamilyRoute?.executionSucceeded, false);
});

test("NF04-T03 T05 T06 T25 T28 T32 T40 T59 admission stays closed without authorized evidence", () => {
  isolate();
  const workspace = company("NF04 Closed");
  const other = company("NF04 Other");
  const bare = admitNexoFamilyAnalyticalRequest({
    requestId: "bare",
    capabilityId: "NexoPareto",
    workspaceId: workspace.workspaceId,
    evidenceRefs: ["evidence-1"],
  });
  assert.equal(bare.executionEligible, false);
  assert.equal(bare.executionSucceeded, false);
  assert.equal(bare.executionStatus, "unsupported");
  const sync = admitNexoFamilyAnalyticalRequest({
    requestId: "sync",
    capabilityId: "NexoSync",
    workspaceId: workspace.workspaceId,
  });
  assert.equal(sync.executionEligible, false);
  assert.equal(sync.executionSucceeded, false);
  const deck = createManagerDeck({ workspaceId: other.workspaceId, name: "Other", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(other.workspaceId, deck.value.deckId).ok, true);
  const foreign = commitMapped(other.workspaceId, MANY, "many.csv", "import-foreign", ["Product"]);
  assert.equal(assignManagerDatasetReference({
    workspaceId: other.workspaceId,
    deckId: deck.value.deckId,
    datasetId: foreign.sourceContextId,
  }).ok, true);
  const crossed = ask(workspace.workspaceId, `Which products contribute most to defective units? ${foreign.sourceContextId}`, foreign.sourceContextId);
  assert.equal(crossed?.nexoFamilyRoute?.executionSucceeded, false);
  const unconfirmed = commitMapped(workspace.workspaceId, MANY, "open.csv", "import-open", []);
  const localDeck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Local", kind: "DEPARTMENT" });
  assert.equal(localDeck.ok, true);
  if (!localDeck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, localDeck.value.deckId).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: localDeck.value.deckId,
    datasetId: unconfirmed.sourceContextId,
  }).ok, true);
  const missing = ask(workspace.workspaceId, "Which products contribute most to defective units?", unconfirmed.sourceContextId);
  assert.ok(missing?.nexoFamilyRoute?.evidence?.limitations.includes("missing-confirmed-dimension"));
  assert.equal(missing?.nexoFamilyRoute?.executionSucceeded, false);
  const negative = commitMapped(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Product A,10,8,-1\n",
    "negative.csv",
    "import-negative",
    ["Product"],
  );
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: localDeck.value.deckId,
    datasetId: negative.sourceContextId,
  }).ok, true);
  const signed = ask(workspace.workspaceId, "Which products contribute most to defective units?", negative.sourceContextId);
  assert.ok(signed?.nexoFamilyRoute?.evidence?.limitations.includes("negative-measure"));
  assert.equal(signed?.nexoFamilyRoute?.paretoResult, null);
});

test("a named CSV governs Pareto when another CSV is the previous focus", () => {
  isolate();
  const workspace = company("NDW03 Named CSV");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Operations", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const previous = commitMapped(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,A,1,1,1\n",
    "production.csv",
    "import-production",
    ["Product"],
  );
  const named = commitMapped(
    workspace.workspaceId,
    `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,A,100,60,8,1000
2026-11-01,B,200,180,3,1500
2026-11-01,C,150,140,1,1200
2026-11-02,A,100,80,5,1100
2026-11-02,B,220,200,4,1600
`,
    "nf05_production.csv",
    "import-nf05",
    ["Product"],
  );
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: previous.sourceContextId,
  }).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: named.sourceContextId,
  }).ok, true);
  const answer = ask(
    workspace.workspaceId,
    "Using only nf05_production.csv, which products contribute most to defective units across all five rows?",
    previous.sourceContextId,
  );
  assert.equal(answer?.nexoFamilyRoute?.evidence?.datasetId, named.sourceContextId);
  assert.equal(answer?.nexoFamilyRoute?.dataObjectId, named.sourceContextId);
  assert.equal(answer?.text.includes(previous.sourceContextId), false);
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.deepEqual(answer?.nexoFamilyRoute?.paretoResult?.groups.map((group) => [group.displayValue, group.contribution]), [["A", 13], ["B", 7], ["C", 1]]);
  const missing = ask(
    workspace.workspaceId,
    "Using only missing.csv, which products contribute most to defective units?",
    previous.sourceContextId,
  );
  assert.match(missing?.text ?? "", /missing\.csv/);
  assert.equal(missing?.text.includes(previous.sourceContextId), false);
  assert.equal(missing?.nexoFamilyRoute?.paretoResult, null);
});

test("the highest daily operating cost uses every committed row of the named CSV", () => {
  isolate();
  const workspace = company("NDW Daily Cost");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Operations", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const other = commitMapped(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost\n2026-11-01,A,1,1,1,9\n",
    "nf05_production.csv",
    "import-other",
    ["Product"],
  );
  const named = commitMapped(
    workspace.workspaceId,
    `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,A,100,60,1,1000
2026-11-01,B,100,60,1,1500
2026-11-02,A,100,60,1,900
2026-11-02,B,100,60,1,900
2026-11-03,A,100,60,1,4000
2026-11-04,A,100,60,1,200
2026-11-04,B,100,60,1,300
`,
    "production.csv",
    "import-production",
    ["Product"],
  );
  assert.equal(named.prepared.parse.records.length, 7);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: other.sourceContextId,
  }).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: named.sourceContextId,
  }).ok, true);
  const answer = ask(
    workspace.workspaceId,
    "Using only production.csv, what was the highest daily operating cost across all seven rows, and on which day did it occur?",
    other.sourceContextId,
  );
  assert.equal(answer?.nexoFamilyRoute?.evidence?.datasetId, named.sourceContextId);
  assert.equal(answer?.nexoFamilyRoute?.evidence?.importId, named.importId);
  assert.equal(answer?.nexoFamilyRoute?.evidence?.recordIds.length, named.prepared.parse.records.length);
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.groups.find((group) => group.displayValue === "2026-11-03")?.contribution, 4000);
  assert.match(answer?.text ?? "", /The highest is 4000 USD on 2026-11-03/);
  assert.equal(answer?.text.includes("is ready"), false);
  assert.deepEqual(
    answer?.nexoFamilyRoute?.paretoPresentation?.bars.map((bar) => [bar.label, bar.contribution]),
    [["2026-11-03", 4000], ["2026-11-01", 2500], ["2026-11-02", 1800], ["2026-11-04", 500]],
  );
  const explained = ask(workspace.workspaceId, "Explain production.csv.", named.sourceContextId);
  assert.match(explained?.text ?? "", /production\.csv is ready/);
  assert.equal(explained?.text.includes("The highest is"), false);
});

test("highest daily operating cost validates only Date and Operating Cost", () => {
  isolate();
  const workspace = company("NDW Measure Selection");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Operations", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const named = commitMapped(
    workspace.workspaceId,
    `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost,Current Revenue,Previous Revenue,Customer Satisfaction,Maximum Satisfaction Score
2026-11-01,A,100,60,1,1000,50,40,4,5
2026-11-01,B,100,60,1,500,40,30,5,5
2026-11-02,A,100,60,1,700,30,20,3,5
2026-11-03,A,100,60,1,200,10,8,2,5
2026-11-04,A,100,60,1,100,10,8,2,5
2026-11-05,A,100,60,1,100,10,8,2,5
2026-11-06,A,100,60,1,100,10,8,2,5
`,
    "production.csv",
    "import-mixed-measures",
    ["Product"],
  );
  assert.equal(named.prepared.parse.records.length, 7);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: named.sourceContextId,
  }).ok, true);
  const answer = ask(
    workspace.workspaceId,
    "Using only production.csv, what was the highest daily operating cost across all seven rows, and on which day did it occur?",
    named.sourceContextId,
  );
  const evidence = answer?.nexoFamilyRoute?.evidence;
  assert.equal(evidence?.analyticalDimension?.targetId, "date");
  assert.equal(evidence?.analyticalMeasure?.targetId, "cost.operating");
  assert.equal(evidence?.analyticalMeasure?.unit, "USD");
  assert.equal(evidence?.limitations.includes("nonadditive-measure"), false);
  assert.equal(evidence?.limitations.includes("incompatible-units"), false);
  assert.equal(evidence?.limitations.includes("unit-unknown"), false);
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.groups.find((group) => group.displayValue === "2026-11-01")?.contribution, 1500);
  assert.match(answer?.text ?? "", /The highest is 1500 USD on 2026-11-01/);
  assert.equal(evidence?.recordIds.length, 7);
});

test("a named CSV answers even when Capacity and Product are in the Workspace", () => {
  isolate();
  const workspace = company("NDW Named Capacity");
  const deck = createManagerDeck({ workspaceId: workspace.workspaceId, name: "Executive", kind: "DEPARTMENT" });
  assert.equal(deck.ok, true);
  if (!deck.ok) return;
  assert.equal(selectManagerDeck(workspace.workspaceId, deck.value.deckId).ok, true);
  const capacity = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Capacity",
    deckId: deck.value.deckId,
  });
  const product = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "PRODUCT",
    displayName: "Product",
    deckId: deck.value.deckId,
  });
  assert.equal(capacity.ok, true);
  assert.equal(product.ok, true);
  if (!capacity.ok || !product.ok) return;
  const ambiguous = commitMapped(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,Z,1,1,9\n",
    "data-ux3-ambiguous.csv",
    "import-ambiguous",
    ["Product"],
  );
  assert.equal(associateCanonicalObjectSource({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: capacity.value.canonicalObjectId,
    datasetId: ambiguous.sourceContextId,
    sourceKey: "ambiguous",
  }).ok, true);
  assert.equal(assignManagerDatasetReference({
    workspaceId: workspace.workspaceId,
    deckId: deck.value.deckId,
    datasetId: ambiguous.sourceContextId,
  }).ok, true);
  const previous = commitMapped(
    workspace.workspaceId,
    "Date,Product,Planned_Production,Actual_Production,Defective_Units\n2026-11-01,A,1,1,1\n",
    "production.csv",
    "import-production",
    ["Product"],
  );
  const named = commitMapped(
    workspace.workspaceId,
    `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,A,100,60,8,1000
2026-11-01,B,200,180,3,1500
2026-11-01,C,150,140,1,1200
2026-11-02,A,100,80,5,1100
2026-11-02,B,220,200,4,1600
`,
    "nf05_production.csv",
    "import-nf05",
    ["Product"],
  );
  for (const sourceId of [previous.sourceContextId, named.sourceContextId]) {
    assert.equal(assignManagerDatasetReference({
      workspaceId: workspace.workspaceId,
      deckId: deck.value.deckId,
      datasetId: sourceId,
    }).ok, true);
  }
  const question = "Using only nf05_production.csv, which products contribute most to total defective units across all five rows? Group by product and show the NexoPareto chart on Stage.";
  const answer = ask(workspace.workspaceId, question, capacity.value.canonicalObjectId);
  assert.equal(answer?.nexoFamilyRoute?.dataObjectId, named.sourceContextId);
  assert.equal(answer?.nexoFamilyRoute?.canonicalObjectId, null);
  assert.equal(answer?.nexoFamilyRoute?.evidence?.datasetId, named.sourceContextId);
  assert.equal(answer?.nexoFamilyRoute?.paretoResult?.total, 21);
  assert.deepEqual(answer?.nexoFamilyRoute?.paretoResult?.groups.map((group) => [group.displayValue, group.contribution]), [["A", 13], ["B", 7], ["C", 1]]);
  assert.equal(answer?.text.includes("Capacity"), false);
  assert.equal(answer?.text.includes("data-ux3-ambiguous.csv"), false);
  assert.equal(answer?.text.includes(previous.sourceContextId), false);
  const catalog = getDefaultNexoraMVPObjectInteractionCatalog();
  const runtime = createInitialNexoraMVPObjectInteractionState({
    workspace: "overview",
    presentationState: "minimum",
    environmentIntent: "neutral",
  });
  const turn = executeNexoraConversationalExperience({
    utterance: question,
    executiveSubjects: projectManagerObjectConversationalSubjects(catalog),
    runtimeState: { ...runtime, focusedSubject: { id: capacity.value.canonicalObjectId, kind: "object", label: "Capacity" } },
    catalog,
    advisorDataWorkspaceId: workspace.workspaceId,
    previousManagerObjectSession: createEmptyManagerObjectSession(),
    messageIdSeed: "named-capacity",
  });
  assert.match(turn.response, /21/);
  assert.equal(turn.response.includes("data-ux3-ambiguous.csv"), false);
  assert.deepEqual(turn.paretoDirectorPresentation?.bars.map((bar) => bar.contribution), [13, 7, 1]);
  assert.equal(turn.paretoDirectorPresentation?.datasetId, named.sourceContextId);
  const missing = ask(
    workspace.workspaceId,
    "Using only missing.csv, which products contribute most to total defective units? Group by product and show the NexoPareto chart on Stage.",
    capacity.value.canonicalObjectId,
  );
  assert.match(missing?.text ?? "", /missing\.csv/);
  assert.equal(missing?.text.includes("data-ux3-ambiguous.csv"), false);
  assert.equal(missing?.nexoFamilyRoute?.paretoPresentation, null);
  const explained = answerCanonicalSubjectTurn({
    utterance: "Explain Capacity.",
    advisorDataWorkspaceId: workspace.workspaceId,
    runtimeWorkspace: workspace.workspaceId,
    focusedSubjectId: capacity.value.canonicalObjectId,
  });
  assert.match(explained?.text ?? "", /Capacity/);
  assert.equal(explained?.text.includes("nf05_production.csv"), false);
});

test("seven date labels use an angled Pareto axis", () => {
  const labels = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"];
  assert.equal(paretoCategoryAxis(labels).angled, true);
  assert.equal(paretoCategoryAxis(["2026-11-01", "2026-11-02"]).angled, false);
  const result = calculateNexoPareto({
    dimensionTargetId: "date",
    dimensionLabel: "Date",
    measureTargetId: "cost.operating",
    measureLabel: "Operating Cost",
    unit: "USD",
    observations: labels.map((group, index) => ({ group, value: 1000 + index, recordId: `row-${index}` })),
  });
  const presentation = directNexoParetoPresentation({
    source: "nexo-pareto-result",
    status: result.status,
    dimensionLabel: "Date",
    measureLabel: "Operating Cost",
    unit: "USD",
    total: result.total,
    thresholdPercent: result.thresholdPercent,
    bars: result.groups.map((group) => ({
      rank: group.rank,
      label: group.displayValue,
      contribution: group.contribution,
      contributionPercent: group.contributionPercent,
      cumulativePercent: group.cumulativePercent,
      reachesThreshold: group.reachesThreshold,
      recordIds: group.recordIds,
    })),
    limitations: result.limitations,
    recalculates: false,
    rendered: false,
    datasetId: "csv:dates",
    importId: "rev",
    workspaceId: "workspace",
    deckId: null,
    canonicalObjectId: null,
    timeScope: null,
  });
  assert.ok(presentation);
  const html = renderToStaticMarkup(createElement(NexoraParetoVisualView, { presentation: presentation! }));
  assert.match(html, /data-pareto-axis="angled"/);
  assert.match(html, /rotate\(55 /);
  for (const label of labels) assert.match(html, new RegExp(label));
});
