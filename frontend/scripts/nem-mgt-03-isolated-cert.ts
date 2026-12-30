/**
 * NEM-MGT-03 + NEM-IND-02 isolated Local Executive certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_MGT03_ORIGIN ?? "http://127.0.0.1:3075";
const root = new URL("../artifacts/executive-master/NEM-MGT-03-IND-02/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);
const DELIVERY = "kpi.shipping.on-time-rate";

type Result = { id: string; ok: boolean; detail: string };

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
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
  const createCompanyButton = page.getByRole("button", { name: "Create Company" });
  if (await createCompanyButton.count()) {
    await createCompanyButton.click();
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

async function createObject(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
  if (!(await page.getByTestId("nexora-org-create-form").count())) await page.getByTestId("nexora-org-add").click();
  await page.getByTestId("nexora-org-create-name").fill(name);
  await page.getByTestId("nexora-org-create-responsibility").fill("Maintain reliable production operations and meet customer delivery commitments.");
  if (await page.getByTestId("nexora-org-show-on-deck").count()) await page.getByTestId("nexora-org-show-on-deck").check();
  await page.getByTestId("nexora-org-create").click();
  await settle(page, 500);
}

async function openDetails(page: Page): Promise<void> {
  if (await page.getByTestId("nexora-executive-details").count()) return;
  await page.getByTestId("executive-advisor-tab-insight").click({ timeout: 15000 });
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
  await page.getByTestId("nexora-executive-details").waitFor({ timeout: 30000 });
}

async function inspectObject(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await settle(page, 400);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByTestId("executive-nav-objects").click();
    if (await page.getByTestId("nexora-org-panel").count()) break;
    await settle(page, 500);
  }
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 20000 });
  const inspect = page.locator("[data-testid^='nexora-org-inspect-']").filter({ hasText: name }).first();
  if (await inspect.count()) await inspect.click();
  else await page.getByText(name, { exact: true }).first().click();
  await settle(page, 400);
  await openDetails(page);
}

async function selectGoal(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-goals").click();
  await page.getByTestId("nexora-executive-goals").waitFor({ timeout: 15000 });
  await page.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: name }).first().click();
  await settle(page, 400);
}

async function approveGoalIndicator(page: Page, classification: "KPI" | "RI"): Promise<void> {
  await inspectObject(page, "Production");
  const check = page.getByTestId(`nexora-org-kpi-check-${DELIVERY}`);
  await check.waitFor({ timeout: 15000 });
  if (!(await check.isChecked())) await check.check();
  await page.getByTestId("nexora-org-kpi-save").click();
  await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).waitFor({ timeout: 15000 });
  const goalSelect = page.getByTestId("nexora-goal-kpi-choice");
  if (await goalSelect.count()) {
    const options = await goalSelect.locator("option").allTextContents();
    const match = options.find((entry) => /On-Time Delivery|Improve/.test(entry)) ?? options[1];
    if (match) await goalSelect.selectOption({ label: match });
  }
  await page.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption(classification);
  await page.getByTestId(`nexora-indicator-criticality-goal-${DELIVERY}`).selectOption(classification === "KPI" ? "HIGH" : "MEDIUM");
  if (classification === "KPI") await page.getByTestId(`nexora-indicator-target-goal-${DELIVERY}`).fill("95");
  await page.getByTestId(`nexora-indicator-frequency-goal-${DELIVERY}`).selectOption(classification === "KPI" ? "WEEKLY" : "MONTHLY");
  await page.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
  await settle(page, 800);
}

async function ask(page: Page, question: string): Promise<string> {
  await page.getByRole("button", { name: "Advisor" }).click().catch(() => undefined);
  const field = page.getByTestId("nexora-conversational-input-field");
  await field.waitFor({ timeout: 15000 });
  await field.fill(question);
  await page.getByTestId("nexora-conversational-submit").click();
  await settle(page, 800);
  return page.getByTestId("nexora-conversational-messages").innerText();
}

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(resultDir, { recursive: true });
  const results: Result[] = [];
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();
  try {
    await openExecutive(page);
    await createCompany(page, `MGT-03 Local Certification ${Date.now()}`);
    await createDeck(page, "Production Deck", "Improve On-Time Delivery Performance.");
    await createObject(page, "Production");
    await createObject(page, "Quality");

    const workflow = await page.getByTestId("nexora-workflow-analyze").count();
    record(results, "J-workflow", workflow > 0 && await page.getByTestId("nexora-workflow-scenario").count() > 0, `analyze=${workflow}`);
    record(results, "nav-data-left", await page.getByTestId("executive-nav-data").count() > 0, "Data remains on left navigation");
    record(results, "context-bar", await page.getByTestId("nexora-management-context-bar").count() > 0, "context bar visible");

    await inspectObject(page, "Production");
    const objectSubject = await page.getByTestId("nexora-management-context-subject").innerText();
    record(results, "B-object", /Production/.test(objectSubject), objectSubject);
    await page.screenshot({ path: new URL("local-object.png", shotDir).pathname });

    await inspectObject(page, "Quality");
    const switched = await page.getByTestId("nexora-management-context-subject").innerText();
    record(results, "B-switch", /Quality/.test(switched) && !/Production/.test(switched), switched);

    await selectGoal(page, "Improve On-Time Delivery Performance.");
    const goalSubject = await page.getByTestId("nexora-management-context-subject").innerText();
    record(results, "A-goal", /Improve On-Time Delivery Performance/.test(goalSubject), goalSubject);
    await page.getByTestId("nexora-workflow-problem").click();
    await settle(page, 500);
    const problemContext = await page.getByTestId("nexora-management-context-subject").innerText();
    record(results, "A-workflow-problem", /Improve On-Time Delivery Performance/.test(problemContext), problemContext);
    await page.getByTestId("nexora-workflow-analyze").click();
    await settle(page, 400);
    record(results, "A-analyze", await page.getByTestId("nexora-management-analyze").count() > 0, "analyze destination visible");

    await approveGoalIndicator(page, "KPI");
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await openDetails(page);
    const details = await page.getByTestId("nexora-executive-details").innerText();
    record(results, "F-goal-a-kpi", /KPI/.test(details), details.slice(0, 400));
    record(results, "path-visible", await page.getByTestId("nexora-details-management-path").count() > 0, "path visible");
    record(results, "trace-visible", await page.getByTestId("nexora-details-traceability").count() > 0, "trace visible");
    record(results, "I-evidence", await page.getByTestId("nexora-details-evidence").count() > 0, "evidence section visible");

    await page.getByTestId("nexora-goals-return-overview").click().catch(() => undefined);
    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 400);
    await page.getByTestId("nexora-stage-view-map").click();
    await settle(page, 500);
    record(results, "C-map", await page.getByTestId("nexora-management-map").count() > 0, "management map visible");
    await page.screenshot({ path: new URL("local-map.png", shotDir).pathname });
    if (await page.getByTestId("nexora-management-map-forward").count()) {
      await page.getByTestId("nexora-management-map-forward").click();
    }

    await page.getByTestId("nexora-stage-view-performance").click();
    await settle(page, 500);
    record(results, "G-solar", await page.getByTestId("nexora-performance-solar").count() > 0, "performance solar visible");
    await page.screenshot({ path: new URL("local-performance.png", shotDir).pathname });

    await page.getByTestId("nexora-stage-view-solar").click();
    await settle(page, 400);
    record(results, "G-org-solar", await page.getByTestId("nexora-stage-view-solar").getAttribute("aria-pressed") === "true", "organizational solar remains available");

    await page.getByTestId("nexora-stage-view-stage").click();
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    const advisor = await ask(page, "Why is On-Time Delivery Rate classified as KPI?");
    record(results, "H-advisor", /KPI|contextual assignment|classified/i.test(advisor), advisor.slice(0, 500));
    await page.screenshot({ path: new URL("local-advisor.png", shotDir).pathname });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await inspectObject(page, "Production");
    record(results, "L-refresh", await page.getByTestId("nexora-details-management-path").count() > 0, "path after refresh");
    await page.screenshot({ path: new URL("local-refresh.png", shotDir).pathname });

    writeFileSync(new URL("browser-local.json", resultDir), JSON.stringify({ origin, results }, null, 2));
    const failed = results.filter((entry) => !entry.ok);
    console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 2));
    if (failed.length) process.exitCode = 1;
  } catch (error) {
    await page.screenshot({ path: new URL("local-FAIL.png", shotDir).pathname }).catch(() => undefined);
    writeFileSync(new URL("browser-local.json", resultDir), JSON.stringify({ origin, results, error: String(error) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

void main();
