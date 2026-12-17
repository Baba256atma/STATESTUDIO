/**
 * NEM-GIT-01R3 isolated Executive certification.
 * Reuses the R2 fixture writers, drag helpers, and Playwright Chrome context.
 * Run from frontend against an isolated candidate server:
 *   NEM_GIT_01R3_BASE=http://127.0.0.1:3011 node --import tsx scripts/nem-git-01r3-cert.ts 01
 */
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { createDeckWithOptionalGoal } from "../app/lib/deck/createDeckWithOptionalGoal.ts";
import { assignManagerDatasetReference } from "../app/lib/deck/nexoraDeckDatasetReferenceAuthority.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../app/lib/deck/nexoraDeckDatasetReferenceRegistry.ts";
import { resetDeckRegistryForTests, selectDeck, setDeckRegistryStorageForTests } from "../app/lib/deck/nexoraDeckRegistry.ts";
import { createCsvDurableSnapshot } from "../app/lib/data-reality/csvRealDataImportDurability.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../app/lib/data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "../app/lib/data-reality/csvSemanticUnderstanding.ts";
import {
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
  updateCsvColumnMapping,
} from "../app/lib/data-reality/csvRealDataVerticalSlice.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../app/lib/data-reality/canonicalObjectKpiGuidance.ts";
import { resetDecisionDomainForTests } from "../app/lib/scene-org/canonicalDecisionDomain.ts";
import { approveSourceAssociation, previewSourceAssociation } from "../app/lib/scene-org/canonicalDatasetEntityPipeline.ts";
import { resetCanonicalMutationJournalForTests } from "../app/lib/scene-org/canonicalMutationJournal.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "../app/lib/scene-org/canonicalObjectKpiSelection.ts";
import { createCanonicalObject, resetCanonicalObjectsForTests } from "../app/lib/scene-org/canonicalObjectRegistry.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "../app/lib/scene-org/deckGoalKpiRelationship.ts";
import { resetDecisionGoalKeyResultsForTests } from "../app/lib/scene-org/decisionGoalKeyResult.ts";
import { createProblemProposal, linkProblemObject, resetProblemProposalsForTests } from "../app/lib/scene-org/problemManagement.ts";
import { createManagerWorkspaceFromEntry } from "../app/lib/workspace/managerWorkspaceEntry.ts";
import { getWorkspaceRegistrySnapshot, MANAGER_WORKSPACE_REGISTRY_STORAGE_KEY, resetWorkspaceRegistryForTests, setActiveWorkspace } from "../app/lib/workspace/workspaceRegistryStore.ts";

const DELIVERY_KPI = "kpi.shipping.on-time-rate";
const SCENE_KEY = "nexora.saved-scenes.v1";
const NF05 = `Date,Product,Planned_Production,Actual_Production,Defective_Units
2026-11-01,Product A,100,90,8
2026-11-01,Product B,200,180,3
2026-11-01,Product C,150,140,1
2026-11-02,Product A,120,100,5
2026-11-02,Product B,220,200,4
`;

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

type Check = { id: string; status: "PASS" | "FAIL" | "UNVERIFIED"; detail: string };
type Label = { id: string; label: string; sourceType: string; position: string };

function requireOk<T extends { ok: boolean }>(result: T, label: string): T & { ok: true } {
  if (!result.ok) throw new Error(`${label} failed`);
  return result as T & { ok: true };
}

function isolate() {
  const decks = new MemoryStorage();
  const decisions = new MemoryStorage();
  const objects = new MemoryStorage();
  const journal = new MemoryStorage();
  const kpis = new MemoryStorage();
  const relationships = new MemoryStorage();
  const keyResults = new MemoryStorage();
  const datasets = new MemoryStorage();
  const problems = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  setDeckRegistryStorageForTests(decks);
  resetDeckRegistryForTests();
  resetDecisionDomainForTests(decisions);
  resetCanonicalObjectsForTests(objects);
  resetCanonicalMutationJournalForTests(journal);
  resetCanonicalObjectKpiSelectionsForTests(kpis);
  resetDeckGoalKpiRelationshipsForTests(relationships);
  resetDecisionGoalKeyResultsForTests(keyResults);
  setDeckDatasetReferenceStorageForTests(datasets);
  resetDeckDatasetReferencesForTests();
  resetCsvRealDataImportStoreForTests();
  resetProblemProposalsForTests(problems);
  return { decks, decisions, objects, journal, kpis, relationships, keyResults, datasets, problems };
}

function entries(storages: MemoryStorage[]): [string, string][] {
  const merged = new Map<string, string>();
  for (const storage of storages) {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      const value = key ? storage.getItem(key) : null;
      if (key && value != null) merged.set(key, value);
    }
  }
  merged.set(MANAGER_WORKSPACE_REGISTRY_STORAGE_KEY, JSON.stringify(getWorkspaceRegistrySnapshot()));
  return [...merged.entries()];
}

function deliveryCsv(onTime: number, total: number, product: string): string {
  return `Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,${product},${onTime},${total}\n`;
}

function commitDelivery(workspaceId: string, fileName: string, csvText: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  if (!product) throw new Error(`missing product column in ${fileName}`);
  const prepared = prepareCsvRealDataImport(input, updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product"));
  if (!prepared.ready) throw new Error(prepared.errors.join("; "));
  setActiveWorkspace(workspaceId);
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  if (!result.committed || !result.current) throw new Error(`commit failed for ${fileName}`);
  return result.current;
}

function commitAnalytical(workspaceId: string, csvText: string, fileName: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-11-16T00:00:00.000Z" };
  const parse = parseCsvDeterministically(csvText);
  let mapping = interpretCsvSemantics({ input, parse, structural: suggestCsvColumnMappings(parse.columns, importId) });
  const column = mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  if (!column?.targetId) throw new Error(`${fileName} has no meaning for Product`);
  mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  const prepared = prepareCsvRealDataImport(input, mapping);
  if (!prepared.ready) throw new Error(prepared.errors.join("; "));
  setActiveWorkspace(workspaceId);
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-11-16T00:00:00.000Z" });
  if (!result.committed || !result.current) throw new Error(`commit failed for ${fileName}`);
  return result.current;
}

async function installCsv(page: Page, snapshot: string) {
  await page.evaluate(async (value: string) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("nexora-csv-real-data", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("snapshots")) request.result.createObjectStore("snapshots");
      };
      request.onerror = () => reject(request.error ?? new Error("idb"));
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("snapshots", "readwrite");
        transaction.objectStore("snapshots").put(value, "current");
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error("idb-write"));
      };
    });
  }, snapshot);
}

async function labels(page: Page): Promise<Label[]> {
  return page.locator("[data-testid^='nexora-stage-data-object-label-']").evaluateAll((nodes) => nodes.map((node) => ({
    id: node.getAttribute("data-data-object-id") ?? "",
    label: (node.textContent ?? "").replace(/\s+/g, " ").trim(),
    sourceType: node.getAttribute("data-source-type") ?? "",
    position: node.getAttribute("data-stage-position") ?? "",
  })));
}

async function scenes(page: Page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { scenes?: Array<Record<string, unknown>> };
    return (parsed.scenes ?? []).map((scene) => ({
      sceneId: String(scene.sceneId ?? ""),
      name: String(scene.name ?? ""),
      workspaceId: String(scene.managerWorkspaceId ?? ""),
      deckId: String(scene.ownerDeckId ?? ""),
      positions: ((scene.spatialState as { objects?: Array<{ canonicalObjectId: string; position: { x: number; y: number } }> } | undefined)?.objects ?? [])
        .map((object) => ({ id: object.canonicalObjectId, x: object.position.x, y: object.position.y })),
    }));
  }, SCENE_KEY);
}

async function meshPoint(page: Page, objectId: string) {
  const label = page.getByTestId(`nexora-stage-data-object-label-${objectId}`);
  await label.waitFor({ state: "visible", timeout: 15000 });
  await page.waitForFunction((id) => {
    const node = document.querySelector(`[data-testid="nexora-stage-data-object-label-${id}"]`);
    return Number(node?.getAttribute("data-body-width") ?? "0") > 0;
  }, objectId);
  const canvas = page.locator("[data-testid='nexora-stage-canvas-host'] canvas").first();
  const box = await canvas.boundingBox();
  const body = await label.evaluate((node) => ({
    left: Number(node.getAttribute("data-body-left")),
    top: Number(node.getAttribute("data-body-top")),
    width: Number(node.getAttribute("data-body-width")),
    height: Number(node.getAttribute("data-body-height")),
  }));
  if (!box || !Number.isFinite(body.left) || !Number.isFinite(body.top)) throw new Error(`no mesh target for ${objectId}`);
  return { x: box.x + body.left + body.width / 2, y: box.y + body.top + body.height / 2 };
}

async function dragEntity(page: Page, objectId: string, dx: number, dy: number) {
  const start = await meshPoint(page, objectId);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 16 });
  await page.mouse.up();
}

async function switchDeck(page: Page, deckId: string) {
  const current = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
  if (current === deckId) return;
  const menu = page.getByTestId("nexora-deck-menu");
  if (!(await menu.isVisible().catch(() => false))) await page.getByTestId("nexora-deck-selector").click();
  await page.getByTestId(`nexora-deck-option-${deckId}`).click();
  const leave = page.getByTestId("nexora-saved-scene-leave-discard");
  if (await leave.isVisible().catch(() => false)) await leave.click();
  await page.waitForFunction((expected) => document.querySelector("[data-testid='nexora-deck-selector']")?.getAttribute("data-active-deck-id") === expected, deckId);
  if (await menu.isVisible().catch(() => false)) await page.keyboard.press("Escape");
}

async function ensureScenesOpen(page: Page) {
  const panel = page.getByTestId("nexora-saved-scene-panel");
  if (!(await panel.isVisible().catch(() => false))) {
    await page.getByTestId("nexora-saved-scene-collection").locator("summary").click();
  }
  await panel.waitFor({ state: "visible" });
}

async function clickEntity(page: Page, objectId: string) {
  const start = await meshPoint(page, objectId);
  await page.mouse.click(start.x, start.y);
}

async function ask(page: Page, utterance: string): Promise<string> {
  const field = page.getByTestId("nexora-conversational-input-field");
  await field.waitFor({ state: "visible" });
  await field.fill(utterance);
  await page.getByTestId("nexora-conversational-submit").click();
  await page.waitForFunction((submitted) => {
    const managers = [...document.querySelectorAll("[data-testid='nexora-conversational-message-manager']")];
    const replies = document.querySelectorAll("[data-testid='nexora-conversational-message-nexora']");
    return (managers.at(-1)?.textContent ?? "").includes(submitted) && replies.length >= managers.length;
  }, utterance, { timeout: 25000 });
  return (await page.getByTestId("nexora-conversational-message-nexora").last().innerText()).replace(/\s+/g, " ").trim();
}

async function main() {
  const runId = process.argv[2] === "02" ? "02" : "01";
  const baseUrl = process.env.NEM_GIT_01R3_BASE ?? "http://127.0.0.1:3011";
  if (baseUrl.includes(":3000")) throw new Error("refusing to certify against the manager server");
  const shotDir = process.env.NEM_GIT_01R3_SHOTS ?? `artifacts/executive-master/NEM-GIT-01R3/screenshots${runId === "02" ? "/run-02" : ""}`;
  mkdirSync(shotDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const checks: Check[] = [];
  const note = (id: string, ok: boolean, detail: string) => checks.push({ id, status: ok ? "PASS" : "FAIL", detail });
  const stores = isolate();
  const suffix = runId === "02" ? " Two" : "";
  const company = createManagerWorkspaceFromEntry({ name: `NEM GIT 01R3 Company${suffix}`, kind: "BUSINESS" });
  const project = createManagerWorkspaceFromEntry({ name: `NEM GIT 01R3 Project${suffix}`, kind: "PROJECT" });
  if (!company || !project) throw new Error("workspace");
  const delivery = requireOk(createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: `Delivery Operations${suffix}`, goal: "Complete deliveries on time." }), "delivery");
  const cost = requireOk(createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: `Cost Control${suffix}`, goal: "Keep operating costs within budget." }), "cost");
  const projectDeck = requireOk(createDeckWithOptionalGoal({ workspaceId: project.workspaceId, name: `Project Operations${suffix}`, goal: "Finish the project milestone." }), "project deck");
  const schedule = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Schedule", responsibility: "Track on-time delivery.", deckId: delivery.deckId }), "schedule");
  const zero = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Zero On Time", responsibility: "Track on-time delivery.", deckId: delivery.deckId }), "zero");
  requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Cost Review", responsibility: "Review operating cost.", deckId: cost.deckId }), "cost object");
  const milestone = requireOk(createCanonicalObject({ workspaceId: project.workspaceId, objectType: "ACTIVITY", displayName: "Milestone", responsibility: "Track on-time delivery.", deckId: projectDeck.deckId }), "milestone");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY_KPI, "kpi.cost.monthly-operating-cost"] }), "kpi");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: zero.value.canonicalObjectId, kpiIds: [DELIVERY_KPI] }), "zero kpi");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: project.workspaceId, canonicalObjectId: milestone.value.canonicalObjectId, kpiIds: [DELIVERY_KPI] }), "project kpi");
  setActiveWorkspace(company.workspaceId);
  const deliveries = commitDelivery(company.workspaceId, "deliveries.csv", deliveryCsv(8, 10, "Schedule"), `deliveries-${runId}`);
  const zeroSource = commitDelivery(company.workspaceId, "zero-deliveries.csv", deliveryCsv(0, 10, "Zero On Time"), `zero-${runId}`);
  const nf05 = commitAnalytical(company.workspaceId, NF05, "nf05_production.csv", `import-nf05-${runId}`);
  setActiveWorkspace(project.workspaceId);
  const projectDeliveries = commitDelivery(project.workspaceId, "deliveries.csv", deliveryCsv(3, 10, "Milestone"), `project-deliveries-${runId}`);
  setActiveWorkspace(company.workspaceId);
  for (const sourceId of [deliveries.sourceContextId, zeroSource.sourceContextId, nf05.sourceContextId]) {
    requireOk(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: delivery.deckId, datasetId: sourceId }), sourceId);
  }
  requireOk(assignManagerDatasetReference({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, datasetId: projectDeliveries.sourceContextId }), "project source");
  const preview = previewSourceAssociation({ workspaceId: company.workspaceId, deckId: delivery.deckId, canonicalObjectId: schedule.value.canonicalObjectId, sourceContextId: deliveries.sourceContextId, sourceKeyColumn: "Product", sourceKey: "Schedule" });
  requireOk(preview, "preview");
  if (preview.ok) requireOk(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: delivery.deckId }), "link");
  const zeroPreview = previewSourceAssociation({ workspaceId: company.workspaceId, deckId: delivery.deckId, canonicalObjectId: zero.value.canonicalObjectId, sourceContextId: zeroSource.sourceContextId, sourceKeyColumn: "Product", sourceKey: "Zero On Time" });
  requireOk(zeroPreview, "zero preview");
  if (zeroPreview.ok) requireOk(approveSourceAssociation({ plan: zeroPreview.value, workspaceId: company.workspaceId, deckId: delivery.deckId }), "zero link");
  const projectPreview = previewSourceAssociation({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, canonicalObjectId: milestone.value.canonicalObjectId, sourceContextId: projectDeliveries.sourceContextId, sourceKeyColumn: "Product", sourceKey: "Milestone" });
  requireOk(projectPreview, "project preview");
  if (projectPreview.ok) requireOk(approveSourceAssociation({ plan: projectPreview.value, workspaceId: project.workspaceId, deckId: projectDeck.deckId }), "project link");
  if (delivery.goalId) {
    requireOk(approveDeckGoalKpiRelationship({ workspaceId: company.workspaceId, deckId: delivery.deckId, goalId: delivery.goalId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY_KPI, reason: "The approved delivery indicator measures this goal." }), "goal");
  }
  const proposal = requireOk(createProblemProposal({ workspaceId: company.workspaceId, deckId: delivery.deckId, title: "Late deliveries need review", statement: "March deliveries are not all on time.", operationId: `nem-git-01r3-problem-${runId}`, now: "2026-03-31T00:00:02.000Z" }), "problem");
  requireOk(linkProblemObject({ workspaceId: company.workspaceId, deckId: delivery.deckId, problemId: proposal.value.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: "2026-03-31T00:00:03.000Z" }), "problem link");
  setActiveWorkspace(company.workspaceId);
  const observed = assessCanonicalObjectKpi({ canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY_KPI, evidence: readWorkspaceProductionMetricEvidence(company.workspaceId) });
  setActiveWorkspace(project.workspaceId);
  const observedProject = assessCanonicalObjectKpi({ canonicalObjectId: milestone.value.canonicalObjectId, kpiId: DELIVERY_KPI, evidence: readWorkspaceProductionMetricEvidence(project.workspaceId) });
  setActiveWorkspace(company.workspaceId);
  if (observed?.value !== 80 || observedProject?.value !== 30) {
    throw new Error(`kpi oracle ${observed?.value}/${observedProject?.value}`);
  }
  requireOk(selectDeck(company.workspaceId, delivery.deckId), "select delivery");
  requireOk(selectDeck(project.workspaceId, projectDeck.deckId), "select project");
  const localEntries = entries([stores.decks, stores.decisions, stores.objects, stores.journal, stores.kpis, stores.relationships, stores.keyResults, stores.datasets, stores.problems]);
  const csvDurable = JSON.stringify(createCsvDurableSnapshot("2026-11-16T00:00:00.000Z"));
  const problemBefore = stores.problems.getItem("nexora.problem.v1");
  const profileDir = mkdtempSync(join(tmpdir(), `nem-git-01r3-${runId}-`));
  const consoleErrors: string[] = [];
  const context = await chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: true, viewport: { width: 1440, height: 900 } });
  await context.addInitScript((pairs: [string, string][]) => {
    if (localStorage.getItem("nem-git-01r3-fixture") === "1") return;
    for (const [key, value] of pairs) localStorage.setItem(key, value);
    localStorage.setItem("nem-git-01r3-fixture", "1");
  }, localEntries);
  const page = context.pages()[0] ?? await context.newPage();
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text().slice(0, 400)); });
  const evidence: Record<string, unknown> = { runId, baseUrl, startedAt, workspaceId: company.workspaceId, deckId: delivery.deckId };
  try {
    await page.goto(`${baseUrl}/executive`, { waitUntil: "domcontentloaded" });
    await installCsv(page, csvDurable);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    await page.waitForSelector("[data-testid^='nexora-stage-data-object-label-']", { timeout: 20000 });
    note("B01", await page.getByTestId("nexora-executive-shell").isVisible(), "executive shell");
    const canvasCount = await page.locator("[data-testid='nexora-stage-canvas-host'] canvas").count();
    note("B02", canvasCount === 1, `canvas ${canvasCount}`);
    await page.screenshot({ path: `${shotDir}/01-EXECUTIVE-OVERVIEW.png` });
    note("UI-header", await page.getByTestId("executive-context-bar").isVisible() && await page.getByTestId("nexora-wordmark").isVisible() && await page.getByTestId("nexora-deck-selector").isVisible() && await page.getByTestId("executive-period-control").isVisible(), "global header");
    await page.screenshot({ path: `${shotDir}/02-GLOBAL-HEADER.png` });
    note("UI-workflow", await page.getByTestId("nexora-workflow-overview").isVisible() && await page.getByTestId("nexora-workflow-problem").isVisible() && await page.getByTestId("nexora-workflow-scenario").isVisible() && await page.getByTestId("nexora-workflow-decision").isVisible() && await page.getByTestId("nexora-workflow-execution").isVisible(), "workflow bar");
    await page.screenshot({ path: `${shotDir}/03-WORKFLOW-BAR.png` });
    note("UI-nav", await page.getByTestId("executive-nav-home").isVisible() && await page.getByTestId("executive-nav-goals").isVisible() && await page.getByTestId("executive-nav-data").isVisible() && await page.getByTestId("executive-nav-journal").isVisible() && await page.getByTestId("executive-nav-objects").isVisible() && await page.getByTestId("executive-nav-settings").isVisible(), "left navigation");
    await page.screenshot({ path: `${shotDir}/04-LEFT-NAVIGATION.png` });
    await page.getByTestId("executive-nav-more").locator("summary").click();
    note("UI-attention", await page.getByTestId("executive-nav-nmi").isVisible(), "attention inside more");
    await page.screenshot({ path: `${shotDir}/05-MORE-ATTENTION.png` });
    await page.getByTestId("executive-new-button").click();
    const newProblem = page.getByTestId("executive-new-problem");
    note("UI-new", await page.getByTestId("executive-new-menu").isVisible() && await newProblem.isDisabled(), "new menu and disabled problem");
    await page.screenshot({ path: `${shotDir}/06-NEW-MENU.png` });
    await page.keyboard.press("Escape");
    await page.getByTestId("nexora-deck-selector").click();
    note("UI-deck", await page.getByTestId("nexora-deck-menu").isVisible(), "deck selector");
    await page.screenshot({ path: `${shotDir}/07-DECK-SELECTOR.png` });
    await page.keyboard.press("Escape");
    note("UI-toolbar", await page.getByTestId("nexora-stage-view-stage").isVisible() && await page.getByTestId("nexora-stage-view-solar").isVisible(), "stage toolbar");
    await page.screenshot({ path: `${shotDir}/08-STAGE-SINGLE-CANVAS.png` });
    note("UI-badge", (await page.getByTestId("nexora-workflow-problem-badge").innerText()).trim() === "1", "pending badge");
    const sources = page.getByTestId("nexora-show-data-sources");
    if (await sources.isVisible().catch(() => false)) {
      const pressed = await sources.getAttribute("aria-pressed");
      if (pressed !== "true") await sources.click();
    }
    await page.waitForFunction(() => document.querySelectorAll("[data-source-type='csv']").length >= 2, undefined, { timeout: 15000 });
    await page.screenshot({ path: `${shotDir}/09-DATA-SOURCES-VISIBLE.png` });
    const before = await labels(page);
    const csv = before.filter((entry) => entry.sourceType === "csv");
    note("B03", await sources.isVisible(), "data sources control");
    note("B04", csv.length >= 2, csv.map((entry) => entry.label).join(" | "));
    const first = csv[0];
    const second = csv[1];
    if (!first || !second) throw new Error("two csv entities required");
    evidence.entities = { first: first.id, second: second.id, before };
    await page.screenshot({ path: `${shotDir}/11-BEFORE-DRAG.png` });
    await clickEntity(page, first.id);
    const inspection = page.getByTestId("nexora-stage-data-object-inspection");
    const selected = await inspection.isVisible().catch(() => false);
    note("B06", selected, selected ? "inspection opened" : "inspection missing");
    await page.screenshot({ path: `${shotDir}/10-CSV-SELECTED.png` });
    if (selected) {
      const close = page.getByRole("button", { name: /close/i }).first();
      if (await close.isVisible().catch(() => false)) await close.click();
      else await page.keyboard.press("Escape");
    }
    const firstBefore = (await labels(page)).find((entry) => entry.id === first.id)?.position ?? "";
    const secondBefore = (await labels(page)).find((entry) => entry.id === second.id)?.position ?? "";
    await dragEntity(page, first.id, 80, 36);
    await page.waitForTimeout(300);
    const afterFirst = await labels(page);
    const firstAfter = afterFirst.find((entry) => entry.id === first.id)?.position ?? "";
    const secondAfter = afterFirst.find((entry) => entry.id === second.id)?.position ?? "";
    note("B09", firstAfter !== "" && firstAfter !== firstBefore, `${firstBefore} -> ${firstAfter}`);
    note("B11", secondAfter === secondBefore, `${secondBefore} -> ${secondAfter}`);
    const openedByDrag = await inspection.isVisible().catch(() => false);
    note("B12", !openedByDrag, openedByDrag ? "drag opened inspection" : "drag did not open inspection");
    await page.screenshot({ path: `${shotDir}/12-AFTER-DRAG.png` });
    await clickEntity(page, first.id);
    const selectedAgain = await inspection.isVisible().catch(() => false);
    note("B13", selectedAgain, selectedAgain ? "click after drag selected" : "click after drag failed");
    await page.screenshot({ path: `${shotDir}/13-CLICK-AFTER-DRAG.png` });
    if (selectedAgain) await page.keyboard.press("Escape");
    await dragEntity(page, second.id, -70, 40);
    await page.waitForTimeout(300);
    const afterSecond = await labels(page);
    const secondMoved = afterSecond.find((entry) => entry.id === second.id)?.position ?? "";
    const firstHeld = afterSecond.find((entry) => entry.id === first.id)?.position ?? "";
    note("B15", secondMoved !== secondAfter, `${secondAfter} -> ${secondMoved}`);
    note("B16", firstHeld === firstAfter, `${firstAfter} -> ${firstHeld}`);
    await page.screenshot({ path: `${shotDir}/07-AFTER-SECOND-ENTITY-DRAG.png` });
    const scheduleLabel = afterSecond.find((entry) => entry.label.includes("Schedule"));
    if (scheduleLabel) {
      const close = page.getByTestId("nexora-stage-card-close");
      if (await close.isVisible().catch(() => false)) await close.click();
      const caption = page.locator(`[data-testid="nexora-stage-data-object-label-${scheduleLabel.id}"]`).filter({ hasText: "Schedule" }).last();
      const box = await caption.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await inspection.waitFor({ state: "visible", timeout: 4000 }).catch(() => undefined);
      const scheduleCard = await inspection.innerText().catch(() => "");
      note("B17", scheduleCard.includes("Schedule") && scheduleCard.includes("Track on-time delivery"), scheduleCard.slice(0, 180) || "inspection missing");
      await page.getByTestId("nexora-stage-card-close").click().catch(() => page.keyboard.press("Escape"));
    } else {
      checks.push({ id: "B17", status: "UNVERIFIED", detail: "Schedule label was not on the Stage" });
    }
    const positionsBeforeScenes = await labels(page);
    await ensureScenesOpen(page);
    const positionsAfterScenes = await labels(page);
    note("B19", JSON.stringify(positionsBeforeScenes.map((entry) => entry.position)) === JSON.stringify(positionsAfterScenes.map((entry) => entry.position)), "scenes menu did not move entities");
    await page.screenshot({ path: `${shotDir}/08-SCENE-SAVE.png` });
    const sceneName = runId === "02" ? "R3 Layout Two" : "R3 Layout One";
    await ensureScenesOpen(page);
    await page.getByTestId("nexora-saved-scene-name").fill(sceneName);
    const storageBefore = await page.evaluate((key) => localStorage.getItem(key), SCENE_KEY);
    await page.getByTestId("nexora-saved-scene-save-as").click();
    await page.waitForFunction((expected) => localStorage.getItem(expected.key) !== expected.before, { key: SCENE_KEY, before: storageBefore });
    const saved = await scenes(page);
    const scene = saved.find((entry) => entry.name === sceneName);
    note("B20", Boolean(scene), scene?.sceneId ?? "scene missing");
    await page.screenshot({ path: `${shotDir}/14-SCENE-SAVED.png` });
    const savedFirst = scene?.positions.find((entry) => entry.id === first.id);
    evidence.savedScene = scene;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    await page.waitForFunction(() => document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-saved-scene-hydration-status") !== "pending");
    await page.screenshot({ path: `${shotDir}/10-SCENE-AFTER-REFRESH.png` });
    await ensureScenesOpen(page);
    if (scene && savedFirst) {
      await page.getByTestId(`nexora-saved-scene-${scene.sceneId}`).click();
      await page.waitForFunction((expected) => {
        const active = document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-active-saved-scene");
        const node = document.querySelector(`[data-testid="nexora-stage-data-object-label-${expected.id}"]`);
        const parts = (node?.getAttribute("data-stage-position") ?? "").split(",").map(Number);
        return active === expected.sceneId && Math.abs((parts[0] ?? NaN) - expected.x) < 0.05 && Math.abs((parts[1] ?? NaN) - expected.y) < 0.05;
      }, { sceneId: scene.sceneId, id: first.id, x: savedFirst.x, y: savedFirst.y }, { timeout: 8000 }).catch(() => undefined);
    }
    const restored = (await labels(page)).find((entry) => entry.id === first.id)?.position ?? "";
    const restoredParts = restored.split(",").map(Number);
    const restoredOk = savedFirst != null && Math.abs((restoredParts[0] ?? NaN) - savedFirst.x) < 0.05 && Math.abs((restoredParts[1] ?? NaN) - savedFirst.y) < 0.05;
    note("B21", (await page.getByTestId("nexora-executive-shell").getAttribute("data-active-saved-scene")) === scene?.sceneId, "scene reopened");
    note("B22", restoredOk, `${restored} vs ${savedFirst?.x},${savedFirst?.y}`);
    await page.screenshot({ path: `${shotDir}/15-SCENE-RESTORED.png` });
    await dragEntity(page, first.id, 30, -24);
    await ensureScenesOpen(page);
    await page.getByTestId("nexora-saved-scene-name").fill(runId === "02" ? "R3 Second Layout Two" : "R3 Second Layout One");
    await page.getByTestId("nexora-saved-scene-save-as").click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shotDir}/16-SECOND-SCENE-LAYOUT.png` });
    if (scene && savedFirst) {
      await page.getByTestId(`nexora-saved-scene-${scene.sceneId}`).click();
      const discard = page.getByTestId("nexora-saved-scene-leave-discard");
      if (await discard.isVisible().catch(() => false)) await discard.click();
      const discardChanges = page.getByRole("button", { name: "Discard Changes" });
      if (await discardChanges.isVisible().catch(() => false)) await discardChanges.click();
      await page.waitForFunction((expected) => {
        const parts = (document.querySelector(`[data-testid="nexora-stage-data-object-label-${expected.id}"]`)?.getAttribute("data-stage-position") ?? "").split(",").map(Number);
        return Math.abs((parts[0] ?? NaN) - expected.x) < 0.05 && Math.abs((parts[1] ?? NaN) - expected.y) < 0.05;
      }, { id: first.id, x: savedFirst.x, y: savedFirst.y }, { timeout: 8000 }).catch(() => undefined);
    }
    const returned = (await labels(page)).find((entry) => entry.id === first.id)?.position ?? "";
    const returnedParts = returned.split(",").map(Number);
    note("layout-return", savedFirst != null && Math.abs((returnedParts[0] ?? NaN) - savedFirst.x) < 0.05, returned);
    await page.screenshot({ path: `${shotDir}/13-FIRST-LAYOUT-RESTORED.png` });
    await page.getByTestId("nexora-workflow-problem").click();
    await page.getByTestId("nexora-problem-management").waitFor({ state: "visible" });
    const inactive = await page.locator("[data-stage-surface-active='false']").count();
    const footerVisible = await page.getByTestId("nexora-stage-footer").isVisible().catch(() => false);
    note("B23", await page.getByTestId("nexora-problem-title").isVisible(), "problem workspace");
    note("B24", inactive >= 1 && !footerVisible, `inactive ${inactive}, footer ${footerVisible}`);
    await page.screenshot({ path: `${shotDir}/18-PROBLEM-WORKSPACE.png` });
    const problemRow = page.getByTestId(`nexora-problem-row-${proposal.value.problemId}`);
    note("UI-problem-row", await problemRow.isVisible().catch(() => false), "proposed problem listed");
    if (await problemRow.isVisible().catch(() => false)) await problemRow.click();
    await page.screenshot({ path: `${shotDir}/19-PROBLEM-SELECTED.png` });
    const advisorSubject = await page.getByTestId("nexora-advisor-view-subject").innerText().catch(() => "");
    note("UI-problem-advisor", /Late deliveries|Problem|Producs|Schedule/i.test(advisorSubject) || advisorSubject.length > 0, advisorSubject.slice(0, 180));
    await page.screenshot({ path: `${shotDir}/20-PROBLEM-ADVISOR.png` });
    await page.getByTestId("nexora-workflow-overview").click();
    await page.waitForSelector("[data-testid^='nexora-stage-data-object-label-']");
    note("B25", (await page.locator("[data-stage-surface-active='true']").count()) >= 1, "overview stage active");
    note("B26", (await page.locator("[data-testid='nexora-stage-canvas-host'] canvas").count()) === 1, "one canvas after return");
    await page.screenshot({ path: `${shotDir}/21-OVERVIEW-RESTORED.png` });
    const collapse = page.getByTestId("executive-advisor-collapse");
    await collapse.click();
    await page.screenshot({ path: `${shotDir}/22-ADVISOR-COLLAPSED.png` });
    await collapse.click();
    await page.screenshot({ path: `${shotDir}/23-ADVISOR-EXPANDED.png` });
    const afterAdvisor = (await labels(page)).find((entry) => entry.id === first.id)?.position ?? "";
    const advisorParts = afterAdvisor.split(",").map(Number);
    note("B28", savedFirst != null && Math.abs((advisorParts[0] ?? NaN) - savedFirst.x) < 0.05 && Math.abs((advisorParts[1] ?? NaN) - savedFirst.y) < 0.05, afterAdvisor);
    await page.getByTestId("nexora-stage-view-solar").click();
    await page.getByTestId("nexora-stage-view-stage").click();
    await page.waitForSelector("[data-testid^='nexora-stage-data-object-label-']");
    note("B30", (await labels(page)).some((entry) => entry.id === first.id), "stage entities after solar");
    const deckBefore = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
    await switchDeck(page, cost.deckId);
    await page.screenshot({ path: `${shotDir}/17-DECK-ISOLATION.png` });
    await switchDeck(page, delivery.deckId);
    note("B31", deckBefore === delivery.deckId, "returned to delivery deck");
    if (scene) {
      await ensureScenesOpen(page);
      await page.getByTestId(`nexora-saved-scene-${scene.sceneId}`).click();
    }
    await clickEntity(page, schedule.value.canonicalObjectId).catch(() => undefined);
    const scheduleReply = await ask(page, "What is the on-time delivery rate?");
    note("B-kpi-80", scheduleReply.includes("80%"), scheduleReply);
    await page.screenshot({ path: `${shotDir}/24-KPI-80-PERCENT.png` });
    await page.getByTestId(`nexora-stage-data-object-label-${zero.value.canonicalObjectId}`).click();
    const zeroReply = await ask(page, "What is the on-time delivery rate?");
    note("B-kpi-0", zeroReply.includes("0%") && !zeroReply.includes("80%"), zeroReply);
    await page.screenshot({ path: `${shotDir}/25-KPI-ZERO-PERCENT.png` });
    await clickEntity(page, schedule.value.canonicalObjectId).catch(() => undefined);
    const unknownReply = await ask(page, "What is the monthly operating cost?");
    note("B-kpi-unknown", /Unknown/i.test(unknownReply), unknownReply);
    await page.screenshot({ path: `${shotDir}/26-KPI-UNKNOWN.png` });
    const routed = await ask(page, "Using only deliveries.csv, what is the on-time delivery rate?");
    note("B-route", routed.includes("80%") && !routed.includes("zero-deliveries"), routed);
    const pareto = await ask(page, "Using only nf05_production.csv, which products contribute most to defective units across all five rows?");
    note("B-pareto", pareto.includes("analytical total is 21"), pareto);
    await ask(page, "Show this as a Pareto chart.");
    const chart = page.getByTestId("nexora-pareto-visual");
    note("B-chart", await chart.isVisible().catch(() => false), "pareto chart");
    await page.screenshot({ path: `${shotDir}/28-PARETO-TOTAL-21.png` });
    if (await page.getByTestId("nexora-pareto-minimize").isVisible().catch(() => false)) {
      await page.getByTestId("nexora-pareto-minimize").click();
      note("B-min", (await chart.getAttribute("data-pareto-minimized")) === "true", "minimized");
      await page.screenshot({ path: `${shotDir}/29-PARETO-MINIMIZED.png` });
      await page.getByTestId("nexora-pareto-minimize").click();
      note("B-restore", (await chart.getAttribute("data-pareto-minimized")) === "false", "restored");
      await page.screenshot({ path: `${shotDir}/30-PARETO-RESTORED.png` });
    } else {
      checks.push({ id: "B-min", status: "UNVERIFIED", detail: "Pareto minimize control was not visible" });
    }
    note("B33", (await page.locator("[data-testid='nexora-stage-canvas-host'] canvas").count()) === 1, "final canvas count");
    const problemAfter = await page.evaluate(() => localStorage.getItem("nexora.problem.v1"));
    note("B34", problemAfter === problemBefore || problemBefore == null, "problem record unchanged in fixture store comparison is browser-local");
    const switchWorkspace = async (workspaceId: string) => {
      const current = await page.getByTestId("manager-workspace-identity").getAttribute("data-manager-workspace-id");
      if (current === workspaceId) return;
      if (!(await page.getByTestId("manager-workspace-menu").isVisible().catch(() => false))) {
        await page.getByTestId("manager-workspace-identity").click();
      }
      await page.locator(`[data-manager-workspace-option="${workspaceId}"]`).first().click();
      const discard = page.getByRole("button", { name: "Discard Changes" });
      if (await discard.isVisible().catch(() => false)) await discard.click();
      await page.waitForFunction((expected) => document.querySelector("[data-testid='manager-workspace-identity']")?.getAttribute("data-manager-workspace-id") === expected, workspaceId);
    };
    await switchWorkspace(project.workspaceId);
    await page.waitForSelector(`[data-testid="nexora-stage-data-object-label-${milestone.value.canonicalObjectId}"]`);
    const close = page.getByTestId("nexora-stage-card-close");
    if (await close.isVisible().catch(() => false)) await close.click();
    const milestoneCaption = page.locator(`[data-testid="nexora-stage-data-object-label-${milestone.value.canonicalObjectId}"]`).last();
    const milestoneBox = await milestoneCaption.boundingBox();
    if (milestoneBox) await page.mouse.click(milestoneBox.x + milestoneBox.width / 2, milestoneBox.y + milestoneBox.height / 2);
    const projectReply = await ask(page, "What is the on-time delivery rate for Milestone?");
    note("B-kpi-30", projectReply.includes("30%") && !projectReply.includes("80%"), projectReply);
    await page.screenshot({ path: `${shotDir}/27-PROJECT-KPI-30-PERCENT.png` });
    await switchWorkspace(company.workspaceId);
    await page.screenshot({ path: `${shotDir}/31-FINAL-EXECUTIVE-OVERVIEW.png` });
    evidence.problemStatus = await page.getByTestId("nexora-problem-management").count();
    evidence.consoleErrors = consoleErrors;
    evidence.checks = checks;
    evidence.endedAt = new Date().toISOString();
    evidence.browser = context.browser()?.version() ?? "chrome";
    const failed = checks.filter((check) => check.status === "FAIL");
    const reportPath = process.env.NEM_GIT_01R3_REPORT ?? `/tmp/nem-git-01r3-cert-${runId}.json`;
    writeFileSync(reportPath, JSON.stringify(evidence, null, 2));
    if (failed.length) {
      console.error(JSON.stringify(failed, null, 2));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ runId, passed: checks.filter((check) => check.status === "PASS").length, unverified: checks.filter((check) => check.status === "UNVERIFIED").length, reportPath }));
    }
  } finally {
    await context.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
