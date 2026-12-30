/**
 * NEM-UI-02A B25 — Hosted Problem creation regression on an isolated server.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_UI02A_HOSTED_ORIGIN ?? "http://127.0.0.1:3033";
const resultPath = new URL("../artifacts/executive-master/NEM-UI-02A/test-results/b25-hosted.json", import.meta.url);

async function signIn(page: Page): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "domcontentloaded", timeout: 60000 });
  const principal = await page.request.get(`${origin}/api/nexora/principal`);
  const body = await principal.json() as { authenticated?: boolean; userId?: string };
  if (body.userId === "dev:user_a" && await page.getByTestId("executive-page").count()) return;
  await page.getByTestId("nexora-sign-in-user-a").waitFor({ timeout: 20000 });
  await page.getByTestId("nexora-sign-in-user-a").click();
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
}

async function main(): Promise<void> {
  mkdirSync(new URL("../artifacts/executive-master/NEM-UI-02A/test-results/", import.meta.url), { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const runId = Date.now().toString(36);
  const company = `UI02A Hosted ${runId}`;
  let detail = "";
  let ok = false;
  try {
    await signIn(page);
    await page.getByTestId("manager-workspace-identity").click();
    await page.getByTestId("manager-workspace-new-company").click();
    await page.getByTestId("manager-workspace-name").fill(company);
    await page.getByTestId("manager-workspace-description").fill("UI-02A hosted problem regression");
    await page.getByTestId("manager-workspace-create").click();
    await page.getByTestId("manager-workspace-identity").filter({ hasText: company }).waitFor({ timeout: 25000 });

    await page.keyboard.press("Escape");
    await page.getByTestId("executive-new-button").click();
    await page.getByTestId("executive-new-deck").click();
    await page.getByTestId("nexora-deck-name").fill("Production");
    await page.getByTestId("nexora-deck-description").fill("Monitor production performance.");
    await page.getByTestId("nexora-deck-goal").fill("Meet the daily production plan.");
    await page.getByTestId("nexora-deck-create").click();
    await page.getByTestId("nexora-deck-selector").filter({ hasText: "Production" }).waitFor({ timeout: 20000 });

    await page.getByTestId("nexora-workflow-problem").click();
    await page.getByTestId("nexora-problem-management").waitFor({ timeout: 15000 });
    if (!(await page.getByTestId("nexora-problem-create-form").count())) {
      await page.getByTestId("nexora-problem-create-open").click();
    }
    await page.getByTestId("nexora-problem-create-title").fill("UI02A hosted shortfall");
    await page.getByTestId("nexora-problem-create-statement").fill("Production is below the daily plan.");
    const putWait = page.waitForResponse(
      (response) => response.url().includes("/management") && response.request().method() === "PUT",
      { timeout: 25000 },
    ).catch(() => null);
    await page.getByTestId("nexora-problem-create-save").click();
    const put = await putWait;
    await page.getByText("UI02A hosted shortfall").first().waitFor({ timeout: 20000 });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("nexora-workflow-problem").click();
    await page.getByText("UI02A hosted shortfall").first().waitFor({ timeout: 20000 });
    ok = put?.status() === 200;
    detail = `put=${put?.status() ?? "none"} restored=true company=${company}`;
  } catch (error) {
    detail = error instanceof Error ? error.message : String(error);
    await page.screenshot({
      path: new URL("../artifacts/executive-master/NEM-UI-02A/screenshots/B25-FAIL.png", import.meta.url).pathname,
    }).catch(() => undefined);
  } finally {
    writeFileSync(resultPath, JSON.stringify({ origin, ok, detail }, null, 2));
    await browser.close();
  }
  console.log(JSON.stringify({ ok, detail }, null, 2));
  if (!ok) process.exitCode = 1;
}

void main();
