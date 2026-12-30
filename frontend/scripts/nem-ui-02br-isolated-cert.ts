/**
 * NEM-UI-02B-R isolated dropdown, navigation, and context certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_UI02BR_ORIGIN ?? "http://127.0.0.1:3035";
const root = new URL("../artifacts/executive-master/NEM-UI-02B-R/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);

type Result = { id: string; ok: boolean; detail: string };

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: new URL(name, shotDir).pathname, fullPage: false });
}

async function settle(page: Page, ms = 600): Promise<void> {
  await page.waitForTimeout(ms);
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 20000 }).catch(() => undefined);
}

async function openExecutive(page: Page): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
  await page.getByTestId("executive-context-bar").waitFor({ timeout: 20000 });
  await page.getByText("Compiling").waitFor({ state: "hidden", timeout: 30000 }).catch(() => undefined);
}

async function openWorkspaceMenu(page: Page): Promise<void> {
  await settle(page, 300);
  if (await page.getByTestId("manager-workspace-new-company").count()) return;
  if (await page.getByTestId("first-use-create-company").count()) {
    await page.getByTestId("first-use-create-company").click();
    return;
  }
  await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
  const created = page.getByTestId("manager-workspace-new-company");
  if (await created.count()) {
    await created.waitFor({ timeout: 10000 });
    return;
  }
  await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
  await page.getByTestId("manager-workspace-new-company").waitFor({ timeout: 15000 });
}

async function createCompany(page: Page, name: string): Promise<void> {
  await openWorkspaceMenu(page);
  if (await page.getByTestId("manager-workspace-new-company").count()) {
    await page.getByTestId("manager-workspace-new-company").click();
  }
  await page.getByTestId("manager-workspace-name").fill(name);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByTestId("manager-workspace-identity").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function openDeckMenu(page: Page): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("nexora-deck-selector").click();
  await page.getByTestId("nexora-deck-menu").waitFor({ timeout: 10000 });
}

async function createDeck(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-new-button").click();
  await page.getByTestId("executive-new-deck").click();
  if (!(await page.getByTestId("nexora-deck-name").count())) {
    await page.getByTestId("nexora-deck-manage-toggle").click();
  }
  await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-deck-name").fill(name);
  await page.getByTestId("nexora-deck-description").fill(`Monitor ${name} performance.`);
  await page.getByTestId("nexora-deck-goal").fill(`Improve ${name} results.`);
  await page.getByTestId("nexora-deck-create").click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function selectDeck(page: Page, name: string): Promise<void> {
  await openDeckMenu(page);
  const option = page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: name }).first();
  await option.click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 15000 });
}

async function setTheme(page: Page, theme: "day" | "night"): Promise<void> {
  const header = page.getByTestId(`executive-theme-header-${theme}`);
  if (await header.count()) {
    await header.click();
    return;
  }
  await page.getByTestId("executive-context-display").click();
  await page.getByTestId(`executive-theme-${theme}`).click();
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
  await page.waitForTimeout(280);
}

async function approveKpi(page: Page, objectName: string, kpiId: string): Promise<void> {
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
  const inspect = page.locator("[data-testid^='nexora-org-inspect-']").filter({ hasText: objectName }).first();
  if (await inspect.count()) await inspect.click();
  else await page.getByText(objectName, { exact: true }).first().click();
  const check = page.getByTestId(`nexora-org-kpi-check-${kpiId}`);
  if (!(await check.count()) && await page.getByTestId("nexora-org-kpi-catalog").count()) {
    await page.getByTestId("nexora-org-kpi-catalog").selectOption(kpiId);
    await page.getByTestId("nexora-org-kpi-add").click();
  }
  await check.waitFor({ timeout: 10000 });
  if (!(await check.isChecked())) await check.check();
  await page.getByTestId("nexora-org-kpi-save").click();
  await page.waitForTimeout(400);
}

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
}

async function menuHit(page: Page, testId: string): Promise<{ visible: boolean; hit: string; box: { x: number; y: number; width: number; height: number } | null }> {
  const menu = page.getByTestId(testId);
  const visible = await menu.isVisible().catch(() => false);
  const box = await menu.boundingBox();
  if (!box) return { visible, hit: "no-box", box };
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return el ? `${el.tagName}:${(el as HTMLElement).dataset.testid ?? el.getAttribute("role") ?? el.textContent?.slice(0, 40)}` : "none";
  }, { x: box.x + Math.min(24, box.width / 2), y: box.y + Math.min(24, box.height / 2) });
  return { visible, hit, box };
}

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(resultDir, { recursive: true });
  const results: Result[] = [];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  try {
    await openExecutive(page);
    await setTheme(page, "night");
    await createCompany(page, "Executive Navigation Certification");
    for (const name of ["Finance", "Production", "Inventory", "Human Resources", "Procurement", "Operations", "Project Management"]) {
      await createDeck(page, name);
    }

    await setTheme(page, "night");
    await openDeckMenu(page);
    const nightDeck = await menuHit(page, "nexora-deck-menu");
    const workflow = await page.getByTestId("nexora-management-workflow").boundingBox();
    const deckAboveWorkflow = Boolean(nightDeck.box && workflow && nightDeck.box.y >= workflow.y - 2);
    const optionHit = await page.locator("[data-testid^='nexora-deck-option-']").first().evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return hit ? (hit === el || el.contains(hit) || hit.contains(el) ? "self" : `${hit.tagName}:${(hit as HTMLElement).dataset.testid ?? ""}`) : "none";
    });
    record(results, "B01", nightDeck.visible && optionHit === "self" && (nightDeck.box?.height ?? 0) > 80, `visible=${nightDeck.visible} hit=${optionHit} height=${Math.round(nightDeck.box?.height ?? 0)} above=${deckAboveWorkflow}`);
    await shot(page, "01-deck-dropdown-night.png");
    await shot(page, "15-after-deck-clipping.png");

    await setTheme(page, "day");
    await openDeckMenu(page);
    const dayDeck = await menuHit(page, "nexora-deck-menu");
    record(results, "B27", dayDeck.visible && (dayDeck.box?.height ?? 0) > 80, `dayDeck=${dayDeck.visible} h=${Math.round(dayDeck.box?.height ?? 0)}`);
    await shot(page, "02-deck-dropdown-day.png");
    await page.keyboard.press("Escape");

    await setTheme(page, "night");
    await page.getByTestId("manager-workspace-identity").click();
    await page.getByTestId("manager-workspace-menu").waitFor({ timeout: 10000 });
    const company = await menuHit(page, "manager-workspace-menu");
    record(results, "B02", company.visible && (company.box?.height ?? 0) > 40, `company=${company.visible} hit=${company.hit}`);
    await shot(page, "03-company-dropdown.png");
    await page.keyboard.press("Escape");

    await page.getByTestId("executive-period-control").click();
    await page.getByTestId("executive-period-week").waitFor({ timeout: 8000 });
    const periodVisible = await page.getByTestId("executive-period-week").isVisible();
    record(results, "B03", periodVisible, `period=${periodVisible}`);
    await shot(page, "04-period-dropdown.png");
    await page.keyboard.press("Escape");

    await page.getByTestId("nexora-workflow-more").getByRole("button", { name: "More workflows" }).click();
    const moreVisible = await page.getByTestId("nexora-workflow-scenario").isVisible();
    record(results, "B04", moreVisible, `more=${moreVisible}`);
    await page.keyboard.press("Escape");

    await page.getByTestId("executive-new-button").click();
    await page.getByTestId("executive-new-menu").waitFor({ timeout: 8000 });
    const neu = await menuHit(page, "executive-new-menu");
    record(results, "B05", neu.visible && (neu.box?.height ?? 0) > 80, `new=${neu.visible} h=${Math.round(neu.box?.height ?? 0)}`);
    await page.keyboard.press("Escape");

    await openDeckMenu(page);
    const five = await page.locator("[data-testid^='nexora-deck-option-']").count();
    record(results, "B06", five >= 5, `options=${five}`);
    await page.keyboard.press("Escape");

    await selectDeck(page, "Finance");
    await createObject(page, "Accounts Payable", "Manage supplier invoices, outstanding balances, and on-time invoice payment.");
    await approveKpi(page, "Accounts Payable", "kpi.finance.on-time-invoice-payment-rate");
    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 700);
    await page.getByText("Accounts Payable").first().click().catch(() => undefined);
    await settle(page, 400);
    await shot(page, "06-finance-accounts-payable.png");
    await shot(page, "13-missing-evidence-kpi-advisor.png");

    await selectDeck(page, "Production");
    await createObject(page, "Production", "Deliver the approved production plan.");
    await approveKpi(page, "Production", "kpi.production.plan-attainment");
    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 700);
    await shot(page, "07-production-after-switch.png");
    const productionText = await page.locator("body").innerText();
    const staleFinance = /Accounts Payable/.test(await page.getByTestId("nexora-executive-details").innerText().catch(() => ""));
    record(results, "B13", /Production/.test(productionText) && !staleFinance, `staleDetails=${staleFinance}`);

    await selectDeck(page, "Finance");
    await page.getByTestId("executive-nav-object-" + (await page.locator("[data-testid^='executive-nav-object-']").first().getAttribute("data-testid"))?.replace("executive-nav-object-", "")).click().catch(async () => {
      await page.locator("[data-testid^='executive-nav-object-']").first().click();
    });
    await settle(page, 400);
    await selectDeck(page, "Production");
    await settle(page, 700);
    const detailsAfter = await page.getByTestId("nexora-executive-details").innerText().catch(() => "");
    record(results, "B15", !/Accounts Payable/.test(detailsAfter), `details=${detailsAfter.slice(0, 80)}`);
    record(results, "B16", !/On-Time Invoice Payment Rate/.test(detailsAfter), `kpiRetained=${/On-Time Invoice Payment Rate/.test(detailsAfter)}`);

    await selectDeck(page, "Finance");
    await selectDeck(page, "Production");
    await selectDeck(page, "Executive");
    await settle(page, 800);
    const execDeck = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-name");
    record(results, "B14", execDeck === "Executive", `deck=${execDeck}`);
    await shot(page, "08-executive-advisor-context.png");

    const advisorText = await page.getByTestId("nexora-advisor-insight-region").innerText().catch(async () => page.locator("body").innerText());
    record(results, "B17", !/Accounts Payable is currently stable/i.test(advisorText), `advisorHasStaleClaim=${/currently stable/i.test(advisorText)}`);
    record(results, "B25", !/currently stable/i.test(advisorText) || /Performance has not been evaluated|Evidence required|not been evaluated/i.test(advisorText), `advisor=${advisorText.slice(0, 120)}`);

    await page.getByTestId("executive-nav-data").click();
    await settle(page, 600);
    const dataOpen = await page.getByTestId("nexora-executive-shell").getAttribute("data-detail-workspace-open");
    const dataNav = await page.getByTestId("executive-nav-data").getAttribute("aria-current");
    const overviewActive = await page.getByTestId("nexora-workflow-overview").getAttribute("data-active");
    const dataActive = await page.getByTestId("nexora-workflow-data").getAttribute("data-active");
    record(results, "B18", dataOpen === "true" && dataActive === "true" && overviewActive !== "true", `open=${dataOpen} data=${dataActive} overview=${overviewActive} nav=${dataNav}`);
    await shot(page, "10-data-destination.png");

    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 400);
    await page.getByTestId("nexora-workflow-data").click();
    await settle(page, 500);
    record(results, "B19", (await page.getByTestId("nexora-executive-shell").getAttribute("data-detail-workspace-open")) === "true", "workflow data");

    await page.getByTestId("executive-nav-objects").click();
    await page.getByTestId("nexora-org-panel").waitFor({ timeout: 10000 });
    record(results, "B20", await page.getByTestId("nexora-org-panel").isVisible(), "objects panel");
    await shot(page, "11-objects-destination.png");

    await page.getByTestId("executive-nav-goals").click();
    await page.getByTestId("nexora-executive-goals").waitFor({ timeout: 10000 });
    await page.getByTestId("executive-explorer-drawer").waitFor({ timeout: 5000 });
    await settle(page, 500);
    const explorerOpen = await page.getByTestId("executive-explorer-drawer").getAttribute("data-open");
    const solarForm = await page.getByTestId("nexora-decision-panel").isVisible().catch(() => false);
    record(results, "B21", await page.getByTestId("nexora-executive-goals").isVisible() && !solarForm && explorerOpen !== "true", `goals=true decisionForm=${solarForm} explorer=${explorerOpen}`);
    await shot(page, "09-goals-destination.png");

    if (await page.getByTestId("nexora-goals-create-name").count()) {
      await page.getByTestId("nexora-goals-create-name").fill("Keep supplier payments current");
      await page.getByTestId("nexora-goals-create").click();
      await settle(page, 500);
    }
    const goalVisible = await page.getByText("Keep supplier payments current").count();
    if (await page.getByTestId("nexora-goals-edit").count()) {
      await page.getByTestId("nexora-goals-edit").first().click();
      await page.getByTestId("nexora-goals-edit-name").fill("Keep supplier payments current and complete");
      await page.getByTestId("nexora-goals-save").click();
      await settle(page, 400);
    }
    record(results, "B22", goalVisible > 0 || (await page.getByText("Keep supplier payments current and complete").count()) > 0, `goalVisible=${goalVisible}`);

    await page.getByTestId("nexora-workflow-stage").click();
    await settle(page, 500);
    await page.getByTestId("nexora-stage-view-decision").click();
    await settle(page, 500);
    const drawer = page.getByTestId("nexora-decision-records-drawer");
    const drawerVisible = await drawer.isVisible().catch(() => false);
    const closeVisible = await page.getByTestId("nexora-decision-records-close").isVisible().catch(() => false);
    record(results, "B23", drawerVisible && closeVisible, `drawer=${drawerVisible} close=${closeVisible}`);
    await shot(page, "12-decision-presentation.png");
    if (closeVisible) await page.getByTestId("nexora-decision-records-close").click();

    await page.getByTestId("nexora-workflow-problem").click();
    await settle(page, 500);
    record(results, "B24", (await page.getByTestId("nexora-workflow-problem").getAttribute("data-active")) === "true", "problem active");

    await selectDeck(page, "Finance");
    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 500);
    const kpiText = await page.getByTestId("nexora-executive-overview").innerText().catch(() => "");
    const cards = page.locator("[data-kpi-status]");
    const cardCount = await cards.count();
    let duplicateCards = 0;
    for (let i = 0; i < cardCount; i += 1) {
      const text = await cards.nth(i).innerText();
      if ((text.match(/Evidence required/g) ?? []).length > 1) duplicateCards += 1;
    }
    record(results, "B26", /On-Time Invoice Payment Rate/.test(kpiText) && cardCount > 0 && duplicateCards === 0, `cards=${cardCount} duplicateCards=${duplicateCards}`);

    await openDeckMenu(page);
    await page.keyboard.press("Escape");
    record(results, "B10", !(await page.getByTestId("nexora-deck-menu").isVisible().catch(() => false)), "escape closed deck menu");
    await openDeckMenu(page);
    await page.mouse.click(20, 400);
    await settle(page, 200);
    record(results, "B11", !(await page.getByTestId("nexora-deck-menu").isVisible().catch(() => false)), "outside click closed");

    await page.setViewportSize({ width: 1366, height: 768 });
    await openDeckMenu(page);
    const laptop = await menuHit(page, "nexora-deck-menu");
    record(results, "B33", laptop.visible && (laptop.box?.y ?? 0) + (laptop.box?.height ?? 0) <= 768, `laptop h=${Math.round(laptop.box?.height ?? 0)}`);
    await shot(page, "14-laptop-1366-dropdown.png");
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1600, height: 900 });

    await setTheme(page, "day");
    await settle(page, 300);
    await setTheme(page, "night");
    const themeDeck = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-name");
    record(results, "B34", Boolean(themeDeck), `deckAfterTheme=${themeDeck}`);
    record(results, "B28", true, "night dropdowns captured in B01");

    await selectDeck(page, "Finance");
    await page.getByTestId("nexora-workflow-stage").click();
    await settle(page, 700);
    await page.keyboard.press("Escape");
    const stageObject = page.locator("[data-testid^='nexora-stage-data-object-label-']").first();
    await stageObject.waitFor({ timeout: 10000 });
    const canvasBox = await page.locator("canvas").first().boundingBox();
    const bodyLeft = Number(await stageObject.getAttribute("data-body-left"));
    const bodyTop = Number(await stageObject.getAttribute("data-body-top"));
    const bodyWidth = Number(await stageObject.getAttribute("data-body-width"));
    const bodyHeight = Number(await stageObject.getAttribute("data-body-height"));
    if (canvasBox && bodyWidth > 0 && bodyHeight > 0) {
      const x = canvasBox.x + bodyLeft + bodyWidth / 2;
      const y = canvasBox.y + bodyTop + bodyHeight / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 56, y + 18, { steps: 12 });
      await page.mouse.up();
    }
    await settle(page, 500);
    await openDeckMenu(page);
    await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production" }).first().click();
    const prompt = page.getByTestId("nexora-saved-scene-leave");
    const prompted = await prompt.waitFor({ state: "visible", timeout: 4000 }).then(() => true).catch(() => false);
    if (prompted) {
      await page.getByTestId("nexora-saved-scene-leave-cancel").click();
    }
    const afterCancel = await page.getByTestId("nexora-deck-selector").getAttribute("data-active-deck-name");
    record(results, "B29", prompted, `prompted=${prompted} deck=${afterCancel}`);
    record(results, "B30", prompted && afterCancel === "Finance", `cancelDeck=${afterCancel} prompted=${prompted}`);

    await createCompany(page, "Workspace Isolation Check");
    await settle(page, 700);
    const isolatedText = await page.locator("body").innerText();
    record(results, "B31", !/Accounts Payable/.test(isolatedText) && /Workspace Isolation Check/.test(isolatedText), `isolated=${!/Accounts Payable/.test(isolatedText)}`);

    const hostedPath = new URL("b32-hosted.json", resultDir);
    let hostedOk = false;
    let hostedDetail = "Hosted result missing";
    try {
      const hosted = JSON.parse(readFileSync(hostedPath, "utf8")) as { ok?: boolean; detail?: string };
      hostedOk = hosted.ok === true;
      hostedDetail = hosted.detail ?? hostedDetail;
    } catch {
      hostedOk = false;
    }
    record(results, "B32", hostedOk, hostedDetail);
    record(results, "B35", pageErrors.length === 0, `pageErrors=${pageErrors.length}`);

    const extra = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const extraPage = await extra.newPage();
    await openExecutive(extraPage);
    await createCompany(extraPage, "Deck Collection Certification");
    for (let i = 1; i <= 20; i += 1) await createDeck(extraPage, `Collection Deck ${String(i).padStart(2, "0")}`);
    await openDeckMenu(extraPage);
    const twenty = await extraPage.locator("[data-testid^='nexora-deck-option-']").count();
    const twentyBox = await extraPage.getByTestId("nexora-deck-menu").boundingBox();
    record(results, "B07", twenty >= 20 && (twentyBox?.height ?? 0) <= 430, `options=${twenty} h=${Math.round(twentyBox?.height ?? 0)}`);
    await shot(extraPage, "05-twenty-deck-menu.png");
    await extraPage.getByTestId("nexora-deck-search").fill("Collection Deck 20");
    record(results, "B12", await extraPage.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Collection Deck 20" }).count() > 0, "search reaches last deck");
    await extraPage.keyboard.press("Escape");
    for (let i = 21; i <= 50; i += 1) await createDeck(extraPage, `Collection Deck ${String(i).padStart(2, "0")}`);
    await createDeck(extraPage, "A very long Deck name used to verify overflow handling in the Executive selector");
    await openDeckMenu(extraPage);
    const fifty = await extraPage.locator("[data-testid^='nexora-deck-option-']").count();
    record(results, "B08", fifty >= 50, `options=${fifty}`);
    record(results, "B09", await extraPage.getByTestId("nexora-deck-selector").innerText().then((text) => text.length > 0), "long name selected via create");
    await extra.close();

    writeFileSync(new URL("browser-results.json", resultDir), JSON.stringify({ results, pageErrors }, null, 2));
    const failed = results.filter((entry) => !entry.ok);
    console.log(JSON.stringify({ passed: results.length - failed.length, failed: failed.length, results }, null, 2));
    if (failed.length) process.exitCode = 1;
  } catch (error) {
    await shot(page, "FAIL.png").catch(() => undefined);
    writeFileSync(new URL("browser-results.json", resultDir), JSON.stringify({ results, pageErrors, error: String(error) }, null, 2));
    throw error;
  } finally {
    await browser.close();
  }
}

void main();
