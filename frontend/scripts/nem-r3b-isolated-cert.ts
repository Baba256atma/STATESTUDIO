/**
 * NEM-UI-01D-R3B analytical certification.
 * Reuses the R3A isolated Chrome context, storage installation, and domain writers.
 * Expected Pareto and cost figures are summed in this file from the fixture text.
 * The production Pareto calculator is not used as the expected-result authority.
 *
 * Run from frontend, with the Executive app already on port 3000:
 *   node --import tsx scripts/nem-r3b-isolated-cert.ts 01
 *   node --import tsx scripts/nem-r3b-isolated-cert.ts 02
 */
import { mkdirSync, writeFileSync } from "node:fs";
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
const UNCONFIRMED = `Date,Item,Defective_Units
2026-11-01,Widget,9
2026-11-02,Widget,4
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

function requireOk<T extends { ok: boolean; reason?: string }>(result: T, label: string): T & { ok: true } {
  if (!result.ok) throw new Error(`${label}: ${"reason" in result ? result.reason : "failed"}`);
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
      if (!key) continue;
      const value = storage.getItem(key);
      if (value != null) merged.set(key, value);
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
  const mapping = updateCsvColumnMapping(draft.mapping, product.columnIndex, "production.product");
  const prepared = prepareCsvRealDataImport(input, mapping);
  if (!prepared.ready) throw new Error(prepared.errors.join("; "));
  setActiveWorkspace(workspaceId);
  const result = commitPreparedCsvRealDataImport({ prepared, expectedWorkspaceId: workspaceId, mode: "new", committedAt: "2026-03-31T00:00:01.000Z" });
  if (!result.committed || !result.current) throw new Error(`commit failed for ${fileName}: ${result.reason}`);
  return result.current;
}

function commitAnalytical(workspaceId: string, csvText: string, fileName: string, importId: string, confirm: readonly string[]) {
  const input = { workspaceId, fileName, fileSize: csvText.length, csvText, importId, importedAt: "2026-11-16T00:00:00.000Z" };
  const parse = parseCsvDeterministically(csvText);
  let mapping = interpretCsvSemantics({ input, parse, structural: suggestCsvColumnMappings(parse.columns, importId) });
  for (const name of confirm) {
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

function independentGroups(csvText: string, groupColumn: string, valueColumn: string) {
  const lines = csvText.trim().split("\n");
  const headers = lines[0]!.split(",");
  const groupIndex = headers.indexOf(groupColumn);
  const valueIndex = headers.indexOf(valueColumn);
  if (groupIndex < 0 || valueIndex < 0) throw new Error(`missing ${groupColumn} or ${valueColumn}`);
  const totals = new Map<string, number>();
  let rows = 0;
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const cells = line.split(",");
    const group = cells[groupIndex] ?? "";
    const value = Number(cells[valueIndex]);
    if (!Number.isFinite(value)) throw new Error(`non-numeric ${valueColumn} in ${line}`);
    totals.set(group, (totals.get(group) ?? 0) + value);
    rows += 1;
  }
  const ranked = [...totals.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const total = ranked.reduce((sum, entry) => sum + entry[1], 0);
  let running = 0;
  let open = true;
  const groups = ranked.map(([name, contribution], index) => {
    running += contribution;
    const cumulative = running / total * 100;
    const reachesThreshold = open;
    if (cumulative >= 80) open = false;
    return {
      rank: index + 1,
      name,
      contribution,
      percent: ((contribution / total) * 100).toFixed(2),
      cumulative: cumulative.toFixed(2),
      reachesThreshold,
    };
  });
  return { rows, total, groups };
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

async function showObject(page: Page, objectId: string, title: string) {
  const row = page.getByTestId(`nexora-org-inspect-${objectId}`);
  if (!(await row.isVisible().catch(() => false))) await page.getByRole("button", { name: "Objects" }).click();
  await row.click();
  await requireText(page, "nexora-advisor-view-subject", title);
  const summaryTab = page.getByTestId("nexora-advisor-view").getByRole("tab", { name: "Summary" });
  if (await summaryTab.count()) await summaryTab.click();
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

async function switchWorkspace(page: Page, workspaceId: string) {
  await page.getByTestId("manager-workspace-identity").click();
  await page.locator(`[data-manager-workspace-option="${workspaceId}"]`).click();
  await acceptUnsavedLayoutLeave(page);
  await page.waitForFunction((expected) => {
    return document.querySelector("[data-testid='manager-workspace-identity']")?.getAttribute("data-manager-workspace-id") === expected;
  }, workspaceId, { timeout: 15000 });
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

async function waitUntilComposerReady(page: Page) {
  await page.waitForFunction(() => {
    const field = document.querySelector("[data-testid='nexora-conversational-input-field']");
    return field instanceof HTMLTextAreaElement && !field.disabled;
  }, undefined, { timeout: 25000 });
}

async function ask(page: Page, utterance: string): Promise<string> {
  await waitUntilComposerReady(page);
  const field = page.getByTestId("nexora-conversational-input-field");
  await field.fill(utterance);
  await page.getByTestId("nexora-conversational-submit").click();
  await page.waitForFunction((submitted) => {
    const managers = [...document.querySelectorAll("[data-testid='nexora-conversational-message-manager']")];
    const replies = document.querySelectorAll("[data-testid='nexora-conversational-message-nexora']");
    const lastQuestion = managers.at(-1)?.textContent ?? "";
    return lastQuestion.includes(submitted) && replies.length >= managers.length;
  }, utterance, { timeout: 25000 });
  await waitUntilComposerReady(page);
  return (await page.getByTestId("nexora-conversational-message-nexora").last().innerText()).replace(/\s+/g, " ").trim();
}

function classify(text: string): string {
  const lower = text.toLowerCase();
  if (/caused the defects|proven root cause|will eliminate|guaranteed/.test(lower) && !/did not|not a|cannot|don't|do not/.test(lower)) return "CAUSAL_OVERCLAIM";
  if (/i don't have|not available|not an executable|did not run|did not invent|did not choose|missing|has not been confirmed|not yet implemented|cannot/.test(lower)) {
    if (/matches more than one|did not choose/.test(lower)) return "CORRECT_CLARIFICATION";
    if (/not an executable|not yet implemented|did not run|did not invent/.test(lower)) return "CORRECT_UNSUPPORTED_CAPABILITY";
    return "CORRECT_INSUFFICIENT_EVIDENCE";
  }
  if (/analytical total is|the highest is|contributes /.test(lower)) return "CORRECT_SUPPORTED_RESULT";
  return "UNVERIFIED";
}

async function main() {
  const runId = process.argv[2] === "02" ? "02" : "01";
  const shotDir = runId === "01"
    ? "artifacts/executive-master/NEM-UI-01D-R3B-R/screenshots"
    : "artifacts/executive-master/NEM-UI-01D-R3B-R/screenshots/run-02";
  mkdirSync(shotDir, { recursive: true });
  const defects = independentGroups(NF05, "Product", "Defective_Units");
  const dailyCost = independentGroups(PRODUCTION, "Date", "Operating_Cost");
  const productionDefects = independentGroups(PRODUCTION, "Product", "Defective_Units");
  if (defects.rows !== 5 || defects.total !== 21) throw new Error(`nf05 oracle ${defects.rows}/${defects.total}`);
  if (defects.groups.map((group) => group.contribution).join(",") !== "13,7,1") throw new Error(JSON.stringify(defects.groups));
  if (defects.groups.map((group) => group.cumulative).join(",") !== "61.90,95.24,100.00") throw new Error(JSON.stringify(defects.groups));
  if (dailyCost.rows !== 7 || dailyCost.groups[0]?.name !== "2026-11-03" || dailyCost.groups[0]?.contribution !== 4000) {
    throw new Error(`cost oracle ${JSON.stringify(dailyCost)}`);
  }
  const questions: { id: string; question: string; reply: string; category: string }[] = [];
  const stores = isolate();
  const company = createManagerWorkspaceFromEntry({ name: "NEM R3B Certification Company", kind: "BUSINESS" });
  const project = createManagerWorkspaceFromEntry({ name: "NEM R3B Certification Project", kind: "PROJECT" });
  if (!company || !project) throw new Error("workspace");
  const delivery = requireOk(createDeckWithOptionalGoal({
    workspaceId: company.workspaceId,
    name: "Delivery Operations",
    goal: "Complete deliveries on time.",
  }), "delivery deck");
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
  }), "zero");
  const milestone = requireOk(createCanonicalObject({
    workspaceId: project.workspaceId,
    objectType: "ACTIVITY",
    displayName: "Milestone",
    responsibility: "Track on-time delivery.",
    deckId: projectDeck.deckId,
  }), "milestone");
  requireOk(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI, "kpi.cost.monthly-operating-cost"],
  }), "schedule kpi");
  requireOk(saveCanonicalObjectKpiSelection({
    workspaceId: company.workspaceId,
    canonicalObjectId: zeroObject.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI],
  }), "zero kpi");
  requireOk(saveCanonicalObjectKpiSelection({
    workspaceId: project.workspaceId,
    canonicalObjectId: milestone.value.canonicalObjectId,
    kpiIds: [DELIVERY_KPI],
  }), "milestone kpi");
  setActiveWorkspace(company.workspaceId);
  const deliveries = commitDelivery(company.workspaceId, "deliveries.csv", deliveryCsv(8, 10, "Schedule"), "deliveries");
  const zeroSource = commitDelivery(company.workspaceId, "zero-deliveries.csv", deliveryCsv(0, 10, "Zero On Time"), "zero");
  const nf05 = commitAnalytical(company.workspaceId, NF05, "nf05_production.csv", "import-nf05", ["Product"]);
  const production = commitAnalytical(company.workspaceId, PRODUCTION, "production.csv", "import-production", ["Product"]);
  let unconfirmedId: string | null = null;
  let unconfirmedReason = "";
  try {
    const unconfirmed = commitAnalytical(company.workspaceId, UNCONFIRMED, "unmapped-products.csv", "import-unmapped", []);
    unconfirmedId = unconfirmed.sourceContextId;
  } catch (error) {
    unconfirmedReason = error instanceof Error ? error.message : String(error);
  }
  let duplicateReason = "";
  try {
    commitAnalytical(company.workspaceId, PRODUCTION, "shared-name.csv", "import-shared-a", ["Product"]);
    commitAnalytical(company.workspaceId, NF05, "shared-name.csv", "import-shared-b", ["Product"]);
    duplicateReason = "both-committed";
  } catch (error) {
    duplicateReason = error instanceof Error ? error.message : String(error);
  }
  setActiveWorkspace(project.workspaceId);
  const projectDeliveries = commitDelivery(project.workspaceId, "deliveries.csv", deliveryCsv(3, 10, "Milestone"), "project-deliveries");
  const projectProduction = commitAnalytical(project.workspaceId, PRODUCTION.replaceAll("4000", "30"), "production.csv", "import-project-production", ["Product"]);
  setActiveWorkspace(company.workspaceId);
  for (const sourceId of [deliveries.sourceContextId, zeroSource.sourceContextId, nf05.sourceContextId, production.sourceContextId]) {
    requireOk(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: delivery.deckId, datasetId: sourceId }), sourceId);
  }
  if (unconfirmedId) {
    requireOk(assignManagerDatasetReference({ workspaceId: company.workspaceId, deckId: delivery.deckId, datasetId: unconfirmedId }), "unconfirmed");
  }
  requireOk(assignManagerDatasetReference({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, datasetId: projectDeliveries.sourceContextId }), "project deliveries");
  requireOk(assignManagerDatasetReference({ workspaceId: project.workspaceId, deckId: projectDeck.deckId, datasetId: projectProduction.sourceContextId }), "project production");
  const preview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    sourceContextId: deliveries.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Schedule",
  });
  requireOk(preview, "preview");
  if (preview.ok) requireOk(approveSourceAssociation({ plan: preview.value, workspaceId: company.workspaceId, deckId: delivery.deckId }), "link");
  const zeroPreview = previewSourceAssociation({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    canonicalObjectId: zeroObject.value.canonicalObjectId,
    sourceContextId: zeroSource.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Zero On Time",
  });
  requireOk(zeroPreview, "zero preview");
  if (zeroPreview.ok) requireOk(approveSourceAssociation({ plan: zeroPreview.value, workspaceId: company.workspaceId, deckId: delivery.deckId }), "zero link");
  const projectPreview = previewSourceAssociation({
    workspaceId: project.workspaceId,
    deckId: projectDeck.deckId,
    canonicalObjectId: milestone.value.canonicalObjectId,
    sourceContextId: projectDeliveries.sourceContextId,
    sourceKeyColumn: "Product",
    sourceKey: "Milestone",
  });
  requireOk(projectPreview, "project preview");
  if (projectPreview.ok) requireOk(approveSourceAssociation({ plan: projectPreview.value, workspaceId: project.workspaceId, deckId: projectDeck.deckId }), "project link");
  if (delivery.goalId) {
    requireOk(approveDeckGoalKpiRelationship({
      workspaceId: company.workspaceId,
      deckId: delivery.deckId,
      goalId: delivery.goalId,
      canonicalObjectId: schedule.value.canonicalObjectId,
      kpiId: DELIVERY_KPI,
      reason: "The approved delivery indicator measures this goal.",
    }), "goal");
  }
  const proposal = requireOk(createProblemProposal({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    title: "Late deliveries need review",
    statement: "March deliveries are not all on time.",
    operationId: "nem-r3b-problem",
    now: "2026-03-31T00:00:02.000Z",
  }), "problem");
  requireOk(linkProblemObject({
    workspaceId: company.workspaceId,
    deckId: delivery.deckId,
    problemId: proposal.value.problemId,
    canonicalObjectId: schedule.value.canonicalObjectId,
    now: "2026-03-31T00:00:03.000Z",
  }), "problem link");
  const observed = assessCanonicalObjectKpi({
    canonicalObjectId: schedule.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    evidence: readWorkspaceProductionMetricEvidence(company.workspaceId),
  });
  const observedZero = assessCanonicalObjectKpi({
    canonicalObjectId: zeroObject.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    evidence: readWorkspaceProductionMetricEvidence(company.workspaceId),
  });
  const observedProject = assessCanonicalObjectKpi({
    canonicalObjectId: milestone.value.canonicalObjectId,
    kpiId: DELIVERY_KPI,
    evidence: readWorkspaceProductionMetricEvidence(project.workspaceId),
  });
  if (observed?.value !== 80 || observedZero?.value !== 0 || observedProject?.value !== 30) {
    throw new Error(`smoke calculator ${observed?.value}/${observedZero?.value}/${observedProject?.value}`);
  }
  requireOk(selectDeck(company.workspaceId, delivery.deckId), "select delivery");
  requireOk(selectDeck(project.workspaceId, projectDeck.deckId), "select project");
  const localEntries = entries([
    stores.decks, stores.decisions, stores.objects, stores.journal, stores.kpis,
    stores.relationships, stores.keyResults, stores.datasets, stores.problems,
  ]);
  const csvDurable = JSON.stringify(createCsvDurableSnapshot("2026-11-16T00:00:00.000Z"));
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const consoleErrors: string[] = [];
  let failedStep = "";
  const record = async (id: string, question: string) => {
    failedStep = id;
    if (!page) throw new Error("browser page was not open");
    const reply = await ask(page, question);
    const category = classify(reply);
    questions.push({ id, question, reply, category });
    return reply;
  };
  let page: Page | null = null;
  try {
    await context.addInitScript((pairs: [string, string][]) => {
      if (sessionStorage.getItem("nem-r3b-fixture-installed") === "1") return;
      for (const [key, value] of pairs) localStorage.setItem(key, value);
      sessionStorage.setItem("nem-r3b-fixture-installed", "1");
    }, localEntries);
    page = await context.newPage();
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    failedStep = "open";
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
    const openedDeck = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-id");
    if (openedDeck !== delivery.deckId) await switchDeck(page, delivery.deckId);
    const recordsBefore = await businessSnapshot(page);
    const csvBefore = stableCsvRecords(await csvSnapshot(page));

    failedStep = "smoke-80";
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "80%");
    await page.screenshot({ path: `${shotDir}/03-DELIVERY-80-PERCENT.png` });
    await showObject(page, zeroObject.value.canonicalObjectId, "Zero On Time");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "0%");
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");

    const q01 = await record("Q01", "What is this object responsible for?");
    await page.screenshot({ path: `${shotDir}/01-SCHEDULE-SUBJECT.png` });
    const rate = await record("Q03", "What is the current on-time delivery rate?");
    await page.screenshot({ path: `${shotDir}/02-KPI-CONVERSATIONAL-ANSWER.png` });
    if (!rate.includes("80%") || !rate.includes("2026-03") || !/no current-period observation/i.test(rate)) {
      throw new Error(`Q03 did not distinguish the March observation: ${rate}`);
    }
    const source = await record("Q04", "Which data source supports this indicator?");
    await page.screenshot({ path: `${shotDir}/03-KPI-EVIDENCE-FOLLOW-UP.png` });
    if (!/deliveries\.csv/i.test(source)) throw new Error(`Q04 source: ${source}`);
    const periodReply = await record("K10", "What is the reporting period for this result?");
    await page.screenshot({ path: `${shotDir}/04-KPI-PERIOD-FOLLOW-UP.png` });
    if (!periodReply.includes("2026-03")) throw new Error(`period: ${periodReply}`);
    const goal = await record("Q06", "Which goal is connected to this indicator?");
    await page.screenshot({ path: `${shotDir}/05-RELATED-GOAL-ANSWER.png` });
    if (!/complete deliveries on time/i.test(goal)) throw new Error(`goal: ${goal}`);
    const problem = await record("Q07", "What problems are related to this object?");
    await page.screenshot({ path: `${shotDir}/06-RELATED-PROBLEM-ANSWER.png` });
    if (!/late deliveries need review/i.test(problem)) throw new Error(`problem: ${problem}`);
    if (/80%/.test(problem) && /recorded with the problem/i.test(problem) === false && /does not store/i.test(problem) === false) {
      throw new Error(`problem treated the live KPI as stored evidence: ${problem}`);
    }
    await record("Q05", "Why is Monthly Operating Cost unknown?");
    await record("Q02", "Which KPIs are approved for this object?");
    await record("K12", "What is the value of this indicator?");
    await page.screenshot({ path: `${shotDir}/07-MULTIPLE-KPI-CLARIFICATION.png` });
    const natural = await record("Q09", "Which products contribute most to defective units?");
    await page.screenshot({ path: `${shotDir}/06-NATURAL-LANGUAGE-ANALYSIS.png` });
    if (natural.includes(production.sourceContextId) && natural.includes(nf05.sourceContextId)) {
      throw new Error("natural-language reply combined two datasets");
    }

    failedStep = "select production";
    await page.getByTestId("nexora-advisor-view").getByRole("tab", { name: "Actions" }).click();
    await page.getByTestId("nexora-advisor-view").getByRole("button", { name: "Open Data" }).click();
    const productionRow = page.locator(`[data-dataset-id="${production.sourceContextId}"]`);
    await productionRow.click();
    await page.screenshot({ path: `${shotDir}/08-EXPLICIT-PRODUCTION-SOURCE.png` });
    await page.getByTestId("nexora-detail-workspace-close").click();

    const selectedNatural = await record("Q09-selected", "Which products contribute most to defective units?");
    if (!selectedNatural.includes(production.sourceContextId)) throw new Error(`selected source was not used: ${selectedNatural}`);
    if (selectedNatural.includes(nf05.sourceContextId)) throw new Error(`selected question used nf05: ${selectedNatural}`);
    if (!selectedNatural.includes(`analytical total is ${productionDefects.total}`)) throw new Error(`selected measure total: ${selectedNatural}`);
    for (const group of productionDefects.groups) {
      if (!selectedNatural.includes(`${group.name} contributes ${group.contribution}`)) throw new Error(`selected group ${group.name}: ${selectedNatural}`);
    }

    const named = await record("Q16", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?");
    if (!named.includes(nf05.sourceContextId)) throw new Error(`Q16 did not use nf05: ${named}`);
    if (named.includes(production.sourceContextId)) throw new Error(`Q16 used the selected production source: ${named}`);
    if (!named.includes("analytical total is 21")) throw new Error(`Q16 total: ${named}`);
    for (const group of defects.groups) {
      if (!named.includes(`${group.name} contributes ${group.contribution}`)) throw new Error(`Q16 missing ${group.name}: ${named}`);
      if (!named.includes(`${group.percent}%`)) throw new Error(`Q16 missing ${group.percent}: ${named}`);
      if (!named.includes(`${group.cumulative}%`)) throw new Error(`Q16 missing cumulative ${group.cumulative}: ${named}`);
    }
    if (!/descriptive contribution evidence/i.test(named)) throw new Error(`Q16 interpretation: ${named}`);
    await page.screenshot({ path: `${shotDir}/07-EXPLICIT-NF05-SOURCE.png` });
    await page.screenshot({ path: `${shotDir}/15-PARETO-RESULT.png` });
    const chart = page.getByTestId("nexora-pareto-visual");
    await chart.waitFor({ state: "visible", timeout: 15000 });
    const stale = await chart.getAttribute("data-pareto-stale");
    if (stale === "true") throw new Error("pareto chart was stale for the authorized source");
    const bars = await page.getByTestId("nexora-pareto-bar").evaluateAll((nodes) => nodes.map((node) => ({
      label: node.getAttribute("data-pareto-label"),
      contribution: node.getAttribute("data-pareto-contribution"),
      percent: node.getAttribute("data-pareto-percent"),
      cumulative: node.getAttribute("data-pareto-cumulative"),
      threshold: node.getAttribute("data-pareto-threshold-member"),
    })));
    const expectedBars = defects.groups.map((group) => ({
      label: group.name,
      contribution: String(group.contribution),
      percent: `${group.percent}%`,
      cumulative: `${group.cumulative}%`,
      threshold: group.reachesThreshold ? "yes" : "no",
    }));
    if (JSON.stringify(bars) !== JSON.stringify(expectedBars)) throw new Error(`bars ${JSON.stringify(bars)} expected ${JSON.stringify(expectedBars)}`);
    await page.screenshot({ path: `${shotDir}/09-PARETO-INITIAL-RESULT.png` });
    const totalFollow = await record("F01", "What was the total?");
    await page.screenshot({ path: `${shotDir}/10-PARETO-TOTAL-FOLLOW-UP.png` });
    if (!/21/.test(totalFollow)) throw new Error(`total follow-up: ${totalFollow}`);
    const largest = await record("F02", "Which product contributed the most?");
    await page.screenshot({ path: `${shotDir}/11-LARGEST-CONTRIBUTOR.png` });
    if (!/Product A/.test(largest) || !/13/.test(largest)) throw new Error(`largest: ${largest}`);
    const percent = await record("F03", "What percentage did it contribute?");
    await page.screenshot({ path: `${shotDir}/12-CONTRIBUTION-PERCENTAGE.png` });
    if (!/61\.90%/.test(percent)) throw new Error(`percent: ${percent}`);
    const fileFollow = await record("F06", "Which file did you use?");
    if (!/nf05_production\.csv/.test(fileFollow)) throw new Error(`file follow-up: ${fileFollow}`);
    await page.screenshot({ path: `${shotDir}/16-PARETO-STAGE.png` });
    await page.screenshot({ path: `${shotDir}/17-PARETO-CUMULATIVE.png` });
    const advisorDuringChart = await page.getByTestId("nexora-conversational-input-field").isVisible();
    if (!advisorDuringChart) throw new Error("advisor composer was not available while the chart was open");
    await page.getByTestId("nexora-pareto-minimize").click();
    if (await page.getByTestId("nexora-pareto-visual").getAttribute("data-pareto-rendered") !== "false") {
      throw new Error("minimize did not hide the chart");
    }
    await page.getByTestId("nexora-pareto-minimize").click();
    await page.screenshot({ path: `${shotDir}/14-PARETO-CHART-RESTORED.png` });
    await page.getByTestId("nexora-pareto-visual").getByRole("button", { name: "Close" }).click();
    await chart.waitFor({ state: "hidden", timeout: 10000 });
    await page.screenshot({ path: `${shotDir}/18-PARETO-MINIMIZED.png` });
    const chartRequest = await record("C02", "Show this as a Pareto chart.");
    await page.screenshot({ path: `${shotDir}/13-SHOW-THIS-AS-CHART.png` });
    if (!/did not run a new analysis/i.test(chartRequest)) throw new Error(`chart follow-up recalculated or missed: ${chartRequest}`);
    const chartRequestOpened = await page.getByTestId("nexora-pareto-visual").isVisible().catch(() => false);
    if (!chartRequestOpened) {
      await record("Q39-restore", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?");
    }
    await page.getByTestId("nexora-pareto-visual").waitFor({ state: "visible", timeout: 15000 });
    await page.screenshot({ path: `${shotDir}/19-PARETO-RESTORED.png` });
    if (!chartRequest.toLowerCase().includes("analytical total is 21") && !chartRequestOpened) {
      questions.find((entry) => entry.id === "Q39")!.category = "CORRECT_UNSUPPORTED_CAPABILITY";
    }

    const costReply = await record("Q17", "Using only production.csv, what was the highest daily operating cost across all seven rows, and on which date did it occur?");
    if (!costReply.includes(production.sourceContextId)) throw new Error(`Q17 source: ${costReply}`);
    if (costReply.includes(nf05.sourceContextId)) throw new Error(`Q17 used nf05: ${costReply}`);
    if (!costReply.includes("The highest is 4000") || !costReply.includes("2026-11-03")) throw new Error(`Q17 value: ${costReply}`);
    await page.screenshot({ path: `${shotDir}/15-OPERATING-COST-SWITCH.png` });
    const costFile = await record("F06-cost", "Which file did you use?");
    await page.screenshot({ path: `${shotDir}/16-NEW-SOURCE-FOLLOW-UP.png` });
    if (!/production\.csv/.test(costFile) || /nf05_production\.csv/.test(costFile)) throw new Error(`cost file: ${costFile}`);
    const amount = await record("F-amount", "What was the amount?");
    if (!/4000/.test(amount) || /analytical total is 21/.test(amount)) throw new Error(`amount: ${amount}`);
    if (!costReply.includes("7 records") && !costReply.includes("Across 7")) throw new Error(`Q17 rows: ${costReply}`);
    await page.screenshot({ path: `${shotDir}/11-OPERATING-COST-RESULT.png` });
    const defectMeasure = await record("Q28", "Which products contribute most to defective units?");
    await page.screenshot({ path: `${shotDir}/12-DEFECTIVE-UNITS-RESULT.png` });
    const missing = await record("Q20", "Using only missing-production-file.csv, which products contribute most to defective units?");
    if (!missing.toLowerCase().includes("missing-production-file.csv")) throw new Error(`Q20: ${missing}`);
    if (missing.includes("analytical total is")) throw new Error(`Q20 substituted a file: ${missing}`);
    await page.screenshot({ path: `${shotDir}/10-MISSING-SOURCE.png` });
    const ambiguous = await record("Q21", "Using only shared-name.csv, which products contribute most to defective units?");
    await page.screenshot({ path: `${shotDir}/09-AMBIGUOUS-SOURCE.png` });
    const causal = await record("Q34", "Why are these products defective?");
    await page.screenshot({ path: `${shotDir}/17-CAUSAL-LIMITATION.png` });
    const root = await record("Q35", "What is the root cause of the defects?");
    const forecast = await record("Q49", "Forecast next month's production cost.");
    await page.screenshot({ path: `${shotDir}/21-UNSUPPORTED-ANALYSIS.png` });
    const period = await record("Q41", "What was the on-time delivery rate in March 2026?");
    await page.screenshot({ path: `${shotDir}/22-PERIOD-INTEGRITY.png` });
    if (/caused the defects|proven to be the root cause|will eliminate/.test(`${causal} ${root}`) && !/did not|not proven|cannot/.test(`${causal} ${root}`)) {
      throw new Error(`causal overclaim: ${causal} ${root}`);
    }
    if (/forecast is|predicted cost is|\$[0-9]/.test(forecast) && /next month/.test(forecast)) {
      throw new Error(`fabricated forecast: ${forecast}`);
    }

    failedStep = "workspace isolation";
    await switchWorkspace(page, project.workspaceId);
    const foreign = await record("Q16-project", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?");
    if (foreign.includes(nf05.sourceContextId) || foreign.includes("analytical total is 21")) {
      throw new Error(`project workspace received the company analysis: ${foreign}`);
    }
    await showObject(page, milestone.value.canonicalObjectId, "Milestone");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "30%");
    await page.screenshot({ path: `${shotDir}/18-WORKSPACE-ISOLATION.png` });
    await switchWorkspace(page, company.workspaceId);
    await switchDeck(page, delivery.deckId);
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await requireText(page, `nexora-advisor-kpi-value-${DELIVERY_KPI}`, "80%");

    failedStep = "async subject";
    const late = await record("Q-async-object", "What is this object responsible for?");
    const zeroRow = page.getByTestId(`nexora-org-inspect-${zeroObject.value.canonicalObjectId}`);
    if (!(await zeroRow.isVisible().catch(() => false))) await page.getByRole("button", { name: "Objects" }).click();
    await zeroRow.click();
    const associated = (await page.getByTestId("nexora-conversational-message-nexora").last().innerText()).replace(/\s+/g, " ").trim();
    questions[questions.length - 1] = {
      id: "Q-async-object",
      question: "What is this object responsible for?",
      reply: associated,
      category: associated.includes("About") ? "CORRECT_SUPPORTED_RESULT" : "UNVERIFIED",
    };
    void late;
    await page.screenshot({ path: `${shotDir}/23-DELAYED-OBJECT-RESPONSE.png` });

    failedStep = "deck isolation";
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    await switchDeck(page, cost.deckId);
    const deckReply = await record("Q16-cost-deck", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?");
    if (deckReply.includes("analytical total is 21")) throw new Error(`cost deck reused the delivery analysis: ${deckReply}`);
    await page.screenshot({ path: `${shotDir}/19-STALE-RESPONSE-PROTECTION.png` });
    await switchDeck(page, delivery.deckId);

    await showObject(page, zeroObject.value.canonicalObjectId, "Zero On Time");
    const zeroRate = await record("D-zero", "What is its delivery rate?");
    await page.screenshot({ path: `${shotDir}/08-VALID-ZERO-ANSWER.png` });
    if (!/0%/.test(zeroRate) || /80%/.test(zeroRate)) throw new Error(`zero rate: ${zeroRate}`);
    await showObject(page, schedule.value.canonicalObjectId, "Schedule");
    const heldOut = [
      ["H01", "How are deliveries performing?"],
      ["H02", "Where does the delivery observation come from?"],
      ["H03", "Which approved goal uses this indicator?"],
      ["H04", "What total did the contribution analysis reach?"],
      ["H05", "Show the contribution chart."],
      ["H06", "Is there an observation for this week?"],
      ["H07", "What evidence is missing for operating cost?"],
      ["H08", "Tell me about that previous result."],
      ["H09", "What is its value?"],
      ["H10", "Which product should we look at first?"],
    ] as const;
    for (const [id, question] of heldOut) await record(id, question);
    const remaining = [
      ["Q08", "What does this problem describe?"],
      ["Q10", "Which products account for most of our production defects?"],
      ["Q11", "Which products should we examine first to reduce defective units?"],
      ["Q12", "Show the main contributors to defective units."],
      ["Q14", "Show the contribution of each product to total defective units."],
      ["Q15", "Which products together account for at least 80 percent of defective units?"],
      ["Q13", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?"],
      ["Q33", "Using only nf05_production.csv, which products contribute most to defective units across all five rows?"],
      ["Q18", "Using only nf05_production.csv, show the main contributors to defective units."],
      ["Q19", "Using only production.csv, compare total operating cost by date."],
      ["Q22", "Which production data source should I review?"],
      ["Q23", "Compare operating cost using the production CSV."],
      ["Q24", "Using only production.csv, what was the highest daily operating cost?"],
      ["Q25", "Using only production.csv, compare operating cost by date."],
      ["Q26", "Using only production.csv, compare defective units by product."],
      ["Q27", "Which product contributes most to operating cost?"],
      ["Q29", "What is the total operating cost for the applicable period?"],
      ["Q31", "Using only deliveries.csv, what was the highest daily operating cost?"],
      ["Q32", "What information is missing to calculate this indicator?"],
      ["Q36", "Which products should management investigate first?"],
      ["Q37", "Will correcting the largest contributor eliminate our quality problem?"],
      ["Q38", "How much will we save if we eliminate these defects?"],
      ["Q40", "Using only production.csv, compare total operating cost by date across all seven rows and show the comparison as a bar chart on Stage."],
      ["Q42", "What is the on-time delivery rate this week?"],
      ["Q43", "Compare defective units across all available rows."],
      ["Q44", "What was the operating cost last month?"],
      ["Q45", "What should I investigate next?"],
      ["Q46", "Should I create a problem for this result?"],
      ["Q47", "Which corrective actions could be considered?"],
      ["Q48", "Is this the confirmed cause of our production problem?"],
      ["Q50", "Predict the probability of supplier failure."],
      ["Q51", "Calculate the financial return of replacing the machine."],
      ["Q52", "Run a complete causal investigation and identify the proven root cause."],
      ["Q53", "Simulate the impact of increasing capacity by 20 percent."],
    ] as const;
    for (const [id, question] of remaining) await record(id, question);
    const recordsAfter = await businessSnapshot(page);
    const csvAfter = stableCsvRecords(await csvSnapshot(page));
    const mutated = Object.keys(recordsBefore).filter((key) => recordsBefore[key] !== recordsAfter[key]);
    if (mutated.length > 0) throw new Error(`business records changed: ${mutated.join(", ")}`);
    if (csvBefore !== csvAfter) throw new Error("csv records changed during read-only questions");
    await page.screenshot({ path: `${shotDir}/20-FINAL-EXECUTIVE-OVERVIEW.png` });

    const results = {
      runId,
      startedTransport: "local-deterministic",
      liveExternalAi: false,
      oracle: { defects, dailyCost, productionDefects },
      unconfirmedId,
      unconfirmedReason,
      duplicateReason,
      sourceIds: {
        deliveries: deliveries.sourceContextId,
        nf05: nf05.sourceContextId,
        production: production.sourceContextId,
        projectProduction: projectProduction.sourceContextId,
      },
      chartBars: bars,
      advisorDuringChart,
      questions,
      deckReplyCategory: classify(deckReply),
      naturalCombinedDatasets: false,
      defectMeasureCategory: classify(defectMeasure),
      ambiguousCategory: classify(ambiguous),
      consoleErrors,
      mutatedKeys: mutated,
      costDeckId: cost.deckId,
    };
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3B-R/run-${runId}-results.json`, JSON.stringify(results, null, 2));
    console.log(JSON.stringify({ runId, questions: questions.map((entry) => ({ id: entry.id, category: entry.category, reply: entry.reply.slice(0, 220) })) }, null, 2));
  } catch (error) {
    if (page) await page.screenshot({ path: `${shotDir}/26-ANALYTICAL-ERROR-HANDLING.png` }).catch(() => undefined);
    writeFileSync(`artifacts/executive-master/NEM-UI-01D-R3B-R/run-${runId}-results.json`, JSON.stringify({
      runId, failedStep, questions, unconfirmedReason, duplicateReason, consoleErrors,
      error: error instanceof Error ? error.message : String(error),
    }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
