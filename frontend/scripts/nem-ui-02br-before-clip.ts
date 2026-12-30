/**
 * Capture the unrepaired Deck dropdown clipping defect on the isolated origin.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = process.env.NEM_UI02BR_ORIGIN ?? "http://127.0.0.1:3035";
const shotDir = new URL("../artifacts/executive-master/NEM-UI-02B-R/screenshots/", import.meta.url);

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const fail = async (label: string) => {
    await page.screenshot({ path: new URL(`diag-before-${label}.png`, shotDir).pathname, fullPage: false });
  };
  try {
    await page.goto(`${origin}/executive`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
    await page.waitForTimeout(800);
    if (await page.getByTestId("first-use-create-company").count()) {
      await page.getByTestId("first-use-create-company").click();
    } else {
      await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
      const created = page.getByTestId("manager-workspace-new-company");
      if (!(await created.count())) {
        await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
      }
      await created.waitFor({ timeout: 15000 });
      await created.click();
    }
    await page.getByTestId("manager-workspace-name").fill("UI02BR Before Clip");
    await page.getByTestId("manager-workspace-create").click();
    await page.getByTestId("manager-workspace-identity").filter({ hasText: "UI02BR Before Clip" }).waitFor({ timeout: 20000 });
    await page.keyboard.press("Escape");
    await page.getByTestId("executive-new-button").click();
    await page.getByTestId("executive-new-deck").click();
    await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
    await page.getByTestId("nexora-deck-name").fill("Finance");
    await page.getByTestId("nexora-deck-description").fill("Monitor Finance performance.");
    await page.getByTestId("nexora-deck-goal").fill("Improve Finance results.");
    await page.getByTestId("nexora-deck-create").click();
    await page.waitForTimeout(1200);
    await fail("after-create");
    const deckText = await page.getByTestId("nexora-deck-selector").textContent();
    await page.keyboard.press("Escape");
    await page.getByTestId("nexora-deck-selector").click();
    await page.getByTestId("nexora-deck-menu").waitFor({ timeout: 10000 });
    await page.screenshot({ path: new URL("15-before-deck-clipping.png", shotDir).pathname, fullPage: false });
    const menu = page.getByTestId("nexora-deck-menu");
    const box = await menu.boundingBox();
    const option = page.locator("[data-testid^='nexora-deck-option-']").first();
    const optionBox = await option.boundingBox();
    const header = await page.getByTestId("executive-context-bar").boundingBox();
    const workflow = await page.getByTestId("nexora-management-workflow").boundingBox();
    const hit = optionBox
      ? await page.evaluate(({ x, y }) => {
          const el = document.elementFromPoint(x, y);
          return el ? `${el.tagName}:${(el as HTMLElement).dataset.testid ?? el.textContent?.slice(0, 60)}` : "none";
        }, { x: optionBox.x + Math.min(24, optionBox.width / 2), y: optionBox.y + optionBox.height / 2 })
      : "no-box";
    const report = { deckText, menuBox: box, optionBox, header, workflow, hit };
    writeFileSync(new URL("../test-results/before-clip.json", shotDir).pathname.replace("/screenshots/../", "/"), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    await fail("error");
    throw error;
  } finally {
    await browser.close();
  }
}

void main();
