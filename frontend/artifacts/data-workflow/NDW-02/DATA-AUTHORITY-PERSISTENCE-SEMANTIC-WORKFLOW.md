# NDW-02 — Data Authority, Persistence & Semantic Workflow

## A. Executive verdict

Hosted semantic persistence is **PARTIALLY CERTIFIED**.

A disposable hosted workspace accepted `ndw02_production.csv` with Product unresolved. An authorized revision of the existing `hosted_data_source` row stored the manager-confirmed Product mapping. An independent read of that row returned the same source id, the same record ids, the raw value `A`, and Product confirmed as `production.product`. Rebuilding the client projection from that read and asking the existing Advisor route produced NexoPareto groups A 13, B 7, and C 1, total 21.

Browser refresh, Demo return, and Workspace reactivation were not observed. The public Render deployment was not changed. Hosted durability is certified for the isolated hosted store, not for a browser session and not for the deployed site.

Local semantic persistence was not re-run as a browser workflow. The local confirmation path still writes IndexedDB and was not replaced.

## B. Repository baseline

| Check | Result |
| --- | --- |
| Root | `/Users/bahadoors/Documents/StateStudio` |
| Branch | `main` |
| HEAD | `aa337d43308bbd7bcc1ce366b13289a4323700b2` |
| Recorded `origin/main` | `aa337d43308bbd7bcc1ce366b13289a4323700b2` |
| Parent | `5dcc9aa5dee2ea818dfd03c0c327d8d77b775629` |
| Subject | Integrate admitted NexoPareto analytics with Advisor and Director |
| Index | Empty. Nothing staged. |
| HEAD after implementation | Unchanged |

Unrelated dirty files were left in place. See section Z.

## C. NDW-01 root-cause confirmation

NDW-01 is unchanged at `frontend/artifacts/data-workflow/NDW-01/DATA-WORKFLOW-ARCHITECTURE-AUDIT.md`.

The source still matches that finding:

- `acceptHostedPendingCsv` inserts `hosted_data_source` at accept time.
- The Data page confirmation previously called `commitPreparedCsvRealDataImport` and `persistCsvRealDataImportDurabilityBrowser`.
- `loadHostedManagerSnapshot` replaces that workspace projection from `prepared_json`.
- The source route previously exported only DELETE.

The new hosted test reproduces the accept-time state: Product is `production.product` and `confirmed` is false. After revision, an independent snapshot read returns `confirmed` true.

## D. Existing authority inventory

| Responsibility | Owner | Correction |
| --- | --- | --- |
| Hosted dataset row | `hostedManagerData.ts` / `hosted_data_source` | Update the same row |
| Hosted HTTP authorization | `hostedManagerDataHttp.ts` `authorizeHostedDataRequest` | New POST uses the same gate |
| Browser projection | `hostedManagerDataClient.ts` `applyHostedManagerSnapshot` | Client installs the returned snapshot |
| Local durability | `csvRealDataImportDurability.ts` | Unchanged. Not a hosted success signal |
| Semantic catalog and roles | `csvRealDataVerticalSlice.ts` | Revision validates targets against `CSV_MAPPING_TARGETS` and `csvMappingRole` |
| Deck references | `nexoraDeckDatasetReferenceAuthority.ts` | Not written by semantic revision |
| Pareto calculation | `nexoParetoEngine.ts` | Not modified |
| Evidence readiness | `nexoFamilyEvidenceReadiness.ts` | Not modified. `unit-unknown` stays non-blocking |
| Advisor speech | `nexoFamilyAdvisorRoute.ts` | `unit-unknown` is no longer spoken as a lost confirmation |

## E. Architectural correction

Before: confirmation updated the browser and IndexedDB. Refresh restored the accept-time mapping.

After: hosted confirmation calls `reviseHostedSourceSemantics`. That updates `import_id`, `mapping_json`, and `prepared_json` on the existing `source_id`. The function then calls `readHostedManagerDataSnapshot`. The client installs that snapshot for the same workspace id only.

No second semantic table, semantic registry, Advisor, or Pareto calculator was added.

## F. Hosted revision API contract

`POST /api/nexora/workspaces/:workspaceId/data/sources/:sourceId/semantics`

Request body:

- `confirmed: true` is required.
- `expectedImportId` is the current `import_id`.
- `mapping` is the reviewed semantic mapping.

The body must not contain `csvText`, `deckId`, `ownerUserId`, `userId`, or `accountId`.

Success returns the workspace snapshot from `readHostedManagerDataSnapshot`.

Errors:

| Code | HTTP | When |
| --- | --- | --- |
| `authentication_required` | 401 | No principal |
| `source_not_found` | 404 | Unknown, deleted, or other-workspace source |
| `stale_revision` | 409 | `expectedImportId` does not match |
| `invalid_csv` | 400 | Unknown target, dimension given a period quantity, missing confirmation, raw text, or deck field |
| `data_store_unavailable` | 503 | Store cannot be opened |

An identical mapping with the current import id returns the current snapshot and does not mint another source or another import id.

## G. Authorization contract

`postSourceRevision` calls `authorizeHostedDataRequest` before reading the mutation body. The caller is not trusted because the body names a workspace or source.

The unauthenticated call in the test returned 401. A revision addressed to another workspace's source id returned `source_not_found` and did not change the stored import id. Payload checks reject ownership fields, `csvText`, `deckId`, and `confirmed !== true` before the store write.

This does not certify server-side multiuser authorization beyond this operation. One existing Python authorization test could not run because `fastapi` is not installed in the environment used here. That failure is environmental and was not changed.

## H. Semantic transaction lifecycle

Hosted confirmation:

1. The Change Meaning editor keeps the proposal as a draft.
2. Review impact still only prepares a local proposal.
3. Confirm sets “Saving the confirmed meaning…” and disables the button.
4. The client POSTs the mapping and the current import id.
5. The server validates, checks the revision, and updates the existing row.
6. The response snapshot is installed for that workspace.
7. The editor closes only after that install. The message is “Meaning saved.”

Failure leaves the editor open, leaves the draft, and does not describe the proposal as saved. The local IndexedDB path is not used as a hosted success.

Local confirmation still commits in the browser store and writes IndexedDB. A failed IndexedDB write restores the previous export.

## I. Revision and concurrency contract

Dataset identity is `source_id` / `sourceContextId`. Revision identity is `import_id`.

- Current revision: a matching `expectedImportId` writes a new import id of `{sourceId}:meaning:{timestamp}` on the same source.
- Stale revision: a later call with the old import id throws `stale_revision`. The test read the row again and the newer import id was still there.
- Duplicate submission: the same mapping with the current import id does not change the import id and does not create a second source.
- Workspace transition: `installAuthoritativeWorkspaceCsv` replaces only the workspace id on the committed imports. A response for workspace A does not replace workspace B. A two-browser late-response test was not run.

## J. Serialization and hydration contract

The stored record remains `mapping_json` and `prepared_json` on `hosted_data_source`. No schema migration was added.

The revision rebuilds prepared rows from `csvTextFromStoredParse` of the stored parse, then applies the validated mapping through `prepareCsvRealDataImport` with the existing `sourceContextId`. Record ids and row numbers must match or the write is rejected.

Confirmed target, role, and confirmation status travel inside the mapping. Measurement unit is not a stored confirmation. `inspectDataset` still copies `CSV_MAPPING_TARGETS.unit`. `production.defective` remains unit null. `cost.operating` remains USD. Categorical dimensions do not receive a unit.

## K. Measurement-unit findings

`unit-unknown` is still added when a confirmed measure has a null catalog unit. It is still absent from the blocking list. Pareto admission was not changed to hide it.

The spoken refusal no longer says “The measure does not have a confirmed unit.” That sentence described a catalog null as if a manager confirmation had been lost. The limitation remains on the evidence record. A dedicated unit control was not added.

## L. Manager confirmation and failure recovery

| Outcome | Manager-visible behavior |
| --- | --- |
| In progress | “Saving the confirmed meaning…” and the confirm button is disabled |
| Durable success | Editor closes. “Meaning saved.” Projection matches the snapshot |
| Store unavailable | Server throws. Test confirmed the import id and unresolved Product remain. UI says the change was not saved and tells the manager to reload if the request may have been sent |
| Stale revision | “This meaning was already changed. Reload the dataset and review it again.” |
| Missing source | “This dataset is no longer available.” |
| Other failure | “The change was not saved. The previous meaning remains.” Draft stays |
| Cancel | Draft is discarded. No hosted write |

An uncertain response is not retried automatically and is not converted into an IndexedDB success. The UI tells the manager to reload. That reload path was not observed in a browser.

## M. Workspace, Demo, and Deck lifecycle

Hosted activation already calls `loadHostedManagerSnapshot`. After this change, that read returns the revised mapping if the revision committed. This was proven by a second `readHostedManagerDataSnapshot` in the test, then `applyHostedManagerSnapshot`, then the Advisor route.

Browser refresh, Demo switching, Workspace switching, Deck switching, and Data page reopen were not executed. They must not be described as observed.

## N. Dataset identity and reference preservation

The test kept `sourceContextId`, file name `ndw02_production.csv`, the first raw value `A`, and the record ids. The SQL update does not write deck tables, observations, objects, or KPI selections.

A deck reference was assigned after the reload, and the authorized route calculated Pareto. The test did not assign the deck before the revision, so survival of a pre-existing deck reference is by the update column list, not by a before-and-after deck read.

Deleting the source makes a later revision `source_not_found` and the snapshot empty. Replacement policy was not re-executed.

## O. Advisor and evidence consistency

After the independent snapshot was installed, `routeNexoFamilyAdvisorInquiry` for “Which products contribute most to defective units?” used the confirmed Product mapping. The result was A 13, B 7, C 1, total 21. The answer text did not include the old unit sentence.

No NexoPareto-specific semantic cache was added.

## P. Reference Pareto results

Fixture `ndw02_production.csv`, five data rows.

After hosted revision and an independent snapshot read:

| Product | Defective units |
| --- | --- |
| A | 13 |
| B | 7 |
| C | 1 |
| Total | 21 |

Contribution percents, cumulative percents, the 80% set, and row-2/row-5 provenance were not asserted on this hosted path. Existing local Pareto tests still assert the engine’s deterministic math, including row labels on their own fixture.

## Q. Object and KPI regression

`canonicalObjectKpiGuidance.test.ts`: 9 passed, including planned-production guidance.

`nexoParetoEngine.test.ts` still includes the local object-scoped total 13 and the Department operating-cost total 10000. Those tests were not rewritten onto the hosted revision path.

Hosted revision does not call the KPI selection store or the object registry. Preservation of Production Cell A, its responsibility, its dataset link, and `kpi.production.plan-attainment` was not re-executed against a hosted revision. Plan Attainment 70% was not recalculated on the hosted fixture in this gate.

## R. Hosted persistence integration evidence

`frontend/app/lib/workspace-auth/hostedManagerData.test.ts`

- `hosted semantic revision stays on the same source and survives an independent read` passed.
- `hosted semantic revision does not report success when storage is unavailable` passed.
- The existing hosted manager-data test passed in the same run.

The store is the existing PGlite test adapter opened with `openHostedWorkspaceDatabaseForTests`. It is not the Render database. The manager’s NF05 Manufacturing workspace was not used.

## S. Browser observations

Not run.

The unpublished source cannot be verified by refreshing https://statestudio.onrender.com. No disposable hosted browser session was started. Browser storage was not injected.

## T. T01–T68 verification matrix

| ID | Status | Evidence |
| --- | --- | --- |
| T01 | PASS | Source inspection. HEAD and origin/main are `aa337d43`. Index empty. |
| T02 | PASS | Source inspection and integration test. Accept leaves Product unconfirmed. |
| T03 | PASS | Source inspection. Update is on `hosted_data_source`. |
| T04 | PASS | Source inspection. No second semantic store. |
| T05 | PASS | Integration test. Authorized revision returns a snapshot. |
| T06 | PASS | Integration test. Same `sourceContextId`. |
| T07 | PASS | Integration test. Source id unchanged. |
| T08 | PASS | Integration test. First record value remains `A`. |
| T09 | PASS | Integration test. Record ids unchanged. |
| T10 | PASS | Integration test. Product `confirmed` true in the stored row. |
| T11 | PASS | Integration test. Second `readHostedManagerDataSnapshot`. |
| T12 | PASS | Integration test. New import id on the independent read. |
| T13 | PASS | Integration test and role assertion. Product stays `production.product`, role dimension. |
| T14 | PARTIAL | Source inspection. Unit stays a catalog derivation. The revision test did not assert a unit string. |
| T15 | PASS | Source inspection. `unit-unknown` is still non-blocking. Speech no longer calls it a lost confirmation. |
| T16 | PASS | Source inspection. Period control requires `csvMappingRole` additive-measure. Product and Department are dimensions. |
| T17 | PASS | Integration role assertion plus existing NF03R and NF04 Department tests. |
| T18 | PASS | Source inspection. Hosted confirm awaits the POST before closing. |
| T19 | PASS | Integration test. Store failure rejects. UI source does not close the editor. |
| T20 | PASS | Integration test. Failed save leaves Product unconfirmed. |
| T21 | PARTIAL | Source inspection. Failure returns before clearing the draft. No UI test. |
| T22 | PARTIAL | Source inspection. The failure copy tells the manager to reload. No dropped-response test. |
| T23 | PASS | Integration test. `postSourceRevision` returned 401. |
| T24 | PASS | Integration test. Other workspace source returns `source_not_found`. |
| T25 | PASS | Integration test. Old import id returns `stale_revision` and the new id remains. |
| T26 | PASS | Integration test. Unknown target, deck field, csv text, and unconfirmed flag are refused. |
| T27 | PASS | Integration test. Stale write does not replace the newer import id. |
| T28 | PASS | Integration test. Identical mapping keeps one source and the same import id. |
| T29 | PARTIAL | Source inspection. Install replaces one workspace bucket. No two-context test. |
| T30 | PASS | Integration test. Independent read, then projection, then Pareto. |
| T31 | NOT RUN | No browser refresh. |
| T32 | NOT RUN | No browser Workspace switch. |
| T33 | NOT RUN | No browser Demo switch. |
| T34 | PARTIAL | Source inspection. Revision SQL does not write deck rows. Deck switch was not observed. |
| T35 | NOT RUN | Data page was not reopened in a browser. |
| T36 | PARTIAL | Source inspection of the UPDATE column list. Deck was assigned after reload, not before revision. |
| T37 | PASS | Existing family admission tests still refuse an unauthorized dataset. |
| T38 | PARTIAL | Existing detach behavior still passes in the Pareto file. Not repeated after a hosted revision. |
| T39 | PASS | Integration test. Deleted source revision is `source_not_found` and the snapshot is empty. |
| T40 | NOT RUN | CSV replacement was not repeated after a semantic revision. |
| T41 | PASS | Integration test. The Advisor route answered from the reloaded snapshot. |
| T42 | PASS | Integration test. Evidence produced A 13, B 7, C 1. |
| T43 | PARTIAL | The committed snapshot is the success result. No browser confirmation click. |
| T44 | PASS | Integration test. Total 21 and groups 13/7/1 after the independent read. |
| T45 | NOT RUN | No browser refresh. |
| T46 | NOT RUN | No Workspace transition in a browser. |
| T47 | NOT RUN | Confirmed-to-unconfirmed was not submitted through the new operation. |
| T48 | NOT RUN | No analytical presentation was held across a revision. |
| T49 | NOT RUN | Object identity was not created on the hosted fixture. |
| T50 | NOT RUN | Object dataset association was not created on the hosted fixture. |
| T51 | NOT RUN | Approved KPI selection was not saved on the hosted fixture. |
| T52 | PARTIAL | Existing local guidance and Pareto tests still pass. 70% was not recomputed on the hosted fixture. |
| T53 | PARTIAL | Existing local object-scoped test still expects 13. Not repeated on the hosted fixture. |
| T54 | PASS | Existing publication tests still pass. No combined KPI was added. |
| T55 | PARTIAL | Local confirm code remains the IndexedDB path. That path was not re-executed. |
| T56 | PASS | Family route tests passed. |
| T57 | PARTIAL | Pareto Director rendering tests inside `nexoParetoEngine.test.ts` passed. Scene suites were not run. |
| T58 | PARTIAL | The family route test still keeps NexoCause closed. The populated NexoCause suite was not run. |
| T59 | NOT RUN | Stage controls were not exercised. |
| T60 | PASS | Source inspection. Hosted write requires `confirmed: true`. KPI approval code was not changed. |
| T61 | PARTIAL | Unauthenticated revision returned 401. Node auth tests in the same run passed. The Python FastAPI test failed: `ModuleNotFoundError: fastapi`. |
| T62 | PARTIAL | Family tests passed. `npm run test:nua-executive` was not run. |
| T63 | NOT RUN | Scene Vitest and Scene Node were not run. |
| T64 | PASS | `tsc --noEmit` exit 0. |
| T65 | PASS | `npx eslint app` exit 0. 0 errors, 494 warnings. None in the NDW-02 files. Targeted eslint of the changed files was clean. |
| T66 | PASS | `next build` exit 0. The route table includes `.../sources/[sourceId]/semantics`. |
| T67 | PASS | Source inspection. Unrelated dirty files remain. See Z. |
| T68 | PASS | No stage, commit, push, or deploy. HEAD unchanged. |

## U. Final regression results

These counts are the tests that ran. They are not a sum of unique product cases.

| Suite | Result |
| --- | --- |
| Hosted manager data, including the two new revision tests | Passed |
| Nexo Family route, boundary, evidence, semantic dimension, Pareto engine | Passed in one combined run of 41, with one unrelated Python failure |
| KPI guidance | 9 passed |
| Hosted authentication node tests | Passed in that combined run |
| `hosted mode closes GitHub, customer monitoring, and legacy FastAPI` | Failed. `fastapi` is not installed for that Python process. Not modified. |
| Typecheck | Exit 0 |
| ESLint `app` | Exit 0, 0 errors, 494 warnings |
| Production build | Exit 0 |
| Scene Vitest, Scene Node, `test:nua-executive` | Not run |

## V. Duplicate architecture prevention

New functions extend the existing hosted owner:

- `reviseHostedSourceSemantics` and `validatedSemanticMapping` in `hostedManagerData.ts`
- `semanticRevisionRequestError` and `postSourceRevision` in `hostedManagerDataHttp.ts`
- `reviseHostedSourceSemantics` in `hostedManagerDataClient.ts`
- `POST` in `app/api/nexora/workspaces/[workspaceId]/data/sources/[sourceId]/semantics/route.ts`

There is no second dataset authority, semantic registry, Advisor, Pareto calculator, Nexo Family store, or authorization bypass. `calculateNexoPareto` was not edited.

## W. Exact modified and added files

Modified source:

- `frontend/app/lib/workspace-auth/hostedManagerData.ts`
- `frontend/app/lib/workspace-auth/hostedManagerDataHttp.ts`
- `frontend/app/lib/workspace-auth/hostedManagerDataClient.ts`
- `frontend/app/executive/nex-mvp/data/NexoraExecutiveDataExplorer.tsx`
- `frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.ts`

Modified test:

- `frontend/app/lib/workspace-auth/hostedManagerData.test.ts`

Added source:

- `frontend/app/api/nexora/workspaces/[workspaceId]/data/sources/[sourceId]/semantics/route.ts`

Added documentation:

- `frontend/artifacts/data-workflow/NDW-02/DATA-AUTHORITY-PERSISTENCE-SEMANTIC-WORKFLOW.md`

NDW-01 was not rewritten.

## X. Remaining risks

| Risk | Status |
| --- | --- |
| Server-side multiuser authorization beyond this operation | UNRESOLVED |
| Full-product regression, including Scene and executive suites | NOT VERIFIED |
| Non-Pareto Director browser verification | NOT VERIFIED |
| Populated NexoCause browser verification | NOT VERIFIED |
| Request-overlap timing | UNRESOLVED |
| Dataset deletion and detachment failure recovery in the browser | NOT VERIFIED |
| Object deletion failure recovery | UNRESOLVED |
| Historical KPI series | UNRESOLVED |
| Limited natural-language recognition, including the early “I'll use” file reply | DEFERRED |
| “this week” defect | UNRESOLVED |
| Replay discrepancy 914 versus 915 | UNRESOLVED |
| Analytical Focus | DEFERRED |
| Direct record navigation | DEFERRED |
| Historical analytical result persistence | DEFERRED |
| Stage card obstruction | UNRESOLVED |
| Narrow analytical table layout | DEFERRED |
| Workspace Business Profile | DEFERRED |
| NexoSync and other family engines | UNRESOLVED |
| Browser refresh of a hosted confirmation | NOT VERIFIED |
| Deployed Render runtime of this source | NOT VERIFIED |

## Y. Deferred NDW-03 scope

Still deferred:

- Dataset master–detail layout
- Simultaneous Data and Advisor accessibility
- Conversational semantic clarification and editable Advisor proposals
- The “I'll use {file}.” intercept
- Unit-selection control
- Review impact presentation
- Actionable refusal recovery
- Dataset assignment guidance
- Readiness terminology and technical identifier presentation
- Pending-import navigation
- Analytical chart layout

NDW-02 changed only the hosted write path, the confirmation wait/failure copy, the period control’s role check, and the unit-unknown sentence.

## Z. Repository integrity

HEAD remains `aa337d43308bbd7bcc1ce366b13289a4323700b2`. The index was empty at the end of the gate. Nothing was staged, committed, pushed, or deployed.

Unrelated dirty paths still present include backend `__pycache__` files, `backend/data/evolution_memory_store.json`, `frontend/artifacts/sim-test/OUT-DIR-1-R2/r4-replay.json`, `backend/.cache/`, replay JSON under `backend/backend/data/replay/current/`, `frontend/.next-visibility-dev/`, the excluded NF-04 screenshots, `frontend/artifacts/nexo-family/NF-05/`, and the NDW-01 report.

## AA. Final recommendation

Keep this change as the hosted semantic revision on the existing source. Do not treat browser lifecycle or the Render site as certified. Do not start NDW-03 until the manager reviews this gate.

## AB. Required manager decision

Decide whether PARTIALLY CERTIFIED hosted persistence, with a proven store write and independent read but without browser lifecycle observation, is enough to authorize NDW-03 planning.

Do not authorize publication or Render deployment from this gate.

## Certification summary

| Area | Verdict |
| --- | --- |
| Hosted Semantic Persistence | PARTIALLY CERTIFIED |
| Local Semantic Persistence | NOT VERIFIED |
| Hosted Revision Authorization | CERTIFIED FOR TESTED CONTRACT |
| Architectural Integrity | CERTIFIED |
| Managerial Data Workflow | IMPROVEMENT REQUIRED |
| NDW-03 Readiness | CONDITIONALLY READY |
| Production Deployment | NOT PERFORMED |
