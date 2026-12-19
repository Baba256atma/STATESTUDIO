/**
 * NEM-HOST-03R3 — customer-facing Demo removal contract.
 * Internal fixtures stay callable. Customer entry points stay closed.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { NexoraManagerWorkspaceControl } from "../../executive/nex-mvp/NexoraManagerWorkspaceControl.tsx";
import { ensureManufacturingDemoPackage } from "../demo-profile/manufacturingDemoPackage.ts";
import { openManufacturingDemo } from "../demo-profile/demoProfileStore.ts";
import { resolveActiveDemoProfileStageMaterials } from "../demo-profile/demoProfileStageCatalog.ts";
import { createEmptyNexoraMVPObjectInteractionCatalog } from "../nex-mvp/nexoraMVPObjectInteraction.ts";
import { resolveNexoraMVPDataRealityAwareStageExperience } from "../nex-mvp/nexoraMVPDataRealityAwareStageExperience.ts";
import { createManagerWorkspaceFromEntry } from "../workspace/managerWorkspaceEntry.ts";
import { DEMO_WORKSPACE_ID } from "../workspace/workspaceRegistryContract.ts";
import { getActiveWorkspaceId, resetWorkspaceRegistryForTests } from "../workspace/workspaceRegistryStore.ts";
import { resetCsvRealDataImportStoreForTests } from "../data-reality/csvRealDataImportStore.ts";
import { resetDemoProfileForTests } from "../demo-profile/demoProfileStore.ts";
import { hostedWorkspaceSelectionForHydration } from "./hostedActiveWorkspace.ts";
import { rememberHostedWorkspaceSelection, readStoredHostedWorkspaceSelection } from "./hostedActiveWorkspace.ts";

const here = dirname(fileURLToPath(import.meta.url));
const control = readFileSync(join(here, "../../executive/nex-mvp/NexoraManagerWorkspaceControl.tsx"), "utf8");
const shell = readFileSync(join(here, "../../executive/nex-mvp/NexoraExecutiveShell.tsx"), "utf8");
const explorer = readFileSync(join(here, "../../executive/nex-mvp/data/NexoraExecutiveDataExplorer.tsx"), "utf8");
const page = readFileSync(join(here, "../../executive/page.tsx"), "utf8");
const auth = readFileSync(join(here, "../../executive/components/NexoraAuthBoundary.tsx"), "utf8");

beforeEach(() => {
  resetWorkspaceRegistryForTests();
  resetCsvRealDataImportStoreForTests();
  resetDemoProfileForTests();
});

test("DR01 DR09 DR17 customer entry and navigation exclude Demo launch controls", () => {
  assert.match(auth, /Sign in to Nexora/);
  assert.doesNotMatch(auth, /Try Demo|Try Nexora|Manufacturing Demo/);
  assert.doesNotMatch(control, /<DemoLibrarySection/);
  assert.match(control, /data-try-nexora="unavailable"/);
  assert.doesNotMatch(explorer, /Try a Demo|requestDemoLibraryFocus/);
  assert.match(page, /NexoraExecutiveAuthBoundary/);
});

test("DR02 DR03 DR04 empty customer control offers Company and Project creation", () => {
  const html = renderToStaticMarkup(React.createElement(NexoraManagerWorkspaceControl));
  assert.match(html, /Welcome to Nexora/);
  assert.match(html, /Create Company/);
  assert.match(html, /Create Project/);
  assert.doesNotMatch(html, /Try Demo|Capacity Gap/);
});

test("DR05 DR06 DR07 failed hydration paths do not bootstrap Demo datasets", () => {
  assert.match(shell, /const permitProductFixtures =\n    false &&/);
  assert.match(shell, /false && dataWorkspaceId === BUSINESS_DEMO_WORKSPACE_ID/);
  assert.match(shell, /ensureCsvMvpDemoBootstrap/);
  assert.match(shell, /false &&\n        binding.demoBootstrapPermitted/);
  assert.doesNotMatch(explorer, /sample CSV|production-plan.csv/);
});

test("DR08 customer workspace selector source excludes Demo records from My Workspaces", () => {
  assert.match(control, /visibleReal/);
  assert.match(control, /hosted-workspace-list/);
  assert.doesNotMatch(control, /selectManagerWorkspaceEntry\(DEMO_WORKSPACE_ID\)/);
});

test("DR10 DR11 customer Stage and Advisor do not fall back to fixture catalogs", () => {
  assert.match(shell, /stageCatalogObjects=\{/);
  assert.match(shell, /dataRealityExperience\.catalog\.objects/);
  const empty = resolveNexoraMVPDataRealityAwareStageExperience({
    baseCatalog: createEmptyNexoraMVPObjectInteractionCatalog(),
    suppressUnownedDemoDataset: true,
  });
  assert.equal(JSON.stringify(empty.catalog).includes("Capacity Gap"), false);
});

test("DR12 DR13 historical Demo identifiers are recognized and not migrated by customer hydration", () => {
  const company = createManagerWorkspaceFromEntry({ name: "Atlas Manufacturing", kind: "BUSINESS" });
  assert.ok(company);
  rememberHostedWorkspaceSelection(company.workspaceId);
  openManufacturingDemo();
  assert.equal(hostedWorkspaceSelectionForHydration(readStoredHostedWorkspaceSelection()), company.workspaceId);
  assert.equal(getActiveWorkspaceId(), DEMO_WORKSPACE_ID);
});

test("DR14 DR15 internal manufacturing fixtures remain operational", () => {
  openManufacturingDemo();
  const loaded = ensureManufacturingDemoPackage({ workspaceId: DEMO_WORKSPACE_ID });
  assert.equal(loaded.refused, false);
  assert.ok(loaded.files.length > 0);
  const materials = resolveActiveDemoProfileStageMaterials();
  assert.ok(materials);
  assert.ok((materials?.catalog.objects.length ?? 0) > 0);
});

test("DR16 DR18 DR19 DR20 local customer workspace creation stays explicit", () => {
  const before = getActiveWorkspaceId();
  assert.equal(before, DEMO_WORKSPACE_ID);
  const company = createManagerWorkspaceFromEntry({ name: "Atlas Manufacturing", kind: "BUSINESS" });
  assert.ok(company);
  assert.notEqual(company.workspaceId, DEMO_WORKSPACE_ID);
  assert.equal(getActiveWorkspaceId(), company.workspaceId);
  const project = createManagerWorkspaceFromEntry({ name: "Northline Rollout", kind: "PROJECT" });
  assert.ok(project);
  assert.equal(getActiveWorkspaceId(), project.workspaceId);
});
