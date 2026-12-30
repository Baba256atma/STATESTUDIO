/**
 * NEM-MGT-02 isolated Local management-path certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_MGT02_ORIGIN ?? "http://127.0.0.1:3073";
const root = new URL("../artifacts/executive-master/NEM-MGT-02/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);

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

async function createObject(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
  if (!(await page.getByTestId("nexora-org-create-form").count())) await page.getByTestId("nexora-org-add").click();
  await page.getByTestId("nexora-org-create-name").fill("Production");
  await page.getByTestId("nexora-org-create-responsibility").fill("Maintain reliable production operations and meet customer delivery commitments.");
  if (await page.getByTestId("nexora-org-show-on-deck").count()) await page.getByTestId("nexora-org-show-on-deck").check();
  await page.getByTestId("nexora-org-create").click();
  await settle(page, 500);
}

async function inspectProduction(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await settle(page, 400);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByTestId("executive-nav-objects").click();
    if (await page.getByTestId("nexora-org-panel").count()) break;
    await settle(page, 500);
  }
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 20000 });
  const inspect = page.locator("[data-testid^='nexora-org-inspect-']").filter({ hasText: "Production" }).first();
  if (await inspect.count()) await inspect.click();
  else await page.getByText("Production", { exact: true }).first().click();
  await settle(page, 400);
  await page.getByRole("button", { name: "Details" }).click();
  await page.getByTestId("nexora-executive-details").waitFor({ timeout: 15000 });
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
    await createCompany(page, `MGT-02 Local Certification ${Date.now()}`);
    await createDeck(page, "Production Deck", "Improve On-Time Delivery Performance.");
    await createObject(page);
    await inspectProduction(page);
    const pathVisible = await page.getByTestId("nexora-details-management-path").count();
    record(results, "L-path-visible", pathVisible > 0, `management path visible=${pathVisible > 0}`);
    await page.screenshot({ path: new URL("local-path.png", shotDir).pathname });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await inspectProduction(page);
    const refreshed = await page.getByTestId("nexora-details-management-path").count();
    record(results, "L-refresh", refreshed > 0, `management path after refresh=${refreshed > 0}`);

    await page.getByTestId("nexora-deck-selector").click();
    await page.getByTestId("nexora-deck-menu").waitFor({ timeout: 10000 });
    await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await inspectProduction(page);
    const deckSwitch = await page.getByTestId("nexora-details-management-path").count();
    record(results, "L-deck-switch", deckSwitch > 0, `management path after deck switch=${deckSwitch > 0}`);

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
