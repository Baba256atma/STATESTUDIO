# NF-04C — Certification review and controlled commit preparation

This review decides whether the accumulated Nexo Family work can be proposed as a controlled repository baseline. It does not implement an engine, start NF-05, or start NFA-01. Nothing was staged, committed, pushed, or deployed.

Three conclusions stay separate.

| Conclusion | Verdict |
| --- | --- |
| Runtime certification | PARTIALLY CERTIFIED |
| Controlled commit readiness | CONDITIONALLY READY FOR CONTROLLED COMMIT REVIEW |
| Deployment readiness | NOT READY FOR DEPLOYMENT REVIEW |

## Repository baseline

Repository `/Users/bahadoors/Documents/StateStudio`. Branch `main`. Local HEAD is `5dcc9aa5dee2ea818dfd03c0c327d8d77b775629`, subject “Correct Object selection and KPI draft React lifecycles”. The locally recorded `origin/main` is the same SHA. This gate did not fetch the remote, so that reference is the recorded remote-tracking commit, not a newly verified GitHub state. The index is empty. Unrelated dirty paths were left in place.

Production files last written for this work are earlier than the successful typecheck that finished at 13:52 local on 29 November 2026 and the production build that followed it. The last production edit is `nexoFamilyAdvisorRoute.ts` at 13:46. The last test-only edit is `nexoParetoEngine.test.ts` at 13:50, before that typecheck.

## Certification inventory

| Gate | Objective | What landed | Status left on the record |
| --- | --- | --- | --- |
| NF-01 | Seal the family boundary | `admitNexoFamilyAnalyticalRequest`. Catalog `engineImplemented` and `executionEligible` stay false. | Local seal. Not a commit. |
| NF-02 | Route a recognized family inquiry | `routeNexoFamilyAdvisorInquiry` after existing KPI and NexoCause routes decline. | Routing recorded. Not an engine. |
| NF-03 | Evidence readiness | Confirmed meanings, deck membership, and refusal reasons. | Readiness recorded. |
| NF-03R | Semantic dimensions and multi-entity totals | Grouping dimensions stay unconfirmed until the manager confirms them. Multi-product quantity totals are withheld. | Remediation recorded. |
| NF-04 | Pareto calculation | `calculateNexoPareto` from admitted evidence. | Engine contract recorded. Presentation still limited at that gate. |
| NF-04R | Director and Stage | `directNexoParetoPresentation` and `NexoraParetoDirectorSurface`. Director does not recalculate. | Integration recorded. Browser chart observed later. |
| NF-04V | Runtime Pareto | Production and department Pareto, date filter, workspace isolation. | Partial. Lifecycle and managerial workflows not finished. |
| NF-04V-R | Lifecycle closure | Replacement, deck isolation, meaning, detachment, deletion, zero and single group. Deck-membership staleness fixed. | PARTIALLY CERTIFIED. Eight managerial items left open. |
| NF-04V-F | Managerial workflow | Object, responsibility, source link, approved KPI, 70% Plan Attainment, object-scoped Pareto, deleted-object refusal. | PARTIALLY CERTIFIED. Non-Pareto chart and populated NexoCause not observed. |

Historical partial verdicts were not rewritten as successes.

## NF-04V-F evidence

| Requirement | Status | Evidence level |
| --- | --- | --- |
| R10 Object-scoped Pareto | PASS | Browser. Scope Cell, total 13, Product A only, chart agrees. |
| R11 Deleted Object invalidation | PASS | Browser after two fixes. Chart stale, then the named deleted object is refused. Failed-delete recovery was not exercised. |
| R14 Plan Attainment 70% | PASS | Browser. Planned 200, actual 140, attainment 70%. |
| R15 Existing KPI routing | PASS | Browser. Existing formula speech. No Pareto chart. |
| R16 Non-Pareto Director chart | Not closed | Browser attempt on the manufacturing demo. No chart rendered. |
| R17 Populated NexoCause | Not closed | Create form exists. No populated investigation was finished. |
| R22 Request overlap | Prevention in source | Handler returns while a turn is active. A timed overlap was not captured. |
| R25 Approved KPI preservation | PASS | Browser before and after the 70% inquiry, and after refresh. |

Executive deck: objects were On Production only. After deletion, Executive still had zero objects and refused the department dataset id. That is browser-local membership.

Responsibility and the Product A source link survived refresh. The 70% inquiry did not change the approved KPI, responsibility, source link, or dataset revision, and it did not create an investigation or a decision.

Nexo Family tests: 28 pass. KPI guidance: 9 pass. Together: 37 pass, 0 fail. Executive: 39 pass. Scene vitest: 31 files, 180 tests. Scene node: 296 pass. ESLint on the files changed before the final test-only correction: exit 0. Typecheck after that correction: exit 0. Production build after that typecheck: exit 0. The first typecheck and build failed on a duplicate test import and an invalid test subject kind. Those were test-only and were corrected before the successful typecheck.

`nf04vf-plan-attainment-70.png` shows the approved selection. The 70% sentence was read from the conversation. `nf04vf-deleted-object.png` shows the pre-fix whole-file chart, not the later refusal.

## Capability matrix

| Capability | Classification | Evidence |
| --- | --- | --- |
| Admission boundary | CERTIFIED | Source and boundary tests. Catalog execution stays false. |
| Advisor routing | CERTIFIED | Route tests and browser KPI versus Pareto split. |
| Evidence readiness | CERTIFIED | Browser refusals for unconfirmed meaning, foreign deck, and missing evidence. |
| Semantic dimensions | CERTIFIED | Browser confirmation and ignore. |
| Multi-product import | CERTIFIED | Multi-product total withheld. Scoped Pareto uses the product link. |
| Pareto calculation | CERTIFIED | Engine tests and browser totals. |
| Pareto presentation | CERTIFIED | Director adapter copies the result. Surface checks revision, deck membership, and object lifecycle. |
| Production Pareto | CERTIFIED | Browser. |
| Department Pareto | CERTIFIED | Browser. |
| Date-scoped Pareto | CERTIFIED | Browser. |
| Object-scoped Pareto | CERTIFIED | Browser. |
| Numerical Plan Attainment | CERTIFIED | Browser 200 / 140 / 70%. |
| KPI approval preservation | CERTIFIED | Browser through refresh for that inquiry. |
| Dataset replacement | CERTIFIED | Browser. Old revision invalidated. |
| Dataset detachment | CERTIFIED | Browser after the membership check. Failure recovery of a failed detach was not run. |
| Dataset deletion | CERTIFIED | Browser refusal. |
| Meaning changes | CERTIFIED | Browser. |
| Object deletion | CERTIFIED | Browser for a successful delete. Failure recovery not run. |
| Workspace isolation | PARTIALLY CERTIFIED | Browser-local. Not server multiuser security. |
| Deck isolation | PARTIALLY CERTIFIED | Browser-local, including real objects before they were deleted. |
| Existing Director visualization | PARTIALLY CERTIFIED | Automated chart tests passed. The manufacturing-demo browser attempt did not render a chart. |
| Existing NexoCause | PARTIALLY CERTIFIED | Restrictions and empty state observed. A populated investigation was not. Routing does not claim ordinary cause questions. |
| Request lifecycle | PARTIALLY CERTIFIED | Source prevention. No timed overlap. |
| Responsive presentation | PARTIALLY CERTIFIED | 1280, 800, and 640 observed. Narrow table is crowded. Stage card can cover the chart. |
| Production build | CERTIFIED | Exit 0 on the source after the test-only type fix. |
| Other family engines | NOT IMPLEMENTED | Catalog calculation and execution false except Pareto calculation and Pareto presentation. |
| Analytical Focus | DEFERRED | NFA. |
| NexoSync | NOT IMPLEMENTED | Disabled. |

## Director attribution

Verdict: **MISSING VERIFICATION PREREQUISITE**.

“Show me Inventory.” on the manufacturing demo returned “I couldn't find a clear match for Inventory.” The trend covered by `conversationalExecutiveLiveVisualization` and the stage composition chart tests uses the CSV MVP subject `obj-inventory` from `ensureCsvMvpDemoBootstrap` on the overview workspace. That subject is not in the manufacturing profile.

The family recognizer does not match “Show me Inventory.” or “Show me a chart.” NexoChart matches only `nexochart` or “present analytical information graphically.” NexoTime matches `nexotime`, “performance trend,” or “last/past six months.” Plan attainment and ordinary cause questions are declined before family matching. A Pareto presentation is an additional stage surface. It does not replace `NexoraStageContextualVisual`.

Scene vitest and scene node, which include the existing chart lifecycle tests, passed on this source. No new chart engine was added. This is not a demonstrated new regression. It is also not a browser certification of the existing chart.

## NexoCause attribution

Verdict: **MISSING VERIFICATION PREREQUISITE**.

The department deck exposes Create investigation. A readable Advisor investigation also needs an active object and exactly one non-archived hypothesis that names that object. Those steps were not finished after the disposable objects were deleted. No investigation was created for the review.

Family matching for NexoCause is limited to “nexocause engine” and “run a nexocause analysis.” Existing cause questions are an authoritative route and return before family admission. The earlier browser question asked which object to inspect and did not draw Pareto. Executive still refuses to hold an investigation. Protected demo restrictions were not weakened.

An empty investigation view is not a populated investigation. The missing observation is unfinished setup, not a demonstrated new regression.

## Managerial safety

Deleted object: a successful delete removes the object as an active subject. The chart becomes stale when the scoped object is not `ACTIVE`. Naming that deleted object is refused and does not analyze the deck file. A deleted source link is not reused as current evidence in that refusal. Failure recovery for a delete that does not complete was not exercised.

Approved KPI: the reviewed selection survived the 70% inquiry and a refresh. Suggestions stay suggestions until Save KPI selection. Responsibility edits stay on the object update path.

Request lifecycle: `onSubmitConversationalUtterance` returns while `conversationalProcessingRef` is set, and both submit controls are disabled while processing. Deck and workspace changes clear a Pareto presentation whose workspace or deck no longer matches. A late response overwriting a newer one was not timed. Synchronous calculation is not concurrency certification.

Executive deck: objects were visible as On Production. Executive’s note says cross-deck references are not assigned. An explicit foreign dataset id was refused. No new Executive policy was added.

Data integrity: the read-only 70% inquiry preserved dataset revision, confirmed meanings, responsibility, source link, and the approved KPI. It did not create an investigation, decision, or scenario. Saved Scene state was not separately inventoried after that inquiry.

## Architectural integrity

No second registry was added for objects, responsibilities, source links, KPIs, Advisor, Director, NexoCause, admission, evidence, Pareto calculation, or presentation.

The path is: manager inquiry, Advisor, existing context, family evidence resolution, admission, `calculateNexoPareto`, presentation adapter, Director surface, Stage. The surface renders the admitted presentation and checks current authorization. It does not recalculate. Stage does not own the formula. Analysis does not create objects, confirm meanings, approve KPIs, or approve decisions.

NF-01 remains: catalog `engineImplemented` and `executionEligible` are false for every capability, including NexoPareto. A request is eligible only inside admission.

Reviewed diffs in the existing shell, stage, conversational result, semantic import, guidance, and subject reference are family integration. They do not mix an unrelated product change. `canonicalObjectKpiGuidance.ts` adds the pattern `planned production` to the existing plan-attainment rule.

## Capability truthfulness

NexoPareto may be described as an admitted calculation with Advisor speech, a Director presentation, Stage rendering, and source-record inspection. `engineImplemented` and `executionEligible` stay false in the catalog. The other twelve capabilities stay calculation-false and execution-false. NexoSync stays disabled. Placeholder recipes are not operational engines. No second capability registry was added. NexoCause investigations stay in the existing causal domain. Historical series are not claimed.

## Regression evidence applicability

These counts are the latest completed runs, and they match the current production source:

- Family files: 28 pass. The engine file was run again after its test-only type fix: 4 pass.
- KPI guidance: 9 pass.
- `npm run test:nua-executive`: 39 pass, 0 fail.
- `npm run test:scene:vitest`: 31 files, 180 tests, exit 0.
- `npm run test:scene:node`: 296 pass, 0 fail.
- ESLint on the files touched before the test-only correction: exit 0.
- `npm run typecheck` after that correction: exit 0.
- `npm run build` after that typecheck: compiled and exit 0.

Full-product regression beyond these suites was not run. An earlier typecheck ran out of heap while another check was exiting. It was rerun alone and then passed. That out-of-memory exit was not a type error.

## Release risks

| Risk | State | Category |
| --- | --- | --- |
| Browser-local authority | UNRESOLVED | D for server scope. The browser behavior itself is evidenced. |
| Server-side multiuser authorization | DEFERRED | D |
| Executive isolation with real objects | PARTIALLY RESOLVED | C if accepted as browser-local only |
| Object-deletion failure recovery | UNRESOLVED | E |
| Dataset-detachment failure recovery | UNRESOLVED | E |
| Historical KPI series | DEFERRED | D |
| Limited natural language | PARTIALLY RESOLVED | C |
| “This week” subject defect | UNRESOLVED | C. Pre-existing. Left unchanged. |
| Replay 914 versus 915 | UNRESOLVED | C. Pre-existing. Outside this diff. |
| Analytical group focus | DEFERRED | D |
| Direct source-row navigation | DEFERRED | D |
| Historical Pareto persistence | DEFERRED | D |
| Full-product regression | UNRESOLVED | E |
| Non-Pareto Director browser chart | UNRESOLVED as browser proof | B, attributed as a missing prerequisite |
| Populated NexoCause | UNRESOLVED as browser proof | B, attributed as a missing prerequisite |
| Request overlap timing | UNRESOLVED as a timed race | E. Prevention is in the handler. |
| Stage card covering the chart | UNRESOLVED | C |
| Crowded 640px table | UNRESOLVED | C |

No Category A hard blocker was established in this review. That does not mean every possible defect was ruled out.

## Manager acceptance required

1. Runtime certification stays partial because a non-Pareto chart was not rendered in the browser and a populated NexoCause investigation was not opened.
2. Those two gaps are missing verification prerequisites, not demonstrated new regressions, based on routing inspection and the passing existing chart and cause tests.
3. Request-overlap safety is source prevention, not a timed browser race.
4. Workspace and deck isolation are browser-local.
5. “This week,” the replay aggregate discrepancy, the stage card, and the narrow table remain known limitations.
6. Analytical Focus, other family engines, historical series, and server-side multiuser authorization are not part of this commit.

## Proposed commit manifest

Review status for every path below is “approved for proposal.”

Production source, added:

- `frontend/app/lib/nexo-family/nexoFamilyBoundary.ts` — NF-01 admission.
- `frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.ts` — NF-02 routing, including deleted-object refusal.
- `frontend/app/lib/nexo-family/nexoFamilyEvidenceReadiness.ts` — NF-03 evidence.
- `frontend/app/lib/nexo-family/nexoParetoEngine.ts` — NF-04 calculation.
- `frontend/app/lib/nexo-family/nexoParetoPresentation.ts` — NF-04 result record.
- `frontend/app/lib/director/nexoParetoDirectorPresentation.ts` — NF-04R adapter.
- `frontend/app/executive/nex-mvp/stage/NexoraParetoVisualView.tsx` — NF-04R surface, including deck membership and object lifecycle.

Production source, modified:

- `frontend/app/executive/nex-mvp/NexoraExecutiveShell.tsx` — deck subject and presentation state.
- `frontend/app/executive/nex-mvp/NexoraStageMount.tsx` — presentation props.
- `frontend/app/executive/nex-mvp/stage/Nexora3DExecutiveStage.tsx` — surface mount.
- `frontend/app/lib/conversational-control/conversationalExperience.ts` — presentation field.
- `frontend/app/lib/conversational-control/conversationalExperienceOrchestrator.ts` — routing context and adapter.
- `frontend/app/lib/manager-object/nexoraAdvisorDataInquiry.ts` — family route after existing answers.
- `frontend/app/lib/manager-object/nexoraSubjectReference.ts` — family inquiries stay out of the subject turn.
- `frontend/app/lib/data-reality/csvSemanticUnderstanding.ts` — dimension confirmation.
- `frontend/app/lib/data-reality/csvRealDataVerticalSlice.ts` — withheld multi-product publication.
- `frontend/app/lib/data-reality/canonicalObjectKpiGuidance.ts` — “planned production” suggestion pattern.

Tests, added:

- `frontend/app/lib/nexo-family/nexoFamilyBoundary.test.ts`
- `frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.test.ts`
- `frontend/app/lib/nexo-family/nexoFamilyEvidenceReadiness.test.ts`
- `frontend/app/lib/nexo-family/nexoFamilySemanticDimension.test.ts`
- `frontend/app/lib/nexo-family/nexoParetoEngine.test.ts`

Tests, modified:

- `frontend/app/lib/data-reality/canonicalObjectKpiGuidance.test.ts`
- `frontend/app/lib/data-reality/productionSemanticIntegration.test.ts`

Documentation:

- `frontend/artifacts/nexo-family/NF-01/BOUNDARY.md`
- `frontend/artifacts/nexo-family/NF-02/ROUTING.md`
- `frontend/artifacts/nexo-family/NF-03/EVIDENCE-READINESS.md`
- `frontend/artifacts/nexo-family/NF-03R/SEMANTIC-DIMENSION-REMEDIATION.md`
- `frontend/artifacts/nexo-family/NF-04/NEXOPARETO-ENGINE.md`
- `frontend/artifacts/nexo-family/NF-04R/DIRECTOR-VISUALIZATION-INTEGRATION.md`
- `frontend/artifacts/nexo-family/NF-04V/RUNTIME-VERIFICATION.md`
- `frontend/artifacts/nexo-family/NF-04V-R/RUNTIME-CERTIFICATION-CLOSURE.md`
- `frontend/artifacts/nexo-family/NF-04V-F/MANAGERIAL-WORKFLOW-CLOSURE.md`
- `frontend/artifacts/nexo-family/NF-04C/CERTIFICATION-AND-COMMIT-REVIEW.md`

Proposed evidence, 18 files, 4,467,813 bytes:

- `frontend/artifacts/nexo-family/NF-04V/nf04v-production-pareto.png`
- `frontend/artifacts/nexo-family/NF-04V/nf04v-department-pareto.png`
- `frontend/artifacts/nexo-family/NF-04V/nf04v-date-filtered.png`
- `frontend/artifacts/nexo-family/NF-04V/nf04v-workspace-isolation.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-replacement.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-deck-isolation.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-confirmed-meaning.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-deletion.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-detachment.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-single-group.png`
- `frontend/artifacts/nexo-family/NF-04V-R/nf04vr-zero-contribution.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-object-created.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-source-association.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-approved-kpi.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-plan-attainment-70.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-kpi-preserved.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-object-scoped-pareto.png`
- `frontend/artifacts/nexo-family/NF-04V-F/nf04vf-executive-deck-isolation.png`

Screenshots are disposable workspace UI. They do not contain a real company name or confidential manager data. `nf04vf-plan-attainment-70.png` does not by itself show the 70% sentence. The report text does.

## Excluded evidence

Kept locally, not proposed:

- `nf04vf-deleted-object.png` — the pre-fix chart of total 21. Including it would look like a successful whole-file result.
- `nf04vf-object-responsibility.png` — same byte size as `nf04vf-object-created.png`. The responsibility text is in the closure report.
- `nf04v-light-theme.png` — theme was not a remaining requirement.
- `nf04vr-800px.png` — desktop and narrow cover the layout claim.
- `nf04vr-desktop.png` and `nf04vr-narrow-viewport.png` — layout notes are in the NF-04V-R report. The narrow shot also shows the crowded table.
- `nf04vr-unconfirmed-meaning.png` — the confirmed shot and the report cover the pair.
- `nf04vr-nexocause.png` — the data panel, not a populated investigation.

## Excluded working tree

Do not stage:

- Eighteen `backend/**/__pycache__/*.pyc` files.
- `backend/data/evolution_memory_store.json`.
- `frontend/artifacts/sim-test/OUT-DIR-1-R2/r4-replay.json`.
- `backend/.cache/`.
- `backend/backend/data/replay/current/*.json` and the matching `.json.tmp` files.
- `frontend/.next-visibility-dev/`.

No mixed Nexo Family and unrelated edit was found in a proposed file. No whole-file split is required.

## Proposed commit message

```
Integrate admitted NexoPareto analytics with Advisor and Director

Establish Nexo Family analytical admission and evidence boundaries.
Integrate confirmed semantic dimensions and authorized multi-entity evidence.
Implement deterministic NexoPareto calculation and existing Advisor, Director,
and Stage presentation. Preserve existing KPI, Object, Workspace, Deck, and
manager approval authorities. Runtime certification remains partial: a
non-Pareto Director chart and a populated NexoCause investigation were not
observed in the browser.
```

## Proposed commands

Do not run these until the manager authorizes the commit. They are not part of this gate.

```
git rev-parse --abbrev-ref HEAD
git rev-parse HEAD
git diff --cached --name-only
git add \
  frontend/app/lib/nexo-family/nexoFamilyBoundary.ts \
  frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.ts \
  frontend/app/lib/nexo-family/nexoFamilyEvidenceReadiness.ts \
  frontend/app/lib/nexo-family/nexoParetoEngine.ts \
  frontend/app/lib/nexo-family/nexoParetoPresentation.ts \
  frontend/app/lib/director/nexoParetoDirectorPresentation.ts \
  frontend/app/executive/nex-mvp/stage/NexoraParetoVisualView.tsx \
  frontend/app/executive/nex-mvp/NexoraExecutiveShell.tsx \
  frontend/app/executive/nex-mvp/NexoraStageMount.tsx \
  frontend/app/executive/nex-mvp/stage/Nexora3DExecutiveStage.tsx \
  frontend/app/lib/conversational-control/conversationalExperience.ts \
  frontend/app/lib/conversational-control/conversationalExperienceOrchestrator.ts \
  frontend/app/lib/manager-object/nexoraAdvisorDataInquiry.ts \
  frontend/app/lib/manager-object/nexoraSubjectReference.ts \
  frontend/app/lib/data-reality/csvSemanticUnderstanding.ts \
  frontend/app/lib/data-reality/csvRealDataVerticalSlice.ts \
  frontend/app/lib/data-reality/canonicalObjectKpiGuidance.ts \
  frontend/app/lib/nexo-family/nexoFamilyBoundary.test.ts \
  frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.test.ts \
  frontend/app/lib/nexo-family/nexoFamilyEvidenceReadiness.test.ts \
  frontend/app/lib/nexo-family/nexoFamilySemanticDimension.test.ts \
  frontend/app/lib/nexo-family/nexoParetoEngine.test.ts \
  frontend/app/lib/data-reality/canonicalObjectKpiGuidance.test.ts \
  frontend/app/lib/data-reality/productionSemanticIntegration.test.ts \
  frontend/artifacts/nexo-family/NF-01/BOUNDARY.md \
  frontend/artifacts/nexo-family/NF-02/ROUTING.md \
  frontend/artifacts/nexo-family/NF-03/EVIDENCE-READINESS.md \
  frontend/artifacts/nexo-family/NF-03R/SEMANTIC-DIMENSION-REMEDIATION.md \
  frontend/artifacts/nexo-family/NF-04/NEXOPARETO-ENGINE.md \
  frontend/artifacts/nexo-family/NF-04R/DIRECTOR-VISUALIZATION-INTEGRATION.md \
  frontend/artifacts/nexo-family/NF-04V/RUNTIME-VERIFICATION.md \
  frontend/artifacts/nexo-family/NF-04V/nf04v-production-pareto.png \
  frontend/artifacts/nexo-family/NF-04V/nf04v-department-pareto.png \
  frontend/artifacts/nexo-family/NF-04V/nf04v-date-filtered.png \
  frontend/artifacts/nexo-family/NF-04V/nf04v-workspace-isolation.png \
  frontend/artifacts/nexo-family/NF-04V-R/RUNTIME-CERTIFICATION-CLOSURE.md \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-replacement.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-deck-isolation.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-confirmed-meaning.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-deletion.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-detachment.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-single-group.png \
  frontend/artifacts/nexo-family/NF-04V-R/nf04vr-zero-contribution.png \
  frontend/artifacts/nexo-family/NF-04V-F/MANAGERIAL-WORKFLOW-CLOSURE.md \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-object-created.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-source-association.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-approved-kpi.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-plan-attainment-70.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-kpi-preserved.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-object-scoped-pareto.png \
  frontend/artifacts/nexo-family/NF-04V-F/nf04vf-executive-deck-isolation.png \
  frontend/artifacts/nexo-family/NF-04C/CERTIFICATION-AND-COMMIT-REVIEW.md
git diff --cached --name-status
git diff --cached --stat
```

Stop if that staged list contains any path outside this manifest. Then, only with a separate authorization:

```
git commit -m "$(cat <<'EOF'
Integrate admitted NexoPareto analytics with Advisor and Director

Establish Nexo Family analytical admission and evidence boundaries.
Integrate confirmed semantic dimensions and authorized multi-entity evidence.
Implement deterministic NexoPareto calculation and existing Advisor, Director,
and Stage presentation. Preserve existing KPI, Object, Workspace, Deck, and
manager approval authorities. Runtime certification remains partial: a
non-Pareto Director chart and a populated NexoCause investigation were not
observed in the browser.

EOF
)"
git status --short
git rev-parse HEAD
```

Do not push in that sequence.

## GitHub CI plan

After a later push of the new SHA, record that SHA and inspect the workflows triggered by `push` on it. Do not treat current `main` CI as evidence for this commit.

Required from `.github/workflows/ci.yml`:

- Backend: Python 3.12 syntax via `compileall`.
- Frontend: lint, `npm run typecheck` with an 8192 MB heap, hosted authorization tests, `npm run test:nua-executive`, `npm run test:scene`, and `npm run build` with an 8192 MB heap.

Also defined on push, and to be recorded rather than assumed:

- `.github/workflows/frontend-lint.yml`
- `.github/workflows/python-lint.yml`
- `.github/workflows/ai-routing-regression.yml`
- `.github/workflows/release.yml`
- `.github/workflows/policy_promotion.yml`

The verdict is the set of jobs for that SHA: passed, failed, or skipped. A skipped required frontend job is not a pass. Branch protection was not queried. CI workflows were not modified.

## Required manager decision

Accept or reject conditional commit review under the six limitations above. Authorizing review does not authorize the commit, the push, deployment, or NF-05.

If the manager wants browser proof of the existing chart or a populated investigation before any commit, the next action is one focused session on the CSV MVP Inventory subject and the existing department investigation form. That is not a new engine.

## Next gate

The agreed sequence remains: manager risk decision, explicit commit authorization, local commit, explicit publication authorization, push, GitHub CI, then NF-05. NF-05 was not started.
