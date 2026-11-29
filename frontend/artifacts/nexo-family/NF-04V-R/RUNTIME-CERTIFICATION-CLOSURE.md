# NF-04V-R — Runtime certification closure

This note records the remaining NF-04V scenarios that were executed after NF-04V, and the ones that were not. It does not rewrite `NF-04/NEXOPARETO-ENGINE.md`, `NF-04R/DIRECTOR-VISUALIZATION-INTEGRATION.md`, or `NF-04V/RUNTIME-VERIFICATION.md`. Those reports stay partial for the state they described.

Verdict: **PARTIALLY CERTIFIED**.

The later managerial-workflow closure is `frontend/artifacts/nexo-family/NF-04V-F/MANAGERIAL-WORKFLOW-CLOSURE.md`. This partial finding stays as it was.

The calculator, admission, Advisor speech, and Director chart already observed in NF-04V still match this source. Replacement, deck isolation, meaning confirmation, meaning removal, detachment, deletion, zero contribution, single-group analysis, and the final-source regression were observed here. Object-scoped analysis, the 70% Plan Attainment browser workflow, an existing rendered non-Pareto chart, a populated NexoCause investigation, approved-KPI preservation, and an overlapping-request demonstration were not completed in the browser.

## Baseline

Repository `/Users/bahadoors/Documents/StateStudio`. Branch `main`. Local HEAD and `origin/main` are `5dcc9aa5dee2ea818dfd03c0c327d8d77b775629`, subject “Correct Object selection and KPI draft React lifecycles”. The index was empty at the start and is empty at the end. Nothing was staged, committed, pushed, reset, or cleaned.

Application `http://localhost:3000/executive`. Browser tab view `3438a8`. Theme at the start of this gate was day. Disposable workspaces: `NF04VR Lifecycle` (`nf04vr_lifecycle_mx295s2g`) and `NF04VR Edge` (`nf04vr_edge_mx29f4qf`). Earlier NF-04V workspaces were left in place.

## Previous evidence reused

Production total 21, department total 10000 USD, the 2026-11-01 total of 12, workspace isolation, group inspection, source-record identifiers, the numeric primary axis, the percentage axis, capability explanation, repeated inquiry, light and dark themes, and chart closure remain the NF-04V observations. This gate did not change `calculateNexoPareto`, the admission route, or the successful assigned-deck render path. The only production change is the deck-membership check on `NexoraParetoDirectorSurface`. The existing render test still requires `data-pareto-rendered="true"` while the dataset stays assigned. Those earlier observations were not repeated.

## Browser observations

### R01 / R02 — Replacement

`NF04VR Lifecycle`, file `nf04vr-lifecycle.csv`, source `csv:nf04vr_lifecycle_mx295s2g:nf04vr-lifecycle-csv`. The first committed file analyzed to total 21, revision `RDI-3a78bda9`. Update Source replaced it with Product C 12, Product B 6, Product A 2. Before the new inquiry the chart was `data-pareto-rendered="false"` and `data-pareto-stale="true"`. The new inquiry rendered total 20. Product C leads at 12 / 60% / 60% (`row-4`), Product B 6 / 30% / 90% (`row-3`), Product A 2 / 10% / 100% (`row-2`). Advisor used the same figures. The page showed revision `RDI-03072289` and did not show `RDI-3a78bda9`. Evidence: `nf04vr-replacement.png`.

### R03 / R04 — Deck isolation

Production and Finance were created as department decks. Assigning the file to Production added a reference and left the Executive reference in place. Pareto on Production rendered total 20. Finance showed “Assign to deck”, not a current chart. An explicit dataset-id question was refused as not authorized for that Deck, with no record ids. Returning to Production produced total 20 again. Evidence: `nf04vr-deck-isolation.png` shows Finance with the file still referenced by Executive and Production. This is browser-local deck membership. Server-side multiuser authorization was not tested. Executive isolation with a real canonical Object was not tested.

### R05 / R06 — Unconfirmed meaning

On `NF04VR Edge`, `nf04vr-unconfirmed.csv` stayed in pending review while Product read “Likely Product”. The import contract does not offer a committed dataset in that state. The inquiry answered that the request was not run and that no authorized dataset was selected. No chart, ranking, or percentage was produced. Evidence: `nf04vr-unconfirmed-meaning.png`.

Confirming Product, validating, committing, and assigning the file produced one source. The same inquiry then rendered total 3: Product B 2 (66.67%, cumulative 66.67%) and Product A 1 (33.33%, cumulative 100%), revision `RDI-9a0650c4`. No second dataset or canonical Object appeared. The confirmation screenshot shows the data panel; the rendered chart and Advisor sentence were read from the page.

### R07 — Meaning change

After a successful single-group chart, Product was set to “Ignore this column” through Change Meaning and confirmed. The chart became stale before the next question. The next inquiry did not run. It named the unconfirmed grouping meaning and did not invent a ranking.

### R08 — Detachment

Removing the Production reference left `nf04vr-lifecycle.csv` in the workspace and still referenced by Executive. The first observation, before the fix below, left the chart rendered. After the fix, detachment changed a rendered total of 20 to `data-pareto-rendered="false"` and `data-pareto-stale="true"`, with the text “This Pareto chart is not the current authorized dataset.” A later inquiry on Executive still returned total 20 at revision `RDI-03072289`. Evidence: `nf04vr-detachment.png` shows the file remaining and “Assign to deck” on Production. Failed-detachment recovery was not injected.

### R09 — Deletion

The Edge dataset was deleted through More and the existing confirm control. Sources became 0. The file name was gone. The next inquiry did not run and said no authorized dataset was selected. No chart remained. `NF04VR Lifecycle` still had its file afterward. Organizational objects stayed 0. Evidence: `nf04vr-deletion.png`.

### R12 / R13 — Zero and single group

Replacing the Edge file with three products at 0 defective units committed a new revision and marked the previous chart stale. The inquiry said NexoPareto found no positive contribution in revision `RDI-0b1c6316` and calculated no percentage. The chart status was `no-contribution`, total 0, rendered false, with no cumulative line, NaN, or Infinity. Evidence: `nf04vr-zero-contribution.png` shows the data panel; the status was read from the chart node.

The single-group replacement rendered total 13. Advisor said Product A contributes 13 (100.00%), cumulative 100.00%, and that one group accounts for the entire total, so it is not a comparison across groups. Revision `RDI-2c48af52`. Evidence: `nf04vr-single-group.png` shows the file; the sentence was read from the conversation.

### R18–R21 — Layout

At a measured 1280×800 viewport the chart rectangle was inside the window (width 560). Scrolling the card brought the table row for Product A into view. The screenshot tool crops a left slice; that crop is not application clipping. At 800×700 the window width was 800, the chart right edge was 460, and the SVG labels were 12, 0, 100%, 0%, Product C, Product B, and Product A. At 640×700 the chart right edge was 351 and the same labels and the full table text were present. The table columns are visually crowded at that width. A stage data card can sit over the chart until the manager closes it. Evidence: `nf04vr-desktop.png`, `nf04vr-800px.png`, `nf04vr-narrow-viewport.png`.

### R23 / R24 / R26 / R27 — Governance sample

A read-only Pareto inquiry on Executive after detachment returned total 20 at the same revision `RDI-03072289`. Organizational objects stayed 0. A plan-attainment question on the multi-product file did not publish a combined percentage. The answer was that the deck has no confirmed production dataset. The Pareto chart was not left up as that answer. A causal question was not routed to Pareto. It asked which Object to inspect in NexoCause and did not create an investigation.

### NexoCause and existing charts

Executive says it does not hold a NexoCause investigation and tells the manager to choose a department deck. Production says no investigations have been created. “Why did production fall below the plan? Show the evidence.” asked which Object to inspect and did not draw Pareto. No investigation was created. Evidence: `nf04vr-nexocause.png` is the data panel; the restriction text was read from the page. “Show me a chart of this data.” used the existing visual route and answered that supported observations are not available. It did not render a comparison or trend, and it did not draw Pareto. A populated investigation and an operational non-Pareto chart were not available in these disposable workspaces.

## Defect and correction

Detachment removed the deck reference while the chart stayed current. `NexoraParetoDirectorSurface` compared workspace, revision, and deck id. It did not ask whether the active deck still referenced the dataset. The surface now also requires `listManagerDeckDatasetIds` to include the presented dataset when both a dataset id and a deck id are present. The owner stays the existing surface and the existing deck-reference authority. No second presentation store was added. `nexoParetoEngine.test.ts` renders the surface after `removeManagerDatasetReference` and expects `data-pareto-stale="true"` and `data-pareto-rendered="false"`. The browser retest is the detachment observation above.

## Not run in the browser

- Object-scoped Product A total 13, and deletion of that Object. The Objects explorer is not a primary rail control in the current shell; it opens from an object-KPI action. No disposable Object was created, so deletion recovery was not exercised.
- Numerical Plan Attainment of 70%, the existing KPI route for that question, and preservation of an approved KPI selection. The formula was not changed. The multi-product refusal above is not a substitute for the single-product 70% answer.
- A rendered existing comparison or trend. The visual route answered, and this file has no supported observation series.
- A populated NexoCause investigation and Director handoff. Creating one would have fabricated evidence.
- A second request that starts, changes context, and completes after a later request. The conversational submit control is disabled while processing. The turns observed here finished synchronously, so that disabled state and a late overwrite were not demonstrated. Synchronous calculation is not race certification.

## Closure matrix

| ID | Test | Result | Evidence |
| --- | --- | --- | --- |
| R01 | T05 | PASS | Browser. Replacement total 20. |
| R02 | T06 | PASS | Browser. Previous chart stale; old revision absent. |
| R03 | T09 | PASS | Browser. Production, Finance, and return. |
| R04 | T10 | PASS | Browser. Finance refused the dataset id. |
| R05 | T11 | PASS | Browser. Pending, unconfirmed Product; no calculation. |
| R06 | T12 | PASS | Browser. After confirmation, total 3. |
| R07 | T13 | PASS | Browser. Ignoring Product invalidated the chart and refused. |
| R08 | T14 | PASS | Browser, after the surface fix. File kept; Executive unaffected. |
| R09 | T15 | PASS | Browser. Deleted file refused; Lifecycle file remained. |
| R10 | T16 | NOT RUN | Unit coverage exists. No browser Object scope. |
| R11 | T17 | NOT RUN | No disposable Object was deleted. |
| R12 | T18 | PASS | Browser. Total 0, no percentage, no line. |
| R13 | T19 | PASS | Browser. Total 13 and the single-group sentence. |
| R14 | T22 | NOT RUN | 70% was not produced in the browser. |
| R15 | T23 | NOT RUN | The 70% inquiry was not issued. |
| R16 | T24 | NOT RUN | Visual route answered; no non-Pareto chart rendered. |
| R17 | T25 | NOT RUN | Empty Cause view and Executive restriction only. |
| R18 | T28 | PASS | Browser. Product A reachable in the table after scroll. |
| R19 | T33 | PASS | Browser. Card inside the 1280 window. |
| R20 | T34 | PASS | Browser. 800×700, all three labels, chart inside the window. |
| R21 | T35 | PASS | Browser. 640×700, all three labels and table text. |
| R22 | T42 | NOT RUN | Submit disable exists in source. Overlap was not exercised. |
| R23 | T46 | PASS | Browser refusal of a combined plan figure. Unit tests also withhold publication. |
| R24 | T47 | PASS | Browser. Read-only inquiry kept revision `RDI-03072289`. |
| R25 | T48 | NOT RUN | No approved KPI selection was made in this session. |
| R26 | T49 | PASS | Browser. Object count stayed 0 across these workflows. |
| R27 | T50 | PASS | Browser. No investigation or decision was created by analysis. |
| R28 | Regression | PASS | Scene vitest 31 files / 180 tests. Scene node 296 pass, 0 fail. |
| R29 | Regression | PASS | Nexo Family 28 pass. `test:nua-executive` 39 pass. |
| R30 | Regression | PASS | Typecheck 0. ESLint 0 on the two files changed here. Production build 0. |

## Regression

Commands were run after the detachment change, from `frontend`, with `NODE_OPTIONS=--max-old-space-size=8192` where the script does not already set it.

- `npx tsx --test app/lib/nexo-family/*.test.ts`: 28 pass, 0 fail.
- `npm run test:nua-executive`: 39 pass, 0 fail.
- `npm run test:scene`: vitest 31 files, 180 tests, exit 0. The node summary in that captured log was truncated, so `npm run test:scene:node` was run again to a file: 296 pass, 0 fail, exit 0.
- `npm run typecheck`: exit 0.
- `npx eslint` on `NexoraParetoVisualView.tsx` and `nexoParetoEngine.test.ts`: exit 0.
- `npm run build`: exit 0. Next 16 compiled the production build, including `/executive`.

Full-product regression beyond these suites was not run.

## Risks

- Browser-local authority: UNRESOLVED. Deck membership is local.
- Server-side multiuser authorization: DEFERRED. Not certified.
- Executive Deck isolation with real Objects: UNRESOLVED. Not exercised with a canonical Object.
- Object-deletion failure recovery: UNRESOLVED. Deletion was not run.
- Dataset-detachment failure recovery: UNRESOLVED. No failure injection exists, and none was added.
- Historical KPI-series ownership: DEFERRED.
- Limited natural-language recognition: UNRESOLVED.
- Existing “this week” subject-resolution defect: UNRESOLVED. Left unchanged.
- Replay aggregate discrepancy of 914 versus 915: UNRESOLVED.
- Analytical group focus: DEFERRED TO NFA.
- Direct source-row navigation: DEFERRED TO NFA.
- Historical Pareto result persistence: DEFERRED. The active chart is shell state.
- Unexecuted full-product regression: UNRESOLVED beyond the suites above.

## Commit recommendation

Do not describe this work as fully runtime-certified. The proposed message, if a later review authorizes a commit, is: “Integrate admitted NexoPareto analytics with Advisor and Director”. Do not stage the eighteen `backend/**/__pycache__/*.pyc` files, `backend/data/evolution_memory_store.json`, `frontend/artifacts/sim-test/OUT-DIR-1-R2/r4-replay.json`, `backend/.cache`, replay JSON under `backend/backend/data/replay/current`, or `frontend/.next-visibility-dev`. This gate did not run `git add`, commit, or push.
