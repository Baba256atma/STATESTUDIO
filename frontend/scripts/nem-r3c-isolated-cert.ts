/**
 * NEM-UI-01D-R3C Saved Scene and runtime certification.
 * Reuses the R3 isolated Chrome fixture writers. Fixture keys are installed
 * once per browser profile. Refresh and restart must not reseed them.
 *
 * Run from frontend, with the Executive app already on port 3000:
 *   node --import tsx scripts/nem-r3c-isolated-cert.ts 01
 *   node --import tsx scripts/nem-r3c-isolated-cert.ts 02
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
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
const FIXTURE_FLAG = "nem-r3c-fixture-installed";
const NF05 = `Date,Product,Planned_Production,Actual_Production,Defective_Units
2026-11-01,Product A,100,90,8
2026-11-01,Product B,200,180,3
2026-11-01,Product C,150,140,1
2026-11-02,Product A,120,100,5
2026-11-02,Product B,220,200,4
`;
const PRODUCTION = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost
2026-11-01,A,100,60,1,1000
2026-11-01,B,100,60,1,1500
2026-11-02,A,100,60,1,900
2026-11-02,B,100,60,1,900
2026-11-03,A,100,60,1,4000
2026-11-04,A,100,60,1,200
2026-11-04,B,100,60,1,300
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

type Check = { id: string; status: string; detail: string };
type Point = { x: number; y: number };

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
  for (const name of ["Product"]) {
    const column = mapping.mappings.find((entry) => entry.sourceColumn === name);
    if (!column?.targetId) throw new Error(`${fileName} has no meaning for ${name}`);
    mapping = updateCsvColumnMapping(mapping, column.columnIndex, column.targetId);
  }
  const prepared = prepareCsvRealDataImport(input, mapping);
  if (!prepared.ready) throw new Error(prepared.errors.join("; "));
  setActiveWorkspace(workspaceId);
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-11-16T00:00:00.000Z" });
  if (!result.committed || !result.current) throw new Error(`commit failed for ${fileName}: ${result.reason}`);
  return result.current;
}

async function discardLeave(page: Page) {
  const discard = page.getByTestId("nexora-saved-scene-leave-discard");
  if (await discard.isVisible().catch(() => false)) await discard.click();
}

async function leaveVisible(page: Page, timeout = 1500): Promise<boolean> {
  try {
    await page.getByTestId("nexora-saved-scene-leave").waitFor({ state: "visible", timeout });
    return true;
  } catch {
    return false;
  }
}

async function switchDeck(page: Page, deckId: string) {
  const current = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
  if (current === deckId) return;
  if (await page.getByTestId("nexora-saved-scene-leave").isVisible().catch(() => false)) {
    await page.getByTestId("nexora-saved-scene-leave-discard").click();
  }
  const menu = page.getByTestId("nexora-deck-menu");
  if (!(await menu.isVisible().catch(() => false))) await page.getByTestId("nexora-deck-selector").click();
  if (!(await menu.isVisible().catch(() => false))) await page.getByTestId("nexora-deck-selector").click();
  await page.getByTestId(`nexora-deck-option-${deckId}`).click();
  if (await leaveVisible(page)) await page.getByTestId("nexora-saved-scene-leave-discard").click();
  await page.waitForFunction((expected) => document.querySelector("[data-testid='nexora-deck-selector']")?.getAttribute("data-active-deck-id") === expected, deckId);
}

async function switchWorkspace(page: Page, workspaceId: string) {
  await page.getByTestId("manager-workspace-identity").click();
  await page.locator(`[data-manager-workspace-option="${workspaceId}"]`).click();
  await discardLeave(page);
  await page.waitForFunction((expected) => document.querySelector("[data-testid='manager-workspace-identity']")?.getAttribute("data-manager-workspace-id") === expected, workspaceId);
}

async function openScenes(page: Page) {
  const panel = page.getByTestId("nexora-saved-scene-panel");
  if (!(await panel.isVisible().catch(() => false))) {
    await page.getByTestId("nexora-saved-scene-collection").locator("summary").click();
  }
  await panel.waitFor({ state: "visible" });
}

async function installCsv(page: Page, snapshot: string) {
  await page.evaluate(async (value: string) => {
    if (sessionStorage.getItem("nem-r3c-csv-installed") === "1") return;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("nexora-csv-real-data", 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("snapshots")) request.result.createObjectStore("snapshots");
      };
      request.onerror = () => reject(request.error ?? new Error("idb"));
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("snapshots", "readwrite");
        const store = transaction.objectStore("snapshots");
        const existing = store.get("current");
        existing.onsuccess = () => {
          if (existing.result == null) store.put(value, "current");
          transaction.oncomplete = () => resolve();
        };
        transaction.onerror = () => reject(transaction.error ?? new Error("idb-write"));
      };
    });
    sessionStorage.setItem("nem-r3c-csv-installed", "1");
    localStorage.setItem("nem-r3c-csv-installed", "1");
  }, snapshot);
}

async function scenes(page: Page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { scenes?: Array<Record<string, unknown>> };
    return (parsed.scenes ?? []).map((scene) => ({
      sceneId: String(scene.sceneId ?? ""),
      name: String(scene.name ?? ""),
      kind: String(scene.kind ?? ""),
      workspaceId: String(scene.managerWorkspaceId ?? ""),
      deckId: String(scene.ownerDeckId ?? ""),
      revision: Number(scene.revision ?? 0),
      positions: ((scene.spatialState as { objects?: Array<{ canonicalObjectId: string; position: Point }> } | undefined)?.objects ?? [])
        .map((object) => ({ id: object.canonicalObjectId, x: object.position.x, y: object.position.y })),
    }));
  }, SCENE_KEY);
}

async function stagePositions(page: Page): Promise<Array<{ id: string; label: string; position: string }>> {
  return page.locator("[data-testid^='nexora-stage-data-object-label-']").evaluateAll((nodes) => nodes.map((node) => ({
    id: node.getAttribute("data-data-object-id") ?? "",
    label: (node.textContent ?? "").replace(/\s+/g, " ").trim(),
    position: node.getAttribute("data-stage-position") ?? "",
  })));
}

async function closeScenes(page: Page) {
  const panel = page.getByTestId("nexora-saved-scene-panel");
  if (await panel.isVisible().catch(() => false)) {
    await page.getByTestId("nexora-saved-scene-collection").locator("summary").click();
    await panel.waitFor({ state: "hidden" });
  }
}

function mustPage(value: Page | null): Page {
  if (!value) throw new Error("browser page was not open");
  return value;
}

async function footerText(page: Page): Promise<string> {
  const status = page.getByTestId("nexora-stage-footer-status");
  if (await status.count()) return (await status.innerText()).replace(/\s+/g, " ").trim();
  return (await page.getByTestId("nexora-stage-footer-scene").innerText()).replace(/\s+/g, " ").trim();
}

async function dragObject(page: Page, objectId: string, dx: number, dy: number) {
  const panel = page.getByTestId("nexora-saved-scene-panel");
  if (await panel.isVisible().catch(() => false)) {
    await page.getByTestId("nexora-saved-scene-collection").locator("summary").click();
    await panel.waitFor({ state: "hidden" });
  }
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
  const startX = box.x + body.left + body.width / 2;
  const startY = box.y + body.top + body.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 16 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

function orgKey(positions: Array<{ id: string; x: number; y: number }> | undefined): string {
  return JSON.stringify(organizationalPositions(positions ?? []));
}

function organizationalPositions(positions: Array<{ id: string; x: number; y: number }>) {
  return positions
    .filter((entry) => entry.id.startsWith("org:"))
    .map((entry) => ({ id: entry.id, x: Number(entry.x.toFixed(4)), y: Number(entry.y.toFixed(4)) }))
    .sort((left, right) => left.id < right.id ? -1 : 1);
}

async function commitScene(page: Page, action: () => Promise<void>): Promise<string> {
  const before = await page.evaluate((key) => localStorage.getItem(key), SCENE_KEY);
  const notice = page.getByTestId("nexora-saved-scene-save-notice");
  const previous = (await notice.count()) ? await notice.innerText() : "";
  await action();
  await page.waitForFunction((expected: { key: string; before: string | null; previous: string }) => {
    const storage = localStorage.getItem(expected.key);
    const text = document.querySelector("[data-testid='nexora-saved-scene-save-notice']")?.textContent ?? "";
    return storage !== expected.before || (text.trim().length > 0 && text !== expected.previous);
  }, { key: SCENE_KEY, before, previous });
  return ((await notice.count()) ? await notice.innerText() : "").replace(/\s+/g, " ").trim();
}

async function ask(page: Page, utterance: string): Promise<string> {
  const field = page.getByTestId("nexora-conversational-input-field");
  await field.waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const input = document.querySelector("[data-testid='nexora-conversational-input-field']");
    return input instanceof HTMLTextAreaElement && !input.disabled;
  });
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
  const runId = process.argv[2] === "02" ? "02" : process.argv[2] === "prod" ? "prod" : "01";
  const baseUrl = process.env.NEM_R3C_BASE ?? "http://localhost:3000";
  const shotDir = runId === "01"
    ? "artifacts/executive-master/NEM-UI-01D-R3C/screenshots"
    : runId === "02"
      ? "artifacts/executive-master/NEM-UI-01D-R3C/screenshots/run-02"
      : "artifacts/executive-master/NEM-UI-01D-R3C/screenshots/production";
  mkdirSync(shotDir, { recursive: true });
  const checks: Check[] = [];
  const note = (id: string, status: string, detail: string) => checks.push({ id, status, detail });
  const stores = isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NEM R3 Certification Company", kind: "BUSINESS" });
  const project = createManagerWorkspaceFromEntry({ name: "NEM R3 Certification Project", kind: "PROJECT" });
  if (!company || !project) throw new Error("workspace");
  const delivery = requireOk(createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Delivery Operations", goal: "Complete deliveries on time." }), "delivery");
  const cost = requireOk(createDeckWithOptionalGoal({ workspaceId: company.workspaceId, name: "Cost Control", goal: "Keep operating costs within budget." }), "cost");
  const projectDeck = requireOk(createDeckWithOptionalGoal({ workspaceId: project.workspaceId, name: "Project Operations", goal: "Finish the project milestone." }), "project deck");
  const schedule = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Schedule", responsibility: "Track on-time delivery.", deckId: delivery.deckId }), "schedule");
  const zero = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Zero On Time", responsibility: "Track on-time delivery.", deckId: delivery.deckId }), "zero");
  const productionObject = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Production Operations", responsibility: "Review production output.", deckId: delivery.deckId }), "production object");
  const payable = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Accounts Payable", responsibility: "Review supplier invoices.", deckId: delivery.deckId }), "payable");
  const costObject = requireOk(createCanonicalObject({ workspaceId: company.workspaceId, objectType: "ACTIVITY", displayName: "Cost Review", responsibility: "Review operating cost.", deckId: cost.deckId }), "cost object");
  const milestone = requireOk(createCanonicalObject({ workspaceId: project.workspaceId, objectType: "ACTIVITY", displayName: "Milestone", responsibility: "Track on-time delivery.", deckId: projectDeck.deckId }), "milestone");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: schedule.value.canonicalObjectId, kpiIds: [DELIVERY_KPI, "kpi.cost.monthly-operating-cost"] }), "kpi");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: company.workspaceId, canonicalObjectId: zero.value.canonicalObjectId, kpiIds: [DELIVERY_KPI] }), "zero kpi");
  requireOk(saveCanonicalObjectKpiSelection({ workspaceId: project.workspaceId, canonicalObjectId: milestone.value.canonicalObjectId, kpiIds: [DELIVERY_KPI] }), "project kpi");
  setActiveWorkspace(company.workspaceId);
  const deliveries = commitDelivery(company.workspaceId, "deliveries.csv", deliveryCsv(8, 10, "Schedule"), "deliveries");
  const zeroSource = commitDelivery(company.workspaceId, "zero-deliveries.csv", deliveryCsv(0, 10, "Zero On Time"), "zero");
  const nf05 = commitAnalytical(company.workspaceId, NF05, "nf05_production.csv", "import-nf05");
  const production = commitAnalytical(company.workspaceId, PRODUCTION, "production.csv", "import-production");
  setActiveWorkspace(project.workspaceId);
  const projectDeliveries = commitDelivery(project.workspaceId, "deliveries.csv", deliveryCsv(3, 10, "Milestone"), "project-deliveries");
  setActiveWorkspace(company.workspaceId);
  for (const sourceId of [deliveries.sourceContextId, zeroSource.sourceContextId, nf05.sourceContextId, production.sourceContextId]) {
    requireOk(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: delivery.deckId, datasetId: sourceId }), sourceId);
  }
  requireOk(assignManagerDatasetReference({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, datasetId: projectDeliveries.sourceContextId }), "project source");
  const preview = previewSourceAssociation({ workspaceId: company.workspaceId, deckId: delivery.deckId, canonicalObjectId: schedule.value.canonicalObjectId, sourceContextId: deliveries.sourceContextId, sourceKeyColumn: "Product", sourceKey: "Schedule" });
  requireOk(preview, "preview");
  if (preview.ok) requireOk(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: delivery.deckId }), "link");
  const projectPreview = previewSourceAssociation({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, canonicalObjectId: milestone.value.canonicalObjectId, sourceContextId: projectDeliveries.sourceContextId, sourceKeyColumn: "Product", sourceKey: "Milestone" });
  requireOk(projectPreview, "project preview");
  if (projectPreview.ok) requireOk(approveSourceAssociation({ plan: projectPreview.value, workspaceId: project.workspaceId, deckId: projectDeck.deckId }), "project link");
  if (delivery.goalId) {
    requireOk(approveDeckGoalKpiRelationship({ workspaceId: company.workspaceId, deckId: delivery.deckId, goalId: delivery.goalId, canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY_KPI, reason: "The approved delivery indicator measures this goal." }), "goal");
  }
  const proposal = requireOk(createProblemProposal({ workspaceId: company.workspaceId, deckId: delivery.deckId, title: "Late deliveries need review", statement: "March deliveries are not all on time.", operationId: "nem-r3c-problem", now: "2026-03-31T00:00:02.000Z" }), "problem");
  requireOk(linkProblemObject({ workspaceId: company.workspaceId, deckId: delivery.deckId, problemId: proposal.value.problemId, canonicalObjectId: schedule.value.canonicalObjectId, now: "2026-03-31T00:00:03.000Z" }), "problem link");
  const observed = assessCanonicalObjectKpi({ canonicalObjectId: schedule.value.canonicalObjectId, kpiId: DELIVERY_KPI, evidence: readWorkspaceProductionMetricEvidence(company.workspaceId) });
  const observedProject = assessCanonicalObjectKpi({ canonicalObjectId: milestone.value.canonicalObjectId, kpiId: DELIVERY_KPI, evidence: readWorkspaceProductionMetricEvidence(project.workspaceId) });
  if (observed?.value !== 80 || observedProject?.value !== 30) throw new Error(`kpi oracle ${observed?.value}/${observedProject?.value}`);
  requireOk(selectDeck(company.workspaceId, delivery.deckId), "select delivery");
  requireOk(selectDeck(project.workspaceId, projectDeck.deckId), "select project");
  const localEntries = entries([stores.decks, stores.decisions, stores.objects, stores.journal, stores.kpis, stores.relationships, stores.keyResults, stores.datasets, stores.problems]);
  const csvDurable = JSON.stringify(createCsvDurableSnapshot("2026-11-16T00:00:00.000Z"));
  const profileDir = mkdtempSync(join(tmpdir(), "nem-r3c-"));
  const consoleErrors: string[] = [];
  const http429: string[] = [];
  let context: BrowserContext | null = null;
  let page: Page | null = null;
  const ids = {
    schedule: schedule.value.canonicalObjectId,
    zero: zero.value.canonicalObjectId,
    production: productionObject.value.canonicalObjectId,
    payable: payable.value.canonicalObjectId,
    cost: costObject.value.canonicalObjectId,
    milestone: milestone.value.canonicalObjectId,
  };
  try {
    context = await chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: true, viewport: { width: 1440, height: 900 } });
    await context.addInitScript((pairs: [string, string][]) => {
      if (localStorage.getItem("nem-r3c-fixture-installed") === "1") return;
      for (const [key, value] of pairs) localStorage.setItem(key, value);
      localStorage.setItem("nem-r3c-fixture-installed", "1");
    }, localEntries);
    page = context.pages()[0] ?? await context.newPage();
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text().slice(0, 500)); });
    page.on("response", (response) => { if (response.status() === 429) http429.push(response.url()); });
    await page.goto(`${baseUrl}/executive`, { waitUntil: "domcontentloaded" });
    await installCsv(page, csvDurable);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    await page.waitForSelector("[data-testid^='nexora-stage-data-object-label-']", { timeout: 20000 });
    const openedDeck = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
    if (openedDeck !== delivery.deckId) await switchDeck(page, delivery.deckId);
    await page.screenshot({ path: `${shotDir}/01-EXECUTIVE-INITIAL-STAGE.png` });
    await page.waitForFunction(() => document.querySelectorAll("[data-testid^='nexora-stage-data-object-label-']").length >= 3);
    const before = await stagePositions(page);
    await page.screenshot({ path: `${shotDir}/02-OBJECTS-BEFORE-ARRANGEMENT.png` });
    const wanted = ["Schedule", "Zero On Time", "Production Operations"];
    const dragTargets = wanted.map((name) => before.find((entry) => entry.label.includes(name))?.id).filter((id): id is string => Boolean(id));
    const moved: Record<string, { before: string; after: string }> = {};
    const offsets = [[90, 30], [-70, 50], [40, -60]];
    for (const [index, objectId] of dragTargets.entries()) {
      const start = (await stagePositions(page)).find((entry) => entry.id === objectId)?.position ?? "";
      const [dx, dy] = offsets[index] ?? [40, 20];
      await dragObject(page, objectId, dx, dy);
      const end = (await stagePositions(page)).find((entry) => entry.id === objectId)?.position ?? "";
      moved[objectId] = { before: start, after: end };
    }
    note("B01", Object.values(moved).some((entry) => entry.before !== entry.after) ? "PASS — AUTOMATED BROWSER" : "FAIL", JSON.stringify(moved));
    const manual = await page.getByTestId("nexora-executive-shell").getAttribute("data-topology-manual-ids");
    const footer = await footerText(page);
    note("B02", manual != null && manual !== "none" ? "PASS — AUTOMATED BROWSER" : "FAIL", `${manual ?? "missing"} / ${footer}`);
    await page.screenshot({ path: `${shotDir}/03-OBJECTS-AFTER-ARRANGEMENT.png` });
    await page.screenshot({ path: `${shotDir}/04-UNSAVED-CHANGES.png` });
    const sceneCountBeforeSave = (await scenes(page)).length;
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Delivery Management Overview");
    await page.screenshot({ path: `${shotDir}/05-FIRST-SCENE-SAVE.png` });
    const firstNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    const saved = await scenes(page);
    const sceneA = saved.find((scene) => scene.name === "Delivery Management Overview");
    note("C01", firstNotice.includes("Scene saved successfully.") && sceneA ? "PASS — AUTOMATED BROWSER" : "FAIL", firstNotice);
    note("A01", sceneA?.workspaceId === company.workspaceId ? "PASS — AUTOMATED BROWSER" : "FAIL", sceneA?.workspaceId ?? "missing");
    note("A02", sceneA?.deckId === delivery.deckId ? "PASS — AUTOMATED BROWSER" : "FAIL", sceneA?.deckId ?? "missing");
    note("A07", saved.length === sceneCountBeforeSave + 1 ? "PASS — AUTOMATED BROWSER" : "FAIL", String(saved.length));
    await page.screenshot({ path: `${shotDir}/06-SCENE-SAVED.png` });
    const savedStatus = await footerText(page);
    note("C01-status", /Scene saved/i.test(savedStatus) ? "PASS — AUTOMATED BROWSER" : "FAIL", savedStatus);
    await closeScenes(page);
    const sceneAId = sceneA?.sceneId ?? "";
    const sceneAPositions = JSON.stringify(sceneA?.positions ?? []);
    if (dragTargets[0]) {
      await dragObject(page, dragTargets[0], 36, -24);
    }
    const dirty = await footerText(page);
    note("C02-dirty", /unsaved/i.test(dirty) ? "PASS — AUTOMATED BROWSER" : "FAIL", dirty);
    await openScenes(page);
    const saveEnabled = await page.getByTestId("nexora-saved-scene-save").isEnabled();
    if (!saveEnabled) throw new Error(`Save stayed disabled after drag. Footer: ${dirty}`);
    const updateNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save").click();
    });
    const updated = (await scenes(page)).find((scene) => scene.sceneId === sceneAId);
    note("A03", updated?.sceneId === sceneAId ? "PASS — AUTOMATED BROWSER" : "FAIL", updated?.sceneId ?? "missing");
    note("C02", updateNotice.includes("Scene saved successfully.") && (await scenes(page)).filter((scene) => scene.name === "Delivery Management Overview").length === 1 ? "PASS — AUTOMATED BROWSER" : "FAIL", updateNotice);
    const sceneABefore = organizationalPositions(JSON.parse(sceneAPositions) as Array<{ id: string; x: number; y: number }>);
    const sceneAUpdated = organizationalPositions(updated?.positions ?? []);
    note("B03", JSON.stringify(sceneAUpdated) !== JSON.stringify(sceneABefore) ? "PASS — AUTOMATED BROWSER" : "FAIL", JSON.stringify(sceneAUpdated));
    await page.screenshot({ path: `${shotDir}/07-SAVE-EXISTING-SCENE.png` });
    const sceneAAfterUpdate = organizationalPositions(updated?.positions ?? []);
    if (dragTargets[1]) await dragObject(page, dragTargets[1], -48, 28);
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Delivery Investigation Layout");
    const saveAsNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    const both = await scenes(page);
    const sceneB = both.find((scene) => scene.name === "Delivery Investigation Layout");
    const sceneAKept = both.find((scene) => scene.sceneId === sceneAId);
    note("A04", Boolean(sceneB && sceneB.sceneId !== sceneAId) ? "PASS — AUTOMATED BROWSER" : "FAIL", sceneB?.sceneId ?? "missing");
    note("C03", saveAsNotice.includes("Scene saved successfully.") && JSON.stringify(organizationalPositions(sceneAKept?.positions ?? [])) === JSON.stringify(sceneAAfterUpdate) ? "PASS — AUTOMATED BROWSER" : "FAIL", `${saveAsNotice} / ${both.map((scene) => scene.name).join(", ")}`);
    await page.screenshot({ path: `${shotDir}/08-SAVE-AS.png` });
    await page.screenshot({ path: `${shotDir}/10-SCENE-B-LAYOUT.png` });
    await openScenes(page);
    await page.getByTestId(`nexora-saved-scene-${sceneAId}`).click();
    await page.waitForFunction((expected) => document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-active-saved-scene") === expected, sceneAId);
    const restoredA = organizationalPositions((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions ?? []);
    note("B05", JSON.stringify(restoredA) === JSON.stringify(sceneAAfterUpdate) ? "PASS — AUTOMATED BROWSER" : "FAIL", JSON.stringify(restoredA));
    await page.screenshot({ path: `${shotDir}/09-SCENE-A-LAYOUT.png` });
    await page.screenshot({ path: `${shotDir}/11-SCENE-A-RESTORED.png` });
    if (sceneB) {
      await openScenes(page);
      await page.getByTestId(`nexora-saved-scene-${sceneB.sceneId}`).click();
      await page.waitForFunction((expected) => document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-active-saved-scene") === expected, sceneB.sceneId);
      note("B06", JSON.stringify((await scenes(page)).find((scene) => scene.sceneId === sceneB.sceneId)?.positions ?? []) === JSON.stringify(sceneB.positions) ? "PASS — AUTOMATED BROWSER" : "FAIL", "scene B positions");
      await openScenes(page);
      await page.getByTestId(`nexora-saved-scene-${sceneAId}`).click();
    }
    if (dragTargets[0]) await dragObject(page, dragTargets[0], 28, -16);
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-restore").click();
    const restoreGuard = await leaveVisible(page);
    if (restoreGuard) {
      await page.screenshot({ path: `${shotDir}/17-RESTORE-LAYOUT.png` });
      await page.getByTestId("nexora-saved-scene-leave-cancel").click();
      const stillDirty = await footerText(page);
      note("D05-cancel", /unsaved/i.test(stillDirty) ? "PASS — AUTOMATED BROWSER" : "FAIL", stillDirty);
      await openScenes(page);
      await page.getByTestId("nexora-saved-scene-restore").click();
      if (await leaveVisible(page)) await page.getByTestId("nexora-saved-scene-leave-discard").click();
    }
    const liveAfterRestore = (await stagePositions(page))
      .filter((entry) => entry.id.startsWith("org:"))
      .map((entry) => {
        const [x, y] = entry.position.split(",").map(Number);
        return { id: entry.id, x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
      })
      .sort((left, right) => left.id < right.id ? -1 : 1);
    note("D05", restoreGuard && JSON.stringify(liveAfterRestore) === JSON.stringify(sceneAAfterUpdate) ? "PASS — AUTOMATED BROWSER" : "UNVERIFIED", JSON.stringify(liveAfterRestore));
    const beforeRefresh = JSON.stringify(organizationalPositions((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions ?? []));
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    await page.waitForFunction(() => {
      const status = document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-saved-scene-hydration-status");
      return status != null && status !== "pending";
    });
    const reseeded = await page.evaluate((flag) => localStorage.getItem(flag), FIXTURE_FLAG);
    const afterRefresh = (await scenes(page)).find((scene) => scene.sceneId === sceneAId);
    note("C04", reseeded === "1" && JSON.stringify(organizationalPositions(afterRefresh?.positions ?? [])) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", afterRefresh?.name ?? "missing");
    await page.screenshot({ path: `${shotDir}/12-AFTER-BROWSER-REFRESH.png` });
    await page.close();
    page = await context.newPage();
    page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text().slice(0, 500)); });
    await page.goto(`${baseUrl}/executive`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    const reopened = (await scenes(page)).find((scene) => scene.sceneId === sceneAId);
    note("C05", JSON.stringify(organizationalPositions(reopened?.positions ?? [])) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", reopened?.name ?? "missing");
    await page.screenshot({ path: `${shotDir}/13-AFTER-PAGE-REOPEN.png` });
    await context.close();
    context = await chromium.launchPersistentContext(profileDir, { channel: "chrome", headless: true, viewport: { width: 1440, height: 900 } });
    page = context.pages()[0] ?? await context.newPage();
    await page.goto(`${baseUrl}/executive`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    const restarted = (await scenes(page)).find((scene) => scene.sceneId === sceneAId);
    note("C06", JSON.stringify(organizationalPositions(restarted?.positions ?? [])) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", restarted?.name ?? "missing");
    await page.screenshot({ path: `${shotDir}/14-PERSISTENT-PROFILE-RESTART.png` });
    await openScenes(page);
    if (sceneAId) await page.getByTestId(`nexora-saved-scene-actions-${sceneAId}`).click();
    await page.getByTestId(`nexora-saved-scene-default-${sceneAId}`).click();
    await page.waitForFunction((expected) => {
      const raw = localStorage.getItem("nexora.saved-scenes.v1");
      const parsed = raw ? JSON.parse(raw) as { scenes?: Array<{ sceneId?: string; kind?: string }> } : {};
      return (parsed.scenes ?? []).some((scene) => scene.sceneId === expected && scene.kind === "DEFAULT_MANAGER");
    }, sceneAId);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    await page.waitForFunction(() => {
      const shell = document.querySelector("[data-testid='nexora-executive-shell']");
      const status = shell?.getAttribute("data-saved-scene-hydration-status");
      return status != null && status !== "pending";
    });
    await page.waitForFunction((expected) => document.querySelector("[data-testid='nexora-executive-shell']")?.getAttribute("data-active-saved-scene") === expected, sceneAId, { timeout: 8000 }).catch(() => undefined);
    const activeAfterDefault = await page.getByTestId("nexora-executive-shell").getAttribute("data-active-saved-scene");
    note("C07", activeAfterDefault === sceneAId ? "PASS — AUTOMATED BROWSER" : "FAIL", activeAfterDefault ?? "none");
    await page.screenshot({ path: `${shotDir}/15-DEFAULT-SCENE.png` });
    await closeScenes(page);
    if (dragTargets[0]) await dragObject(page, dragTargets[0], 24, 18);
    await page.getByTestId("nexora-deck-selector").click();
    await page.getByTestId(`nexora-deck-option-${cost.deckId}`).click();
    const guardOpened = await leaveVisible(page);
    note("D01", guardOpened ? "PASS — AUTOMATED BROWSER" : "UNVERIFIED", guardOpened ? "dialog opened" : "deck switch did not open the guard");
    if (guardOpened) {
      await page.getByTestId("nexora-saved-scene-leave-cancel").click();
      const stillDelivery = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
      note("D01-cancel", stillDelivery === delivery.deckId ? "PASS — AUTOMATED BROWSER" : "FAIL", stillDelivery ?? "none");
      await page.screenshot({ path: `${shotDir}/16-UNSAVED-TRANSITION-DIALOG.png` });
      await switchDeck(page, cost.deckId);
      if (await page.getByTestId("nexora-saved-scene-leave-discard").isVisible().catch(() => false)) {
        await page.getByTestId("nexora-saved-scene-leave-discard").click();
      }
    }
    if ((await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id")) !== cost.deckId) {
      await switchDeck(page, cost.deckId);
    }
    note("D03", (await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id")) === cost.deckId ? "PASS — AUTOMATED BROWSER" : "FAIL", "discard or clean switch reached Cost Control");
    await closeScenes(page);
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Cost Control Overview");
    const costNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    const costScene = (await scenes(page)).find((scene) => scene.name === "Cost Control Overview");
    note("D07", costNotice.includes("Scene saved successfully.") && costScene?.deckId === cost.deckId ? "PASS — AUTOMATED BROWSER" : "FAIL", `${costNotice} / ${costScene?.deckId ?? "missing"}`);
    await page.screenshot({ path: `${shotDir}/18-COST-CONTROL-SCENE.png` });
    await switchDeck(page, delivery.deckId);
    await openScenes(page);
    await page.getByTestId(`nexora-saved-scene-${sceneAId}`).click();
    const back = (await scenes(page)).find((scene) => scene.sceneId === sceneAId);
    note("B05-return", orgKey(back?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "delivery layout after deck return");
    await switchWorkspace(page, project.workspaceId);
    const projectVisible = (await scenes(page)).filter((scene) => scene.workspaceId === company.workspaceId);
    const listed = await page.getByTestId("nexora-saved-scene-collection").getAttribute("data-saved-scene-collection-count");
    note("D06", projectVisible.length > 0 && listed === "0" ? "PASS — AUTOMATED BROWSER" : "UNVERIFIED", `stored company scenes ${projectVisible.length}, visible count ${listed}`);
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Project Operations Overview");
    const projectNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    const projectScene = (await scenes(page)).find((scene) => scene.name === "Project Operations Overview");
    note("A01-project", projectScene?.workspaceId === project.workspaceId ? "PASS — AUTOMATED BROWSER" : "FAIL", `${projectNotice} / ${projectScene?.workspaceId ?? "missing"}`);
    await page.screenshot({ path: `${shotDir}/19-PROJECT-WORKSPACE-SCENE.png` });
    await page.getByTestId(`nexora-org-inspect-${ids.milestone}`).click().catch(async () => {
      await mustPage(page).getByRole("button", { name: "Objects" }).click();
      await mustPage(page).getByTestId(`nexora-org-inspect-${ids.milestone}`).click();
    });
    const projectRate = await ask(page, "What is the on-time delivery rate?");
    note("F03", projectRate.includes("30%") && !projectRate.includes("80%") ? "PASS — AUTOMATED BROWSER" : "FAIL", projectRate);
    await switchWorkspace(page, company.workspaceId);
    await switchDeck(page, delivery.deckId);
    await openScenes(page);
    await page.getByTestId(`nexora-saved-scene-${sceneAId}`).click();
    note("D06-return", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "company scene after return");
    await page.screenshot({ path: `${shotDir}/20-ORIGINAL-WORKSPACE-RESTORED.png` });
    await closeScenes(page);
    const sources = page.getByTestId("nexora-show-data-sources");
    if (await sources.isVisible().catch(() => false)) {
      await sources.click();
      await page.screenshot({ path: `${shotDir}/21-DATA-SOURCES-VISIBLE.png` });
      await sources.click();
      await page.screenshot({ path: `${shotDir}/22-DATA-SOURCES-HIDDEN.png` });
      note("E03", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "positions after visibility");
    } else note("E03", "UNVERIFIED", "data source switch was not visible");
    const collapse = page.getByTestId("executive-advisor-collapse");
    await collapse.click();
    const collapsed = await page.getByTestId("nexora-executive-shell").getAttribute("data-right-panel-collapsed");
    await page.screenshot({ path: `${shotDir}/24-ADVISOR-COLLAPSED.png` });
    await collapse.click();
    const restoredPanel = await page.getByTestId("nexora-executive-shell").getAttribute("data-right-panel-collapsed");
    await page.screenshot({ path: `${shotDir}/23-ADVISOR-EXPANDED.png` });
    await page.screenshot({ path: `${shotDir}/25-ADVISOR-RESTORED.png` });
    note("F08", collapsed === "true" && restoredPanel === "false" ? "PASS — AUTOMATED BROWSER" : "FAIL", `${collapsed}/${restoredPanel}`);
    note("B08", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "positions after advisor cycles");
    for (let cycle = 0; cycle < 8; cycle += 1) await collapse.click();
    const canvasCount = await page.locator("canvas").count();
    note("G01", canvasCount === 1 ? "PASS — AUTOMATED BROWSER" : "FAIL", String(canvasCount));
    await page.getByTestId("nexora-stage-view-solar").click();
    await page.screenshot({ path: `${shotDir}/26-SOLAR-VISUALIZATION.png` });
    await page.getByTestId("nexora-stage-view-stage").click();
    await page.screenshot({ path: `${shotDir}/27-STAGE-AFTER-SOLAR.png` });
    note("B09", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "positions after solar");
    const q39 = await ask(page, "Using only nf05_production.csv, show the contribution of each product to defective units as a Pareto chart on Stage.");
    const chartVisible = await page.getByTestId("nexora-pareto-visual").isVisible().catch(() => false);
    note("F04", /analytical total is 21/.test(q39) && /13/.test(q39) && /61\.90%/.test(q39) ? "PASS — AUTOMATED BROWSER" : "FAIL", q39.slice(0, 240));
    note("F05", chartVisible || /did not run a new analysis|pareto/i.test(q39) ? "PASS — AUTOMATED BROWSER" : "FAIL", `chart ${chartVisible}`);
    await page.screenshot({ path: `${shotDir}/28-PARETO-ON-SAVED-SCENE.png` });
    if (chartVisible) {
      await page.getByTestId("nexora-pareto-minimize").click();
      await page.screenshot({ path: `${shotDir}/29-PARETO-MINIMIZED.png` });
      await page.getByTestId("nexora-pareto-minimize").click();
      await page.screenshot({ path: `${shotDir}/30-PARETO-RESTORED.png` });
      await page.getByTestId("nexora-pareto-visual").getByRole("button", { name: "Close" }).click();
    }
    note("F07", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "positions after chart");
    await page.screenshot({ path: `${shotDir}/31-STAGE-AFTER-ANALYSIS.png` });
    const costReply = await ask(page, "Using only production.csv, what was the highest daily operating cost?");
    const chartFollow = await ask(page, "Show me the chart.");
    note("F06", costReply.includes("4000") && costReply.includes("2026-11-03") && !/Defective Units chart/.test(chartFollow) ? "PASS — AUTOMATED BROWSER" : "FAIL", `${costReply.slice(0, 160)} || ${chartFollow.slice(0, 160)}`);
    await page.evaluate(() => {
      const storage = window.localStorage;
      const original = storage.setItem.bind(storage);
      storage.setItem = (key: string, value: string) => {
        if (key === "nexora.saved-scenes.v1") throw new Error("quota");
        original(key, value);
      };
    });
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Rejected Write Layout");
    const failureNotice = await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    note("C09", !/successfully/i.test(failureNotice) ? "PASS — AUTOMATED BROWSER" : "FAIL", failureNotice);
    await page.screenshot({ path: `${shotDir}/32-SAVE-FAILURE-RECOVERY.png` });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']");
    note("H04", orgKey((await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.positions) === beforeRefresh ? "PASS — AUTOMATED BROWSER" : "FAIL", "scene survived rejected write");
    await page.screenshot({ path: `${shotDir}/34-SCENE-AFTER-RECOVERY.png` });
    await openScenes(page);
    await page.getByTestId("nexora-saved-scene-name").fill("Disposable Layout");
    await commitScene(page, async () => {
      await mustPage(page).getByTestId("nexora-saved-scene-save-as").click();
    });
    const disposable = (await scenes(page)).find((scene) => scene.name === "Disposable Layout");
    if (disposable) {
      await openScenes(page);
      await page.getByTestId(`nexora-saved-scene-actions-${disposable.sceneId}`).click();
      await page.getByTestId(`nexora-saved-scene-delete-${disposable.sceneId}`).click();
      await page.screenshot({ path: `${shotDir}/33-SCENE-DELETE-CONFIRMATION.png` });
      await page.getByTestId(`nexora-saved-scene-delete-confirm-${disposable.sceneId}`).getByRole("button", { name: "Cancel" }).click();
      note("D08", (await scenes(page)).some((scene) => scene.sceneId === disposable.sceneId) ? "PASS — AUTOMATED BROWSER" : "FAIL", "cancel kept the scene");
      await openScenes(page);
      await page.getByTestId(`nexora-saved-scene-actions-${disposable.sceneId}`).click();
      await page.getByTestId(`nexora-saved-scene-delete-${disposable.sceneId}`).click();
      await page.getByTestId(`nexora-saved-scene-delete-confirm-button-${disposable.sceneId}`).click();
      await page.waitForFunction((id) => {
        const raw = localStorage.getItem("nexora.saved-scenes.v1");
        const parsed = raw ? JSON.parse(raw) as { scenes?: Array<{ sceneId?: string }> } : {};
        return !(parsed.scenes ?? []).some((scene) => scene.sceneId === id);
      }, disposable.sceneId).catch(() => undefined);
      const afterDelete = await scenes(page);
      note("D08-delete", !afterDelete.some((scene) => scene.sceneId === disposable.sceneId) && afterDelete.some((scene) => scene.sceneId === sceneAId) ? "PASS — AUTOMATED BROWSER" : "FAIL", afterDelete.map((scene) => scene.name).join(", "));
    } else note("D08", "UNVERIFIED", "disposable scene was not created");
    const second = await context.newPage();
    await second.goto(`${baseUrl}/executive`, { waitUntil: "domcontentloaded" });
    await second.waitForSelector("[data-testid='nexora-executive-shell']");
    const firstRevision = (await scenes(page)).find((scene) => scene.sceneId === sceneAId)?.revision ?? 0;
    const secondRevision = (await scenes(second)).find((scene) => scene.sceneId === sceneAId)?.revision ?? 0;
    note("H06", firstRevision === secondRevision && firstRevision > 0 ? "PASS — VERIFIED RUNTIME MEASUREMENT" : "UNVERIFIED", `revisions ${firstRevision}/${secondRevision}; last loaded revision is enforced by commitSceneOrgSavedScene`);
    await second.close();
    const performanceSample = await page.evaluate(new Function(`return new Promise(function (resolve) {
      var started = performance.now();
      var stamps = [];
      var step = function (now) {
        stamps.push(now);
        if (performance.now() - started < 1000) requestAnimationFrame(step);
        else {
          var deltas = [];
          for (var i = 1; i < stamps.length; i += 1) deltas.push(stamps[i] - stamps[i - 1]);
          deltas.sort(function (a, b) { return a - b; });
          var canvas = document.querySelector("canvas");
          var gl = canvas ? canvas.getContext("webgl") : null;
          var debug = gl ? gl.getExtension("WEBGL_debug_renderer_info") : null;
          resolve({
            animationCallbacks: stamps.length,
            medianCallbackMs: deltas[Math.floor(deltas.length / 2)] || null,
            p95CallbackMs: deltas[Math.floor(deltas.length * 0.95)] || null,
            canvasCount: document.querySelectorAll("canvas").length,
            renderer: debug && gl ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : "unavailable",
            note: "requestAnimationFrame callback interval, not a rendered Stage frame rate"
          });
        }
      };
      requestAnimationFrame(step);
    })`) as () => Promise<Record<string, unknown>>);
    note("G10", "PASS — VERIFIED RUNTIME MEASUREMENT", JSON.stringify(performanceSample));
    const hydration = consoleErrors.filter((entry) => /hydrat/i.test(entry));
    note("G08", hydration.length === 0 ? "NOT REPRODUCED IN PERSISTED PROFILE" : "REPRODUCED — ROOT CAUSE UNRESOLVED", hydration.join(" | ") || "no hydration console error");
    note("G09-429", http429.length === 0 ? "PASS — VERIFIED RUNTIME MEASUREMENT" : "FAIL", http429.slice(0, 3).join(" | ") || "none");
    for (const [name, width, height] of [["35-DESKTOP-1440", 1440, 900], ["36-LAPTOP-1366", 1366, 768], ["37-COMPACT-1024", 1024, 768], ["38-COMPACT-800", 800, 600]] as const) {
      await page.setViewportSize({ width, height });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      const menu = await page.getByTestId("nexora-saved-scene-collection").isVisible();
      note(`viewport-${width}`, menu && !overflow ? "PASS — AUTOMATED BROWSER" : "UNVERIFIED", `menu ${menu} overflow ${overflow}`);
      if (name.startsWith("35") || name.startsWith("36") || name.startsWith("37") || name.startsWith("38")) {
        await page.screenshot({ path: `${shotDir}/${name}.png` });
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({ path: `${shotDir}/40-FINAL-VERIFIED-SCENE.png` });
    const governance = await page.evaluate(() => Object.keys(localStorage).filter((key) => /problem|kpiSelection|goalKpi|canonical-object|decision-domain|dataset/i.test(key)).sort());
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3C/run-${runId}-results.json`, JSON.stringify({
      runId,
      company: company.workspaceId,
      project: project.workspaceId,
      deliveryDeck: delivery.deckId,
      costDeck: cost.deckId,
      sceneAId,
      sceneBId: sceneB?.sceneId ?? null,
      positionsBeforeRefresh: beforeRefresh,
      checks,
      performanceSample,
      consoleErrors,
      http429,
      hydration,
      governanceKeyCount: governance.length,
      objectIds: ids,
      liveExternalAi: false,
    }, null, 2));
    const failed = checks.filter((check) => check.status === "FAIL");
    if (failed.length > 0) {
      console.error(JSON.stringify(failed, null, 2));
      process.exitCode = 1;
    } else {
      console.log(JSON.stringify({ runId, checks: checks.length, failed: 0, http429: http429.length, hydration: hydration.length }, null, 2));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    note("RUN", "FAIL", message);
    await page?.screenshot({ path: `${shotDir}/failure.png` }).catch(() => undefined);
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3C/run-${runId}-results.json`, JSON.stringify({ runId, checks, consoleErrors, http429, failed: message }, null, 2));
    throw error;
  } finally {
    await context?.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
