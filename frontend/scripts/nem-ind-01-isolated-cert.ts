/**
 * NEM-IND-01 isolated Local indicator classification certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_IND01_ORIGIN ?? "http://127.0.0.1:3071";
const root = new URL("../artifacts/executive-master/NEM-IND-01/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);
const DELIVERY = "kpi.shipping.on-time-rate";

type Result = { id: string; ok: boolean; detail: string };

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: new URL(name, shotDir).pathname, fullPage: false });
}

async function settle(page: Page, ms = 500): Promise<void> {
  await page.waitForTimeout(ms);
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 20000 }).catch(() => undefined);
}

async function openExecutive(page: Page): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
  await page.getByTestId("executive-context-bar").waitFor({ timeout: 20000 });
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
  await page.getByTestId("first-use-create-company").or(page.getByTestId("manager-workspace-identity")).first().waitFor({ timeout: 20000 });
}

async function openWorkspaceMenu(page: Page): Promise<void> {
  await settle(page, 300);
  if (await page.getByTestId("manager-workspace-name").count()) return;
  if (await page.getByTestId("manager-workspace-new-company").count()) return;
  const firstUse = page.getByTestId("first-use-create-company");
  if (await firstUse.count()) {
    await firstUse.click();
    await page.getByTestId("manager-workspace-name").waitFor({ timeout: 15000 });
    return;
  }
  await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
  await page.getByTestId("manager-workspace-new-company").waitFor({ timeout: 15000 });
}

async function createCompany(page: Page, name: string): Promise<void> {
  await openWorkspaceMenu(page);
  if (!(await page.getByTestId("manager-workspace-name").count()) && await page.getByTestId("manager-workspace-new-company").count()) {
    await page.getByTestId("manager-workspace-new-company").click();
  }
  await page.getByTestId("manager-workspace-name").waitFor({ timeout: 15000 });
  await page.getByTestId("manager-workspace-name").fill(name);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByTestId("manager-workspace-identity").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function createDeck(page: Page, name: string, goal: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-new-button").click();
  await page.getByTestId("executive-new-deck").click();
  if (!(await page.getByTestId("nexora-deck-name").count())) {
    await page.getByTestId("nexora-deck-manage-toggle").click();
  }
  await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-deck-name").fill(name);
  await page.getByTestId("nexora-deck-description").fill(`Monitor ${name} performance.`);
  await page.getByTestId("nexora-deck-goal").fill(goal);
  await page.getByTestId("nexora-deck-create").click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function selectDeck(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("nexora-deck-selector").click();
  await page.getByTestId("nexora-deck-menu").waitFor({ timeout: 10000 });
  await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: name }).first().click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 15000 });
}

async function createObject(page: Page, name: string, responsibility: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
  if (!(await page.getByTestId("nexora-org-create-form").count())) {
    await page.getByTestId("nexora-org-add").click();
  }
  await page.getByTestId("nexora-org-create-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-org-create-name").fill(name);
  await page.getByTestId("nexora-org-create-responsibility").fill(responsibility);
  if (await page.getByTestId("nexora-org-show-on-deck").count()) {
    await page.getByTestId("nexora-org-show-on-deck").check();
  }
  await page.getByTestId("nexora-org-create").click();
  await page.waitForTimeout(400);
}

async function chooseGoal(page: Page, name: string): Promise<void> {
  const choice = page.getByTestId("nexora-goal-kpi-choice");
  if (await choice.count()) {
    await choice.waitFor({ timeout: 10000 });
    const options = choice.locator("option");
    const count = await options.count();
    for (let index = 0; index < count; index += 1) {
      const label = (await options.nth(index).innerText()).trim();
      const value = await options.nth(index).getAttribute("value");
      if (label.includes(name) && value) {
        await choice.selectOption(value);
        await settle(page, 300);
        return;
      }
    }
    throw new Error(`goal option missing ${name}`);
  }
  await page.getByTestId("nexora-goal-kpi-context").filter({ hasText: name }).waitFor({ timeout: 10000 });
}

async function inspectObject(page: Page, objectName: string): Promise<void> {
  await page.keyboard.press("Escape");
  await settle(page, 400);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByTestId("executive-nav-objects").click();
    if (await page.getByTestId("nexora-org-panel").count()) break;
    await settle(page, 500);
  }
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 20000 });
  const inspect = page.locator("[data-testid^='nexora-org-inspect-']").filter({ hasText: objectName }).first();
  if (await inspect.count()) await inspect.click();
  else await page.getByText(objectName, { exact: true }).first().click();
  await settle(page, 300);
}

async function approveDeliveryKpi(page: Page): Promise<void> {
  const check = page.getByTestId(`nexora-org-kpi-check-${DELIVERY}`);
  if (!(await check.count()) && await page.getByTestId("nexora-org-kpi-catalog").count()) {
    await page.getByTestId("nexora-org-kpi-catalog").selectOption(DELIVERY);
    await page.getByTestId("nexora-org-kpi-add").click();
  }
  await check.waitFor({ timeout: 10000 });
  if (!(await check.isChecked())) await check.check();
  await page.getByTestId("nexora-org-kpi-save").click();
  await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).waitFor({ timeout: 10000 });
}

async function fillAssignment(page: Page, kpiKey: string, values: {
  classification: string;
  criticality?: string;
  target?: string;
  frequency?: string;
  rationale?: string;
}): Promise<void> {
  await page.getByTestId(`nexora-indicator-classification-${kpiKey}`).selectOption(values.classification);
  if (values.criticality) await page.getByTestId(`nexora-indicator-criticality-${kpiKey}`).selectOption(values.criticality);
  if (values.target) await page.getByTestId(`nexora-indicator-target-${kpiKey}`).fill(values.target);
  if (values.frequency) await page.getByTestId(`nexora-indicator-frequency-${kpiKey}`).selectOption(values.frequency);
  if (values.rationale) await page.getByTestId(`nexora-indicator-rationale-${kpiKey}`).fill(values.rationale);
}

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
}

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(resultDir, { recursive: true });
  const results: Result[] = [];
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await openExecutive(page);
    await createCompany(page, "IND-01 Certification");
    await createDeck(page, "Production Deck", "Improve On-Time Delivery Performance.");
    await createObject(page, "Production", "Maintain reliable production operations and meet customer delivery commitments.");
    await inspectObject(page, "Production");
    const suggested = await page.getByTestId(`nexora-org-kpi-check-${DELIVERY}`).count();
    record(results, "B-recommend", suggested > 0, `delivery suggestion visible=${suggested > 0}`);
    await approveDeliveryKpi(page);
    const unclassified = await page.getByTestId(`nexora-org-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "F-legacy-unclassified", unclassified === "UNCLASSIFIED", `object classification=${unclassified}`);
    await shot(page, "01-unclassified-object.png");

    const goalSuggestion = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-approval");
    record(results, "C-suggestion-unapproved", goalSuggestion === "suggested", `goal approval=${goalSuggestion}`);
    await fillAssignment(page, `goal-${DELIVERY}`, {
      classification: "KPI",
      criticality: "HIGH",
      target: "95",
      frequency: "WEEKLY",
      rationale: "Directly measures the delivery Goal.",
    });
    const stillSuggested = await page.getByTestId(`nexora-goal-kpi-match-${DELIVERY}`).getAttribute("data-approval");
    record(results, "C-draft-not-approved", stillSuggested === "pending", `match approval=${stillSuggested}`);
    await page.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
    await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).waitFor({ timeout: 10000 });
    await settle(page, 400);
    const approvedA = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    const approvedState = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-approval");
    record(results, "C-goal-kpi-approved", approvedA === "KPI" && approvedState === "approved", `Goal A classification=${approvedA} approval=${approvedState}`);
    await shot(page, "02-goal-a-kpi.png");

    await page.getByTestId("executive-nav-goals").click();
    await page.getByTestId("nexora-goals-create-name").fill("Report Monthly Delivery Results.");
    await page.getByTestId("nexora-goals-create").click();
    await page.getByText("Report Monthly Delivery Results.").first().waitFor({ timeout: 15000 });
    await inspectObject(page, "Production");
    await chooseGoal(page, "Report Monthly Delivery Results");
    await page.getByTestId(`nexora-goal-kpi-match-${DELIVERY}`).waitFor({ timeout: 10000 });
    await fillAssignment(page, `goal-${DELIVERY}`, {
      classification: "RI",
      frequency: "MONTHLY",
      rationale: "Reports monthly delivery results.",
    });
    await page.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
    await settle(page, 500);
    const approvedB = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "D-goal-b-ri", approvedB === "RI", `Goal B classification=${approvedB}`);

    await chooseGoal(page, "Improve On-Time Delivery Performance");
    await settle(page, 300);
    const retainedA = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "D-goal-a-retained", retainedA === "KPI", `Goal A after switch=${retainedA}`);
    await shot(page, "03-goal-independence.png");

    await page.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption("PI");
    const pendingDraft = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "E-draft-pending", pendingDraft === "KPI", `approved remains ${pendingDraft} while draft is PI`);
    await page.getByTestId(`nexora-goal-kpi-assignment-cancel-${DELIVERY}`).click();
    const afterCancel = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "E-cancel-preserves", afterCancel === "KPI", `after cancel=${afterCancel}`);
    await page.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption("KPI");
    await page.getByTestId(`nexora-goal-kpi-assignment-save-${DELIVERY}`).click();
    await settle(page, 400);
    record(results, "E-explicit-save", (await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification")) === "KPI", "explicit save kept KPI");

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("executive-context-bar").waitFor({ timeout: 20000 });
    await settle(page, 800);
    await inspectObject(page, "Production");
    const afterRefresh = await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).count();
    await chooseGoal(page, "Improve On-Time Delivery Performance.");
    const refreshClass = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "H-refresh", afterRefresh > 0 && refreshClass === "KPI", `approved KPI restored=${afterRefresh > 0} classification=${refreshClass}`);
    await shot(page, "04-refresh.png");

    await createObject(page, "Warehouse", "Store finished goods and support reliable outbound delivery.");
    await inspectObject(page, "Warehouse");
    await inspectObject(page, "Production");
    await chooseGoal(page, "Improve On-Time Delivery Performance.");
    const objectSwitchClass = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "H-object-switch", objectSwitchClass === "KPI", `Production Goal A classification after Object switch=${objectSwitchClass}`);

    await createDeck(page, "Finance Deck", "Control operating cost.");
    await selectDeck(page, "Production Deck");
    await inspectObject(page, "Production");
    await chooseGoal(page, "Improve On-Time Delivery Performance.");
    const deckSwitchClass = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "H-deck-switch", await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).count() > 0 && deckSwitchClass === "KPI", `Production KPI restored after Deck switch classification=${deckSwitchClass}`);

    await createCompany(page, "IND-01 Other Company");
    await page.getByTestId("manager-workspace-identity").click();
    await page.getByTestId("manager-workspace-menu").waitFor({ timeout: 10000 }).catch(() => undefined);
    const restore = page.getByText("IND-01 Certification", { exact: true }).first();
    await restore.click();
    await page.getByTestId("manager-workspace-identity").filter({ hasText: "IND-01 Certification" }).waitFor({ timeout: 20000 });
    await settle(page, 600);
    await inspectObject(page, "Production");
    await chooseGoal(page, "Improve On-Time Delivery Performance.");
    const workspaceSwitchClass = await page.getByTestId(`nexora-goal-kpi-classification-${DELIVERY}`).getAttribute("data-classification");
    record(results, "H-workspace-switch", await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).count() > 0 && workspaceSwitchClass === "KPI", `Production KPI restored after Workspace switch classification=${workspaceSwitchClass}`);

    await page.getByTestId("executive-nav-goals").click();
    await page.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Improve On-Time Delivery Performance." }).click();
    await settle(page, 500);
    await page.getByTestId("executive-advisor-tab-assist").click();
    await settle(page, 600);
    const advisorText = await page.locator("[data-testid='nexora-advisor-management-context'], [data-testid='nexora-advisor-view']").first().innerText().catch(() => "");
    record(results, "I-advisor-goal-a", /Improve On-Time Delivery Performance/i.test(advisorText) && /KPI/i.test(advisorText) && !/Approved classification RI/i.test(advisorText), advisorText.slice(0, 320) || "Advisor context missing");
    await page.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Report Monthly Delivery Results." }).click();
    await settle(page, 500);
    const advisorB = await page.locator("[data-testid='nexora-advisor-management-context'], [data-testid='nexora-advisor-view']").first().innerText().catch(() => "");
    record(results, "I-advisor-goal-b", /Report Monthly Delivery Results/i.test(advisorB) && /RI/i.test(advisorB) && !/Approved classification KPI/i.test(advisorB), advisorB.slice(0, 320) || "Advisor Goal B context missing");
    await shot(page, "05-advisor.png");

    record(results, "page-errors", pageErrors.length === 0, `pageErrors=${pageErrors.length}`);
    writeFileSync(new URL("browser-local.json", resultDir), JSON.stringify({ origin, results, pageErrors }, null, 2));
    const failed = results.filter((entry) => !entry.ok);
    console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 2));
    if (failed.length) process.exitCode = 1;
  } catch (error) {
    await shot(page, "FAIL.png").catch(() => undefined);
    writeFileSync(new URL("browser-local.json", resultDir), JSON.stringify({ origin, results, pageErrors, error: String(error) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

void main();
