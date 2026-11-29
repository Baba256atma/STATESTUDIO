# NF-04V-F — Managerial workflow closure

This note records the managerial workflows that NF-04V-R left open. It does not rewrite the NF-04, NF-04R, NF-04V, or NF-04V-R reports.

Verdict: **PARTIALLY CERTIFIED**.

The later certification and commit review is `frontend/artifacts/nexo-family/NF-04C/CERTIFICATION-AND-COMMIT-REVIEW.md`. This partial finding stays as it was.

The Object, responsibility, source link, approved KPI, 70% Plan Attainment, Object-scoped Pareto, and deleted-Object invalidation workflows were observed in the browser. An existing non-Pareto chart and a populated NexoCause investigation were not. Request overlap is prevented by the existing conversational handler; a timed second submission was not captured in the browser.

## Baseline

Repository `/Users/bahadoors/Documents/StateStudio`. Branch `main`. HEAD and `origin/main` are `5dcc9aa5dee2ea818dfd03c0c327d8d77b775629`. The index was empty and was not staged. The NF-04V-R deck-membership check remains in `NexoraParetoDirectorSurface`.

Application `http://localhost:3000/executive`. Disposable workspace `NF04VF Managerial KPI` (`nf04vf_managerial_kpi_mx2aqwlw`), department deck Production.

## Navigation map

The compact left rail shows Home, Data, and Journal. Objects is behind More (`executive-nav-more`, the `···` control) as `executive-nav-objects` (label Ob). That sets `activeNav` to Objects. On a business workspace with an active deck, `NexoraOrganizationalObjectControls` mounts.

- Add object: `nexora-org-add`, then `nexora-org-create-form`. Type, name, responsibility, and “Show on {deck}” are saved by `createCanonicalObject`.
- Responsibility is stored on the canonical object. Edit uses `updateCanonicalObjectResponsibility`.
- Source link: “Map from a committed dataset”, then object, dataset, source-key column, source record, Preview source link, Approve source link. Owner: `approveSourceAssociation`.
- KPI: selecting the object shows `adviseCanonicalObjectResponsibility`. The manager checks a suggestion and uses Save KPI selection (`saveCanonicalObjectKpiSelection`). Suggestions are not approvals.
- Delete: the stage inspection card (`nexora-org-delete`) calls `deleteCanonicalObject`.
- NexoCause: the stage control opens `NexoraCausalInvestigationView`. Executive says it does not hold an investigation. A department deck has Create investigation (`nexora-causal-create`).
- Existing trend chart: the live test path is “Show me Inventory.” then “Show me a chart.” on the CSV MVP demo subject `obj-inventory`. That subject is not the manufacturing demo profile.

## Object, responsibility, data, and KPI

Object `org:nf04vf_managerial_kpi_mx2aqwlw:o1`, type `ORGANIZATION_UNIT`, name Production Cell A, shown on Production. Responsibility: “Meet the planned production quantity for Product A, monitor actual production output, and identify production performance deviations.” It survived refresh. Evidence: `nf04vf-object-created.png`, `nf04vf-object-responsibility.png`.

Dataset `csv:nf04vf_managerial_kpi_mx2aqwlw:nf04vf-plan-csv`, file `nf04vf-plan.csv`, revision `RDI-76837303`, referenced by Production. Date, Planned Production, Actual Production, and Defective Units used the existing targets `date`, `production.planned`, `production.actual`, and `production.defective`. Product was confirmed as `production.product`. The formula reads planned and actual, not production total capacity or used capacity, so those capacity targets were not used.

Source link: `csv:nf04vf_managerial_kpi_mx2aqwlw:nf04vf-plan-csv/Product A`. Evidence: `nf04vf-source-association.png`. The link survived refresh.

The required responsibility did not match the existing plan-attainment patterns, because `\bplan\b` does not match “planned”. The existing rule now also matches “planned production”. After that, the suggestion was Production Plan Attainment, readiness ready, reason “Plan attainment fits ‘Meet the planned production quantity for Product A’.” Save KPI selection stored `kpi.production.plan-attainment` only. Status: reviewed. It remained after refresh. Evidence: `nf04vf-approved-kpi.png`, `nf04vf-kpi-preserved.png`.

## Numerical result

Advisor, after the approved selection:

“Production Cell A — Production Plan Attainment for 2026-11-01 through 2026-11-02. Planned quantity 200. Actual quantity 140. Attainment 70%. Source nf04vf-plan.csv. CSV rows row-2, row-3.”

No Pareto chart was drawn. The existing `computeNexoraKPI` path produced the percentage. Evidence: the conversation text; `nf04vf-plan-attainment-70.png` shows the approved selection, and the 70% sentence is in the conversation beside that panel.

After that read-only inquiry the approved selection was still only Production Plan Attainment, the responsibility was unchanged, and the source link was unchanged. Refresh kept all three.

## Object-scoped Pareto

Second object `org:nf04vf_managerial_kpi_mx2aqwlw:o2`, Scope Cell, linked only to Product A on `nf04vf-scope.csv`, revision `RDI-820a1fd1`.

“Which products contribute most to defective units for Scope Cell?” returned total 13. Product A contributes 13 (100%), cumulative 100%. One group, not a comparison across groups. Product B and Product C were not in the result. The chart showed the same total, one bar, and the same limitation. Evidence: `nf04vf-object-scoped-pareto.png`.

## Deleted object

Deleting Scope Cell from its stage card first left the chart current. `NexoraParetoDirectorSurface` checked the dataset and deck, not the scoped object. It now requires a scoped object to still be `ACTIVE`, using `getCanonicalObject`. After that change the chart became stale.

The first repeat of the question still analyzed the deck dataset and returned total 21, because a deleted name was ignored and the deck file was used. `routeNexoFamilyAdvisorInquiry` now refuses when the utterance names one deleted object: “Scope Cell is no longer an active Object, so I did not analyze another subject or dataset in its place.” The chart was absent. The source file remained. Evidence: `nf04vf-deleted-object.png` shows the earlier whole-file chart that the refusal then cleared. The refusal sentence was read from the conversation.

The first Delete click removed Production Cell A, because that object’s inspection card was the open card. The 70% result and the refresh preservation had already been recorded. No objects remained after Scope Cell was deleted. Failure recovery for a failed delete was not exercised.

## Executive deck

While the objects existed they were marked On Production. Executive’s own note is “Workspace view. Cross-deck references are not assigned.” After the objects were deleted, Executive still had zero organizational objects. Asking it to analyze `csv:nf04vf_managerial_kpi_mx2aqwlw:nf04vf-scope-csv` did not run and said the dataset is not authorized for this Deck. No chart appeared. This is browser-local deck membership, not server-side multiuser authorization. Evidence: `nf04vf-executive-deck-isolation.png`.

## Existing chart and NexoCause

Opening the manufacturing demo and asking “Show me Inventory.” returned “I couldn't find a clear match for Inventory.” The trend the existing tests render belongs to the CSV MVP Inventory subject `obj-inventory`, which this demo profile does not expose. No observations were fabricated, and no non-Pareto chart rendered. Blocker class: existing workflow inputs are not available in the manufacturing demo. Owner: `nexoraVisualGuidanceIntent` and the demo subject catalog. This blocks a rendered-chart certification. It does not require a new chart engine.

NexoCause on a department deck can create an investigation through `nexora-causal-create`. A readable Advisor investigation also needs an active object and a hypothesis that names that object. Those steps were not completed after the disposable objects were deleted. No investigation was fabricated. Blocker class: the existing workflow can be completed; this session did not finish it. Owner: `NexoraCausalInvestigationView` and `resolveNexoCauseTurn`. Pareto did not intercept the earlier causal question in NF-04V-R.

## Request control

`onSubmitConversationalUtterance` returns immediately when `conversationalProcessingRef.current` is set. Both conversational submit controls use `disabled={processing || localGuard}`. A second turn cannot start through that handler while the first is active. Turns in this session finished synchronously, so the disabled moment was not captured on screen. No second request framework was added. The Pareto calculator stays synchronous.

## Governance

The 70% inquiry did not change the approved KPI, responsibility, source link, or dataset revision. Object creation, source approval, KPI save, and deletion were manager actions. Analysis did not create an investigation or a decision. The later whole-file answer was a routing defect, corrected above, not an authorized organizational change.

## Regression

After the guidance, surface, and deleted-name changes:

- Nexo Family tests plus the KPI guidance file: 37 pass, 0 fail. The guidance file is 9 of those. The five family files remain 28 pass.
- `npm run test:nua-executive`: 39 pass, 0 fail.
- Scene vitest: 31 files, 180 tests, exit 0.
- Scene node: 296 pass, 0 fail.
- ESLint on the files changed in this gate: exit 0.
- The first typecheck and build failed on the new test: a duplicate import and a subject kind the type does not allow. Both were test-only. The corrected typecheck exited 0. The corrected production build compiled and exited 0. An earlier typecheck attempt ran out of heap while another check was still exiting; it was rerun.

## Risks

- Browser-local authority: UNRESOLVED.
- Server-side multiuser authorization: DEFERRED.
- Executive isolation with real objects: PARTIALLY RESOLVED. Objects were created on Production only, then deleted. Executive refused the department dataset.
- Object-deletion failure recovery: UNRESOLVED.
- Dataset-detachment failure recovery: UNRESOLVED.
- Historical KPI series: DEFERRED.
- Limited natural language: PARTIALLY RESOLVED for “planned production” and a deleted object name. Other phrasing remains limited.
- “This week” subject defect: UNRESOLVED.
- Replay 914 versus 915: UNRESOLVED.
- Analytical group focus and direct row navigation: DEFERRED TO NFA.
- Historical Pareto persistence: DEFERRED.
- Full-product regression: UNRESOLVED beyond the suites run here.
- Stage data card covering the chart: UNRESOLVED. Not redesigned.
- Crowded table columns at 640px: UNRESOLVED. Not redesigned.

## Commit

Do not describe this as fully certified. Suggested message, after a later review: “Integrate admitted NexoPareto analytics with Advisor and Director”. Nothing was staged or committed.
