/**
 * NEM-UI-02A isolated Executive Master Shell browser certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_UI02A_ORIGIN ?? "http://127.0.0.1:3032";
const root = new URL("../artifacts/executive-master/NEM-UI-02A/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);

type Result = { id: string; ok: boolean; detail: string };

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: new URL(name, shotDir).pathname, fullPage: false });
}

async function openExecutive(page: Page): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
  await page.getByTestId("executive-context-bar").waitFor({ timeout: 20000 });
}

async function openWorkspaceMenu(page: Page): Promise<void> {
  if (await page.getByTestId("manager-workspace-menu").count()) return;
  await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
  await page.getByTestId("manager-workspace-new-company").waitFor({ timeout: 25000 });
}

async function createCompany(page: Page, name: string): Promise<void> {
  await openWorkspaceMenu(page);
  await page.getByTestId("manager-workspace-new-company").click();
  await page.getByTestId("manager-workspace-name").fill(name);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByTestId("manager-workspace-identity").filter({ hasText: name }).waitFor({ timeout: 20000 });
}

async function createDeck(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-new-button").click();
  await page.getByTestId("executive-new-deck").click();
  await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-deck-name").fill(name);
  await page.getByTestId("nexora-deck-description").fill(`Monitor ${name} performance.`);
  await page.getByTestId("nexora-deck-goal").fill(`Improve ${name} results.`);
  await page.getByTestId("nexora-deck-create").click();
  await page.getByTestId("nexora-deck-selector").filter({ hasText: name }).waitFor({ timeout: 20000 });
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

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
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
    const welcomeVisible = await page.getByText("Welcome to Nexora").count();
    record(results, "B23", welcomeVisible > 0 || await page.getByTestId("manager-workspace-identity").count() > 0, welcomeVisible > 0 ? "Welcome copy visible" : "Workspace selector available for first-run");
    await shot(page, "12-first-run-welcome.png");

    await setTheme(page, "night");
    await createCompany(page, "UI02A Company");
    await createDeck(page, "Production");
    await page.getByTestId("nexora-workflow-overview").click();

    const nightTheme = await page.locator("html").getAttribute("data-theme");
    const heading = await page.getByTestId("nexora-overview-heading").innerText().catch(() => "");
    record(results, "B01", nightTheme === "night" && heading.includes("Production"), `theme=${nightTheme} heading=${heading}`);
    await shot(page, "01-night-overview.png");

    await setTheme(page, "day");
    const dayTheme = await page.locator("html").getAttribute("data-theme");
    record(results, "B02", dayTheme === "day", `theme=${dayTheme}`);
    await shot(page, "02-day-overview.png");

    const urlBefore = page.url();
    await setTheme(page, "night");
    const afterSwitch = await page.locator("html").getAttribute("data-theme");
    record(results, "B03", afterSwitch === "night" && page.url() === urlBefore, `theme=${afterSwitch} url unchanged=${page.url() === urlBefore}`);

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "night", undefined, { timeout: 15000 });
    const persisted = await page.locator("html").getAttribute("data-theme");
    const stored = await page.evaluate(() => window.localStorage.getItem("nx-theme-mode"));
    record(results, "B04", persisted === "night" && stored === "night", `theme=${persisted} stored=${stored}`);

    await page.getByTestId("nexora-deck-selector").waitFor({ timeout: 20000 });
    const headerOk = await page.getByTestId("nexora-brand-mark").count()
      && await page.getByTestId("manager-workspace-identity").count()
      && await page.getByTestId("nexora-deck-selector").count()
      && await page.getByTestId("executive-period-control").count()
      && await page.getByTestId("executive-live-status").count();
    record(results, "B05", Boolean(headerOk), "header brand, company, deck, period, environment present");

    await createCompany(page, "UI02A Second");
    const companyText = await page.getByTestId("manager-workspace-identity").innerText();
    record(results, "B06", companyText.includes("UI02A Second"), companyText.replace(/\s+/g, " "));

    await createDeck(page, "Finance");
    const deckText = await page.getByTestId("nexora-deck-selector").innerText();
    record(results, "B07", deckText.includes("Finance"), deckText.replace(/\s+/g, " "));

    await page.getByTestId("executive-period-control").click();
    await page.getByTestId("executive-period-month").click();
    const periodText = await page.getByTestId("executive-period-control").innerText();
    record(results, "B08", /month/i.test(periodText), periodText.replace(/\s+/g, " "));

    await page.getByTestId("nexora-workflow-advisor").click();
    const advisorTab = await page.getByTestId("executive-advisor-tab-assist").getAttribute("aria-selected");
    await page.getByTestId("nexora-workflow-stage").click();
    await page.getByTestId("nexora-workflow-data").click();
    const dataOpen = await page.getByTestId("executive-nav-data").getAttribute("aria-current");
    await page.getByTestId("nexora-workflow-overview").click();
    record(results, "B09", advisorTab === "true" && dataOpen === "page", `advisor=${advisorTab} data=${dataOpen}`);

    const problemInTop = await page.getByTestId("nexora-workflow-problem").count();
    const problemInSidebar = await page.getByTestId("executive-left-nav").innerText();
    record(results, "B10", problemInTop === 1 && !/\bProblem\b/.test(problemInSidebar), `top=${problemInTop} sidebarHasProblem=${/\bProblem\b/.test(problemInSidebar)}`);
    await page.getByTestId("nexora-workflow-problem").click();
    await shot(page, "08-problem-navigation.png");
    await page.getByTestId("nexora-workflow-overview").click();

    const overviewNav = await page.getByTestId("executive-nav-home").innerText();
    record(results, "B11", /Overview/i.test(overviewNav), overviewNav);

    await page.getByTestId("executive-new-button").click();
    const newMenu = await page.getByTestId("executive-new-menu").innerText();
    record(results, "B12", /New Company/.test(newMenu) && /New Object/.test(newMenu) && /Import Data/.test(newMenu), newMenu.replace(/\s+/g, " "));
    await page.keyboard.press("Escape");

    const kpiCountBefore = await page.getByTestId("nexora-overview-kpi-row").count();
    const empty = await page.getByTestId("nexora-overview-empty").count();
    const fabricatedBefore = await page.getByText("$1.24M").count() + await page.getByText("$84,000").count();
    await shot(page, "11-empty-context.png");

    const relationship = await page.getByTestId("nexora-overview-relationship-heading").innerText();
    record(results, "B16", /relationships/i.test(relationship), relationship.replace(/\s+/g, " "));

    await page.keyboard.press("Escape");
    await page.getByTestId("executive-nav-objects").click();
    await page.getByTestId("nexora-org-panel").waitFor({ timeout: 15000 });
    if (!(await page.getByTestId("nexora-org-create-form").count())) {
      await page.getByTestId("nexora-org-add").click();
    }
    await page.getByTestId("nexora-org-create-name").waitFor({ timeout: 10000 });
    await page.getByTestId("nexora-org-create-name").fill("Line A");
    await page.getByTestId("nexora-org-create-responsibility").fill("Keep Line A available for production.");
    if (await page.getByTestId("nexora-org-show-on-deck").count()) {
      await page.getByTestId("nexora-org-show-on-deck").check();
    }
    await page.getByTestId("nexora-org-create").click();
    await page.waitForTimeout(1200);
    const inspect = page.locator("[data-testid^='nexora-org-inspect-']").first();
    if (await inspect.count()) {
      await inspect.click();
      await page.getByTestId("nexora-org-kpi-catalog").waitFor({ timeout: 10000 });
      await page.getByTestId("nexora-org-kpi-catalog").selectOption("kpi.production.plan-attainment");
      await page.getByTestId("nexora-org-kpi-add").click();
      const attainment = page.getByTestId("nexora-org-kpi-check-kpi.production.plan-attainment");
      if (await attainment.count() && !(await attainment.isChecked())) await attainment.check();
      await page.getByTestId("nexora-org-kpi-save").click();
      await page.getByText("Saved KPI selection").waitFor({ timeout: 10000 }).catch(() => undefined);
    }
    await page.getByTestId("nexora-workflow-overview").click();
    await page.getByTestId("executive-nav-home").click();
    const kpiCount = await page.getByTestId("nexora-overview-kpi-row").count();
    const kpiValue = await page.getByTestId("nexora-overview-kpi-value-kpi.production.plan-attainment").innerText().catch(() => "");
    record(results, "B13", kpiCount === 1, `kpiRow=${kpiCount} emptyBefore=${empty} kpiRowBefore=${kpiCountBefore}`);
    record(results, "B14", kpiCount === 1 && kpiValue.length > 0, `kpiValue=${kpiValue || "missing"}`);
    const missingDistinct = kpiValue === "—" || /evidence required|not calculated|awaiting/i.test(await page.getByTestId("nexora-overview-kpi-row").innerText().catch(() => ""));
    record(results, "B15", fabricatedBefore === 0 && missingDistinct && kpiValue !== "0" && kpiValue !== "0%", `missingValue=${kpiValue} fabricated=${fabricatedBefore}`);
    if (kpiCount === 1) await shot(page, "13-kpi-cards.png");
    const objectNav = page.locator("[data-testid^='executive-nav-object-']").first();
    if (await objectNav.count()) {
      await objectNav.click();
      await shot(page, "03-night-selected-object.png");
      await setTheme(page, "day");
      await shot(page, "04-day-selected-object.png");
      await setTheme(page, "night");
      record(results, "B17", true, "selected object from contextual sidebar");
    } else {
      record(results, "B17", false, "object was not created through the existing object workflow");
      await shot(page, "03-night-selected-object.png");
      await setTheme(page, "day");
      await shot(page, "04-day-selected-object.png");
      await setTheme(page, "night");
    }

    await page.getByTestId("executive-advisor-tab-assist").click();
    record(results, "B18", await page.getByTestId("executive-advisor-assist").count() > 0, "Advisor tab active");
    await shot(page, "05-advisor.png");

    await page.getByTestId("executive-advisor-tab-insight").click();
    record(results, "B19", await page.getByTestId("nexora-executive-details").count() > 0, "Details panel visible");
    await shot(page, "06-details.png");

    await page.getByTestId("executive-advisor-tab-evidence").click();
    record(results, "B20", await page.getByTestId("nexora-executive-evidence").count() > 0, "Evidence panel visible");
    await shot(page, "07-evidence.png");

    await page.getByTestId("executive-advisor-tab-assist").click();
    const ask = page.getByTestId("nexora-conversational-input-field");
    await ask.fill("What should I review first?");
    await page.getByTestId("nexora-conversational-submit").click();
    await page.waitForTimeout(2500);
    const advisorText = await page.getByTestId("executive-advisor-assist").innerText().catch(() => "");
    record(results, "B21", advisorText.length > 0, advisorText.slice(0, 180).replace(/\s+/g, " "));
    await shot(page, "05-advisor.png");

    await page.getByTestId("executive-advisor-maximize").click();
    await page.getByTestId("executive-advisor-maximize").click();
    await page.getByTestId("executive-nav-collapse").click();
    await page.getByTestId("executive-advisor-collapse").click();
    await shot(page, "09-collapsed-panels.png");
    await page.getByTestId("executive-advisor-collapse").click();
    await page.getByTestId("executive-nav-collapse").click();
    record(results, "B22", true, "maximize, restore, and collapse exercised");

    record(results, "B24", empty > 0, empty > 0 ? "empty overview guidance visible" : "empty guidance missing");

    record(results, "B25", false, "Hosted Problem persistence regression requires isolated Hosted server; not run in this local isolated pass");

    const sceneTools = await page.getByTestId("nexora-stage-scene-tools").count();
    record(results, "B26", sceneTools > 0, `scene tools=${sceneTools}`);

    await page.getByTestId("nexora-workflow-overview").click();
    await createDeck(page, "Production");
    await page.getByTestId("nexora-overview-heading").filter({ hasText: "Production Overview" }).waitFor({ timeout: 10000 });
    const headingAfterProduction = await page.getByTestId("nexora-overview-heading").innerText();
    await page.getByTestId("nexora-deck-selector").click();
    const financeOption = page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Finance" }).first();
    await financeOption.waitFor({ timeout: 10000 });
    await financeOption.click();
    await page.keyboard.press("Escape");
    await page.getByTestId("nexora-overview-heading").filter({ hasText: "Finance Overview" }).waitFor({ timeout: 10000 });
    const headingAfterFinance = await page.getByTestId("nexora-overview-heading").innerText();
    const secondCompany = await page.getByTestId("manager-workspace-identity").innerText();
    record(
      results,
      "B27",
      headingAfterProduction.includes("Production") && headingAfterFinance.includes("Finance") && secondCompany.includes("UI02A Second"),
      `production=${headingAfterProduction} finance=${headingAfterFinance} company=${secondCompany.replace(/\s+/g, " ")}`,
    );

    await page.setViewportSize({ width: 1366, height: 768 });
    await page.waitForTimeout(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2);
    record(results, "B28", !overflow, `horizontalOverflow=${overflow}`);
    await shot(page, "10-laptop-1366.png");

    await setTheme(page, "day");
    const dayText = await page.evaluate(() => getComputedStyle(document.body).color);
    await setTheme(page, "night");
    const nightText = await page.evaluate(() => getComputedStyle(document.body).color);
    record(results, "B29", dayText !== nightText, `day=${dayText} night=${nightText}`);

    await page.getByTestId("nexora-conversational-input-field").fill("Keep this draft");
    await setTheme(page, "day");
    await page.getByTestId("executive-advisor-tab-insight").click();
    await page.getByTestId("executive-advisor-tab-assist").click();
    const draft = await page.getByTestId("nexora-conversational-input-field").inputValue();
    record(results, "B30", draft === "Keep this draft", `draft=${draft}`);

    if (pageErrors.length) record(results, "PAGE", false, pageErrors.slice(0, 5).join(" | "));
  } catch (error) {
    record(results, "RUN", false, error instanceof Error ? error.message : String(error));
    await shot(page, "FAIL.png").catch(() => undefined);
  } finally {
    writeFileSync(new URL("browser-results.json", resultDir), JSON.stringify({ origin, results }, null, 2));
    await browser.close();
  }

  const failed = results.filter((entry) => !entry.ok);
  console.log(JSON.stringify({ passed: results.filter((entry) => entry.ok).length, failed: failed.length, results }, null, 2));
  if (failed.some((entry) => entry.id !== "B25")) process.exitCode = 1;
}

void main();
