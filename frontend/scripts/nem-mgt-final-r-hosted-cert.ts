/**
 * NEM-MGT-FINAL-R isolated Hosted certification.
 * Synthetic sign-in. Independent Chrome profiles. Does not use port 3000.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_FINAL_R_HOSTED_ORIGIN ?? "http://127.0.0.1:3080";
const root = new URL("../artifacts/executive-master/NEM-MGT-FINAL-R/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);
const baselineCsv = readFileSync(new URL("fixtures/deliveries-baseline.csv", root), "utf8");
const evaluationCsv = readFileSync(new URL("fixtures/deliveries-evaluation.csv", root), "utf8");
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

async function importCsvApi(page: Page, workspaceId: string, fileName: string, csvText: string): Promise<string> {
  const pending = await page.request.post(`${origin}/api/nexora/workspaces/${workspaceId}/data/pending`, {
    data: { fileName, csvText },
  });
  const pendingBody = await pending.json() as {
    pendingId?: string;
    prepared?: { mapping?: { mappings?: Array<Record<string, unknown>>; readyForValidation?: boolean } };
  };
  const mapping = pendingBody.prepared?.mapping;
  if (mapping?.mappings) {
    mapping.mappings = mapping.mappings.map((entry) => ({ ...entry, confirmed: true, ignored: false }));
    mapping.readyForValidation = true;
  }
  const accepted = await page.request.post(`${origin}/api/nexora/workspaces/${workspaceId}/data/pending/${pendingBody.pendingId}/accept`, {
    data: { mapping },
  });
  const acceptedBody = await accepted.json() as { sources?: Array<{ sourceContextId?: string; fileName?: string }> };
  const sourceId = acceptedBody.sources?.find((source) => source.fileName === fileName)?.sourceContextId ?? acceptedBody.sources?.[0]?.sourceContextId;
  if (!accepted.ok() || !sourceId) throw new Error(`csv accept ${accepted.status()} ${JSON.stringify(acceptedBody)}`);
  return sourceId;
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
  await page.getByTestId("nexora-executive-details").waitFor({ timeout: 30000 });
}

async function management(page: Page, workspaceId: string) {
  const response = await page.request.get(`${origin}/api/nexora/workspaces/${workspaceId}/management`);
  return { status: response.status(), body: await response.json() as Record<string, unknown> };
}

async function deckIdByName(page: Page, workspaceId: string, name: string): Promise<string> {
  const response = await page.request.get(`${origin}/api/nexora/workspaces/${workspaceId}/decks`);
  const body = await response.json() as { decks?: Array<{ deckId: string; name: string }> };
  const deck = body.decks?.find((entry) => entry.name === name);
  if (!deck) throw new Error(`deck missing ${name}`);
  return deck.deckId;
}

async function associateProduction(page: Page, fileName: string): Promise<void> {
  await inspectProduction(page);
  const mapping = page.getByTestId("nexora-org-dataset-mapping");
  await mapping.waitFor({ timeout: 15000 });
  if ((await mapping.getAttribute("open")) == null) await mapping.locator("summary").click();
  await page.getByTestId("nexora-org-link-object").selectOption({ label: "Production" });
  const dataset = page.getByTestId("nexora-org-link-dataset");
  await page.waitForFunction((name) => {
    const select = document.querySelector("[data-testid='nexora-org-link-dataset']");
    return select instanceof HTMLSelectElement && [...select.options].some((option) => option.textContent?.includes(name));
  }, fileName, { timeout: 20000 });
  const options = await dataset.locator("option").allTextContents();
  const match = options.find((entry) => entry.includes(fileName));
  if (!match) throw new Error(`dataset option missing ${fileName}`);
  await dataset.selectOption({ label: match });
  await page.getByTestId("nexora-org-link-key-column").selectOption("Product");
  await settle(page, 400);
  await page.getByTestId("nexora-org-link-source-key").selectOption("Production");
  await page.getByTestId("nexora-org-link-preview").click();
  await page.getByTestId("nexora-org-link-preview-result").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-org-link-approve").click();
  await settle(page, 800);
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
    const companyName = `FINAL-R Hosted Certification ${Date.now()}`;
    const workspaceId = await createCompany(pageA, companyName);
    await createDeck(pageA, "Production Deck", "Improve On-Time Delivery Performance.");
    const deckId = await deckIdByName(pageA, workspaceId, "Production Deck");
    await createObject(pageA);
    const baselineSourceId = await importCsvApi(pageA, workspaceId, "deliveries-baseline.csv", baselineCsv);
    await pageA.request.post(`${origin}/api/nexora/workspaces/${workspaceId}/decks/${deckId}/datasets`, { data: { sourceId: baselineSourceId } });
    await pageA.reload({ waitUntil: "domcontentloaded" });
    await pageA.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await associateProduction(pageA, "deliveries-baseline.csv");
    await inspectProduction(pageA);
    const check = pageA.getByTestId(`nexora-org-kpi-check-${DELIVERY}`);
    await check.waitFor({ timeout: 15000 });
    if (!(await check.isChecked())) await check.check();
    await pageA.getByTestId("nexora-org-kpi-save").click();
    await pageA.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).waitFor({ timeout: 15000 });
    await pageA.getByText("Saved KPI selection").waitFor({ timeout: 15000 });
    await pageA.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption("KPI");
    await pageA.getByTestId(`nexora-indicator-criticality-goal-${DELIVERY}`).selectOption("HIGH");
    await pageA.getByTestId(`nexora-indicator-target-goal-${DELIVERY}`).fill("95");
    await pageA.getByTestId(`nexora-indicator-frequency-goal-${DELIVERY}`).selectOption("WEEKLY");
    await pageA.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
    await pageA.getByText("Approved goal relationship").waitFor({ timeout: 15000 });
    await settle(pageA, 400);
    await pageA.getByTestId("executive-nav-goals").click();
    await pageA.getByTestId("nexora-goals-create-name").fill("Report Monthly Delivery Results.");
    await pageA.getByTestId("nexora-goals-create").click();
    await settle(pageA, 600);
    await inspectProduction(pageA);
    const goalSelect = pageA.getByTestId("nexora-goal-kpi-choice");
    if (await goalSelect.count()) {
      const options = await goalSelect.locator("option").allTextContents();
      const match = options.find((entry) => /Report Monthly Delivery/.test(entry));
      if (match) await goalSelect.selectOption({ label: match });
    }
    await pageA.getByTestId(`nexora-indicator-classification-goal-${DELIVERY}`).selectOption("RI");
    await pageA.getByTestId(`nexora-indicator-criticality-goal-${DELIVERY}`).selectOption("MEDIUM");
    await pageA.getByTestId(`nexora-indicator-frequency-goal-${DELIVERY}`).selectOption("MONTHLY");
    await pageA.getByTestId(`nexora-goal-kpi-approve-${DELIVERY}`).click();
    await pageA.getByText("Approved goal relationship").waitFor({ timeout: 15000 });
    await settle(pageA, 400);
    await pageA.getByTestId("executive-nav-goals").click();
    await pageA.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Improve On-Time Delivery Performance." }).first().click();
    await pageA.getByTestId("nexora-workflow-problem").click();
    await pageA.getByTestId("nexora-problem-create-open").click();
    await pageA.getByTestId("nexora-problem-create-title").fill("Delivery performance below the approved target.");
    await pageA.getByTestId("nexora-problem-create-statement").fill("On-Time Delivery Rate is below the approved 95% target.");
    await pageA.getByTestId("nexora-problem-create-object").selectOption({ label: "Production" });
    const kpiOptions = await pageA.getByTestId("nexora-problem-create-kpi").locator("option").allTextContents();
    const kpiMatch = kpiOptions.find((entry) => /On-Time Delivery/.test(entry));
    if (kpiMatch) await pageA.getByTestId("nexora-problem-create-kpi").selectOption({ label: kpiMatch });
    const goalOptions = await pageA.getByTestId("nexora-problem-create-goal").locator("option").allTextContents();
    const hostedGoalMatch = goalOptions.find((entry) => /Improve On-Time Delivery/.test(entry));
    if (hostedGoalMatch) await pageA.getByTestId("nexora-problem-create-goal").selectOption({ label: hostedGoalMatch });
    await pageA.getByTestId("nexora-problem-create-save").click();
    await pageA.getByTestId("nexora-problem-details").waitFor({ timeout: 15000 });
    if (await pageA.getByTestId("nexora-problem-confirm").count()) await pageA.getByTestId("nexora-problem-confirm").click();
    await settle(pageA, 600);
    await pageA.getByTestId("nexora-workflow-overview").click();
    await pageA.getByTestId("nexora-stage-view-causal").click();
    await pageA.getByTestId("executive-advisor-tab-insight").click().catch(() => undefined);
    await pageA.getByTestId("nexora-causal-title").fill("Delivery investigation");
    await pageA.getByTestId("nexora-causal-problem-input").fill("Why is delivery below the approved target?");
    const problemLink = pageA.getByTestId("nexora-causal-problem-link");
    const problemLinkOptions = await problemLink.locator("option").allTextContents();
    const problemLinkMatch = problemLinkOptions.find((entry) => /Delivery performance below the approved target/.test(entry));
    if (problemLinkMatch) await problemLink.selectOption({ label: problemLinkMatch });
    await pageA.getByTestId("nexora-causal-create").click();
    await settle(pageA, 600);

    await pageA.getByTestId("nexora-workflow-analyze").click();
    await settle(pageA, 400);
    await pageA.getByTestId("nexora-management-analyze-question").filter({ hasText: "late deliveries" }).click();
    await settle(pageA, 1500);
    await pageA.getByTestId("nexora-management-analyze-save").click();
    await pageA.getByTestId("nexora-management-analyze-save-message").waitFor({ timeout: 15000 }).catch(() => undefined);
    await settle(pageA, 800);
    const hostedSaved = await pageA.getByTestId("nexora-management-analyze-saved").innerText().catch(() => "");
    record(results, "FR-B-hosted-save", /Line A/.test(hostedSaved) && /57\.69/.test(hostedSaved), hostedSaved.slice(0, 300));

    await pageA.getByTestId("nexora-workflow-decision").click();
    await pageA.getByTestId("nexora-decision-scenario-name").fill("Improve machine availability");
    await pageA.getByTestId("nexora-decision-scenario-description").fill("Expected On-Time Delivery Rate 96%.");
    const goals = await pageA.getByTestId("nexora-decision-scenario-goal").locator("option").allTextContents();
    const goalMatch = goals.find((entry) => /Improve On-Time Delivery/.test(entry));
    if (goalMatch) await pageA.getByTestId("nexora-decision-scenario-goal").selectOption({ label: goalMatch });
    await pageA.getByTestId("nexora-decision-scenario-create").click();
    await settle(pageA, 700);
    await pageA.getByTestId("nexora-decision-scenario-name").fill("Improve production scheduling");
    await pageA.getByTestId("nexora-decision-scenario-description").fill("Alternative scheduling Scenario.");
    if (goalMatch) await pageA.getByTestId("nexora-decision-scenario-goal").selectOption({ label: goalMatch });
    await pageA.getByTestId("nexora-decision-scenario-create").click();
    await settle(pageA, 700);
    await pageA.getByTestId("nexora-decision-name").fill("Select machine availability");
    await pageA.getByTestId("nexora-decision-rationale").fill("Machine availability is the selected intervention.");
    const scenarios = await pageA.getByTestId("nexora-decision-scenario").locator("option").allTextContents();
    const scenarioMatch = scenarios.find((entry) => /Improve machine availability/.test(entry));
    if (scenarioMatch) await pageA.getByTestId("nexora-decision-scenario").selectOption({ label: scenarioMatch });
    await pageA.getByTestId("nexora-decision-create").click();
    await settle(pageA, 700);
    const proposed = await pageA.getByTestId("nexora-decision-approval-target").locator("option").allTextContents();
    const proposedMatch = proposed.find((entry) => /Select machine availability/.test(entry));
    if (proposedMatch) await pageA.getByTestId("nexora-decision-approval-target").selectOption({ label: proposedMatch });
    await pageA.getByTestId("nexora-decision-approve").click();
    await settle(pageA, 800);
    const hostedMemory = await pageA.getByTestId("nexora-decision-memory-detail").innerText().catch(() => "");
    record(results, "FR-A-hosted", /dev:user_a/.test(hostedMemory) && /80/.test(hostedMemory), hostedMemory.slice(0, 400));
    await pageA.getByTestId("nexora-decision-plan-name").fill("Availability recovery plan");
    const decisions = await pageA.getByTestId("nexora-decision-plan-decision").locator("option").allTextContents();
    const decisionMatch = decisions.find((entry) => /Select machine availability/.test(entry));
    if (decisionMatch) await pageA.getByTestId("nexora-decision-plan-decision").selectOption({ label: decisionMatch });
    await pageA.getByTestId("nexora-decision-plan-object").selectOption({ label: "Production" });
    await pageA.getByTestId("nexora-decision-plan-create").click();
    await settle(pageA, 800);
    await pageA.getByTestId("nexora-workflow-execution").click();
    await pageA.getByTestId("nexora-management-execution").waitFor({ timeout: 15000 });
    await pageA.locator("[data-testid^='nexora-execution-plan-plan:']").first().click();
    await pageA.getByTestId("nexora-execution-authorize").click();
    await settle(pageA, 500);
    await pageA.getByTestId("nexora-execution-start").click();
    await settle(pageA, 400);
    const titles = ["Inspect machines", "Replace worn parts", "Retrain operators", "Review schedule"];
    for (const title of titles) {
      await pageA.getByTestId("nexora-action-title").fill(title);
      await pageA.getByTestId("nexora-action-object").selectOption({ label: "Production" });
      await pageA.getByTestId("nexora-action-create").click();
      await settle(pageA, 500);
    }
    const actionCards = pageA.locator("[data-testid^='nexora-action-act:']");
    for (let index = 0; index < 3; index += 1) {
      const id = (await actionCards.nth(index).getAttribute("data-testid"))?.replace("nexora-action-", "") ?? "";
      await pageA.getByTestId(`nexora-action-in_progress-${id}`).click();
      await settle(pageA, 400);
      await pageA.getByTestId(`nexora-action-completed-${id}`).click();
      await settle(pageA, 400);
    }
    const progress75 = await pageA.getByTestId("nexora-execution-progress").innerText();
    record(results, "FR-F-75", /75%/.test(progress75), progress75);
    await pageA.reload({ waitUntil: "domcontentloaded" });
    await pageA.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await pageA.getByTestId("nexora-deck-selector").click();
    await pageA.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await pageA.getByTestId("nexora-workflow-execution").click();
    const progressRefresh = await pageA.getByTestId("nexora-execution-progress").innerText();
    record(results, "FR-F-refresh", /75%/.test(progressRefresh), progressRefresh);
    const contextProgress = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const pageProgress = await contextProgress.newPage();
    await signIn(pageProgress, "user_a");
    await pageProgress.getByTestId("manager-workspace-identity").click();
    await pageProgress.getByText(companyName).first().click();
    await pageProgress.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor({ timeout: 20000 });
    await pageProgress.reload({ waitUntil: "domcontentloaded" });
    await pageProgress.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await pageProgress.getByTestId("nexora-deck-selector").click();
    await pageProgress.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await pageProgress.getByTestId("nexora-workflow-execution").click();
    const independentProgress = await pageProgress.getByTestId("nexora-execution-progress").innerText().catch(() => "");
    record(results, "FR-F-independent-75", /75%/.test(independentProgress), independentProgress);
    await contextProgress.close();
    await pageA.getByTestId("nexora-workflow-execution").click();
    const remainingCards = pageA.locator("[data-testid^='nexora-action-act:']");
    const remainingId = (await remainingCards.nth(3).getAttribute("data-testid"))?.replace("nexora-action-", "") ?? "";
    await pageA.getByTestId(`nexora-action-in_progress-${remainingId}`).click();
    await settle(pageA, 300);
    await pageA.getByTestId(`nexora-action-completed-${remainingId}`).click();
    await settle(pageA, 400);
    await pageA.getByTestId("nexora-execution-complete").click();
    await settle(pageA, 500);
    const progress100 = await pageA.getByTestId("nexora-execution-progress").innerText();
    record(results, "FR-F-100", /100%/.test(progress100), progress100);
    const evaluationSourceId = await importCsvApi(pageA, workspaceId, "deliveries-evaluation.csv", evaluationCsv);
    await pageA.request.post(`${origin}/api/nexora/workspaces/${workspaceId}/decks/${deckId}/datasets`, { data: { sourceId: evaluationSourceId } });
    await pageA.reload({ waitUntil: "domcontentloaded" });
    await pageA.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await associateProduction(pageA, "deliveries-evaluation.csv");
    await pageA.getByTestId("nexora-workflow-execution").click();
    await pageA.getByTestId("nexora-result-record").click();
    await settle(pageA, 800);

    const saved = await management(pageA, workspaceId);
    const actions = (saved.body.actions as { actions?: unknown[] } | undefined)?.actions ?? [];
    const storedResults = (saved.body.results as { results?: unknown[] } | undefined)?.results ?? [];
    const savedProblems = JSON.stringify(saved.body.problems ?? {});
    const savedDomain = JSON.stringify(saved.body.decisionDomain ?? {});
    const savedAnalyses = (saved.body.analyses as { analyses?: unknown[] } | undefined)?.analyses ?? [];
    record(results, "S-server", saved.status === 200 && actions.length >= 4 && storedResults.length > 0 && savedAnalyses.length > 0 && /dev:user_a/.test(savedDomain) && /Delivery performance below the approved target/.test(savedProblems) && /Select machine availability/.test(savedDomain) && /Improve production scheduling/.test(savedDomain), JSON.stringify({ status: saved.status, actions: actions.length, results: storedResults.length, analyses: savedAnalyses.length }));
    await pageA.screenshot({ path: new URL("hosted-execution.png", shotDir).pathname });

    const contextB = await browser.newContext({ viewport: { width: 1600, height: 900 } });
    const pageB = await contextB.newPage();
    await signIn(pageB, "user_a");
    await pageB.getByTestId("manager-workspace-identity").click();
    await pageB.getByText(companyName).first().click();
    await pageB.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor({ timeout: 20000 });
    await pageB.reload({ waitUntil: "domcontentloaded" });
    await pageB.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await pageB.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor({ timeout: 20000 });
    await pageB.getByTestId("nexora-deck-selector").click();
    await pageB.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await pageB.getByTestId("nexora-deck-selector").filter({ hasText: "Production Deck" }).waitFor({ timeout: 15000 });
    await pageB.getByTestId("executive-nav-goals").click();
    await pageB.getByTestId("nexora-executive-goals").waitFor({ timeout: 20000 });
    const goalsText = await pageB.getByTestId("nexora-executive-goals").innerText();
    if (!/Improve On-Time Delivery Performance/.test(goalsText) || !/Report Monthly Delivery Results/.test(goalsText)) {
      await pageB.screenshot({ path: new URL("hosted-independent-FAIL.png", shotDir).pathname });
      throw new Error(`independent goals missing: ${goalsText.slice(0, 400)}`);
    }
    const restored = await management(pageB, workspaceId);
    const restoredActions = (restored.body.actions as { actions?: unknown[] } | undefined)?.actions ?? [];
    const restoredResults = (restored.body.results as { results?: unknown[] } | undefined)?.results ?? [];
    const restoredDomain = JSON.stringify(restored.body.decisionDomain ?? {});
    const restoredProblems = JSON.stringify(restored.body.problems ?? {});
    const restoredAnalyses = (restored.body.analyses as { analyses?: unknown[] } | undefined)?.analyses ?? [];
    record(results, "S-independent", restored.status === 200 && restoredActions.length >= 4 && restoredResults.length > 0 && restoredAnalyses.length > 0 && /dev:user_a/.test(restoredDomain) && /Report Monthly Delivery Results/.test(restoredDomain) && /Delivery performance below the approved target/.test(restoredProblems), JSON.stringify({ actions: restoredActions.length, results: restoredResults.length, analyses: restoredAnalyses.length }));
    await pageB.getByTestId("nexora-workflow-overview").click();
    await pageB.getByTestId("nexora-workflow-decision").click();
    await pageB.getByTestId("nexora-decision-memory").waitFor({ timeout: 15000 });
    await pageB.getByText("Select machine availability").first().waitFor({ timeout: 20000 }).catch(() => undefined);
    const memory = await pageB.getByTestId("nexora-decision-memory").innerText().catch(() => "");
    const independentDetail = await pageB.getByTestId("nexora-decision-memory-detail").innerText().catch(() => memory);
    record(results, "S-memory", /Select machine availability/.test(memory) && /Machine availability is the selected intervention/.test(memory) && /Improve production scheduling/.test(memory) && /dev:user_a/.test(independentDetail) && /80/.test(independentDetail), `${memory.slice(0, 250)} | ${independentDetail.slice(0, 250)}`);
    await pageB.getByTestId("nexora-workflow-execution").click();
    const execution = await pageB.getByTestId("nexora-management-execution").innerText().catch(() => "");
    record(results, "S-execution", /Inspect machines/.test(execution) && /Review schedule/.test(execution) && /Actual/.test(execution) && /100%/.test(execution), execution.slice(0, 400));
    await pageB.getByTestId("executive-nav-goals").click();
    await pageB.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Improve On-Time Delivery Performance." }).first().click();
    await pageB.getByTestId("executive-nav-journal").click();
    await pageB.getByTestId("nexora-management-timeline").waitFor({ timeout: 15000 });
    const timeline = await pageB.getByTestId("nexora-management-timeline").innerText().catch(() => "");
    record(results, "S-timeline", /GOAL CREATED|DECISION APPROVED|PROBLEM/.test(timeline), timeline.slice(0, 300));
    await contextB.close();

    const isolationWorkspace = await createCompany(pageA, `MGT-04 Isolation ${Date.now()}`);
    const isolated = await management(pageA, isolationWorkspace);
    const isolatedActions = (isolated.body.actions as { actions?: unknown[] } | undefined)?.actions ?? [];
    const isolatedResults = (isolated.body.results as { results?: unknown[] } | undefined)?.results ?? [];
    record(results, "T-workspace", isolated.status === 200 && isolatedActions.length === 0 && isolatedResults.length === 0 && !/Select machine availability/.test(JSON.stringify(isolated.body)), JSON.stringify({ status: isolated.status, actions: isolatedActions.length, results: isolatedResults.length }));

    const contextC = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageC = await contextC.newPage();
    await signIn(pageC, "user_b");
    const denied = await management(pageC, workspaceId);
    const deniedWrite = await pageC.request.put(`${origin}/api/nexora/workspaces/${workspaceId}/management`, {
      data: {
        expectedRevision: 0,
        kpiSelections: [],
        decisionDomain: { nextGoal: 1, nextScenario: 1, nextDecision: 1, nextPlan: 1, nextRelationship: 1, goals: [], scenarios: [], decisions: [], plans: [], relationships: [], handoffReceipts: [] },
        goalRelationships: [],
        problems: { next: 1, nextLink: 1, problems: [], operations: {} },
      },
    });
    record(results, "T-isolation", (denied.status === 404 || denied.status === 403 || denied.status === 401) && (deniedWrite.status() === 404 || deniedWrite.status() === 403 || deniedWrite.status() === 401), `user B get=${denied.status} put=${deniedWrite.status()}`);
    await contextC.close();

    const current = await management(pageA, workspaceId);
    const stale = await pageA.request.put(`${origin}/api/nexora/workspaces/${workspaceId}/management`, {
      data: {
        expectedRevision: 0,
        kpiSelections: current.body.kpiSelections ?? [],
        decisionDomain: current.body.decisionDomain,
        goalRelationships: current.body.goalRelationships ?? [],
        problems: current.body.problems,
        investigations: current.body.investigations,
        actions: current.body.actions,
        results: current.body.results,
        analyses: current.body.analyses,
      },
    });
    const after = await management(pageA, workspaceId);
    const afterActions = (after.body.actions as { actions?: unknown[] } | undefined)?.actions ?? [];
    record(results, "U-conflict", stale.status() === 409 && afterActions.length === actions.length, `stale=${stale.status()} actions=${afterActions.length}`);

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
