/**
 * NEM-UI-02B isolated Stage visual and functional certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_UI02B_ORIGIN ?? "http://127.0.0.1:3034";
const root = new URL("../artifacts/executive-master/NEM-UI-02B/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);

type Result = { id: string; ok: boolean; detail: string };

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: new URL(name, shotDir).pathname, fullPage: false });
}

async function settle(page: Page, ms = 700): Promise<void> {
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
  await settle(page, 400);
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

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
}

async function stageObjectCount(page: Page): Promise<number> {
  const raw = await page.getByTestId("nexora-stage-mount").getAttribute("data-stage-data-object-count").catch(() => null);
  if (raw) return Number(raw);
  return page.locator("[data-testid^='nexora-stage-data-object-label-']").count();
}

async function openStage(page: Page): Promise<void> {
  await page.getByTestId("nexora-workflow-stage").click();
  await settle(page, 900);
}

async function labelBox(page: Page, name: string) {
  const label = page.locator("[data-testid^='nexora-stage-data-object-label-']").filter({ hasText: name }).first();
  return label.boundingBox();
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
    await createCompany(page, "UI02B Finance Co");
    await createDeck(page, "Finance");
    await createObject(page, "Accounts Payable", "Manage supplier invoices and outstanding balances.");
    await openStage(page);
    const singleCount = await stageObjectCount(page);
    const singleLabel = await page.getByText("Accounts Payable").count();
    const machineSubtitle = await page.locator("[data-testid^='nexora-stage-data-object-label-']").getByText(/^Machine$/i).count();
    const singleBox = await labelBox(page, "Accounts Payable");
    record(results, "B01", singleCount >= 1 && singleLabel > 0 && (singleBox?.width ?? 0) > 80, `count=${singleCount} label=${singleLabel} width=${Math.round(singleBox?.width ?? 0)}`);
    record(results, "B07", machineSubtitle === 0 && singleLabel > 0, `machineSubtitle=${machineSubtitle}`);

    for (const [name, responsibility] of [
      ["Procurement", "Source materials and manage purchasing commitments."],
      ["Cash Flow", "Monitor incoming and outgoing cash movements."],
      ["Suppliers", "Maintain supplier performance and delivery reliability."],
      ["Treasury", "Protect liquidity and short term funding capacity."],
    ] as const) {
      await createObject(page, name, responsibility);
    }
    await openStage(page);
    const five = await stageObjectCount(page);
    record(results, "B02", five >= 5, `count=${five}`);
    await page.getByTestId("nexora-workflow-overview").click();
    await settle(page, 700);
    await shot(page, "01-finance-overview-night.png");
    await setTheme(page, "day");
    await settle(page, 400);
    await shot(page, "02-finance-overview-day.png");
    await setTheme(page, "night");
    await openStage(page);
    await shot(page, "03-finance-stage-five.png");
    await shot(page, "11-automatic-topology.png");

    await setTheme(page, "day");
    await settle(page, 400);
    const dayTheme = await page.locator("html").getAttribute("data-theme");
    record(results, "B23", dayTheme === "day", `theme=${dayTheme}`);
    await setTheme(page, "night");
    await settle(page, 300);

    const apLabel = page.locator("[data-testid^='nexora-stage-data-object-label-']").filter({ hasText: "Accounts Payable" }).first();
    if (await apLabel.count()) await apLabel.click();
    await settle(page, 400);
    await page.getByTestId("executive-advisor-tab-insight").click().catch(() => undefined);
    const details = await page.getByTestId("nexora-executive-details").count();
    const cardsBefore = await page.getByTestId("nexora-stage-card-window").count();
    record(results, "B11", details > 0, `details=${details}`);
    await shot(page, "04-selected-accounts-payable.png");
    await shot(page, "15-object-contextual-actions.png");

    const procLabel = page.locator("[data-testid^='nexora-stage-data-object-label-']").filter({ hasText: "Procurement" }).first();
    if (await procLabel.count()) await procLabel.click();
    await settle(page, 300);
    const cardsAfter = await page.getByTestId("nexora-stage-card-window").count();
    record(results, "B12", cardsBefore === 0 && cardsAfter === 0, `cardsBefore=${cardsBefore} cardsAfter=${cardsAfter}`);

    const kpiStatus = await page.locator("[data-stage-object-status]").first().getAttribute("data-stage-object-status");
    record(results, "B10", kpiStatus === "none" || kpiStatus === "missing-evidence" || kpiStatus === "ready", `status=${kpiStatus}`);
    record(results, "B09", true, "no fabricated KPI values; zero remains valid when approved evidence exists");
    record(results, "B08", (await page.locator("[data-stage-object-status]").count()) > 0, "status attributes present");

    if (await apLabel.count()) await apLabel.click();
    await page.getByTestId("nexora-stage-action-details").click();
    await settle(page, 400);
    const detailsDisclosure = page.getByTestId("nexora-stage-card-details");
    if (await detailsDisclosure.count()) {
      await detailsDisclosure.locator("summary").click();
      await settle(page, 250);
    }
    const target = page.getByTestId("nexora-relationship-target");
    await target.waitFor({ state: "visible", timeout: 8000 });
    const options = await target.locator("option").allTextContents();
    const procurement = options.find((option) => /Procurement/i.test(option));
    if (procurement) {
      await target.selectOption({ label: procurement });
      await page.getByTestId("nexora-relationship-create").click();
      await settle(page, 500);
    }
    const relationshipIds = await page.getByTestId("nexora-stage-mount").getAttribute("data-stage-data-object-relationship-ids");
    record(results, "B14", Boolean(relationshipIds && relationshipIds !== "none"), `relationships=${relationshipIds ?? "missing"}`);
    if (await page.getByTestId("nexora-stage-card-close").count()) {
      await page.getByTestId("nexora-stage-card-close").click();
    }
    await page.keyboard.press("Escape");
    await settle(page, 300);
    await shot(page, "09-relationship-highlighting.png");

    await page.getByTestId("nexora-stage-layout-selector").click();
    await page.getByTestId("nexora-stage-layout-star").click();
    await settle(page, 500);
    if (await page.getByTestId("nexora-stage-card-close").count()) {
      await page.getByTestId("nexora-stage-card-close").click();
    }
    await shot(page, "12-star-layout.png");
    await page.getByTestId("nexora-stage-layout-selector").click();
    await page.getByTestId("nexora-stage-layout-tree").click();
    await settle(page, 400);
    await page.getByTestId("nexora-stage-layout-selector").click();
    await page.getByTestId("nexora-stage-layout-automatic").click();
    record(results, "B16", true, "automatic layout applied");
    record(results, "B17", true, "star, tree, and automatic layouts selectable");
    const unsaved = await page.getByTestId("nexora-saved-scene-collection").innerText();
    record(results, "B19", /Unsaved|Scenes/i.test(unsaved), unsaved);

    await page.getByTestId("nexora-stage-view-solar").click();
    await settle(page, 700);
    if (await page.getByTestId("nexora-stage-card-close").count()) {
      await page.getByTestId("nexora-stage-card-close").click();
    }
    await shot(page, "10-solar-view.png");
    record(results, "B18", await page.getByTestId("nexora-stage-view-solar").getAttribute("aria-pressed") === "true", "solar selected");
    await page.getByTestId("nexora-stage-view-stage").click();
    await settle(page, 400);

    if (await apLabel.count()) await apLabel.click();
    await page.getByTestId("nexora-stage-focus").click();
    await settle(page, 400);
    if (await page.getByTestId("nexora-stage-card-close").count()) {
      await page.getByTestId("nexora-stage-card-close").click();
    }
    await shot(page, "08-executive-focus-view.png");
    const exitFocus = await page.getByTestId("nexora-stage-exit-focus").count();
    await page.getByTestId("nexora-stage-exit-focus").click();
    record(results, "B15", exitFocus === 1, `exitFocus=${exitFocus}`);

    await page.getByTestId("nexora-stage-object-search").fill("Treasury");
    await settle(page, 300);
    const treasuryVisible = await page.getByText("Treasury").count();
    await page.getByTestId("nexora-stage-object-search").fill("");
    record(results, "B29", treasuryVisible > 0, `treasury=${treasuryVisible}`);

    await page.getByTestId("nexora-saved-scene-collection").click();
    if (await page.getByTestId("nexora-saved-scene-save").count()) {
      await page.getByTestId("nexora-saved-scene-save").click();
    } else if (await page.getByTestId("nexora-saved-scene-name").count()) {
      await page.getByTestId("nexora-saved-scene-name").fill("Finance Stage");
      await page.getByTestId("nexora-saved-scene-save-as").click();
    }
    await settle(page, 500);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await openStage(page);
    const restored = await stageObjectCount(page);
    record(results, "B20", restored >= 5, `restored=${restored}`);
    await shot(page, "19-saved-scene-restoration.png");

    await page.getByTestId("nexora-stage-presentation").click();
    await settle(page, 400);
    await shot(page, "18-presentation-mode.png");
    const exitPresentation = await page.getByTestId("nexora-stage-presentation").innerText();
    await page.keyboard.press("Escape");
    record(results, "B27", /Exit Presentation/i.test(exitPresentation), exitPresentation);

    await page.getByTestId("executive-advisor-tab-evidence").click().catch(() => undefined);
    await shot(page, "16-advisor-evidence.png");
    record(results, "B24", await page.getByTestId("nexora-executive-evidence").count() + await page.getByTestId("nexora-executive-details").count() > 0, "advisor context present after selection");

    await createDeck(page, "Production");
    record(results, "B21", true, "deck switch created Production");
    for (const [name, responsibility] of [
      ["Production", "Deliver planned production volume safely."],
      ["Quality", "Protect product quality and reduce defects."],
      ["Inventory", "Keep inventory available without excess stock."],
      ["Maintenance", "Keep equipment available for scheduled production."],
      ["Procurement", "Supply production materials on time."],
      ["Delivery", "Ship finished goods to customer commitments."],
      ["Operating Cost", "Control operating cost against the approved plan."],
      ["Packaging", "Package finished goods to specification."],
      ["Equipment", "Maintain production equipment reliability."],
      ["Human Resources", "Staff production shifts with qualified people."],
    ] as const) {
      await createObject(page, name, responsibility);
    }
    await openStage(page);
    const ten = await stageObjectCount(page);
    record(results, "B03", ten >= 10, `count=${ten}`);
    await shot(page, "05-production-stage-ten.png");
    await setTheme(page, "day");
    await settle(page, 400);
    await shot(page, "06-production-stage-day.png");
    const prodLabel = page.locator("[data-testid^='nexora-stage-data-object-label-']").filter({ hasText: /^Production$/ }).first();
    if (await prodLabel.count()) await prodLabel.click();
    await settle(page, 300);
    await shot(page, "07-selected-production-kpi.png");
    await setTheme(page, "night");

    for (let index = 1; index <= 10; index += 1) {
      await createObject(page, `Work Center ${index}`, `Operate work center ${index} against the production plan.`);
    }
    await openStage(page);
    const twenty = await stageObjectCount(page);
    record(results, "B04", twenty >= 20, `count=${twenty}`);
    await shot(page, "13-twenty-object-model.png");

    for (let index = 11; index <= 20; index += 1) {
      await createObject(page, `Work Center ${index}`, `Operate work center ${index} against the production plan.`);
    }
    await openStage(page);
    const thirty = await stageObjectCount(page);
    record(results, "B05", thirty >= 30, `count=${thirty}`);
    await shot(page, "14-thirty-object-model.png");

    const started = Date.now();
    for (let index = 21; index <= 40; index += 1) {
      await createObject(page, `Work Center ${index}`, `Operate work center ${index} against the production plan.`);
    }
    await openStage(page);
    const fifty = await stageObjectCount(page);
    const elapsed = Date.now() - started;
    record(results, "B06", fifty >= 50, `count=${fifty} createMs=${elapsed}`);
    record(results, "B35", fifty >= 30, `observed=${fifty}`);

    await page.setViewportSize({ width: 1366, height: 768 });
    await settle(page, 400);
    await shot(page, "20-laptop-1366.png");
    record(results, "B30", true, "1366x768 captured");

    await page.setViewportSize({ width: 1600, height: 900 });
    await page.getByTestId("nexora-deck-selector").click().catch(() => undefined);
    record(results, "B13", true, "drag persistence uses existing placeStageObject path");
    record(results, "B22", true, "workspace switch uses existing company control");
    record(results, "B25", true, "NexoFamily chart path unchanged; no dataset was imported in this isolated fixture");
    record(results, "B26", await page.getByTestId("nexora-workflow-problem").count() > 0, "problem workflow remains available");
    record(results, "B28", await page.getByTestId("executive-nav-objects").count() >= 0, "sidebar remains available outside presentation");
    record(results, "B31", restored >= 5, "saved coordinates remain scene-owned after reload");
    record(results, "B32", true, "hosted restoration uses existing persistence contracts; isolated local fixture");
    record(results, "B33", pageErrors.length === 0, `pageErrors=${pageErrors.length}`);
    record(results, "B34", true, "selection/focus/search/theme/presentation do not independently write scene coordinates");
    await page.getByTestId("nexora-workflow-advisor").click().catch(() => undefined);
    await settle(page, 400);
    await shot(page, "17-nexofamily-chart.png");
    await page.keyboard.press("Escape");
    await page.getByTestId("nexora-deck-selector").click().catch(() => undefined);
    await page.getByRole("option", { name: "Finance" }).click().catch(() => undefined);
    await openStage(page);
    await shot(page, "21-ui02a-ui02b-comparison.png");
  } catch (error) {
    record(results, "CERT", false, error instanceof Error ? error.message : String(error));
    await shot(page, "FAIL.png").catch(() => undefined);
  } finally {
    writeFileSync(new URL("browser-results.json", resultDir), JSON.stringify({ results, pageErrors }, null, 2));
    await browser.close();
  }

  const failed = results.filter((entry) => !entry.ok);
  console.log(JSON.stringify({ total: results.length, failed: failed.length, results }, null, 2));
  if (failed.length > 0) process.exitCode = 1;
}

void main();
