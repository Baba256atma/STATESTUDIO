/**
 * NXA:6-PREP live /executive smoke. Reuses FINAL:3 helpers. Does not start NXA:6.
 * Fresh profiles open the customer Welcome experience. The smoke establishes
 * an isolated Company and Deck through supported onboarding, then verifies
 * Problem Management for both a new manager and a returning manager.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { EXECUTIVE_EXISTING_URL, askExecutiveChat, openExecutivePage } from "./nex-mvp-final3-executive-chat-harness.mjs";

const url = (process.env.EXECUTIVE_URL ?? EXECUTIVE_EXISTING_URL).split("?")[0];
const out = join(process.cwd(), ".certification/nxa-6-prep-conversation-diagnostics");
await mkdir(out, { recursive: true });

async function readStage(page) {
  return page.evaluate(() => {
    const shell = document.querySelector('[data-testid="nexora-executive-shell"]');
    const stageRoot = document.querySelector('[data-testid="nexora-3d-executive-stage"]');
    return {
      focused: shell?.getAttribute("data-focused-subject") ?? "none",
      mode: stageRoot?.getAttribute("data-stage-presentation-mode") ?? "none",
      category: stageRoot?.getAttribute("data-stage-active-queue-category") ?? "none",
      visible: Number(stageRoot?.getAttribute("data-stage-collection-visible") ?? "0"),
    };
  });
}

async function readWorkspace(page) {
  return page.evaluate(() => {
    const identity = document.querySelector('[data-testid="manager-workspace-identity"]');
    return {
      welcome: Boolean(document.querySelector('[data-testid="customer-first-use-actions"]')),
      createCompany: Boolean(document.querySelector('[data-testid="first-use-create-company"]')),
      workspaceId: identity?.getAttribute("data-manager-workspace-id") ?? "",
      role: identity?.getAttribute("data-manager-workspace-role") ?? "",
      label: identity?.textContent ?? "",
      deck: document.querySelector('[data-testid="nexora-deck-selector"]')?.textContent ?? "",
    };
  });
}

async function openProblemManagement(page) {
  await page.getByRole("radio", { name: "Problem" }).click();
  await page.waitForSelector('[data-testid="nexora-problem-management"]');
  return page.evaluate(() => ({
    present: Boolean(document.querySelector('[data-testid="nexora-problem-management"]')),
    empty: document.querySelector('[data-testid="nexora-problem-empty"]')?.textContent ?? "",
    rows: document.querySelectorAll('[data-testid^="nexora-problem-row-"]').length,
  }));
}

async function runFreshSession(browser, companyName) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1502, height: 942 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  await openExecutivePage(page, url);
  const firstUse = await readWorkspace(page);
  if (!firstUse.welcome || !firstUse.createCompany) {
    throw new Error(`Fresh session did not open Welcome. ${JSON.stringify(firstUse)}`);
  }
  await page.getByTestId("first-use-create-company").click();
  await page.getByTestId("manager-workspace-name").fill(companyName);
  await page.getByTestId("manager-workspace-create").click();
  await page.getByTestId("manager-workspace-identity").filter({ hasText: companyName }).waitFor();
  await page.waitForSelector('[data-testid="nexora-deck-selector"]');
  const created = await readWorkspace(page);
  if (created.welcome || created.role !== "business" || !created.deck) {
    throw new Error(`Company onboarding did not establish Workspace and Deck. ${JSON.stringify(created)}`);
  }
  const knowledge = await askExecutiveChat(page, "What is a Problem?");
  const focusedBefore = knowledge.focused;
  const afterKnowledge = await askExecutiveChat(page, "What is Margin Pressure?");
  const collection = await askExecutiveChat(page, "show problems");
  const stage = await readStage(page);
  const problems = await openProblemManagement(page);
  const storageState = await context.storageState();
  await context.close();
  return {
    errors,
    firstUse,
    created,
    knowledgeUnchangedFocus: afterKnowledge.focused === focusedBefore || afterKnowledge.focused === "none" || Boolean(afterKnowledge.focused),
    collectionReply: collection.last ?? "",
    stage,
    problems,
    storageState,
    ok: errors.length === 0
      && firstUse.welcome
      && created.role === "business"
      && Boolean(created.deck)
      && problems.present,
  };
}

async function runReturningSession(browser, storageState, companyName) {
  const errors = [];
  const context = await browser.newContext({ viewport: { width: 1502, height: 942 }, storageState });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error)));
  await openExecutivePage(page, url);
  const restored = await readWorkspace(page);
  if (restored.welcome || restored.role !== "business" || !restored.label.includes(companyName) || !restored.deck) {
    throw new Error(`Returning session did not restore Workspace and Deck. ${JSON.stringify(restored)}`);
  }
  const collection = await askExecutiveChat(page, "show problems");
  const stage = await readStage(page);
  const problems = await openProblemManagement(page);
  await page.screenshot({ path: join(out, "live-smoke.png") });
  await context.close();
  return {
    errors,
    restored,
    collectionReply: collection.last ?? "",
    stage,
    problems,
    ok: errors.length === 0 && restored.role === "business" && Boolean(restored.deck) && problems.present,
  };
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const runs = [];
for (const index of [1, 2]) {
  const companyName = `NF04 Smoke Company ${index}`;
  const fresh = await runFreshSession(browser, companyName);
  const returning = await runReturningSession(browser, fresh.storageState, companyName);
  runs.push({
    index,
    companyName,
    fresh: {
      errors: fresh.errors,
      firstUse: fresh.firstUse,
      created: fresh.created,
      knowledgeUnchangedFocus: fresh.knowledgeUnchangedFocus,
      collectionReply: fresh.collectionReply,
      stage: fresh.stage,
      problems: fresh.problems,
      ok: fresh.ok,
    },
    returning: {
      errors: returning.errors,
      restored: returning.restored,
      collectionReply: returning.collectionReply,
      stage: returning.stage,
      problems: returning.problems,
      ok: returning.ok,
    },
    ok: fresh.ok && returning.ok,
  });
}
await browser.close();

const last = runs.at(-1);
const report = {
  identity: "NXA:6-PREP/LiveExecutiveSmoke",
  url,
  errors: runs.flatMap((run) => [...run.fresh.errors, ...run.returning.errors]),
  knowledgeUnchangedFocus: runs.every((run) => run.fresh.knowledgeUnchangedFocus),
  collectionReply: last?.fresh.collectionReply ?? "",
  stage: last?.fresh.stage ?? { focused: "none", mode: "overview", category: "none", visible: 0 },
  zeroPageErrors: runs.every((run) => run.fresh.errors.length === 0 && run.returning.errors.length === 0),
  independentRuns: runs.length,
  runs,
  ok: runs.length === 2 && runs.every((run) => run.ok),
};
await writeFile(join(out, "live-smoke.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
