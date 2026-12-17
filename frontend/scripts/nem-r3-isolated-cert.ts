/**
 * Isolated NEM-UI-01D-R3A browser certification.
 * Fixture records are created with the existing domain writers in this process,
 * then loaded once into a fresh Playwright browser context. The manager profile is not opened.
 *
 * Run from frontend, with the Executive app already on port 3000:
 *   node --import tsx scripts/nem-r3-isolated-cert.ts 01
 *   node --import tsx scripts/nem-r3-isolated-cert.ts 02
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";
import { createDeckWithOptionalGoal } from "../app/lib/deck/createDeckWithOptionalGoal.ts";
import { resetDeckRegistryForTests, selectDeck, setDeckRegistryStorageForTests } from "../app/lib/deck/nexoraDeckRegistry.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "../app/lib/deck/nexoraDeckDatasetReferenceRegistry.ts";
import { assignManagerDatasetReference } from "../app/lib/deck/nexoraDeckDatasetReferenceAuthority.ts";
import { createCsvDurableSnapshot } from "../app/lib/data-reality/csvRealDataImportDurability.ts";
import { commitPreparedCsvRealDataImport, resetCsvRealDataImportStoreForTests } from "../app/lib/data-reality/csvRealDataImportStore.ts";
import { prepareCsvRealDataImport, updateCsvColumnMapping } from "../app/lib/data-reality/csvRealDataVerticalSlice.ts";
import { assessCanonicalObjectKpi, readWorkspaceProductionMetricEvidence } from "../app/lib/data-reality/canonicalObjectKpiGuidance.ts";
import { resetDecisionDomainForTests } from "../app/lib/scene-org/canonicalDecisionDomain.ts";
import { approveSourceAssociation, previewSourceAssociation } from "../app/lib/scene-org/canonicalDatasetEntityPipeline.ts";
import { resetCanonicalMutationJournalForTests } from "../app/lib/scene-org/canonicalMutationJournal.ts";
import { resetCanonicalObjectKpiSelectionsForTests, saveCanonicalObjectKpiSelection } from "../app/lib/scene-org/canonicalObjectKpiSelection.ts";
import { assignCanonicalObjectToDeck, createCanonicalObject, resetCanonicalObjectsForTests } from "../app/lib/scene-org/canonicalObjectRegistry.ts";
import { approveDeckGoalKpiRelationship, resetDeckGoalKpiRelationshipsForTests } from "../app/lib/scene-org/deckGoalKpiRelationship.ts";
import { resetDecisionGoalKeyResultsForTests } from "../app/lib/scene-org/decisionGoalKeyResult.ts";
import { confirmProblem, createProblemProposal, linkProblemGoal, linkProblemKpiContext, linkProblemObject, resetProblemProposalsForTests, unlinkProblemObject } from "../app/lib/scene-org/problemManagement.ts";
import { createManagerWorkspaceFromEntry } from "../app/lib/workspace/managerWorkspaceEntry.ts";
import { getWorkspaceRegistrySnapshot, MANAGER_WORKSPACE_REGISTRY_STORAGE_KEY, resetWorkspaceRegistryForTests, setActiveWorkspace } from "../app/lib/workspace/workspaceRegistryStore.ts";

const DELIVERY_KPI = "kpi.shipping.on-time-rate";
const COST_KPI = "kpi.cost.monthly-operating-cost";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function commitCsv(workspaceId: string, fileName: string, csvText: string, importId: string) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-03-31T00:00:00.000Z" };
  const draft = prepareCsvRealDataImport(input);
  const product = draft.mapping.mappings.find((entry) => entry.sourceColumn === "Product");
  if (!product) throw new Error(`missing product column in ${fileName}`);
  const mapping = updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(input, mapping);
  if (!prepared.ready) throw new Error(prepared.errors.join("; "));
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  if (!result.committed || !result.current) throw new Error(`commit failed for ${fileName}: ${result.reason}`);
  return result.current;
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
      if (!key) continue;
      const value = storage.getItem(key);
      if (value != null) merged.set(key, value);
    }
  }
  merged.set(MANAGER_WORKSPACE_REGISTRY_STORAGE_KEY, JSON.stringify(getWorkspaceRegistrySnapshot()));
  return [...merged.entries()];
}

function requireOk<T extends { ok: boolean; reason?: string }>(result: T, label: string): T & { ok: true } {
  if (!result.ok) throw new Error(`${label}: ${"reason" in result ? result.reason : "failed"}`);
  return result as T & { ok: true };
}

function deliveryCsv(onTime: number, total: number, product: string): string {
  return `Date,Product,On-Time Deliveries,Total Deliveries\n2026-03-01,${product},${onTime},${total}\n`;
}

function linkDataset(input: {
  workspaceId: string;
  deckId: string;
  objectId: string;
  sourceId: string;
  product: string;
}) {
  requireOk(assignManagerDatasetReference({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    datasetId: input.sourceId,
  }), "dataset assignment");
  const preview = previewSourceAssociation({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    canonicalObjectId: input.objectId,
    sourceContextId: input.sourceId,
    sourceKeyColumn: "Product",
    sourceKey: input.product,
  });
  requireOk(preview, "source preview");
  if (!preview.ok) return;
  requireOk(approveSourceAssociation({ plan: preview.value, workspaceId: input.workspaceId, deckId: input.deckId }), "source link");
}

function assessedValue(workspaceId: string, objectId: string) {
  return assessCanonicalObjectKpi({
    canonicalObjectId: objectId,
    kpiId: DELIVERY_KPI,
    evidence: readWorkspaceProductionMetricEvidence(workspaceId),
  });
}

async function visibleText(page: Page, testId: string): Promise<string> {
  const locator = page.getByTestId(testId);
  await locator.waitFor({ state: "visible", timeout: 20000 });
  return locator.innerText();
}

async function requireText(page: Page, testId: string, expected: string) {
  const actual = (await visibleText(page, testId)).trim();
  if (actual !== expected) throw new Error(`${testId} was "${actual}", expected "${expected}"`);
}

async function requireIncludes(page: Page, testId: string, fragment: string) {
  const actual = await visibleText(page, testId);
  if (!actual.includes(fragment)) throw new Error(`${testId} did not include "${fragment}". Saw: ${actual.slice(0, 500)}`);
}

async function requireAbsent(page: Page, testId: string, fragment: string) {
  const locator = page.getByTestId(testId);
  await locator.waitFor({ state: "visible", timeout: 20000 });
  const actual = await locator.innerText();
  if (actual.includes(fragment)) throw new Error(`${testId} still included "${fragment}"`);
}

async function showObject(page: Page, objectId: string, title: string) {
  const row = page.getByTestId(`nexora-org-inspect-${objectId}`);
  if (!(await row.isVisible())) await page.getByRole("button", { name: "Objects" }).click();
  await row.click();
  await requireText(page, "nexora-advisor-view-subject", title);
  const summaryTab = page.getByTestId("nexora-advisor-view").getByRole("tab", { name: "Summary" });
  if (await summaryTab.count()) await summaryTab.click();
}

async function openDataFromAdvisor(page: Page) {
  const advisor = page.getByTestId("nexora-advisor-view");
  await advisor.getByRole("tab", { name: "Actions" }).click();
  await advisor.getByRole("button", { name: "Open Data" }).click();
  await page.getByTestId("nexora-detail-workspace-close").waitFor({ state: "visible", timeout: 15000 });
}

async function closeDataDetail(page: Page) {
  const close = page.getByTestId("nexora-detail-workspace-close");
  await close.click();
  await close.waitFor({ state: "detached", timeout: 15000 });
}

async function acceptUnsavedLayoutLeave(page: Page) {
  const discard = page.getByTestId("nexora-saved-scene-leave-discard");
  try {
    await discard.waitFor({ state: "visible", timeout: 2500 });
    await discard.click();
  } catch {
    // A clean layout commits the switch without a confirmation.
  }
}

async function switchDeck(page: Page, deckId: string) {
  const current = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
  if (current === deckId) return;
  const menu = page.getByTestId("nexora-deck-menu");
  if (!(await menu.isVisible().catch(() => false))) await page.getByTestId("nexora-deck-selector").click();
  if (!(await menu.isVisible().catch(() => false))) await page.getByTestId("nexora-deck-selector").click();
  await page.getByTestId(`nexora-deck-option-${deckId}`).click();
  await acceptUnsavedLayoutLeave(page);
  await page.waitForFunction((expected) => {
    return document.querySelector("[data-testid='nexora-deck-selector']")?.getAttribute("data-active-deck-id") === expected;
  }, deckId, { timeout: 15000 });
}

async function switchWorkspace(page: Page, workspaceId: string) {
  await page.getByTestId("manager-workspace-identity").click();
  await page.locator(`[data-manager-workspace-option="${workspaceId}"]`).click();
  await acceptUnsavedLayoutLeave(page);
  await page.waitForFunction((expected) => {
    return document.querySelector("[data-testid='manager-workspace-identity']")?.getAttribute("data-manager-workspace-id") === expected;
  }, workspaceId, { timeout: 15000 });
}

async function businessSnapshot(page: Page): Promise<Record<string, string | null>> {
  return page.evaluate(() => {
    const keys = Object.keys(localStorage)
      .filter((key) => /problem|kpiSelection|goalKpi|canonical-object|decision-domain|dataset/i.test(key))
      .sort();
    return Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
  });
}

function stableCsvRecords(raw: string): string {
  const parsed = JSON.parse(raw) as {
    committed?: { sourceContextId?: string; workspaceId?: string; prepared?: { fileName?: string; csvText?: string } }[];
    pending?: unknown[];
    removed?: unknown[];
  };
  return JSON.stringify({
    committed: (parsed.committed ?? []).map((entry) => ({
      sourceContextId: entry.sourceContextId ?? "",
      workspaceId: entry.workspaceId ?? "",
      fileName: entry.prepared?.fileName ?? "",
      csvText: entry.prepared?.csvText ?? "",
    })),
    pending: parsed.pending ?? [],
    removed: parsed.removed ?? [],
  });
}

async function csvSnapshot(page: Page): Promise<string> {
  return page.evaluate(() => new Promise<string>((resolve, reject) => {
    const request = indexedDB.open("nexora-csv-real-data", 1);
    request.onerror = () => reject(request.error ?? new Error("idb"));
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("snapshots", "readonly");
      const get = transaction.objectStore("snapshots").get("current");
      get.onerror = () => reject(get.error ?? new Error("idb-read"));
      get.onsuccess = () => resolve(typeof get.result === "string" ? get.result : JSON.stringify(get.result ?? null));
    };
  }));
}

async function main() {
  const runId = process.argv[2] === "02" ? "02" : "01";
  const shotDir = runId === "01"
    ? "artifacts/executive-master/NEM-UI-01D-R3A/screenshots"
    : "artifacts/executive-master/NEM-UI-01D-R3A/screenshots/run-02";
  mkdirSync(shotDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const stores = isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NEM R3 Certification Company", kind: "BUSINESS" });
  if (!company) throw new Error("company workspace was not created");
  const project = createManagerWorkspaceFromEntry({ name: "NEM R3 Certification Project", kind: "PROJECT" });
  if (!project) throw new Error("project workspace was not created");
  const delivery = requireOk(createDeckWithOptionalGoal({
    workspaceId: company.workspaceId,
    name: "Delivery Operations",
    goal: "Complete deliveries on time.",
  }), "delivery deck");
  if (!delivery.goalId) throw new Error("delivery goal was not created");
  const cost = requireOk(createDeckWithOptionalGoal({
    workspaceId: company.workspaceId,
    name: "Cost Control",
    goal: "Keep operating costs within budget.",
  }), "cost deck");
  const projectDeck = requireOk(createDeckWithOptionalGoal({
    workspaceId: project.workspaceId,
    name: "Project Operations",
    goal: "Finish the project milestone.",
  }), "project deck");
  if (!projectDeck.goalId) throw new Error("project goal was not created");

  const schedule = requireOk(createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Schedule",
    responsibility: "Track on-time delivery.",
    deckId: delivery.deckId,
  }), "schedule");
  const zeroObject = requireOk(createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Zero On Time",
    responsibility: "Track on-time delivery.",
    deckId: delivery.deckId,
  }), "zero object");
  const emptyObject = requireOk(createCanonicalObject({
    workspaceId: company.workspaceId,
    objectType: "ACTIVITY",
    displayName: "No Deliveries Counted",
    responsibility: "Track on-time delivery.",
    deckId: delivery.deckId,
  }), "empty object");
  const milestone = requireOk(createCanonicalObject({
    workspaceId: project.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Milestone",
    responsibility: "Track on-time delivery.",
    deckId: projectDeck.deckId,
  }), "milestone");
  requireOk(assignCanonicalObjectToDeck({
    workspaceId: company.workspaceId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    deckId: cost.deckId,
  }), "share schedule");

  requireOk(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI, COST_KPI, DELIVERY_KPI],
  }), "schedule kpi");
  for (const objectId of [zeroObject.value.canonicalObjectId, emptyObject.value.canonicalObjectId]) {
    requireOk(saveCanonicalObjectKpiSelection({
      workspaceId: company.workspaceId,
      canonicalObjectId: objectId,
      kpiIds: [DELIVERY_KPI],
    }), "object kpi");
  }
  requireOk(saveCanonicalObjectKpiSelection({
    workspaceId: project.workspaceId,
    canonicalObjectId: milestone.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI],
  }), "milestone kpi");

  setActiveWorkspace(company.workspaceId);
  const source = commitCsv(company.workspaceId, "deliveries.csv", deliveryCsv(8, 10, "Schedule"), "deliveries");
  const ignored = commitCsv(company.workspaceId, "other-source.csv", deliveryCsv(1, 100, "Schedule"), "other");
  const zeroSource = commitCsv(company.workspaceId, "zero-deliveries.csv", deliveryCsv(0, 10, "Zero On Time"), "zero");
  let emptyCommitReason = "";
  try {
    commitCsv(company.workspaceId, "empty-deliveries.csv", deliveryCsv(0, 0, "No Deliveries Counted"), "empty");
    emptyCommitReason = "committed";
  } catch (error) {
    emptyCommitReason = error instanceof Error ? error.message : String(error);
  }
  if (!emptyCommitReason.includes("divide by zero")) {
    throw new Error(`zero denominator was not refused at preparation: ${emptyCommitReason}`);
  }
  setActiveWorkspace(project.workspaceId);
  const projectSource = commitCsv(project.workspaceId, "deliveries.csv", deliveryCsv(3, 10, "Milestone"), "project-deliveries");
  setActiveWorkspace(company.workspaceId);
  linkDataset({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    objectId: schedule.value.canonicalObjectId,
    sourceId: source.sourceContextId,
    product: "Schedule",
  });
  linkDataset({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    objectId: zeroObject.value.canonicalObjectId,
    sourceId: zeroSource.sourceContextId,
    product: "Zero On Time",
  });
  linkDataset({
    workspaceId: project.workspaceId,
    deckId: projectDeck.deckId,
    objectId: milestone.value.canonicalObjectId,
    sourceId: projectSource.sourceContextId,
    product: "Milestone",
  });
  requireOk(approveDeckGoalKpiRelationship({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    goalId: delivery.goalId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: "The approved delivery indicator measures this goal.",
  }), "delivery goal link");
  requireOk(approveDeckGoalKpiRelationship({
    workspaceId: project.workspaceId,
    deckId: projectDeck.deckId,
    goalId: projectDeck.goalId,
    canonicalObjectId: milestone.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    reason: "The project milestone uses its own delivery indicator.",
  }), "project goal link");

  const normal = assessedValue(company.workspaceId, schedule.value.canonicalObjectId);
  const zero = assessedValue(company.workspaceId, zeroObject.value.canonicalObjectId);
  const empty = assessedValue(company.workspaceId, emptyObject.value.canonicalObjectId);
  const projectRate = assessedValue(project.workspaceId, milestone.value.canonicalObjectId);
  if (normal?.value !== 80 || normal.contributingDatasetId !== source.sourceContextId) {
    throw new Error(`expected 80 from ${source.sourceContextId}, saw ${JSON.stringify(normal)}`);
  }
  if (normal.contributingDatasetId === ignored.sourceContextId) throw new Error("unrelated source contributed");
  if (zero?.value !== 0 || zero.unit !== "%" || zero.contributingDatasetId !== zeroSource.sourceContextId) {
    throw new Error(`expected 0%, saw ${JSON.stringify(zero)}`);
  }
  if (empty?.value != null || empty?.readiness === "ready") {
    throw new Error(`expected no observation without a linked dataset, saw ${JSON.stringify(empty)}`);
  }
  if (projectRate?.value !== 30 || projectRate.contributingDatasetId !== projectSource.sourceContextId) {
    throw new Error(`expected 30 from the project source, saw ${JSON.stringify(projectRate)}`);
  }

  const proposal = requireOk(createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    title: "Late deliveries need review",
    statement: "March deliveries are not all on time.",
    operationId: "nem-r3a-problem-a",
    now: "2026-03-31T00:00:02.000Z",
  }), "proposed problem");
  requireOk(linkProblemObject({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    now: "2026-03-31T00:00:03.000Z",
  }), "problem object");
  requireOk(linkProblemGoal({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    goalId: delivery.goalId,
    now: "2026-03-31T00:00:04.000Z",
  }), "problem goal");
  requireOk(linkProblemKpiContext({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    period: "2026-03",
    now: "2026-03-31T00:00:05.000Z",
  }), "problem kpi");
  requireOk(linkProblemObject({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    canonicalObjectId: zeroObject.value.canonicalObjectId,
    now: "2026-03-31T00:00:06.000Z",
  }), "temporary object link");
  requireOk(unlinkProblemObject({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    canonicalObjectId: zeroObject.value.canonicalObjectId,
    now: "2026-03-31T00:00:07.000Z",
  }), "archive temporary object link");
  requireOk(createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    title: "Packing delay proposal",
    statement: "A second proposed problem with no relationships.",
    operationId: "nem-r3a-problem-c",
    now: "2026-03-31T00:00:08.000Z",
  }), "second proposal");
  const confirmed = requireOk(createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    title: "Confirmed delivery follow-up",
    statement: "A confirmed delivery problem for the isolated certification.",
    operationId: "nem-r3a-problem-b",
    now: "2026-03-31T00:00:09.000Z",
  }), "confirmed proposal");
  requireOk(confirmProblem({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: confirmed.value.problemId,
    operationId: "nem-r3a-confirm-b",
    expectedRevision: confirmed.value.revision,
    intent: "CONFIRM",
    reason: "The isolated certification confirms this delivery follow-up.",
    now: "2026-03-31T00:00:10.000Z",
  }), "confirm problem");
  requireOk(createProblemProposal({
    workspaceId: project.workspaceId,
    deckId: projectDeck.deckId,
    title: "Milestone slip",
    statement: "The project milestone has its own problem.",
    operationId: "nem-r3a-problem-project",
    now: "2026-03-31T00:00:11.000Z",
  }), "project problem");

  setActiveWorkspace(company.workspaceId);
  requireOk(selectDeck(company.workspaceId, delivery.deckId), "select delivery deck");
  requireOk(selectDeck(project.workspaceId, projectDeck.deckId), "select project deck");

  const localEntries = entries([
    stores.decks, stores.decisions, stores.objects, stores.journal, stores.kpis,
    stores.relationships, stores.keyResults, stores.datasets, stores.problems,
  ]);
  const csvDurable = JSON.stringify(createCsvDurableSnapshot("2026-03-31T00:00:01.000Z"));
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const consoleErrors: string[] = [];
  let failedStep = "";
  try {
    await context.addInitScript((pairs: [string, string][]) => {
      if (sessionStorage.getItem("nem-r3a-fixture-installed") === "1") return;
      for (const [key, value] of pairs) localStorage.setItem(key, value);
      sessionStorage.setItem("nem-r3a-fixture-installed", "1");
    }, localEntries);
    const page = await context.newPage();
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    failedStep = "open executive";
    await page.goto("http://localhost:3000/executive", { waitUntil: "domcontentloaded" });
    await page.evaluate(async (snapshot: string) => {
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("nexora-csv-real-data", 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains("snapshots")) request.result.createObjectStore("snapshots");
        };
        request.onerror = () => reject(request.error ?? new Error("idb"));
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction("snapshots", "readwrite");
          transaction.objectStore("snapshots").put(snapshot, "current");
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error ?? new Error("idb-write"));
        };
      });
    }, csvDurable);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-testid='nexora-executive-shell']", { timeout: 30000 });
    await page.getByTestId("nexora-deck-selector").waitFor({ state: "visible", timeout: 20000 });
    const openedDeck = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
    if (openedDeck !== delivery.deckId) await switchDeck(page, delivery.deckId);

    failedStep = "baseline records";
    const recordsBefore = await businessSnapshot(page);
    const csvBefore = await csvSnapshot(page);

    failedStep = "80 percent";
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "80%");
    await requireIncludes(page, "nexora-advisor-management-summary", "Track on-time delivery.");
    await requireIncludes(page, "nexora-advisor-management-summary", "2026-03");
    await requireIncludes(page, "nexora-advisor-management-summary", "deliveries.csv");
    await requireIncludes(page, "nexora-advisor-management-summary", "Complete deliveries on time.");
    await requireIncludes(page, "nexora-advisor-management-summary", "Late deliveries need review");
    await requireText(page, `nexora-advisor-kpi-value-${COST_KPI}`, "Unknown");
    await page.screenshot({ path: `${shotDir}/01-DELIVERY-80-PERCENT.png` });
    await page.screenshot({ path: `${shotDir}/06-MISSING-EVIDENCE.png` });
    await page.screenshot({ path: `${shotDir}/11-DELIVERY-OPERATIONS-DECK.png` });

    failedStep = "evidence source";
    await openDataFromAdvisor(page);
    const selectedSource = page.locator(`[data-dataset-id="${source.sourceContextId}"][data-source-selected="true"]`);
    await selectedSource.waitFor({ state: "visible", timeout: 15000 });
    const selectedName = await selectedSource.getAttribute("data-source-filename");
    if (selectedName !== "deliveries.csv") throw new Error(`selected source filename was ${selectedName}`);
    const otherSelected = await page.locator(`[data-dataset-id="${ignored.sourceContextId}"][data-source-selected="true"]`).count();
    if (otherSelected !== 0) throw new Error("unrelated source was selected");
    await page.getByTestId("nexora-advisor-view").waitFor({ state: "visible" });
    await page.screenshot({ path: `${shotDir}/02-CORRECT-EVIDENCE-SOURCE.png` });
    const statusText = await selectedSource.innerText();
    await page.screenshot({ path: `${shotDir}/17-CSV-NEEDS-ATTENTION.png` });
    await page.screenshot({ path: `${shotDir}/18-CSV-STATUS-EXPLANATION.png` });
    if (!statusText.includes("Needs attention")) throw new Error(`source status did not explain attention: ${statusText}`);

    failedStep = "close detail";
    await closeDataDetail(page);
    await page.screenshot({ path: `${shotDir}/03-DATA-DETAIL-CLOSED.png` });

    failedStep = "zero percent";
    await showObject(page, zeroObject.value.canonicalObjectId, "Zero On Time");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "0%");
    await requireIncludes(page, "nexora-advisor-management-summary", "zero-deliveries.csv");
    await page.screenshot({ path: `${shotDir}/04-VALID-ZERO-PERCENT.png` });

    failedStep = "missing dataset";
    await showObject(page, emptyObject.value.canonicalObjectId, "No Deliveries Counted");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "Unknown");
    await page.screenshot({ path: `${shotDir}/06-MISSING-EVIDENCE.png` });

    failedStep = "proposed problem";
    await page.getByTestId("nexora-workflow-problem").click();
    await page.getByTestId("nexora-problem-filter-pending").click();
    await page.getByTestId(`nexora-problem-row-${proposal.value.problemId}`).click();
    await requireText(page, "nexora-problem-title", "Late deliveries need review");
    await requireText(page, "nexora-advisor-view-subject", "Late deliveries need review");
    await requireIncludes(page, "nexora-advisor-management-summary", "Schedule");
    await requireIncludes(page, "nexora-advisor-management-summary", "Complete deliveries on time.");
    await requireIncludes(page, "nexora-advisor-management-summary", DELIVERY_KPI);
    await requireAbsent(page, "nexora-advisor-management-summary", "Zero On Time");
    await page.getByTestId("nexora-problem-archived-count").waitFor({ state: "visible" });
    const statusBefore = await page.getByTestId("nexora-problem-status").innerText();
    const advisor = page.getByTestId("nexora-advisor-view");
    await advisor.getByRole("tab", { name: "Summary" }).click();
    await advisor.getByRole("tab", { name: "Evidence" }).click();
    await advisor.getByRole("tab", { name: "Actions" }).click();
    const statusAfter = await page.getByTestId("nexora-problem-status").innerText();
    if (statusBefore !== statusAfter) throw new Error(`problem status changed from ${statusBefore} to ${statusAfter}`);
    await page.screenshot({ path: `${shotDir}/07-PROPOSED-PROBLEM-SELECTED.png` });
    await page.screenshot({ path: `${shotDir}/08-PROBLEM-OBJECT-GOAL-KPI.png` });
    await requireText(page, "nexora-workflow-problem-badge", "2");
    await page.screenshot({ path: `${shotDir}/10-PROBLEM-BADGE.png` });

    failedStep = "confirmed problem";
    await page.getByTestId("nexora-problem-filter-active").click();
    await page.getByTestId(`nexora-problem-row-${confirmed.value.problemId}`).click();
    await requireText(page, "nexora-advisor-view-subject", "Confirmed delivery follow-up");
    await requireIncludes(page, "nexora-problem-objects", "No object is linked.");
    await requireIncludes(page, "nexora-problem-goals", "No decision goal linked.");
    await page.getByTestId("nexora-advisor-view").getByRole("tab", { name: "Summary" }).click();
    await requireAbsent(page, "nexora-advisor-management-summary", "Schedule");
    await page.screenshot({ path: `${shotDir}/09-CONFIRMED-PROBLEM-SELECTED.png` });
    await page.getByTestId("nexora-problem-filter-pending").click();
    await page.getByTestId(`nexora-problem-row-${proposal.value.problemId}`).click();
    await requireIncludes(page, "nexora-advisor-management-summary", "Schedule");

    failedStep = "deck isolation";
    await page.getByTestId("nexora-workflow-overview").click();
    await switchDeck(page, cost.deckId);
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireAbsent(page, "nexora-advisor-management-summary", "Complete deliveries on time.");
    await requireAbsent(page, "nexora-advisor-management-summary", "Late deliveries need review");
    if (await page.getByTestId("nexora-workflow-problem-badge").count() !== 0) {
      throw new Error("delivery pending badge remained on Cost Control");
    }
    await page.screenshot({ path: `${shotDir}/12-COST-CONTROL-DECK.png` });
    await switchDeck(page, delivery.deckId);
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "80%");
    await requireIncludes(page, "nexora-advisor-management-summary", "Complete deliveries on time.");
    await requireText(page, "nexora-workflow-problem-badge", "2");
    await page.screenshot({ path: `${shotDir}/13-DECK-RETURN-RESTORED.png` });

    failedStep = "workspace isolation";
    await page.screenshot({ path: `${shotDir}/14-WORKSPACE-A-DELIVERY.png` });
    await switchWorkspace(page, project.workspaceId);
    const projectDeckId = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
    if (projectDeckId !== projectDeck.deckId) await switchDeck(page, projectDeck.deckId);
    await showObject(page, milestone.value.canonicalObjectId, "Milestone");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "30%");
    await requireAbsent(page, "nexora-advisor-management-summary", "80%");
    await requireAbsent(page, "nexora-advisor-management-summary", "Late deliveries need review");
    await requireAbsent(page, "nexora-advisor-management-summary", "Complete deliveries on time.");
    await openDataFromAdvisor(page);
    const projectSelected = page.locator(`[data-dataset-id="${projectSource.sourceContextId}"][data-source-selected="true"]`);
    await projectSelected.waitFor({ state: "visible", timeout: 15000 });
    if (await page.locator(`[data-dataset-id="${source.sourceContextId}"]`).count() !== 0) {
      throw new Error("workspace A source was visible in workspace B");
    }
    await page.screenshot({ path: `${shotDir}/15-WORKSPACE-B-DELIVERY.png` });
    await closeDataDetail(page);
    await requireText(page, "nexora-workflow-problem-badge", "1");
    await switchWorkspace(page, company.workspaceId);
    if (await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id") !== delivery.deckId) {
      await switchDeck(page, delivery.deckId);
    }
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "80%");
    await page.screenshot({ path: `${shotDir}/16-WORKSPACE-A-RETURN.png` });

    failedStep = "governance";
    const recordsAfter = await businessSnapshot(page);
    const csvAfter = await csvSnapshot(page);
    if (JSON.stringify(recordsBefore) !== JSON.stringify(recordsAfter)) {
      throw new Error("read-only inspection changed a business record");
    }
    if (stableCsvRecords(csvBefore) !== stableCsvRecords(csvAfter)) {
      throw new Error("read-only inspection changed a committed CSV record");
    }

    const result = {
      runId,
      startedAt,
      completedAt: new Date().toISOString(),
      exitCode: 0,
      failedStep: null,
      browser: "chrome-headless",
      shotDir,
      companyWorkspaceId: company.workspaceId,
      projectWorkspaceId: project.workspaceId,
      deliveryDeckId: delivery.deckId,
      costDeckId: cost.deckId,
      scheduleId: schedule.value.canonicalObjectId,
      zeroObjectId: zeroObject.value.canonicalObjectId,
      emptyObjectId: emptyObject.value.canonicalObjectId,
      emptyCommitReason,
      milestoneId: milestone.value.canonicalObjectId,
      deliverySourceId: source.sourceContextId,
      ignoredSourceId: ignored.sourceContextId,
      zeroSourceId: zeroSource.sourceContextId,
      projectSourceId: projectSource.sourceContextId,
      proposedProblemId: proposal.value.problemId,
      confirmedProblemId: confirmed.value.problemId,
      calculator: { normal, zero, empty, projectRate },
      statusText,
      consoleErrors: consoleErrors.slice(0, 8),
    };
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3A/run-${runId}-results.json`, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const result = { runId, startedAt, completedAt: new Date().toISOString(), exitCode: 1, failedStep, message, consoleErrors: consoleErrors.slice(0, 8) };
    mkdirSync("artifacts/executive-master/NEM-UI-01D-R3A", { recursive: true });
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3A/run-${runId}-results.json`, JSON.stringify(result, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
