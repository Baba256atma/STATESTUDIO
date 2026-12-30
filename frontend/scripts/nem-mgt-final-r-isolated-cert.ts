/**
 * NEM-MGT-FINAL-R isolated Local Executive certification.
 * Isolated origin only. Does not use the manager application on port 3000.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Page } from "playwright";

const origin = process.env.NEM_FINAL_R_ORIGIN ?? "http://127.0.0.1:3079";
const root = new URL("../artifacts/executive-master/NEM-MGT-FINAL-R/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);
const baselineCsv = new URL("fixtures/deliveries-baseline.csv", root).pathname;
const evaluationCsv = new URL("fixtures/deliveries-evaluation.csv", root).pathname;
const DELIVERY = "kpi.shipping.on-time-rate";

type Result = { id: string; ok: boolean; detail: string };

function record(results: Result[], id: string, ok: boolean, detail: string): void {
  results.push({ id, ok, detail });
}

function isoDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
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
  await page.getByTestId("nexora-details-management-subject").filter({ hasText: name }).waitFor({ timeout: 15000 });
}

async function selectGoal(page: Page, name: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-goals").click();
  await page.getByTestId("nexora-executive-goals").waitFor({ timeout: 15000 });
  await page.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: name }).first().click();
  await settle(page, 400);
}

async function confirmCsvMeanings(page: Page): Promise<void> {
  await page.getByTestId("nexora-csv-understanding-summary").waitFor({ timeout: 20000 });
  const unresolved = page.getByTestId("nexora-csv-needs-clarification");
  if (!(await unresolved.count())) return;
  const columns = page.getByTestId("nexora-csv-columns");
  if (await columns.count()) await columns.locator("summary").click();
  const mappings: Array<[string, string]> = [
    ["Date", "Date"],
    ["Product", "Product"],
    ["On-Time Deliveries", "On-Time Deliveries"],
    ["Total Deliveries", "Total Deliveries"],
  ];
  for (const [column, label] of mappings) {
    if (await page.getByTestId(`nexora-csv-change-meaning-${column}`).count()) continue;
    const select = page.getByLabel(`Map ${column}`);
    if (await select.count()) await select.selectOption({ label });
  }
}

async function importCsvUi(page: Page, csvPath: string): Promise<boolean> {
  try {
    await page.keyboard.press("Escape");
    await page.getByTestId("executive-nav-data").click();
    await page.getByTestId("nexora-rdi2-data-explorer").waitFor({ timeout: 15000 });
    await page.getByTestId("nexora-rdi2-add-data").click();
    await page.getByRole("button", { name: /Upload File/i }).click();
    const input = page.getByTestId("nexora-csv-file-input");
    await input.waitFor({ state: "attached", timeout: 15000 });
    await input.setInputFiles(csvPath);
    await confirmCsvMeanings(page);
    const validate = page.getByRole("button", { name: "Validate Import" });
    if (await validate.count()) {
      await validate.waitFor({ timeout: 20000 });
      await validate.scrollIntoViewIfNeeded();
      await validate.click();
    }
    const use = page.getByTestId("nexora-csv-use-this-data");
    await use.waitFor({ timeout: 20000 });
    await use.scrollIntoViewIfNeeded();
    await use.click();
    await page.getByTestId("nexora-csv-use-this-data").waitFor({ state: "hidden", timeout: 20000 }).catch(() => undefined);
    await settle(page, 800);
    await assignImportedDatasetToDeck(page, csvPath.split("/").pop() ?? csvPath);
    return true;
  } catch (error) {
    await page.screenshot({ path: new URL("local-import-FAIL.png", shotDir).pathname }).catch(() => undefined);
    await page.keyboard.press("Escape").catch(() => undefined);
    console.error("CSV import failed", error);
    return false;
  }
}

async function assignImportedDatasetToDeck(page: Page, fileName: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-nav-data").click();
  await page.getByTestId("nexora-rdi2-data-explorer").waitFor({ timeout: 15000 });
  const source = page.locator(`[data-source-filename="${fileName}"]`).first();
  await source.waitFor({ timeout: 15000 });
  if ((await source.getAttribute("data-deck-assigned")) === "true") return;
  const assign = page.getByRole("button", { name: "Assign to deck" });
  await assign.first().waitFor({ timeout: 10000 });
  await assign.first().click();
  await page.locator(`[data-source-filename="${fileName}"][data-deck-assigned="true"]`).first().waitFor({ timeout: 15000 });
}

async function associateProduction(page: Page, fileName: string): Promise<void> {
  await inspectObject(page, "Production");
  const mapping = page.getByTestId("nexora-org-dataset-mapping");
  await mapping.waitFor({ timeout: 15000 });
  if ((await mapping.getAttribute("open")) == null) await mapping.locator("summary").click();
  await page.getByTestId("nexora-org-link-object").selectOption({ label: "Production" });
  const dataset = page.getByTestId("nexora-org-link-dataset");
  await dataset.waitFor({ timeout: 15000 });
  await page.waitForFunction((name) => {
    const select = document.querySelector("[data-testid='nexora-org-link-dataset']");
    return select instanceof HTMLSelectElement && [...select.options].some((option) => option.textContent?.includes(name));
  }, fileName, { timeout: 20000 });
  const options = await dataset.locator("option").allTextContents();
  const match = options.find((entry) => entry.includes(fileName));
  if (!match) throw new Error(`dataset option missing ${fileName}: ${options.join(" | ")}`);
  await dataset.selectOption({ label: match });
  await page.getByTestId("nexora-org-link-key-column").selectOption("Product");
  await settle(page, 400);
  await page.getByTestId("nexora-org-link-source-key").selectOption("Production");
  await page.getByTestId("nexora-org-link-preview").click();
  await page.getByTestId("nexora-org-link-preview-result").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-org-link-approve").click();
  await settle(page, 800);
}

async function approveGoalIndicator(page: Page, goalName: string, classification: "KPI" | "RI"): Promise<void> {
  await inspectObject(page, "Production");
  const check = page.getByTestId(`nexora-org-kpi-check-${DELIVERY}`);
  await check.waitFor({ timeout: 15000 });
  if (!(await check.isChecked())) await check.check();
  await page.getByTestId("nexora-org-kpi-save").click();
  await page.getByTestId(`nexora-org-kpi-approved-${DELIVERY}`).waitFor({ timeout: 15000 });
  const goalSelect = page.getByTestId("nexora-goal-kpi-choice");
  if (await goalSelect.count()) {
    const options = await goalSelect.locator("option").allTextContents();
    const match = options.find((entry) => entry.includes(goalName));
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
  await page.getByTestId("nexora-conversational-messages").getByText(question, { exact: false }).last().waitFor({ timeout: 15000 });
  await settle(page, 1200);
  const transcript = await page.getByTestId("nexora-conversational-messages").innerText();
  return transcript.split(/NEXORA/).at(-1) ?? transcript;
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
    const companyName = `FINAL-R Local Certification ${Date.now()}`;
    await createCompany(page, companyName);
    await createDeck(page, "Production Deck", "Improve On-Time Delivery Performance.");
    await createObject(page, "Production");

    const imported = await importCsvUi(page, baselineCsv);
    record(results, "A-import", imported, imported ? "baseline CSV imported" : "CSV import failed");
    if (!imported) throw new Error("baseline CSV import failed");
    await associateProduction(page, "deliveries-baseline.csv");
    await approveGoalIndicator(page, "Improve On-Time Delivery Performance.", "KPI");
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await openDetails(page);
    const goalDetails = await page.getByTestId("nexora-executive-details").innerText();
    record(results, "A-goal-kpi", /KPI/.test(goalDetails) && /80/.test(goalDetails), goalDetails.slice(0, 500));
    await page.screenshot({ path: new URL("local-goal-a.png", shotDir).pathname });

    await page.getByTestId("executive-nav-goals").click();
    await page.getByTestId("nexora-goals-create-name").fill("Report Monthly Delivery Results.");
    await page.getByTestId("nexora-goals-create").click();
    await settle(page, 600);
    await approveGoalIndicator(page, "Report Monthly Delivery Results.", "RI");
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await openDetails(page);
    const detailsA = await page.getByTestId("nexora-executive-details").innerText();
    await selectGoal(page, "Report Monthly Delivery Results.");
    await openDetails(page);
    const detailsB = await page.getByTestId("nexora-executive-details").innerText();
    await inspectObject(page, "Production");
    const objectDetails = await page.getByTestId("nexora-executive-details").innerText();
    record(results, "B-goal-a-kpi", /KPI/.test(detailsA) && /Goal assignment/.test(detailsA), detailsA.slice(0, 400));
    record(results, "B-goal-b-ri", /RI/.test(detailsB) && !/classified as KPI/.test(detailsB), detailsB.slice(0, 400));
    record(results, "B-object-scope", /Object assignment/.test(objectDetails) && /Goal assignment/.test(objectDetails), objectDetails.slice(0, 500));

    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await page.getByTestId("nexora-workflow-problem").click();
    await page.getByTestId("nexora-problem-create-open").click();
    await page.getByTestId("nexora-problem-create-title").fill("Delivery performance below the approved target.");
    await page.getByTestId("nexora-problem-create-statement").fill("On-Time Delivery Rate is below the approved 95% target.");
    await page.getByTestId("nexora-problem-create-object").selectOption({ label: "Production" });
    await settle(page, 300);
    const kpiOptions = await page.getByTestId("nexora-problem-create-kpi").locator("option").allTextContents();
    const kpiMatch = kpiOptions.find((entry) => /On-Time Delivery/.test(entry));
    if (kpiMatch) await page.getByTestId("nexora-problem-create-kpi").selectOption({ label: kpiMatch });
    const goalOptions = await page.getByTestId("nexora-problem-create-goal").locator("option").allTextContents();
    const goalMatch = goalOptions.find((entry) => /Improve On-Time Delivery/.test(entry));
    if (goalMatch) await page.getByTestId("nexora-problem-create-goal").selectOption({ label: goalMatch });
    await page.getByTestId("nexora-problem-create-save").click();
    await page.getByTestId("nexora-problem-details").waitFor({ timeout: 15000 });
    if (await page.getByTestId("nexora-problem-confirm").count()) await page.getByTestId("nexora-problem-confirm").click();
    await settle(page, 600);
    if (await page.getByTestId("nexora-problem-filter-active").count()) await page.getByTestId("nexora-problem-filter-active").click();
    await page.getByTestId("nexora-problem-details").waitFor({ timeout: 15000 });
    const problemText = await page.getByTestId("nexora-problem-details").innerText().catch(() => "");
    record(results, "C-problem", /Delivery performance below the approved target/.test(problemText) && /CONFIRMED|Confirmed/.test(problemText), problemText.slice(0, 400));
    await page.getByTestId("nexora-workflow-overview").click();
    await page.getByTestId("nexora-stage-view-causal").click();
    await openDetails(page);
    await page.getByTestId("nexora-causal-title").fill("Delivery investigation");
    await page.getByTestId("nexora-causal-problem-input").fill("Why is delivery below the approved target?");
    const problemLink = page.getByTestId("nexora-causal-problem-link");
    await problemLink.waitFor({ timeout: 10000 });
    const problemLinkOptions = await problemLink.locator("option").allTextContents();
    const problemLinkMatch = problemLinkOptions.find((entry) => /Delivery performance below the approved target/.test(entry));
    if (problemLinkMatch) await problemLink.selectOption({ label: problemLinkMatch });
    await page.getByTestId("nexora-causal-create").click();
    await settle(page, 600);
    record(results, "C-investigation", (await page.getByTestId("nexora-causal-stage").count() > 0 || await page.getByText("Delivery investigation").count() > 0) && Boolean(problemLinkMatch), problemLinkMatch ? "investigation created and linked to the confirmed Problem" : "confirmed Problem was not available to link");

    await page.getByTestId("nexora-workflow-analyze").click();
    await settle(page, 400);
    await page.getByTestId("nexora-management-analyze-question").filter({ hasText: "late deliveries" }).click();
    await settle(page, 1500);
    const analyze = await ask(page, "Which product contributes most to late deliveries?");
    const analyzePanel = await page.getByTestId("nexora-management-analyze-result").innerText().catch(() => analyze);
    record(results, "D-analyze", /Line A/.test(analyze) && /late deliver/i.test(analyze) && /57\.69/.test(`${analyze} ${analyzePanel}`), `${analyzePanel.slice(0, 200)} | ${analyze.slice(0, 400)}`);
    await page.getByTestId("nexora-management-analyze-save").click();
    await settle(page, 800);
    await page.getByTestId("nexora-management-analyze-save-message").waitFor({ timeout: 15000 }).catch(() => undefined);
    const savedAnalysis = await page.getByTestId("nexora-management-analyze-saved").innerText();
    const saveMessage = await page.getByTestId("nexora-management-analyze-save-message").innerText().catch(() => "");
    record(results, "FR-B-save", /grouped-pareto/.test(savedAnalysis) && /Line A/.test(savedAnalysis) && /57\.69/.test(savedAnalysis), `${saveMessage} | ${savedAnalysis.slice(0, 400)}`);
    await page.screenshot({ path: new URL("local-analyze.png", shotDir).pathname });

    await page.getByTestId("nexora-workflow-scenario").click();
    await page.getByTestId("nexora-management-decision").waitFor({ timeout: 15000 });
    await page.getByTestId("nexora-decision-scenario-name").fill("Improve machine availability");
    await page.getByTestId("nexora-decision-scenario-description").fill("Expected On-Time Delivery Rate 96%.");
    const scenarioGoal = page.getByTestId("nexora-decision-scenario-goal");
    const scenarioGoals = await scenarioGoal.locator("option").allTextContents();
    const scenarioGoalMatch = scenarioGoals.find((entry) => /Improve On-Time Delivery/.test(entry));
    if (scenarioGoalMatch) await scenarioGoal.selectOption({ label: scenarioGoalMatch });
    await page.getByTestId("nexora-decision-scenario-create").click();
    await settle(page, 500);
    await page.getByTestId("nexora-decision-scenario-name").fill("Improve production scheduling");
    await page.getByTestId("nexora-decision-scenario-description").fill("Alternative scheduling Scenario.");
    if (scenarioGoalMatch) await scenarioGoal.selectOption({ label: scenarioGoalMatch });
    await page.getByTestId("nexora-decision-scenario-create").click();
    await settle(page, 500);
    const decisionPanel = await page.getByTestId("nexora-decision-panel").innerText();
    record(results, "E-scenarios", /Improve machine availability/.test(decisionPanel) && /Improve production scheduling/.test(decisionPanel), decisionPanel.slice(0, 400));

    await page.getByTestId("nexora-workflow-decision").click();
    await page.getByTestId("nexora-decision-name").fill("Select machine availability");
    await page.getByTestId("nexora-decision-rationale").fill("Machine availability is the selected intervention.");
    const scenarioSelect = page.getByTestId("nexora-decision-scenario");
    const scenarios = await scenarioSelect.locator("option").allTextContents();
    const selectedScenario = scenarios.find((entry) => /Improve machine availability/.test(entry));
    if (selectedScenario) await scenarioSelect.selectOption({ label: selectedScenario });
    await page.getByTestId("nexora-decision-create").click();
    await settle(page, 500);
    const approval = page.getByTestId("nexora-decision-approval-target");
    const proposed = await approval.locator("option").allTextContents();
    const proposedMatch = proposed.find((entry) => /Select machine availability/.test(entry));
    if (proposedMatch) await approval.selectOption({ label: proposedMatch });
    await page.getByTestId("nexora-decision-approve").click();
    await settle(page, 600);
    const memory = await page.getByTestId("nexora-decision-memory").innerText();
    record(results, "F-decision", /Select machine availability/.test(memory) && /APPROVED/.test(memory) && /Machine availability is the selected intervention/.test(memory), memory.slice(0, 500));
    const memoryDetail = await page.getByTestId("nexora-decision-memory-detail").innerText().catch(() => memory);
    record(results, "FR-A-local", /Approver not recorded/.test(memoryDetail) && /APPROVED/.test(memory), memoryDetail.slice(0, 400));
    record(results, "FR-C-baseline", /80/.test(memoryDetail) && /95/.test(memoryDetail) && /96/.test(memoryDetail) && !/Decision-time evidence not retained/.test(memoryDetail), memoryDetail.slice(0, 500));

    await page.locator("[data-testid^='nexora-decision-record-']").filter({ hasText: "Select machine availability" }).first().click();
    await openDetails(page);
    const trace = await page.getByTestId("nexora-details-traceability").innerText();
    const path = await page.getByTestId("nexora-details-management-path").innerText();
    record(results, "G-trace", /Improve machine availability/.test(`${trace} ${path}`) && /Improve production scheduling/.test(`${trace} ${path}`) && /Delivery performance below the approved target/.test(`${trace} ${path}`) && /Improve On-Time Delivery Performance/.test(`${trace} ${path}`) && /Production/.test(`${trace} ${path}`) && /Delivery investigation/.test(`${trace} ${path}`), `${path.slice(0, 400)} | ${trace.slice(0, 300)}`);
    record(results, "FR-H-analysis", /anl:/.test(`${trace} ${path} ${memoryDetail}`) && !/Analysis: None related/.test(path), `${path.slice(0, 300)} | ${trace.slice(0, 300)} | ${memoryDetail.slice(0, 200)}`);
    const who = await ask(page, "Who approved this Decision?");
    const which = await ask(page, "Which Analysis supported this Decision?");
    const evidenceQ = await ask(page, "What evidence was available when this Decision was approved?");
    record(results, "FR-A-advisor", /Approver not recorded/.test(who), who.slice(0, 300));
    record(results, "FR-B-advisor", /Saved Analysis|Line A|grouped-pareto/.test(which), which.slice(0, 300));
    record(results, "FR-C-advisor", /80/.test(evidenceQ) && /Decision-time/.test(evidenceQ), evidenceQ.slice(0, 300));

    await page.getByTestId("nexora-decision-plan-name").fill("Availability recovery plan");
    const planDecision = page.getByTestId("nexora-decision-plan-decision");
    const approvedDecisions = await planDecision.locator("option").allTextContents();
    const planDecisionMatch = approvedDecisions.find((entry) => /Select machine availability/.test(entry));
    if (planDecisionMatch) await planDecision.selectOption({ label: planDecisionMatch });
    await page.getByTestId("nexora-decision-plan-object").selectOption({ label: "Production" });
    await page.getByTestId("nexora-decision-plan-create").click();
    await settle(page, 600);
    await page.getByTestId("nexora-workflow-execution").click();
    await page.getByTestId("nexora-management-execution").waitFor({ timeout: 15000 });
    await page.locator("[data-testid^='nexora-execution-plan-plan:']").filter({ hasText: "Availability recovery plan" }).first().click();
    await page.getByTestId("nexora-execution-authorize").click();
    await settle(page, 400);
    await page.getByTestId("nexora-execution-start").click();
    await settle(page, 400);
    const dues = [isoDate(7), isoDate(0), isoDate(-3), isoDate(14)];
    const titles = ["Inspect machines", "Replace worn parts", "Retrain operators", "Review schedule"];
    for (let index = 0; index < titles.length; index += 1) {
      await page.getByTestId("nexora-action-title").fill(titles[index]!);
      await page.getByTestId("nexora-action-due").fill(dues[index]!);
      await page.getByTestId("nexora-action-object").selectOption({ label: "Production" });
      await page.getByTestId("nexora-action-create").click();
      await settle(page, 400);
    }
    const actionCards = page.locator("[data-testid^='nexora-action-act:']");
    const actionCount = await actionCards.count();
    const followOpen = await page.getByTestId("nexora-management-follow-up").innerText();
    record(results, "I-schedule", /Upcoming:.*Inspect machines/.test(followOpen) && /Upcoming:.*Review schedule/.test(followOpen) && /Due today:.*Replace worn parts/.test(followOpen) && /Overdue:.*Retrain operators/.test(followOpen), followOpen.slice(0, 400));
    for (let index = 0; index < 3; index += 1) {
      const card = actionCards.nth(index);
      const id = (await card.getAttribute("data-testid"))?.replace("nexora-action-", "") ?? "";
      await page.getByTestId(`nexora-action-in_progress-${id}`).click();
      await settle(page, 500);
      await page.getByTestId(`nexora-action-completed-${id}`).click();
      await settle(page, 500);
    }
    const progress = await page.getByTestId("nexora-execution-progress").innerText();
    record(results, "H-progress", actionCount === 4 && /75%/.test(progress) && !/COMPLETED/.test(await page.locator("[data-testid^='nexora-execution-plan-plan:']").filter({ hasText: "Availability recovery plan" }).innerText()), progress);

    const follow = await page.getByTestId("nexora-management-follow-up").innerText();
    const remaining = actionCards.nth(3);
    const remainingId = (await remaining.getAttribute("data-testid"))?.replace("nexora-action-", "") ?? "";
    await page.getByTestId(`nexora-action-in_progress-${remainingId}`).click();
    await settle(page, 250);
    await page.getByTestId(`nexora-action-blocked-${remainingId}`).click();
    await settle(page, 400);
    const followBlocked = await page.getByTestId("nexora-management-follow-up").innerText();
    const advisorFollow = await ask(page, "Which Actions remain incomplete?");
    const completedCards = await page.locator("[data-testid^='nexora-action-act:'][data-lifecycle='COMPLETED']").count();
    const overdueCompleted = await page.locator("[data-testid^='nexora-action-act:'][data-lifecycle='COMPLETED'][data-schedule='OVERDUE']").count();
    record(results, "I-follow-up", /Blocked:.*Review schedule/.test(followBlocked) && /Review schedule/.test(advisorFollow) && /Incomplete Actions/.test(advisorFollow) && completedCards === 3 && overdueCompleted === 0 && !/automatically/.test(advisorFollow), `${follow.slice(0, 200)} | ${followBlocked.slice(0, 300)} | ${advisorFollow.slice(0, 300)}`);

    await page.getByTestId(`nexora-action-in_progress-${remainingId}`).click();
    await settle(page, 250);
    await page.getByTestId(`nexora-action-completed-${remainingId}`).click();
    await settle(page, 400);
    await page.getByTestId("nexora-execution-complete").click();
    await settle(page, 500);
    const planStatus = await page.locator("[data-testid^='nexora-execution-plan-plan:']").filter({ hasText: "Availability recovery plan" }).innerText();
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await openDetails(page);
    const goalAfter = await page.getByTestId("nexora-executive-details").innerText();
    record(results, "J-complete", /COMPLETED/.test(planStatus) && !/TARGET_ACHIEVED|Goal achieved/i.test(goalAfter), `${planStatus} | ${goalAfter.slice(0, 250)}`);

    const importedEval = await importCsvUi(page, evaluationCsv);
    if (!importedEval) throw new Error("evaluation CSV import failed");
    await associateProduction(page, "deliveries-evaluation.csv");
    await page.getByTestId("nexora-workflow-execution").click();
    const assignmentSelect = page.getByTestId("nexora-result-assignment");
    const assignmentOptions = await assignmentSelect.locator("option").allTextContents();
    const kpiAssignment = assignmentOptions.find((entry) => /KPI/.test(entry));
    if (kpiAssignment) await assignmentSelect.selectOption({ label: kpiAssignment });
    await page.getByTestId("nexora-result-record").click();
    await page.getByTestId("nexora-result-comparison").waitFor({ timeout: 15000 });
    const resultText = await page.getByTestId("nexora-management-execution").innerText();
    record(results, "K-result", importedEval && /92/.test(resultText) && /12 percentage points/.test(resultText) && /3 percentage points/.test(resultText) && /4 percentage points below expectation/.test(resultText) && /On-Time Delivery Rate/.test(resultText), resultText.slice(0, 700));
    await page.getByTestId("nexora-workflow-decision").click();
    await page.getByTestId("nexora-decision-memory").waitFor({ timeout: 15000 });
    const afterEvalMemory = await page.getByTestId("nexora-decision-memory-detail").innerText().catch(() => "");
    record(results, "FR-C-after-eval", /80/.test(afterEvalMemory) && !/Decision-time Indicator: 92/.test(afterEvalMemory), afterEvalMemory.slice(0, 400));
    await page.screenshot({ path: new URL("local-execution.png", shotDir).pathname });

    await page.getByTestId("nexora-workflow-execution").click();
    await page.getByTestId("nexora-nexoloop-explanation").waitFor({ timeout: 15000 });
    const loop = await page.getByTestId("nexora-nexoloop-explanation").innerText();
    record(results, "L-nexoloop", /Improve On-Time Delivery/.test(loop) && /92/.test(loop) && /12 percentage points/.test(loop) && /3 percentage points/.test(loop) && /proposal|approves/i.test(loop), loop.slice(0, 500));

    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await page.getByTestId("executive-nav-journal").click();
    await page.getByTestId("nexora-management-timeline").waitFor({ timeout: 15000 });
    const timeline = await page.getByTestId("nexora-management-timeline").innerText();
    const eventCount = await page.locator("[data-testid^='nexora-management-timeline-event-']").count();
    if (eventCount > 0) await page.locator("[data-testid^='nexora-management-timeline-event-']").first().click();
    const detail = await page.getByTestId("nexora-management-timeline-detail").innerText().catch(() => "");
    record(results, "M-timeline", eventCount > 1 && /GOAL CREATED/.test(timeline) && /DECISION APPROVED|ACTION COMPLETED|RESULT RECORDED/.test(timeline) && /Delivery investigation|INVESTIGATION/.test(timeline) && !/Report Monthly Delivery Results/.test(timeline) && detail.length > 0, `${eventCount} events | ${detail.slice(0, 250)}`);
    await page.screenshot({ path: new URL("local-timeline.png", shotDir).pathname });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("nexora-workflow-decision").click();
    await page.getByTestId("nexora-decision-memory").waitFor({ timeout: 15000 });
    const recovered = await page.getByTestId("nexora-decision-memory").innerText();
    const recoveredDetail = await page.getByTestId("nexora-decision-memory-detail").innerText().catch(() => recovered);
    record(results, "N-memory", /Select machine availability/.test(recovered) && /Machine availability is the selected intervention/.test(recovered) && /80/.test(recoveredDetail) && /Approver not recorded/.test(recoveredDetail), `${recovered.slice(0, 300)} | ${recoveredDetail.slice(0, 300)}`);
    record(results, "FR-C-recovery", /80/.test(recoveredDetail) && !/Decision-time Indicator: 92/.test(recoveredDetail), recoveredDetail.slice(0, 400));
    await page.getByTestId("nexora-decision-memory").scrollIntoViewIfNeeded();
    await page.screenshot({ path: new URL("local-memory.png", shotDir).pathname });

    const missing = await page.getByTestId("nexora-decision-memory-evidence").innerText().catch(() => recovered);
    record(results, "O-historical-vs-current", /80/.test(missing) && /Current performance is not substituted/.test(missing) && !/Decision-time Indicator value: 92/.test(missing), missing.slice(0, 300));
    await page.evaluate(() => {
      const raw = window.localStorage.getItem("nexora.decision-domain.v1");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { workspaces?: Record<string, { decisions?: Array<Record<string, unknown>> }> };
      for (const bucket of Object.values(parsed.workspaces ?? {})) {
        for (const decision of bucket.decisions ?? []) {
          decision.approvedBy = null;
          decision.approvalEvidence = null;
          decision.approvalActorLimitation = "Legacy Decision.";
        }
      }
      window.localStorage.setItem("nexora.decision-domain.v1", JSON.stringify(parsed));
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("nexora-workflow-decision").click();
    const legacyMemory = await page.getByTestId("nexora-decision-memory-detail").innerText().catch(() => "");
    record(results, "FR-D-legacy", /Approver not recorded/.test(legacyMemory) && /Decision-time evidence not retained/.test(legacyMemory) && !/dev:/.test(legacyMemory), legacyMemory.slice(0, 400));
    await page.locator("[data-testid^='nexora-decision-record-']").filter({ hasText: "Select machine availability" }).first().click();
    const actual = await ask(page, "What is the actual Result?");
    const achieved = await ask(page, "Did the Decision achieve the approved target?");
    record(results, "FR-J-advisor", /92/.test(actual) && /12 percentage points/.test(`${actual} ${achieved}`) && /not achieved|TARGET_NOT_ACHIEVED|target not achieved|3 percentage points/i.test(`${actual} ${achieved}`), `${actual.slice(0, 250)} | ${achieved.slice(0, 250)}`);

    await page.locator("[data-testid^='nexora-decision-record-']").filter({ hasText: "Select machine availability" }).first().click();
    const related = await ask(page, "Which Problem and Goal are related to this Decision?");
    await selectGoal(page, "Report Monthly Delivery Results.");
    await page.getByTestId("nexora-workflow-overview").click();
    const switched = await ask(page, "Why is On-Time Delivery Rate classified as KPI?");
    record(results, "P-advisor-switch", /Improve On-Time Delivery/.test(related) && /Delivery performance/.test(related) && !/Report Monthly Delivery Results/.test(related) && /RI/.test(switched) && !/Delivery performance below the approved target/.test(switched), `${related.slice(0, 250)} | ${switched.slice(0, 250)}`);

    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await page.getByTestId("nexora-workflow-overview").click();
    await page.getByTestId("nexora-stage-view-map").click();
    await settle(page, 500);
    const mapSubject = await page.getByTestId("nexora-management-context-bar").innerText().catch(() => "");
    const mapNodes = await page.locator("[data-testid^='nexora-management-map-node-']").count();
    const mapBefore = await page.getByTestId("nexora-management-map").innerText();
    await page.screenshot({ path: new URL("local-map.png", shotDir).pathname });
    if (mapNodes > 0) await page.locator("[data-testid^='nexora-management-map-node-']").first().click({ force: true });
    await openDetails(page);
    const mapDetails = await page.getByTestId("nexora-executive-details").innerText().catch(() => "");
    await page.getByTestId("nexora-management-map-forward").click();
    await page.getByTestId("nexora-management-map-reverse").click();
    if (await page.getByTestId("nexora-management-map-focus").count()) await page.getByTestId("nexora-management-map-focus").click();
    if (await page.getByTestId("nexora-management-context-back").count()) await page.getByTestId("nexora-management-context-back").click();
    const mapText = await page.getByTestId("nexora-management-map").innerText();
    record(results, "Q-map", mapNodes > 0 && /Improve On-Time Delivery Performance/.test(`${mapSubject} ${mapBefore}`) && !/Report Monthly Delivery Results/.test(mapBefore) && /ACTION|Inspect machines|RESULT|Actual/i.test(`${mapBefore} ${mapText}`) && mapDetails.length > 0, `${mapNodes} nodes | ${mapSubject.slice(0, 160)} | ${mapBefore.slice(0, 220)} | ${mapDetails.slice(0, 160)}`);

    await page.getByTestId("nexora-workflow-overview").click();
    await page.getByTestId("nexora-stage-view-stage").click();
    const stageObject = page.getByText("Production", { exact: true }).first();
    const stageBoxBefore = await stageObject.boundingBox().catch(() => null);
    await page.getByTestId("nexora-stage-view-solar").click();
    const solar = await page.getByTestId("nexora-stage-view-solar").getAttribute("aria-pressed");
    await page.getByTestId("nexora-stage-view-performance").click();
    const performance = await page.getByTestId("nexora-performance-solar").count();
    await page.getByTestId("nexora-stage-view-map").click();
    await page.getByTestId("nexora-management-map").waitFor({ timeout: 10000 });
    await page.getByTestId("nexora-stage-view-stage").click();
    const stageBoxAfter = await stageObject.boundingBox().catch(() => null);
    const layoutPreserved = stageBoxBefore != null && stageBoxAfter != null
      && Math.abs(stageBoxBefore.x - stageBoxAfter.x) < 8
      && Math.abs(stageBoxBefore.y - stageBoxAfter.y) < 8;
    await page.getByTestId("nexora-saved-scene-collection").evaluate((node) => { (node as HTMLDetailsElement).open = true; });
    await page.getByTestId("nexora-saved-scene-name").fill("FINAL-R Scene");
    await page.getByTestId("nexora-saved-scene-save-as").click();
    await settle(page, 800);
    const sceneSaved = await page.getByTestId("nexora-saved-scene-panel").innerText();
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
    await page.getByTestId("nexora-saved-scene-collection").evaluate((node) => { (node as HTMLDetailsElement).open = true; });
    await page.locator("[data-testid^='nexora-saved-scene-scene-']").filter({ hasText: "FINAL-R Scene" }).first().click({ force: true });
    await settle(page, 500);
    const restore = page.getByTestId("nexora-saved-scene-restore");
    if (await restore.isEnabled()) await restore.click({ force: true });
    await settle(page, 600);
    await page.getByTestId("nexora-stage-view-stage").click();
    const restoredBox = await page.getByText("Production", { exact: true }).first().boundingBox().catch(() => null);
    const sceneRestored = restoredBox != null && stageBoxBefore != null
      && Math.abs(restoredBox.x - stageBoxBefore.x) < 12
      && Math.abs(restoredBox.y - stageBoxBefore.y) < 12;
    await createDeck(page, "Quality Deck", "Monitor quality.");
    await page.getByTestId("nexora-deck-selector").click();
    const deckOptions = await page.locator("[data-testid^='nexora-deck-option-']").allTextContents();
    await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Quality Deck" }).first().click();
    await settle(page, 600);
    await page.getByTestId("nexora-workflow-overview").click();
    await page.getByTestId("nexora-stage-view-map").click();
    const qualityMap = await page.getByTestId("nexora-management-map").innerText().catch(() => "");
    await page.getByTestId("nexora-stage-view-performance").click();
    const qualityAdvisor = await ask(page, "Which Goal is selected?");
    await page.getByTestId("nexora-deck-selector").click();
    await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await settle(page, 600);
    await selectGoal(page, "Improve On-Time Delivery Performance.");
    const secondCompany = `FINAL-R Isolation ${Date.now()}`;
    await createCompany(page, secondCompany);
    await createDeck(page, "Isolation Deck", "Keep records isolated.");
    const isolationGoals = await page.getByTestId("nexora-executive-goals").innerText().catch(() => "");
    await page.getByTestId("manager-workspace-identity").click();
    await page.locator("[data-manager-workspace-option]").filter({ hasText: companyName }).first().click();
    await page.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor({ timeout: 20000 });
    await page.getByTestId("nexora-deck-selector").click();
    await page.locator("[data-testid^='nexora-deck-option-']").filter({ hasText: "Production Deck" }).first().click();
    await settle(page, 600);
    await page.getByTestId("nexora-workflow-decision").click();
    const returnedMemory = await page.getByTestId("nexora-decision-memory").innerText();
    const identity = await page.getByTestId("manager-workspace-identity").innerText();
    record(results, "R-stage", solar === "true" && performance > 0 && layoutPreserved && sceneRestored && deckOptions.length >= 2 && /FINAL-R Scene|Scenes|Saved/.test(sceneSaved) && !/Improve On-Time Delivery Performance/.test(qualityMap) && !/Select machine availability/.test(isolationGoals) && /Select machine availability/.test(returnedMemory) && identity.includes(companyName), `solar=${solar} performance=${performance} layout=${layoutPreserved} scene=${sceneRestored} decks=${deckOptions.length} qualityMap=${qualityMap.slice(0, 120)} isolation=${isolationGoals.slice(0, 80)} advisor=${qualityAdvisor.slice(0, 80)} returned=${returnedMemory.slice(0, 120)}`);

    await selectGoal(page, "Improve On-Time Delivery Performance.");
    await page.locator("[data-testid^='nexora-goals-record-']").filter({ hasText: "Improve On-Time Delivery Performance." }).getByTestId("nexora-goals-edit").click();
    await page.getByTestId("nexora-goals-edit-name").fill("Improve On-Time Delivery Performance Renamed");
    await page.getByTestId("nexora-goals-save").click();
    await settle(page, 500);
    await page.getByTestId("nexora-workflow-decision").click();
    const afterRename = await page.getByTestId("nexora-decision-memory").innerText();
    await selectGoal(page, "Improve On-Time Delivery Performance Renamed");
    await openDetails(page);
    const renamedDetails = await page.getByTestId("nexora-executive-details").innerText();
    record(results, "V-history", /Select machine availability/.test(afterRename) && /Machine availability is the selected intervention/.test(afterRename) && /Improve On-Time Delivery Performance Renamed/.test(renamedDetails) && /Select machine availability|Delivery performance below the approved target/.test(renamedDetails), `${afterRename.slice(0, 220)} | ${renamedDetails.slice(0, 220)}`);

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
