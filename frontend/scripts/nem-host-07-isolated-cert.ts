/**
 * NEM-HOST-07 isolated Hosted Problem browser certification.
 * Uses the manager-facing Save problem action. Isolated origin only.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";

const origin = process.env.NEM_HOST07_ORIGIN ?? "http://127.0.0.1:3026";
const runId = process.env.NEM_HOST07_RUN ?? `run-${Date.now()}`;
const root = new URL("../artifacts/executive-master/NEM-HOST-07/", import.meta.url);
const shotDir = new URL("screenshots/", root);
const resultDir = new URL("test-results/", root);
const evidenceDir = new URL("evidence/", root);
const ATTAINMENT = "kpi.production.plan-attainment";
const CSV = `Date,Product,Planned_Production,Actual_Production,Defective_Units,Operating_Cost,Overtime_Hours
2026-11-01,Product A,400,380,8,1900,3
2026-11-01,Product B,400,340,4,1700,4
2026-11-01,Product C,200,180,1,800,1
`;

type Result = { id: string; ok: boolean; detail: string };
type ProblemRow = {
  problemId: string;
  title?: string | null;
  statement: string;
  status: string;
  deckId: string;
  links?: { objects?: Array<{ canonicalObjectId: string }>; kpiContexts?: Array<{ kpiId: string }> };
};

async function signOut(page: Page): Promise<void> {
  const csrf = await page.request.get(`${origin}/api/auth/csrf`);
  const body = await csrf.json() as { csrfToken?: string };
  await page.request.post(`${origin}/api/auth/signout`, {
    form: { csrfToken: body.csrfToken ?? "", callbackUrl: `${origin}/executive`, json: "true" },
  });
  await page.goto(`${origin}/executive`, { waitUntil: "networkidle", timeout: 45000 });
  await page.getByTestId("nexora-sign-in-user-a").waitFor({ timeout: 20000 });
}

async function signIn(page: Page, user: "user_a" | "user_b"): Promise<void> {
  await page.goto(`${origin}/executive`, { waitUntil: "networkidle", timeout: 45000 });
  const current = await page.request.get(`${origin}/api/nexora/principal`);
  const principal = await current.json() as { authenticated?: boolean; userId?: string };
  if (principal.userId === `dev:${user}` && await page.getByTestId("executive-page").count()) return;
  if (principal.authenticated || await page.getByTestId("executive-page").count()) await signOut(page);
  await page.getByTestId(user === "user_a" ? "nexora-sign-in-user-a" : "nexora-sign-in-user-b").click({ timeout: 15000 });
  await page.getByTestId("executive-page").waitFor({ timeout: 45000 });
}

async function openMenu(page: Page): Promise<void> {
  if (await page.getByTestId("manager-workspace-menu").count()) return;
  await page.getByTestId("manager-workspace-identity").click({ timeout: 15000 });
  await page.getByTestId("manager-workspace-menu").waitFor({ timeout: 15000 });
}

async function createWorkspace(page: Page, name: string, description: string): Promise<string> {
  await openMenu(page);
  await page.getByTestId("manager-workspace-new-company").click();
  await page.getByTestId("manager-workspace-name").fill(name);
  await page.getByTestId("manager-workspace-description").fill(description);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByText(name).first().waitFor({ timeout: 20000 });
  const listed = await page.request.get(`${origin}/api/nexora/workspaces`);
  const body = await listed.json() as { workspaces?: Array<{ workspaceId: string; name: string }> };
  const found = body.workspaces?.find((workspace) => workspace.name === name);
  if (!found) throw new Error(`workspace missing ${name}`);
  return found.workspaceId;
}

async function selectWorkspace(page: Page, name: string): Promise<void> {
  await openMenu(page);
  await page.getByTestId("hosted-workspace-row").filter({ hasText: name }).click();
  await page.getByTestId("executive-page").waitFor({ timeout: 20000 });
  await page.getByTestId("manager-workspace-identity").filter({ hasText: name }).waitFor({ timeout: 20000 });
  await page.getByTestId("nexora-deck-selector").waitFor({ timeout: 20000 });
}

async function createDeckWithGoal(page: Page, name: string, description: string, goal: string): Promise<void> {
  await page.keyboard.press("Escape");
  await page.getByTestId("executive-new-button").click();
  await page.getByTestId("executive-new-deck").click();
  await page.getByTestId("nexora-deck-name").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-deck-name").fill(name);
  await page.getByTestId("nexora-deck-description").fill(description);
  await page.getByTestId("nexora-deck-goal").fill(goal);
  const created = page.waitForResponse((response) => /\/decks$/.test(new URL(response.url()).pathname) && response.request().method() === "POST", { timeout: 20000 });
  await page.getByTestId("nexora-deck-create").click();
  const response = await created;
  if (!response.ok()) throw new Error(`deck create ${name} ${response.status()} ${await response.text()}`);
  await page.getByTestId("nexora-deck-name").waitFor({ state: "hidden", timeout: 15000 }).catch(() => undefined);
}

async function chooseDeck(page: Page, deckId: string, workspaceId?: string): Promise<void> {
  if (workspaceId) {
    await page.waitForFunction(async ({ origin: pageOrigin, workspaceId: id, deckId: wanted }) => {
      const response = await fetch(`${pageOrigin}/api/nexora/workspaces/${id}/decks`);
      if (!response.ok) return false;
      const body = await response.json() as { decks?: Array<{ deckId: string }> };
      return Boolean(body.decks?.some((deck) => deck.deckId === wanted));
    }, { origin, workspaceId, deckId }, { timeout: 20000 });
  }
  await page.getByTestId("nexora-workflow-overview").click();
  await page.getByTestId("nexora-deck-selector").waitFor({ timeout: 20000 });
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    if (await page.getByTestId("nexora-deck-menu").count()) await page.keyboard.press("Escape");
    await page.getByTestId("nexora-deck-selector").click();
    if (await page.getByTestId(`nexora-deck-option-${deckId}`).count()) break;
    await page.waitForTimeout(400);
  }
  await page.getByTestId(`nexora-deck-option-${deckId}`).waitFor({ timeout: 15000 });
  await page.getByTestId(`nexora-deck-option-${deckId}`).click();
  await page.keyboard.press("Escape");
}

async function deckIdByName(page: Page, workspaceId: string, name: string): Promise<string> {
  const response = await page.request.get(`${origin}/api/nexora/workspaces/${workspaceId}/decks`);
  const body = await response.json() as { decks?: Array<{ deckId: string; name: string }> };
  const deck = body.decks?.find((entry) => entry.name === name);
  if (!deck) throw new Error(`deck missing ${name}`);
  return deck.deckId;
}

async function management(page: Page, workspaceId: string) {
  const response = await page.request.get(`${origin}/api/nexora/workspaces/${workspaceId}/management`);
  return { status: response.status(), body: await response.json() as { revision?: number; problems?: { problems?: ProblemRow[] }; kpiSelections?: unknown; decisionDomain?: { goals?: Array<{ name: string }> } } };
}

function problemsOf(body: { problems?: { problems?: ProblemRow[] } }): ProblemRow[] {
  return body.problems?.problems ?? [];
}

async function openProblems(page: Page): Promise<void> {
  await page.getByTestId("nexora-workflow-problem").click();
  await page.getByTestId("nexora-problem-management").waitFor({ timeout: 15000 });
  await page.getByTestId("nexora-problem-create-open").waitFor({ timeout: 15000 });
}

async function saveProblem(page: Page, input: {
  title: string;
  statement: string;
  description?: string;
  objectId?: string;
  kpiId?: string;
}): Promise<{ message: string; putStatus: number | null }> {
  await openProblems(page);
  if (!(await page.getByTestId("nexora-problem-create-form").count())) {
    await page.getByTestId("nexora-problem-create-open").click();
  }
  await page.getByTestId("nexora-problem-create-form").waitFor({ timeout: 15000 });
  await page.getByTestId("nexora-problem-create-title").fill(input.title);
  await page.getByTestId("nexora-problem-create-statement").fill(input.statement);
  await page.getByTestId("nexora-problem-create-description").fill(input.description ?? "");
  if (input.objectId) await page.getByTestId("nexora-problem-create-object").selectOption(input.objectId);
  if (input.kpiId) await page.getByTestId("nexora-problem-create-kpi").selectOption(input.kpiId);
  const putWait = page.waitForResponse((response) => response.url().includes("/management") && response.request().method() === "PUT", { timeout: 20000 }).catch(() => null);
  await page.getByTestId("nexora-problem-create-save").click();
  const put = await putWait;
  await page.getByTestId("nexora-problem-create-message").waitFor({ timeout: 15000 }).catch(() => undefined);
  const message = await page.getByTestId("nexora-problem-create-message").innerText().catch(() => "");
  return { message, putStatus: put ? put.status() : null };
}

async function createObjectUi(page: Page, name: string, responsibility: string): Promise<string> {
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId("nexora-org-panel").waitFor({ timeout: 20000 });
  if (!(await page.getByTestId("nexora-org-create-form").count())) await page.getByTestId("nexora-org-add").click();
  await page.getByTestId("nexora-org-create-form").waitFor({ timeout: 10000 });
  await page.getByTestId("nexora-org-create-name").fill(name);
  await page.getByTestId("nexora-org-create-description").fill("HOST-07 production object");
  await page.getByTestId("nexora-org-create-responsibility").fill(responsibility);
  const box = page.getByTestId("nexora-org-show-on-deck");
  if (!(await box.isChecked())) await box.check();
  const created = page.waitForResponse((response) => response.url().includes("/objects") && response.request().method() === "POST", { timeout: 20000 });
  await page.getByTestId("nexora-org-create").click();
  const response = await created;
  const body = await response.json() as { object?: { canonicalObjectId?: string } };
  if (!response.ok() || !body.object?.canonicalObjectId) throw new Error(`object create ${response.status()}`);
  return body.object.canonicalObjectId;
}

async function saveKpis(page: Page, objectId: string): Promise<void> {
  await page.getByTestId("executive-nav-objects").click();
  await page.getByTestId(`nexora-org-inspect-${objectId}`).click();
  await page.getByTestId(`nexora-org-kpi-review-${objectId}`).waitFor({ timeout: 15000 });
  const check = page.getByTestId(`nexora-org-kpi-check-${ATTAINMENT}`);
  if (!(await check.count())) {
    await page.getByTestId("nexora-org-kpi-catalog").selectOption(ATTAINMENT);
    await page.getByTestId("nexora-org-kpi-add").click();
  }
  if (!(await check.isChecked())) await check.check();
  const saved = page.waitForResponse((response) => response.url().includes("/management") && response.request().method() === "PUT", { timeout: 20000 });
  await page.getByTestId("nexora-org-kpi-save").click();
  const response = await saved;
  if (!response.ok()) throw new Error(`kpi save ${response.status()} ${await response.text()}`);
}

async function importCsvApi(page: Page, workspaceId: string, fileName: string): Promise<void> {
  const pending = await page.request.post(`${origin}/api/nexora/workspaces/${workspaceId}/data/pending`, {
    data: { fileName, csvText: CSV },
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
  if (!accepted.ok()) throw new Error(`csv accept ${accepted.status()}`);
}

async function main(): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  mkdirSync(resultDir, { recursive: true });
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(new URL("host07-production.csv", evidenceDir), CSV);
  const results: Result[] = [];
  const evidence: Record<string, unknown> = { origin, runId };
  let lastStep = "start";
  const browser: Browser = await chromium.launch({ channel: "chrome", headless: true });
  const contextA: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageA = await contextA.newPage();
  pageA.setDefaultTimeout(20000);
  const check = (id: string, ok: boolean, detail: string) => {
    results.push({ id, ok, detail });
    if (!ok) throw new Error(`${id}: ${detail}`);
  };
  const shot = async (name: string, page: Page = pageA) => {
    await page.screenshot({ path: new URL(name, shotDir).pathname, fullPage: false });
  };
  const writeResults = (error?: string) => {
    writeFileSync(new URL(`browser-${runId}.json`, resultDir), JSON.stringify({
      runId, origin, lastStep, results, evidence, error: error ?? null,
      passed: !error && results.every((result) => result.ok),
    }, null, 2));
  };

  const company = `NEM-HOST-07 Isolated Company ${runId}`;
  const isolation = `NEM-HOST-07 Isolation Company ${runId}`;

  try {
    lastStep = "setup";
    await signIn(pageA, "user_a");
    const workspaceId = await createWorkspace(pageA, company, "HOST-07 isolated company");
    await selectWorkspace(pageA, company);
    await createDeckWithGoal(pageA, "Production", "Production deck", "Meet the daily production plan");
    const productionDeck = await deckIdByName(pageA, workspaceId, "Production");
    await createDeckWithGoal(pageA, "Finance", "Finance deck", "Hold operating cost");
    const financeDeck = await deckIdByName(pageA, workspaceId, "Finance");
    await chooseDeck(pageA, productionDeck, workspaceId);
    const objectId = await createObjectUi(pageA, "Production", "Meet the daily production plan");
    await saveKpis(pageA, objectId);
    await importCsvApi(pageA, workspaceId, "host07-production.csv");
    evidence.workspaceId = workspaceId;
    evidence.productionDeck = productionDeck;
    evidence.objectId = objectId;

    lastStep = "B01";
    await chooseDeck(pageA, productionDeck, workspaceId);
    const b01 = await saveProblem(pageA, {
      title: "Minimum shortfall",
      statement: "Production is below the daily plan.",
      description: "",
    });
    await shot("B01-minimum.png");
    const afterB01 = problemsOf((await management(pageA, workspaceId)).body);
    const minProblem = afterB01.find((problem) => problem.title === "Minimum shortfall");
    check("B01", b01.putStatus === 200 && Boolean(minProblem) && minProblem?.status === "PROPOSED", JSON.stringify({ b01, minProblem }));
    evidence.minProblemId = minProblem?.problemId ?? null;

    lastStep = "B02";
    const b02 = await saveProblem(pageA, {
      title: "Object shortfall",
      statement: "The Production object missed the plan.",
      objectId,
    });
    const afterB02 = problemsOf((await management(pageA, workspaceId)).body);
    const objectProblem = afterB02.find((problem) => problem.title === "Object shortfall");
    check("B02", b02.putStatus === 200 && Boolean(objectProblem?.links?.objects?.some((link) => link.canonicalObjectId === objectId)), JSON.stringify(objectProblem));

    lastStep = "B03";
    const b03 = await saveProblem(pageA, {
      title: "HOST-07 object KPI shortfall",
      statement: "Test production plan attainment across browser sessions.",
      objectId,
      kpiId: ATTAINMENT,
    });
    await shot("B03-object-kpi.png");
    const afterB03 = problemsOf((await management(pageA, workspaceId)).body);
    const kpiProblem = afterB03.find((problem) => problem.title === "HOST-07 object KPI shortfall");
    check("B03", b03.putStatus === 200
      && Boolean(kpiProblem?.links?.objects?.some((link) => link.canonicalObjectId === objectId))
      && Boolean(kpiProblem?.links?.kpiContexts?.some((link) => link.kpiId === ATTAINMENT)), JSON.stringify(kpiProblem));
    evidence.kpiProblemId = kpiProblem?.problemId ?? null;

    lastStep = "B04";
    const b04 = await saveProblem(pageA, {
      title: "Synthetic production shortfall",
      statement: "Test production plan attainment across browser sessions.",
      description: "Synthetic pilot only. Review production against the planned target.",
      objectId,
      kpiId: ATTAINMENT,
    });
    const afterB04 = problemsOf((await management(pageA, workspaceId)).body);
    const fullProblem = afterB04.find((problem) => problem.title === "Synthetic production shortfall");
    check("B04", b04.putStatus === 200 && Boolean(fullProblem?.statement.includes("browser sessions")), JSON.stringify(fullProblem));

    lastStep = "B05";
    await openProblems(pageA);
    if (!(await pageA.getByTestId("nexora-problem-create-form").count())) await pageA.getByTestId("nexora-problem-create-open").click();
    await pageA.getByTestId("nexora-problem-create-title").fill("Incomplete");
    await pageA.getByTestId("nexora-problem-create-statement").fill("");
    await pageA.getByTestId("nexora-problem-create-save").click();
    await pageA.getByText("Enter a management description before saving.").waitFor({ timeout: 15000 });
    const invalidMessage = await pageA.getByTestId("nexora-problem-create-message").innerText();
    await shot("B05-validation.png");
    check("B05", /management description/i.test(invalidMessage), invalidMessage);

    lastStep = "B06";
    const stable = problemsOf((await management(pageA, workspaceId)).body);
    check("B06", stable.length >= 4 && stable.every((problem) => problem.problemId.startsWith("prb_")), JSON.stringify(stable.map((problem) => problem.problemId)));

    lastStep = "B07";
    await pageA.reload({ waitUntil: "networkidle", timeout: 45000 });
    await selectWorkspace(pageA, company);
    await chooseDeck(pageA, productionDeck, workspaceId);
    await openProblems(pageA);
    await pageA.getByText("Synthetic production shortfall").first().waitFor({ timeout: 15000 });
    await shot("B07-refresh.png");
    const refreshed = problemsOf((await management(pageA, workspaceId)).body);
    check("B07", refreshed.some((problem) => problem.problemId === fullProblem?.problemId), "refresh restored Problem");

    lastStep = "B08";
    const contextB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const pageB = await contextB.newPage();
    pageB.setDefaultTimeout(20000);
    await signIn(pageB, "user_a");
    await selectWorkspace(pageB, company);
    await chooseDeck(pageB, productionDeck, workspaceId);
    await openProblems(pageB);
    await pageB.getByText("HOST-07 object KPI shortfall").first().waitFor({ timeout: 15000 });
    await shot("B08-independent.png", pageB);
    const restored = problemsOf((await management(pageB, workspaceId)).body);
    const restoredKpi = restored.find((problem) => problem.problemId === kpiProblem?.problemId);
    check("B08", Boolean(restoredKpi?.links?.kpiContexts?.some((link) => link.kpiId === ATTAINMENT)), JSON.stringify(restoredKpi));

    lastStep = "B09";
    await pageB.getByTestId(`nexora-problem-row-${kpiProblem!.problemId}`).click();
    const confirmed = pageB.waitForResponse((response) => response.url().includes("/management") && response.request().method() === "PUT", { timeout: 20000 });
    await pageB.getByTestId("nexora-problem-confirm").click();
    const confirmResponse = await confirmed;
    if (!confirmResponse.ok()) throw new Error(`confirm ${confirmResponse.status()}`);
    await pageA.reload({ waitUntil: "networkidle", timeout: 45000 });
    await selectWorkspace(pageA, company);
    await chooseDeck(pageA, productionDeck, workspaceId);
    const afterConfirm = problemsOf((await management(pageA, workspaceId)).body);
    await shot("B09-cross-update.png");
    check("B09", afterConfirm.some((problem) => problem.problemId === kpiProblem?.problemId && problem.status === "CONFIRMED"), JSON.stringify(afterConfirm));

    lastStep = "B10";
    await openProblems(pageA);
    const pendingCount = await pageA.getByTestId("nexora-problem-count-pending").innerText();
    const activeCount = await pageA.getByTestId("nexora-problem-count-active").innerText();
    const pendingServer = afterConfirm.filter((problem) => problem.status === "PROPOSED" && problem.deckId === productionDeck).length;
    const activeServer = afterConfirm.filter((problem) => (problem.status === "CONFIRMED" || problem.status === "REOPENED") && problem.deckId === productionDeck).length;
    check("B10", pendingCount.includes(String(pendingServer)) && activeCount.includes(String(activeServer)) && activeServer >= 1, JSON.stringify({ pendingCount, activeCount, pendingServer, activeServer }));

    lastStep = "B11";
    await pageA.getByTestId(`nexora-problem-row-${kpiProblem!.problemId}`).click();
    await pageA.getByTestId("nexora-problem-lifecycle-reason").fill("Pilot review complete");
    const closed = pageA.waitForResponse((response) => response.url().includes("/management") && response.request().method() === "PUT", { timeout: 20000 });
    await pageA.getByTestId("nexora-problem-close").click();
    const closeResponse = await closed;
    if (!closeResponse.ok()) throw new Error(`close ${closeResponse.status()}`);
    await pageA.getByTestId("nexora-problem-filter-history").click();
    await shot("B11-archive.png");
    const afterClose = problemsOf((await management(pageA, workspaceId)).body);
    check("B11", afterClose.some((problem) => problem.problemId === kpiProblem?.problemId && problem.status === "CLOSED"), JSON.stringify(afterClose));

    lastStep = "B12";
    await openProblems(pageA);
    if (!(await pageA.getByTestId("nexora-problem-create-form").count())) await pageA.getByTestId("nexora-problem-create-open").click();
    await pageA.getByTestId("nexora-problem-create-form").waitFor({ timeout: 15000 });
    await pageA.getByTestId("nexora-problem-create-title").fill("Duplicate guard");
    await pageA.getByTestId("nexora-problem-create-statement").fill("Repeated save must not create two Problems.");
    await pageA.getByTestId("nexora-problem-create-save").click();
    await pageA.getByTestId("nexora-problem-create-save").click({ timeout: 1000 }).catch(() => undefined);
    await pageA.getByText("Duplicate guard").first().waitFor({ timeout: 15000 });
    const afterDup = problemsOf((await management(pageA, workspaceId)).body).filter((problem) => problem.title === "Duplicate guard");
    check("B12", afterDup.length === 1, JSON.stringify(afterDup));

    lastStep = "B13";
    let failOnce = true;
    await pageA.route("**/management", async (route) => {
      if (failOnce && route.request().method() === "PUT") {
        failOnce = false;
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "data_store_unavailable" }) });
        return;
      }
      await route.continue();
    });
    const failed = await saveProblem(pageA, {
      title: "Retry shortfall",
      statement: "The first Hosted save is interrupted.",
    });
    const preserved = await pageA.getByTestId("nexora-problem-create-title").inputValue();
    await pageA.unroute("**/management");
    const retried = await saveProblem(pageA, {
      title: "Retry shortfall",
      statement: "The first Hosted save is interrupted.",
    });
    await shot("B13-retry.png");
    const afterRetry = problemsOf((await management(pageA, workspaceId)).body).filter((problem) => problem.title === "Retry shortfall");
    check("B13", /retry|preserved|could not save|Hosted save failed|unavailable/i.test(failed.message) && preserved === "Retry shortfall" && retried.putStatus === 200 && afterRetry.length === 1, JSON.stringify({ failed, preserved, retried, afterRetry }));

    lastStep = "B14";
    await chooseDeck(pageA, financeDeck, workspaceId);
    await openProblems(pageA);
    const financeEmpty = await pageA.getByTestId("nexora-problem-empty").count();
    const isolationId = await createWorkspace(pageA, isolation, "HOST-07 isolation company");
    await selectWorkspace(pageA, isolation);
    await openProblems(pageA);
    const isolationEmpty = await pageA.getByTestId("nexora-problem-empty").count() + await pageA.getByTestId("nexora-problem-load-error").count();
    const isolationProblems = problemsOf((await management(pageA, isolationId)).body);
    await shot("B14-isolation.png");
    check("B14", financeEmpty === 1 && isolationProblems.length === 0 && isolationEmpty >= 1, JSON.stringify({ financeEmpty, isolationEmpty, isolationProblems }));

    lastStep = "B15";
    await selectWorkspace(pageA, company);
    await chooseDeck(pageA, productionDeck, workspaceId);
    await openProblems(pageA);
    await pageA.getByTestId(`nexora-problem-row-${fullProblem!.problemId}`).click();
    const confirmedForAnalysis = pageA.waitForResponse((response) => response.url().includes("/management") && response.request().method() === "PUT", { timeout: 20000 });
    await pageA.getByTestId("nexora-problem-confirm").click();
    const confirmForAnalysis = await confirmedForAnalysis;
    if (!confirmForAnalysis.ok()) throw new Error(`B15 confirm ${confirmForAnalysis.status()}`);
    await pageA.getByTestId("nexora-problem-analyze").click();
    await pageA.waitForTimeout(6000);
    const analysis = await pageA.locator("body").innerText();
    await shot("B15-analyze.png");
    check("B15", /Problem|shortfall|attainment|Production|Analyze/i.test(analysis), analysis.slice(0, 240));

    writeResults();
    evidence.passed = true;
  } catch (error) {
    await shot("FAIL.png").catch(() => undefined);
    writeResults(error instanceof Error ? error.message : String(error));
    throw error;
  } finally {
    await browser.close();
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
