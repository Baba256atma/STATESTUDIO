# NEM-MGT-03 + NEM-IND-02 — Intelligent Management Map, Contextual Workflow & Indicator Visualization

Implementation and certification report. No commit, push, deploy, or production database migration was performed. UI-02A, UI-02B, UI-02B-R, NEM-IND-01, NEM-MGT-02, and unrelated working-tree changes were preserved.

Date: 2026-12-29  
Repository: `/Users/bahadoors/Documents/StateStudio`  
Branch: `main`  
HEAD: `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3`  
Isolated Local origin: `http://127.0.0.1:3075`  
Isolated Hosted origin: `http://127.0.0.1:3076`  
Manager application on port 3000: left running  

This is isolated Local and isolated Hosted certification. It is not live Render certification.

---

## A. Executive Verdict

**PARTIALLY CERTIFIED.**

Nexora now presents one Executive management experience over the certified NEM-MGT-02 and NEM-IND-01 foundations. Managers can select a canonical subject, keep that context while moving through Workflow destinations, inspect related records, project a Management Map, read Management Path and Traceability, view Goal-specific Indicator classifications, and open Performance Solar. Organizational Stage and Solar remain available. Navigation and visualization do not approve or modify management records.

The experience is implemented and verified through focused domain tests, owning-layer regression, TypeScript, lint, production build, isolated Local browser certification, and isolated Hosted browser certification. It is not fully certified because the isolated browser fixtures did not create Problem, Investigation, Scenario, Decision, or Execution Plan records, and did not approve Goal B as RI. Those lifecycle and classification-independence cases were certified in domain tests. Strategy, Action, and Result remain unavailable. Classification rationale is often not stored. Map and Performance Solar are Stage overlays rather than 3D Solar placements.

---

## B. Repository Baseline

| Item | Initial | Final |
|---|---|---|
| Repository root | `/Users/bahadoors/Documents/StateStudio` | `/Users/bahadoors/Documents/StateStudio` |
| Branch | `main` | `main` |
| HEAD | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` |
| Working tree | Dirty. UI-02A / UI-02B / UI-02B-R / NEM-IND-01 / NEM-MGT-02 and unrelated manager work already present | Still dirty. MGT-03 / IND-02 files added or extended. Unrelated work preserved. No commit. |
| Port 3000 | Manager application listening | Left running. Isolated 3075 / 3076 stopped after verification. |

The previously reported HEAD `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` remained unchanged.

NEM-MGT-01 remains READY WITH CONDITIONS. NEM-IND-01 and NEM-MGT-02 remain CERTIFIED. Their contracts were reused, not rebuilt.

---

## C. Existing Architecture Reused

| Area | Reused authority |
|---|---|
| Executive Master Shell, Global Header, Left Navigation, Right Panel, Stage | Existing `/executive` shell |
| Workflow Bar | Existing management Workflow Bar, extended with Analyze / Scenario / Decision / Execution |
| Stage views | Existing Stage, Solar, Decision, NexoCause selector |
| Canonical Object registry, Decision Goal, Problem, Investigation, Scenario, Decision, Execution Plan | Existing stores and identities |
| Indicator Intelligence | NEM-IND-01 catalog, `computeNexoraKPI`, Goal-KPI assignment, Object KPI selection |
| Management Path, Traceability, events, context | NEM-MGT-02 `queryManagementPath`, `traceManagementRecord`, `listManagementEvents`, `resolveManagementContext` |
| Advisor | Existing conversational Advisor and `nexoraAdvisorManagementContext` |
| NexoFamily | Existing analytical routing; no new statistical engine |
| Persistence | Existing Local keys and HOST-06 Hosted management snapshot |

Selected management context is a React session projection scoped by Workspace and Deck. It is not a second management store. Map, Path, Traceability, and Performance Solar read authoritative records and do not persist generated nodes.

---

## D. Contextual Workflow

Implemented:

- Workflow Bar primary destinations: Overview, Problem, Analyze, Scenario, Decision, Execution.
- Existing Advisor, Stage, and Data remain available through More and existing navigation. Data remains on the left sidebar. Problem remains a Workflow destination, not a duplicate left-nav item.
- Context Bar shows Company, Deck, selected subject, subject type, Back, and Clear subject.
- Supported subjects: Object, Goal, Indicator Assignment, Problem, Investigation, Analysis, Scenario, Decision, Execution Plan.
- Related-record counts use `None related`, `Not available`, `Not yet implemented`, or `Not verified`. Unavailable data is not shown as zero.
- Analyze presents management questions and related Investigation / Analysis availability. It reuses Advisor routing and does not require the manager to choose a statistical method.
- Problem workspace can filter to Problems related to the selected subject.

Verified in Local browser: Goal A and Production / Quality Object selection, Workflow Problem and Analyze destinations preserving Goal context, Data remaining on left navigation.

Limitation: isolated browser fixtures did not create Problems, Scenarios, Decisions, or Execution Plans, so Workflow counts in those browser runs correctly showed `None related`. Domain tests verified Goal-isolated related Problem, Scenario, Decision, and Execution Plan identities.

---

## E. Intelligent Management Map

Visualization architecture: Stage overlay using `projectManagementMap`, which calls NEM-MGT-02 `queryManagementPath`. No second graph engine. Existing organizational Stage and Solar views remain.

Supported node types: Object, Goal, Indicator Assignment, Indicator Definition, Problem, Investigation, Analysis, Scenario, Decision, Execution Plan, Evidence.

Relationship projection uses manager-facing labels such as Measured by, Affects, Investigated by, Addresses, Supports, Selected by, Authorizes, and Evidenced by. Suggested, hypothetical, and unresolved links render dashed. Proposed links are not presented as confirmed causal facts.

Exploration: Forward, Reverse, All related. Depth 1–4. Entity-type filter. Inspect on click; Focus Map changes the central subject. Cycle-safe uniqueness comes from the existing Path query.

Indicator Assignment nodes display catalog names such as `On-Time Delivery Rate · KPI`. Generated Map nodes are not written into the Object registry or saved Scene layouts.

Verified:

- Domain: canonical Goal center, Problem inclusion, unique nodes, relationship labels, reverse Decision-to-Scenario-to-Goal, type filter, Production Object on All related, manager-facing indicator labels.
- Local browser: Map view visible with Goal A selected; screenshot shows Goal, Production, and On-Time Delivery Rate assignments.

Limitation: Map is a 2D Stage overlay. Labels are compact. Browser fixture Map did not include Problem / Scenario / Decision nodes because those records were not created in the browser workspace.

---

## F. Management Path and Traceability

Implemented in the existing Right Panel Details tab:

- Management Path lists related Objects, Goals, Indicators, Problems, Investigations, Analysis, Scenarios, Decisions, Execution Plans, and unresolved references using resolved labels.
- Traceability uses NEM-MGT-02 reverse resolution and keeps missing rationale explicit.
- Evidence section inspects linked evidence and does not substitute current evidence for missing historical evidence.
- Related management events from the MGT-02 event projection can appear in subject details.

Verified:

- Domain: Decision and Scenario origin resolution; missing rationale stays missing; Advisor Decision question uses authoritative relationships.
- Local browser: Path, Traceability, and Evidence sections visible for Goal A.

Limitation: isolated browser runs did not select a stored Decision or Scenario, because those records were not created in the browser fixture. Full Interactive Timeline and Decision Memory were not implemented.

---

## G. Indicator Visualization and Performance Solar

Classification display preserves Canonical Indicator Definition, Contextual Indicator Assignment, approved classification, suggested classification, criticality, current performance, and evidence readiness.

Goal A displayed On-Time Delivery Rate as KPI. Domain tests confirmed Goal B displays the same canonical indicator as RI, with one definition and one formula. Unknown performance is not treated as zero. Insufficient evidence is shown explicitly. KPI classification alone does not force a red status.

Performance Solar is an additional Stage view. Ring order is KPI, PI, RI, KRI. Unclassified assignments remain in a separate group. Empty rings stay empty. No fictional indicators are created. Organizational Solar remains selectable.

Verified:

- Domain: Goal-specific KPI / RI, Performance Solar center and KPI ring, empty PI / KRI rings, Decision subject unsupported for Performance Solar.
- Local and Hosted browser: Performance Solar center Goal A; KPI ring contains On-Time Delivery Rate; Organizational Solar remains available.

Limitation: browser fixtures did not import delivery actuals, so performance status remained insufficient evidence / unknown. Object context can show both the Object-level unclassified assignment and the Goal-level KPI assignment for the same indicator definition.

---

## H. Advisor and NexoFamily Integration

The existing Advisor consumes the selected management subject. Recognized questions include classification, related Indicators, related Problems, Decision Goal / Problem, evidence, alternative Scenarios, and attention.

Local browser asked: `Why is On-Time Delivery Rate classified as KPI?`  
Advisor answered that On-Time Delivery Rate is classified as KPI for Improve On-Time Delivery Performance, that classification rationale is not stored, that the contextual assignment was used, and that approved relationships are not proof of cause.

Domain tests confirmed Goal A rationale is used when stored, and Goal B does not inherit Goal A classification. Decision questions resolve related Goals and Problems from the management foundation.

NexoFamily routing was not replaced. Unsupported analyses are not executed automatically. Some Advisor relationship answers still list canonical identities rather than manager-facing names.

---

## I. Local and Hosted Verification

Local:

- Isolated origin `http://127.0.0.1:3075`.
- Browser refresh recovered Production Object details and Management Path.
- Browser-local recovery is not Hosted persistence proof.

Hosted:

- Isolated PGlite origin `http://127.0.0.1:3076`.
- Goal KPI assignment persisted on the management API.
- Refresh recovered Path.
- Independent browser recovered the same KPI assignment.
- User B received 404 for User A Workspace management records.

One Hosted recertification run that overlapped TypeScript compilation observed `PUT .../management` 409 and empty Goal relationships. The immediately following isolated Hosted run passed 9/9 with the KPI assignment persisted. That failed overlapping run is recorded as an environmental / revision-conflict observation, not as Hosted certification evidence.

No production migration. No Render deploy. Browser-only data was not used as a substitute for Hosted records.

---

## J. Browser and UI Certification

Local browser certification: 17/17 passed.  
Hosted browser certification: 9/9 passed on the isolated re-run.

Representative screenshots:

- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/local-object.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/local-map.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/local-performance.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/local-advisor.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/local-refresh.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/hosted-performance.png`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/screenshots/hosted-refresh.png`

Observed UI:

- Context Bar remains compact.
- Workflow Bar shows lifecycle destinations and `None related` rather than fabricated zeros.
- Map and Performance Solar occupy the Stage after the Overview band is hidden for those views.
- Map labels use On-Time Delivery Rate and Production rather than technical assignment ids.
- Performance Solar shows Goal center, KPI / PI / RI / KRI rings, and the approved KPI on the inner ring.
- Right Panel follows the selected Goal or Object.

Visual certification is based on these rendered screenshots and Playwright interactions, not source inspection alone.

---

## K. Certification Scenarios

| Scenario | Result | Evidence |
|---|---|---|
| A — Goal Context | Partially certified | Browser: Goal A selected; Workflow preserved Goal context; related Indicators and Production Object visible. Domain: related Problem, Scenario, Decision, Execution Plan. Browser fixture had no Problem / Scenario / Decision records. |
| B — Object Context | Certified | Browser: Production selected, then Quality; stale Production subject removed. Refresh showed Production Indicators after assignment. |
| C — Forward Management Map | Partially certified | Browser: Map visible for Goal A with canonical Goal, Indicator, and Object nodes. Domain: forward Problem inclusion, direction, uniqueness. Browser fixture had no downstream Problem records. |
| D — Reverse Decision Traceability | Partially certified | Domain tests resolved Decision to Scenario and Goal and kept missing rationale explicit. Browser fixture did not create or select a Decision. |
| E — Scenario Exploration | Partially certified | Domain tests covered Scenario origin. Browser fixture did not create or select a Scenario. |
| F — Indicator Classification Independence | Partially certified | Domain: Goal A KPI, Goal B RI, same kpiId, two assignments. Browser: Goal A KPI only. |
| G — Performance Solar | Certified | Local and Hosted: Goal center, KPI ring, empty outer rings, Organizational Solar still available. |
| H — Advisor Context | Partially certified | Browser: Goal classification question used Goal A contextual assignment. Domain: Decision relationship question and Goal switch protection. Browser did not ask the Decision question. |
| I — Evidence Integrity | Partially certified | Browser: Evidence section visible. Domain / Advisor: missing evidence is reported; current evidence is not substituted. Browser did not open a missing-historical-evidence record. |
| J — Navigation and Layout | Certified | Workflow, context changes, Map, Performance Solar, Organizational Solar, Right Panel, refresh. Map overlay did not replace Stage / Solar selectors. |
| K — Workspace and Deck Isolation | Certified | Domain isolation tests. Hosted user B 404. Goal B domain query did not inherit Goal A Problem. |
| L — Local and Hosted Recovery | Certified with boundary | Local refresh recovered Path. Hosted refresh and independent browser recovered KPI assignment. Browser-local recovery is not Hosted persistence proof. |

---

## L. Test and Build Results

Commands executed:

- `npx tsx --test app/lib/scene-org/managementIntelligenceExperience.test.ts` — 8 passed
- `npx tsx --test app/lib/scene-org/managementPathFoundation.test.ts app/lib/scene-org/indicatorClassificationIntelligence.test.ts app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts app/executive/nex-mvp/stage/NexoraStageIntelligenceNav.test.tsx` — 45 passed
- `NODE_OPTIONS='--max-old-space-size=8192' npm run typecheck` — passed
- `npx eslint` on changed MGT-03 files — 0 errors, 38 pre-existing warnings
- `npm run nxa:funnel -- --level 1` — passed
- `npm run nxa:funnel -- --level 2` — passed
- `npm run nxa:funnel -- --level 3` — passed
- `NEXORA_NEXT_DIST_DIR=.next-mgt03-build npm run build` — passed
- `npx tsx scripts/nem-mgt-03-isolated-cert.ts` — 17/17
- `npx tsx scripts/nem-mgt-03-hosted-cert.ts` — 9/9 on isolated re-run

Tests failed: none in the certification commands above.  
Tests not executed: Level 4 full milestone certification was not run after these visualization repairs.  
Browser: Local 17/17, Hosted 9/9. One overlapping Hosted run failed 2 checks during concurrent typecheck and was superseded by the isolated re-run.  
TypeScript: passed.  
Lint: 0 errors.  
Build: passed.

Verification limitations: isolated Hosted is PGlite, not live Render. Browser fixtures did not populate the full management lifecycle. Delivery actuals were not imported, so indicator values remained unknown.

---

## M. Changed Files

Created:

- `frontend/app/lib/scene-org/executiveManagementSubject.ts`
- `frontend/app/lib/scene-org/managementMapProjection.ts`
- `frontend/app/lib/scene-org/performanceSolarProjection.ts`
- `frontend/app/lib/scene-org/managementIntelligenceExperience.test.ts`
- `frontend/app/executive/nex-mvp/NexoraManagementContextBar.tsx`
- `frontend/app/executive/nex-mvp/NexoraManagementMapView.tsx`
- `frontend/app/executive/nex-mvp/NexoraPerformanceSolarView.tsx`
- `frontend/app/executive/nex-mvp/NexoraManagementAnalyzeView.tsx`
- `frontend/scripts/nem-mgt-03-isolated-cert.ts`
- `frontend/scripts/nem-mgt-03-hosted-cert.ts`
- `frontend/artifacts/executive-master/NEM-MGT-03-IND-02/`

Extended:

- `frontend/app/executive/nex-mvp/NexoraExecutiveShell.tsx`
- `frontend/app/executive/nex-mvp/NexoraAdvisorInsightRegion.tsx`
- `frontend/app/executive/nex-mvp/NexoraExecutiveDetailsPanel.tsx`
- `frontend/app/executive/nex-mvp/problem/NexoraManagementWorkflowBar.tsx`
- `frontend/app/executive/nex-mvp/problem/ProblemManagementWorkspace.tsx`
- `frontend/app/executive/nex-mvp/stage/NexoraStageIntelligenceNav.tsx`
- `frontend/app/executive/nex-mvp/stage/NexoraStageIntelligenceNav.test.tsx`
- `frontend/app/lib/scene-org/organizationalSolarView.ts`
- `frontend/app/lib/scene-org/sceneOrgWorkspacePlacementContract.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts`

`frontend/tsconfig.json` was temporarily extended by Next isolated dist dirs and restored to the published include after verification.

---

## N. Architectural Integrity

| Competing authority | Introduced? |
|---|---|
| Executive Master Shell | No |
| Management store | No. Subject session is UI projection only. |
| Graph engine | No. Map consumes `queryManagementPath`. |
| Indicator engine | No. Catalog and `computeNexoraKPI` remain authoritative. |
| Advisor | No |
| Persistence subsystem | No. Map / Solar projections are not persisted as management records. |
| Context authority | No. Canonical NEM-MGT-02 references remain the identity source. |

Nexora proposes. The manager approves. Navigation and visualization do not approve records.

---

## O. Remaining Issues

- Strategy, Action, and Result remain unavailable.
- Execution Plans remain `PLANNED`.
- Classification rationale is often not stored; Advisor reports that limitation.
- Isolated browser fixtures did not create the full Problem → Scenario → Decision → Execution lifecycle.
- Goal B RI independence was certified in domain tests, not in the isolated browser fixture.
- Map and Performance Solar are Stage overlays with compact labels.
- Object inspection can show both Object-level unclassified and Goal-level classified assignments for the same indicator.
- Some Advisor relationship answers still expose canonical identities.
- Hosted management writes can return 409 under overlapping load; the isolated Hosted certification re-run succeeded.
- Full Interactive Timeline, Decision Memory, and Execution lifecycle remain for NEM-MGT-04 + NEM-MGT-05.

---

## P. NEM-MGT-04 + NEM-MGT-05 Readiness

Reusable integration contracts:

- Selected subject session and `resolveExecutiveManagementSubject` / `deriveExecutiveManagementSubject`
- `projectContextualWorkflow` and Workflow Bar destinations
- `projectManagementMap` over `queryManagementPath`
- Details Path, Traceability, Evidence, and event inspection
- `listContextualIndicatorCards` / `summarizeContextualIndicators`
- `projectPerformanceSolar`
- `answerAdvisorManagementQuestion` over `resolveManagementContext`
- Stage views `management-map` and `performance-solar`
- Hosted management API Goal relationships

NEM-MGT-04 + NEM-MGT-05 can consume these contracts for Interactive Timeline, Decision Memory, Execution lifecycle, Actions, Historical Truth presentation, and final governance certification.

Those next phases were not started.
