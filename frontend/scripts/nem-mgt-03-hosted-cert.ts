/**
 * NEM-MGT-03 + NEM-IND-02 isolated Hosted certification.
 * Synthetic sign-in. Independent Chrome profiles. Does not use port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_MGT03_HOSTED_ORIGIN ?? "http://127.0.0.1:3076";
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

async function signIn(page: Page, user: "user_a" | "user_b"): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "networkidle", timeout: 60000 });
  const button = page.getByTestId(user === "user_a" ? "nexora-sign-in-user-a" : "nexora-sign-in-user-b");
  await button.waitFor({ timeout: 20000 });
  await button.click();
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
}

async function createCompany(page: Page, name: string): Promise<string> {
  if (await page.getByTestId("first-use-create-company").count()) {
    await page.getByTestId("first-use-create-company").click();
  } else {
    await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
    await page.getByTestId("manager-workspace-new-company").click();
  }
  await page.getByTestId("manager-workspace-name").fill(name);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByTestId("manager-workspace-identity").filter({ hasText: name }).waitFor({ timeout: 20000 });
  const listed = await page.request.get(`${origin}/api/nexora/workspaces`);
  const body = await listed.json() as { workspaces?: Array<{ workspaceId: string; name: string }> };
  const found = body.workspaces?.find((workspace) => workspace.name === name);
  if (!found) throw new Error(`workspace missing ${name}`);
  return found.workspaceId;
}

async function createDeck(page: Page, name: string, goal: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-new-button").click();
  await page.getByTestId("executive-new-deck").click();
  await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-deck-name").fill(name);
  await page.getByTestId("nexora-deck-description").fill(`Monitor ${name}.`);
  await page.getByTestId("nexora-deck-goal").fill(goal);
  await page.getByTestId("nexora-deck-create").click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function createObject(page: Page): Promise<void> {
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
  if (!(await page.getByTestId("nexora-org-create-form").count())) await page.getByTestId("nexora-org-add").click();
  await page.getByTestId("nexora-org-create-name").fill("Production");
  await page.getByTestId("nexora-org-create-responsibility").fill("Maintain reliable production operations and meet customer delivery commitments.");
  if (await page.getByTestId("nexora-org-show-on-deck").count()) await page.getByTestId("nexora-org-show-on-deck").check();
  await page.getByTestId("nexora-org-create").click();
  await settle(page, 600);
}

async function inspectProduction(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await settle(page, 500);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.getByTestId("executive-nav-objects").click();
    if (await page.getByTestId("nexora-org-panel").count()) break;
    await settle(page, 600);
  }
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 20000 });
  const inspect = page.locator("[data-testid^='nexora-org-inspect-']").filter({ hasText: "Production" }).first();
  if (await inspect.count()) await inspect.click();
  else await page.getByText("Production", { exact: true }).first().click();
  await settle(page, 400);
  if (!(await page.getByTestId("nexora-executive-details").count())) {
    await page.getByTestId("executive-advisor-tab-insight").click({ timeout: 15000 });
  }
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
  await page.getByTestId("nexora-executive-details").waitFor({ timeout: 30000 });
}

async function management(page: Page, workspaceId: string) {
  const response = await page.request.get(`${origin}/api/nexora/workspaces/${workspaceId}/management`);
  return { status: response.status(), body: await response.json() as Record<string, unknown> };
}

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(resultDir, { recursive: true });
  const results: Result[] = [];
  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const contextA = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const pageA = await contextA.newPage();
  try {
    await signIn(pageA, "user_a");
    const companyName = `MGT-03 Hosted Certification ${Date.now()}`;
    const workspaceId = await createCompany(pageA, companyName);
    await createDeck(pageA, "Production Deck", "Improve On-Time Delivery Performance.");
    await createObject(pageA);
    await inspectProduction(pageA);
    const check = pageA.getByTestId(`nexora-org-kpi-check-${DELIVERY}`);
    await check.waitFor({ timeout: 15000 });
    if (!(await check.isChecked())) await check.check();
    await pageA.getByTestId("nexora-org-kpi-save").click();
    await pageA.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).waitFor({ timeout: 15000 });
    await pageA.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption("KPI");
    await pageA.getByTestId(`nexora-indicator-criticality-goal-${DELIVERY}`).selectOption("HIGH");
    await pageA.getByTestId(`nexora-indicator-target-goal-${DELIVERY}`).fill("95");
    await pageA.getByTestId(`nexora-indicator-frequency-goal-${DELIVERY}`).selectOption("WEEKLY");
    await pageA.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
    await settle(pageA, 1200);

    record(results, "HST-context", await pageA.getByTestId("nexora-management-context-bar").count() > 0, "context bar");
    await pageA.getByTestId("executive-nav-goals").click();
    await pageA.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Improve On-Time Delivery Performance." }).first().click();
    await settle(pageA, 400);
    await pageA.getByTestId("nexora-goals-return-overview").click().catch(() => undefined);
    await pageA.getByTestId("nexora-workflow-overview").click();
    await pageA.getByTestId("nexora-stage-view-map").click();
    await settle(pageA, 500);
    record(results, "HST-map", await pageA.getByTestId("nexora-management-map").count() > 0, "map visible");
    await pageA.getByTestId("nexora-stage-view-performance").click();
    await settle(pageA, 500);
    record(results, "HST-solar", await pageA.getByTestId("nexora-performance-solar").count() > 0, "performance solar visible");
    await pageA.screenshot({ path: new URL("hosted-performance.png", shotDir).pathname });

    const saved = await management(pageA, workspaceId);
    const relationships = (saved.body.goalRelationships as Array<{ assignment?: { classification?: string | null } }> | undefined) ?? [];
    record(results, "HST-server", saved.status === 200 && relationships.some((entry) => entry.assignment?.classification === "KPI"), JSON.stringify({ status: saved.status, relationships }));

    await pageA.reload({ waitUntil: "domcontentloaded" });
    await pageA.getByTestId("executive-page").waitFor({ timeout: 45000 });
    const refreshedApi = await management(pageA, workspaceId);
    record(results, "HST-refresh", refreshedApi.status === 200, `refresh status=${refreshedApi.status}`);
    await inspectProduction(pageA);
    record(results, "HST-path", await pageA.getByTestId("nexora-details-management-path").count() > 0, "path after refresh");
    await pageA.screenshot({ path: new URL("hosted-refresh.png", shotDir).pathname });

    const contextB = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const pageB = await contextB.newPage();
    await signIn(pageB, "user_a");
    await pageB.getByTestId("manager-workspace-identity").click();
    await pageB.getByText(companyName).first().click();
    await pageB.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor({ timeout: 20000 });
    const restored = await management(pageB, workspaceId);
    const restoredRels = (restored.body.goalRelationships as Array<{ assignment?: { classification?: string | null } }> | undefined) ?? [];
    record(results, "HST-independent", restored.status === 200 && restoredRels.some((entry) => entry.assignment?.classification === "KPI"), JSON.stringify(restoredRels));
    await inspectProduction(pageB);
    record(results, "HST-independent-ui", await pageB.getByTestId("nexora-management-context-bar").count() > 0, "independent browser context bar");
    await contextB.close();

    const contextC = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageC = await contextC.newPage();
    await signIn(pageC, "user_b");
    const denied = await management(pageC, workspaceId);
    record(results, "K-isolation", denied.status === 404 || denied.status === 403 || denied.status === 401, `user B status=${denied.status}`);
    await contextC.close();

    writeFileSync(new URL("browser-hosted.json", resultDir), JSON.stringify({ origin, workspaceId, results }, null, 2));
    const failed = results.filter((entry) => !entry.ok);
    console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 2));
    if (failed.length) process.exitCode = 1;
  } catch (error) {
    await pageA.screenshot({ path: new URL("hosted-FAIL.png", shotDir).pathname }).catch(() => undefined);
    writeFileSync(new URL("browser-hosted.json", resultDir), JSON.stringify({ origin, results, error: String(error) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

void main();
