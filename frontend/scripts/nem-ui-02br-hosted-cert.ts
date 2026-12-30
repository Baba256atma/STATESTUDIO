/**
 * NEM-UI-02B-R B32 — Hosted hydration and business restoration.
 * Isolated Hosted origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_UI02BR_HOSTED_ORIGIN ?? "http://127.0.0.1:3036";
const resultDir = new URL("../artifacts/executive-master/NEM-UI-02B-R/test-results/", import.meta.url);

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
  mkdirSync(resultDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const runId = Date.now().toString(36);
  const company = `UI02BR Hosted ${runId}`;
  let detail = "";
  let ok = false;
  try {
    await signIn(page);
    await page.getByTestId("manager-workspace-identity").click();
    await page.getByTestId("manager-workspace-new-company").click();
    await page.getByTestId("manager-workspace-name").fill(company);
    await page.getByTestId("manager-workspace-create").click();
    await page.getByTestId("manager-workspace-identity").filter({ hasText: company }).waitFor({ timeout: 25000 });

    await page.keyboard.press("Escape");
    await page.getByTestId("executive-new-button").click();
    await page.getByTestId("executive-new-deck").click();
    if (!(await page.getByTestId("nexora-deck-name").count())) {
      await page.getByTestId("nexora-deck-manage-toggle").click();
    }
    await page.getByTestId("nexora-deck-name").fill("Finance");
    await page.getByTestId("nexora-deck-description").fill("Monitor Finance performance.");
    await page.getByTestId("nexora-deck-goal").fill("Improve Finance results.");
    await page.getByTestId("nexora-deck-create").click();
    await page.getByTestId("nexora-deck-selector").filter({ hasText: "Finance" }).waitFor({ timeout: 45000 });

    await page.getByTestId("executive-nav-objects").click();
    await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
    if (!(await page.getByTestId("nexora-org-create-form").count())) {
      await page.getByTestId("nexora-org-add").click();
    }
    await page.getByTestId("nexora-org-create-name").fill("Accounts Payable");
    await page.getByTestId("nexora-org-create-responsibility").fill("Manage supplier invoices.");
    if (await page.getByTestId("nexora-org-show-on-deck").count()) {
      await page.getByTestId("nexora-org-show-on-deck").check();
    }
    await page.getByTestId("nexora-org-create").click();
    await page.getByText("Accounts Payable").first().waitFor({ timeout: 15000 });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("manager-workspace-identity").filter({ hasText: company }).waitFor({ timeout: 25000 });
    await page.getByTestId("nexora-deck-selector").filter({ hasText: "Finance" }).waitFor({ timeout: 20000 });
    await page.getByTestId("executive-nav-objects").click();
    await page.getByText("Accounts Payable").first().waitFor({ timeout: 20000 });
    const restored = await page.getByText("Accounts Payable").count();
    ok = restored > 0;
    detail = `company=${company} restoredObjects=${restored} deck=Finance`;
  } catch (error) {
    detail = error instanceof Error ? error.message : String(error);
    await page.screenshot({
      path: new URL("../artifacts/executive-master/NEM-UI-02B-R/screenshots/B32-FAIL.png", import.meta.url).pathname,
    }).catch(() => undefined);
  } finally {
    writeFileSync(new URL("b32-hosted.json", resultDir), JSON.stringify({ origin, ok, detail }, null, 2));
    await browser.close();
  }
  console.log(JSON.stringify({ ok, detail }, null, 2));
  if (!ok) process.exitCode = 1;
}

void main();
