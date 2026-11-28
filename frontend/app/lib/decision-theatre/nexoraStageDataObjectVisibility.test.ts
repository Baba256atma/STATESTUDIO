import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "../data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport } from "../data-reality/csvRealDataVerticalSlice.ts";
import {
  demoProfileImportPrefix,
  MANUFACTURING_DEMO_PROFILE_ID,
  PROJECT_DEMO_PROFILE_ID,
  type DemoProfileId,
} from "../demo-profile/demoProfileContract.ts";
import { demoProfileVisible } from "../demo-profile/demoProfileOwnership.ts";
import {
  canonicalStageObjectIdentity,
  resolveDeckStageProjection,
} from "../deck/nexoraDeckStageProjection.ts";
import {
  classifyDeckStageParticipant,
  countNexoraMvpComposedPrimaryPopulation,
  countNexoraStageVisibleDataObjects,
  formatNexoraMvpStagePopulationBadge,
  formatStageInventoryReadout,
  summarizeStageInventory,
} from "../nex-mvp/nexoraMvpComposedPopulation.ts";
import { BUSINESS_DEMO_WORKSPACE_ID, DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import {
  NEXORA_DATA_OBJECT_STAGE_APPEARANCE,
  resolveNexoraDataObjectTokenMaterial,
} from "./nexoraDataObjectStageAppearance.ts";
import { projectCsvImportAsDecisionTheatreDataObject } from "./nexoraDecisionTheatreDataObjectProjection.ts";
import {
  NEXORA_DATA_OBJECT_STAGE_SCALE,
  projectNexoraDecisionTheatreDataObjectsToStage,
  resolveDataObjectStageCaption,
} from "./nexoraDecisionTheatreDataObjectStageProjection.ts";

const here = dirname(fileURLToPath(import.meta.url));

function commit(fileName: string, sourceContextId: string) {
  const csvText = "date\n2026-08-31";
  const prepared = prepareCsvRealDataImport({
    workspaceId: "overview",
    fileName,
    fileSize: csvText.length,
    csvText,
    importId: sourceContextId,
    sourceContextId,
    importedAt: "2026-08-31T12:00:00.000Z",
  });
  assert.equal(prepared.ready, true, prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: "overview",
    mode: "new",
    committedAt: "2026-08-31T12:00:01.000Z",
  });
  assert.equal(result.committed, true);
  assert.ok(result.current);
  return projectCsvImportAsDecisionTheatreDataObject(result.current);
}

function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => ((value >> shift) & 255) / 255;
  const linear = (channel: number) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  const red = linear(channel(16));
  const green = linear(channel(8));
  const blue = linear(channel(0));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

test("a deck-referenced CSV projects one DATA_OBJECT with a top-right label", () => {
  resetCsvRealDataImportStoreForTests();
  const dataObject = commit("production.csv", "production-source");
  assert.equal(dataObject.visualFamily, "DATA_OBJECT");
  assert.equal(
    dataObject.id,
    canonicalStageObjectIdentity("overview", "production-source").objectId,
  );
  const projected = projectNexoraDecisionTheatreDataObjectsToStage({
    dataObjects: [dataObject],
    visibleDataObjectIds: [dataObject.id],
    selectedDataObjectId: null,
    businessFocusId: null,
    stageObjects: [],
    labelSide: "top-right",
  });
  assert.equal(projected.participants.length, 1);
  assert.equal(projected.participants[0]?.presentation.labelSide, "top-right");
  assert.equal(projected.participants[0]?.presentation.scale, NEXORA_DATA_OBJECT_STAGE_SCALE);
  assert.ok((projected.participants[0]?.presentation.labelWorldOffsetY ?? 0) > 0);
  assert.ok((projected.participants[0]?.presentation.labelWorldOffsetX ?? 0) > 0);
});

test("the Data Object token keeps the hex and raises contrast without a primary-body color", () => {
  const material = resolveNexoraDataObjectTokenMaterial({ selected: false });
  const background = NEXORA_DATA_OBJECT_STAGE_APPEARANCE.stageNightBackground;
  assert.equal(material.color, "#4a6278");
  assert.ok(material.metalness < 0.3);
  assert.ok(luminance(material.color) - luminance(background) > 0.08);
  assert.notEqual(material.color, "#7ebfd4");
  const renderer = readFileSync(join(here, "../../executive/nex-mvp/stage/NexoraStageDataObject.tsx"), "utf8");
  assert.match(renderer, /cylinderGeometry args=\{\[0\.42, 0\.42, 0\.22, 6\]\}/);
  assert.match(renderer, /onClick=\{select\}/);
  assert.doesNotMatch(renderer, /#1a2430/);
  assert.match(renderer, /sourceType === "csv"/);
});

test("zero primary bodies and one Data Object stay separate counts", () => {
  const management = countNexoraMvpComposedPrimaryPopulation([
    { id: "csv-token", stageRepresentationRole: undefined, disclosureState: "visible-related" },
  ]);
  const data = countNexoraStageVisibleDataObjects([
    { dataObject: { id: "data-1" } },
    { dataObject: { id: "data-1" } },
  ]);
  const csv = classifyDeckStageParticipant({
    id: "data-1",
    label: "one.csv",
    sourceType: "csv",
    directorCompatibility: { kind: "data-source" },
  });
  const product = classifyDeckStageParticipant({
    id: "org-1",
    label: "Finished Product",
    sourceType: "organizational-object",
    organizational: { objectType: "PRODUCT" },
    directorCompatibility: { kind: "PRODUCT" },
  });
  const inventory = summarizeStageInventory({
    managementSubjectCount: management,
    participants: [csv, csv, product],
  });
  assert.equal(management, 0);
  assert.equal(data, 1);
  assert.equal(inventory.dataSources, 1);
  assert.equal(inventory.organizationalObjects, 1);
  assert.equal(csv.canonicalKind, "data-source");
  assert.equal(product.canonicalKind, "PRODUCT");
  assert.equal(formatStageInventoryReadout(inventory), "0 Management subjects · 1 Data source · 1 Organizational object");
  assert.equal(formatNexoraMvpStagePopulationBadge(management), "On Stage · 0");
});

test("distinct authorized Data Objects are counted once and foreign ids stay out", () => {
  resetCsvRealDataImportStoreForTests();
  const first = commit("one.csv", "source-one");
  const second = commit("two.csv", "source-two");
  const foreign = commit("other.csv", "source-foreign");
  const projected = projectNexoraDecisionTheatreDataObjectsToStage({
    dataObjects: [first, second, foreign],
    visibleDataObjectIds: [first.id, first.id, second.id],
    selectedDataObjectId: null,
    businessFocusId: null,
    stageObjects: [],
  });
  assert.deepEqual(
    projected.participants.map((entry) => entry.dataObject.id),
    [first.id, second.id],
  );
  assert.equal(countNexoraStageVisibleDataObjects(projected.participants), 2);
  assert.equal(projected.participants[0]?.presentation.labelSide, "top-right");
});

test("a dataset referenced only by Executive is absent on another deck", () => {
  resetCsvRealDataImportStoreForTests();
  const dataObject = commit("production.csv", "deck-source");
  const dataset = Object.freeze({
    workspaceId: "overview",
    datasetId: "deck-source",
    availability: "loaded" as const,
    contentRevision: "rev-1",
  });
  const executive = resolveDeckStageProjection({
    workspaceId: "overview",
    deck: { deckId: "executive", workspaceId: "overview", status: "ACTIVE" },
    references: [{ workspaceId: "overview", deckId: "executive", datasetId: "deck-source" }],
    datasets: [dataset],
  });
  const operations = resolveDeckStageProjection({
    workspaceId: "overview",
    deck: { deckId: "operations", workspaceId: "overview", status: "ACTIVE" },
    references: [],
    datasets: [dataset],
  });
  const onExecutive = projectNexoraDecisionTheatreDataObjectsToStage({
    dataObjects: [dataObject],
    visibleDataObjectIds: executive.objects.map((entry) => entry.identity.objectId),
    selectedDataObjectId: null,
    businessFocusId: null,
    stageObjects: [],
  });
  const onOperations = projectNexoraDecisionTheatreDataObjectsToStage({
    dataObjects: [dataObject],
    visibleDataObjectIds: operations.objects.map((entry) => entry.identity.objectId),
    selectedDataObjectId: null,
    businessFocusId: null,
    stageObjects: [],
  });
  assert.equal(onExecutive.participants.length, 1);
  assert.equal(countNexoraStageVisibleDataObjects(onExecutive.participants), 1);
  assert.equal(onOperations.participants.length, 0);
  assert.equal(countNexoraStageVisibleDataObjects(onOperations.participants), 0);
});

test("manufacturing and project prefixes do not admit each other's imports", () => {
  const imports = [
    { importId: `${demoProfileImportPrefix(MANUFACTURING_DEMO_PROFILE_ID)}orders` },
    { importId: `${demoProfileImportPrefix(PROJECT_DEMO_PROFILE_ID)}progress` },
    { importId: "business-demo-source" },
  ];
  const visible = (profile: DemoProfileId) => {
    const prefix = demoProfileImportPrefix(profile);
    return imports.filter((entry) => entry.importId.startsWith(prefix)).map((entry) => entry.importId);
  };
  assert.deepEqual(visible(MANUFACTURING_DEMO_PROFILE_ID), [
    `${demoProfileImportPrefix(MANUFACTURING_DEMO_PROFILE_ID)}orders`,
  ]);
  assert.deepEqual(visible(PROJECT_DEMO_PROFILE_ID), [
    `${demoProfileImportPrefix(PROJECT_DEMO_PROFILE_ID)}progress`,
  ]);
  assert.equal(demoProfileVisible(BUSINESS_DEMO_WORKSPACE_ID, MANUFACTURING_DEMO_PROFILE_ID), true);
  assert.notEqual(BUSINESS_DEMO_WORKSPACE_ID, DEMO_WORKSPACE_ID);
  const shell = readFileSync(join(here, "../../executive/nex-mvp/NexoraExecutiveShell.tsx"), "utf8");
  assert.match(shell, /demoProfileImportPrefix\(storedDemoProfile\)/);
  assert.match(shell, /entry\.importId\.startsWith\(prefix\)/);
});

test("rendered caption and obstacle measurement share top-right", () => {
  resetCsvRealDataImportStoreForTests();
  const dataObject = commit("production.csv", "caption-source");
  const projected = projectNexoraDecisionTheatreDataObjectsToStage({
    dataObjects: [dataObject],
    visibleDataObjectIds: [dataObject.id],
    selectedDataObjectId: null,
    businessFocusId: null,
    stageObjects: [],
  });
  const participant = projected.participants[0];
  assert.ok(participant);
  const measured = resolveDataObjectStageCaption({
    dataObject: participant.dataObject,
    ownerX: participant.presentation.targetPosition[0],
    ownerY: participant.presentation.targetPosition[1],
    side: participant.presentation.labelSide,
    scale: participant.presentation.scale,
  });
  assert.equal(participant.presentation.labelSide, "top-right");
  assert.equal(measured.offsetX, participant.presentation.labelWorldOffsetX);
  assert.equal(measured.offsetY, participant.presentation.labelWorldOffsetY);
  assert.ok(measured.rect.minY > participant.presentation.targetPosition[1]);
  const fallback = resolveDataObjectStageCaption({
    dataObject: participant.dataObject,
    ownerX: 0,
    ownerY: 0,
    side: "top",
  });
  assert.equal(fallback.offsetX, 0);
  assert.ok(fallback.offsetY > 0);
  const stage = readFileSync(join(here, "../../executive/nex-mvp/stage/Nexora3DExecutiveStage.tsx"), "utf8");
  assert.match(stage, /side: participant\.presentation\.labelSide/);
  assert.doesNotMatch(stage, /side: "bottom"/);
});

test("visibility presentation does not commit, reassign, or remove data", () => {
  const files = [
    join(here, "nexoraDataObjectStageAppearance.ts"),
    join(here, "nexoraDecisionTheatreDataObjectStageProjection.ts"),
    join(here, "../../executive/nex-mvp/stage/NexoraStageDataObject.tsx"),
    join(here, "../../executive/nex-mvp/stage/Nexora3DExecutiveStage.tsx"),
    join(here, "../nex-mvp/nexoraMvpComposedPopulation.ts"),
  ];
  const forbidden = /commitPreparedCsvRealDataImport|assignManagerDatasetReference|removeManagerDatasetReference|removeCsvRealDataImport|createCanonicalObject/;
  for (const file of files) {
    assert.doesNotMatch(readFileSync(file, "utf8"), forbidden, file);
  }
});
