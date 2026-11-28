/**
 * Advisor context identity: demo profile, workspace, deck, dataset, and late results.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import {
  applyNexoraMVPIntelligenceResolution,
  advisorMessagesForScope,
  buildNexoraMVPIntelligenceContextKey,
  deriveNexoraMVPExecutiveIntelligenceContext,
  replaceAdvisorMessagesForScope,
  resolveNexoraMVPExecutiveIntelligence,
} from "./nexoraMVPExecutiveIntelligence.ts";
import {
  alignExecutiveInteractionToCatalog,
  createEmptyNexoraMVPObjectInteractionCatalog,
  createInitialNexoraMVPObjectInteractionState,
  type NexoraMVPAdvisorContextBridge,
  type NexoraMVPObjectInteractionCatalog,
} from "./nexoraMVPObjectInteraction.ts";
import { deriveNexoraMVPPresentationViewModel } from "./nexoraMVPPresentationState.ts";
import { resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { MANUFACTURING_DEMO_ORDERS_FILE } from "../demo-profile/manufacturingDemoPackage.ts";
import { PROJECT_DEMO_PROGRESS_FILE } from "../demo-profile/projectDemoPackage.ts";
import {
  openManufacturingDemo,
  openProjectDemo,
  resetDemoProfileForTests,
} from "../demo-profile/demoProfileStore.ts";
import { projectAdvisorDataContext } from "../manager-object/nexoraAdvisorDataContext.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";

afterEach(() => {
  resetWorkspaceRegistryForTests();
  resetCsvRealDataImportStoreForTests();
  resetDemoProfileForTests();
});

const MANUFACTURING = "demo_workspace|manufacturing|executive|dataset-manufacturing";
const PROJECT = "demo_workspace|project|executive|dataset-project";
const BUSINESS = "business_demo_workspace||executive|dataset-business";

function scopeKey(managementScope: string, subjectId: string | null = "obj-capacity") {
  return buildNexoraMVPIntelligenceContextKey({
    workspace: "problem",
    presentationState: "report",
    focusedSubjectId: subjectId,
    selectedSubjectId: subjectId,
    managementScope,
  });
}

function bridge(): NexoraMVPAdvisorContextBridge {
  return Object.freeze({
    selectedSubject: Object.freeze({ id: "obj-capacity", kind: "object" as const }),
    focusedSubject: Object.freeze({ id: "obj-capacity", kind: "object" as const }),
    primaryStageSubjectId: "obj-capacity",
    advisorSubjectId: "obj-capacity",
    subjectKind: "object",
    relatedSubjectIds: Object.freeze(["obj-capacity"]),
    contextSubjectIds: Object.freeze(["ctx-problem-capacity"]),
    activeWorkspace: "problem",
    presentationState: "report",
    environmentIntent: "investigate",
    interactionMode: "object-focused",
    breadcrumb: Object.freeze([]),
  });
}

function catalog(label: string, id = "obj-capacity"): NexoraMVPObjectInteractionCatalog {
  const empty = createEmptyNexoraMVPObjectInteractionCatalog();
  return Object.freeze({
    ...empty,
    objects: Object.freeze([
      Object.freeze({
        id,
        label,
        kind: "object" as const,
        position: Object.freeze([0, 0, 0] as const),
        attention: "normal" as const,
        status: "stable" as const,
      }),
    ]),
  });
}

function viewModel(subjectId: string, subjectLabel: string) {
  return deriveNexoraMVPPresentationViewModel({
    presentationState: "report",
    workspace: "problem",
    environmentIntent: "investigate",
    subjectId,
    subjectKind: "object",
    subjectLabel,
  });
}

describe("advisor management scope", () => {
  it("keeps the historical key when no management scope is supplied", () => {
    const key = buildNexoraMVPIntelligenceContextKey({
      workspace: "scenario",
      presentationState: "report",
      focusedSubjectId: "obj-capacity",
      selectedSubjectId: "obj-capacity",
    });
    assert.equal(key.includes("manufacturing"), false);
    assert.equal(
      key,
      buildNexoraMVPIntelligenceContextKey({
        workspace: "scenario",
        presentationState: "report",
        focusedSubjectId: "obj-capacity",
        selectedSubjectId: "obj-capacity",
        managementScope: "  ",
      }),
    );
  });

  it("distinguishes Manufacturing, Project, and Business despite a shared cockpit mode", () => {
    const manufacturing = scopeKey(MANUFACTURING);
    const project = scopeKey(PROJECT);
    const business = scopeKey(BUSINESS, "business-demo:orders");
    assert.notEqual(manufacturing, project);
    assert.notEqual(manufacturing, business);
    assert.notEqual(project, business);
  });

  it("distinguishes manager workspaces, decks, and dataset revisions", () => {
    const companyA = scopeKey("ws-a||executive|dataset-1", "org:ws-a:production");
    const companyB = scopeKey("ws-b||executive|dataset-1", "org:ws-a:production");
    const projectWorkspace = scopeKey("ws-c||executive|dataset-1", "org:ws-c:line");
    const financeDeck = scopeKey("ws-a||finance|dataset-1", "org:ws-a:production");
    const replacedDataset = scopeKey("ws-a||executive|dataset-2", "org:ws-a:production");
    assert.notEqual(companyA, companyB);
    assert.notEqual(companyB, projectWorkspace);
    assert.notEqual(projectWorkspace, companyA);
    assert.notEqual(companyA, financeDeck);
    assert.notEqual(companyA, replacedDataset);
  });

  it("drops a late result from the previous demo profile", async () => {
    let release: (value: string) => void = () => {};
    const late = new Promise<string>((resolve) => {
      release = resolve;
    });
    const manufacturing = deriveNexoraMVPExecutiveIntelligenceContext({
      advisorBridge: bridge(),
      presentationViewModel: viewModel("obj-capacity", "Production"),
      focusedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object",
        label: "Production",
      }),
      selectedSubject: null,
      breadcrumb: [],
      catalogObjects: [{ id: "obj-capacity", label: "Production", attention: "normal" }],
      managementScope: MANUFACTURING,
    });
    const pending = late.then((label) =>
      resolveNexoraMVPExecutiveIntelligence({
        ...manufacturing,
        subjectLabel: label,
      }),
    );
    const project = deriveNexoraMVPExecutiveIntelligenceContext({
      advisorBridge: bridge(),
      presentationViewModel: viewModel("demo-subject:project:project-control", "Schedule"),
      focusedSubject: Object.freeze({
        id: "demo-subject:project:project-control",
        kind: "object",
        label: "Schedule",
      }),
      selectedSubject: null,
      breadcrumb: [],
      catalogObjects: [{ id: "demo-subject:project:project-control", label: "Schedule" }],
      managementScope: PROJECT,
    });
    release("Production");
    const stale = await pending;
    assert.equal(
      applyNexoraMVPIntelligenceResolution({
        currentContextKey: project.contextKey,
        resolution: stale,
      }),
      null,
    );
    assert.equal(project.subjectLabel, "Schedule");
    assert.equal(project.focusedSubject?.label, "Schedule");
  });

  it("uses the catalog label instead of the shared fixture name", () => {
    const context = deriveNexoraMVPExecutiveIntelligenceContext({
      advisorBridge: bridge(),
      presentationViewModel: viewModel("obj-capacity", "Production"),
      focusedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object",
        label: "Production",
      }),
      selectedSubject: null,
      breadcrumb: [],
      catalogObjects: [{ id: "obj-capacity", label: "Production", attention: "normal" }],
      managementScope: MANUFACTURING,
    });
    assert.equal(context.subjectLabel, "Production");
    assert.equal(context.attention, "normal");
  });
});

describe("advisor subject alignment", () => {
  const base = createInitialNexoraMVPObjectInteractionState({
    workspace: "problem",
    presentationState: "report",
    environmentIntent: "investigate",
  });

  it("relabels a retained object and clears one the catalog no longer contains", () => {
    const selected = Object.freeze({
      ...base,
      mode: "object-focused" as const,
      focusedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object" as const,
        label: "Capacity",
      }),
      selectedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object" as const,
        label: "Capacity",
      }),
    });
    const relabeled = alignExecutiveInteractionToCatalog(selected, catalog("Production"));
    assert.equal(relabeled.focusedSubject?.label, "Production");
    assert.equal(relabeled.selectedSubject?.label, "Production");

    const cleared = alignExecutiveInteractionToCatalog(
      selected,
      catalog("Schedule", "demo-subject:project:project-control"),
    );
    assert.equal(cleared.focusedSubject, null);
    assert.equal(cleared.selectedSubject, null);
    assert.equal(cleared.mode, "overview");
  });

  it("keeps a late reply inside the scope that asked for it", () => {
    const manufacturing = replaceAdvisorMessagesForScope(
      [],
      MANUFACTURING,
      [{ text: "Manufacturing analysis" }],
    );
    const both = replaceAdvisorMessagesForScope(
      manufacturing,
      PROJECT,
      [{ text: "Project analysis" }],
    );
    const late = replaceAdvisorMessagesForScope(both, MANUFACTURING, [
      { text: "Manufacturing analysis" },
      { text: "Late manufacturing reply" },
    ]);
    assert.deepEqual(
      advisorMessagesForScope(late, PROJECT).map((entry) => entry.text),
      ["Project analysis"],
    );
    assert.deepEqual(
      advisorMessagesForScope(late, MANUFACTURING).map((entry) => entry.text),
      ["Manufacturing analysis", "Late manufacturing reply"],
    );
  });

  it("shows only the active demo profile in Advisor data context", () => {
    resetWorkspaceRegistryForTests();
    resetCsvRealDataImportStoreForTests();
    resetDemoProfileForTests();
    openManufacturingDemo();
    openProjectDemo();
    const project = projectAdvisorDataContext(DEMO_WORKSPACE_ID);
    assert.equal(project.sources.some((source) => source.label === MANUFACTURING_DEMO_ORDERS_FILE), false);
    assert.equal(project.sources.some((source) => source.label === PROJECT_DEMO_PROGRESS_FILE), true);
    openManufacturingDemo();
    const manufacturing = projectAdvisorDataContext(DEMO_WORKSPACE_ID);
    assert.equal(manufacturing.sources.some((source) => source.label === PROJECT_DEMO_PROGRESS_FILE), false);
    assert.equal(manufacturing.sources.some((source) => source.label === MANUFACTURING_DEMO_ORDERS_FILE), true);
  });

  it("leaves an already aligned subject unchanged", () => {
    const aligned = alignExecutiveInteractionToCatalog(base, createEmptyNexoraMVPObjectInteractionCatalog());
    assert.equal(aligned, base);
  });
});
