# NEM-MGT-02 — Management Path, Traceability & Event Foundation

Implementation and certification report. No commit, push, deploy, or production database migration was performed. UI-02A, UI-02B, UI-02B-R, NEM-IND-01, and unrelated working-tree changes were preserved.

Date: 2026-12-29  
Repository: `/Users/bahadoors/Documents/StateStudio`  
Branch: `main`  
HEAD: `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3`  
Isolated Local origin: `http://127.0.0.1:3073`  
Isolated Hosted origin: `http://127.0.0.1:3074`  
Manager application on port 3000: left running  

This is isolated Local and isolated Hosted certification. It is not live Render certification.

---

## A. Executive Verdict

**CERTIFIED.**

Nexora now has one connected management foundation. Canonical entity references, relationship projection, Management Path, Management Traceability, and reconstructed management events all read existing authoritative records. Investigation-to-Problem association is explicit, persistent, and never inferred from names. Contextual indicator assignments remain Goal-specific. Path, Traceability, and events share the same identities, Workspace boundaries, approval semantics, and evidence references. No second Goal, Decision, Indicator, relationship, event, Historical Truth, Advisor, or visualization authority was introduced.

Certification is based on focused domain tests, owning-layer regression, isolated Hosted PGlite persistence, isolated Local browser checks, and isolated Hosted browser checks. Some lifecycle writers remain unavailable and are reported as certification boundaries rather than fabricated.

---

## B. Repository Baseline

| Item | Initial | Final |
|---|---|---|
| Repository root | `/Users/bahadoors/Documents/StateStudio` | `/Users/bahadoors/Documents/StateStudio` |
| Branch | `main` | `main` |
| HEAD | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` |
| Working tree | Dirty. UI-02A / UI-02B / UI-02B-R / NEM-IND-01 and unrelated manager work already present | Still dirty. MGT-02 files added or extended. Unrelated work preserved. No commit. |
| Port 3000 | Manager application listening | Still listening. Not interrupted. |

NEM-IND-01 remains certified. Existing catalog identity, `computeNexoraKPI`, contextual classification, Goal assignment authority, manager approval, and Local/Hosted assignment persistence were reused.

The previously reported assessment baseline `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` is still the current HEAD.

---

## C. Management Authority Matrix

| Entity | Authoritative model | Canonical identity | Alternative representation | Persistence | Lifecycle |
|---|---|---|---|---|---|
| Goal | DecisionGoal | `goalId` | Workspace OKR / Key Result bridge | `nexora.decision-domain.v1`; Hosted decision domain | ACTIVE / ARCHIVED / DELETED |
| Decision | ManagerDecision | `decisionId` | CC:10; Hosted `hosted_decision` | `nexora.decision-domain.v1`; Hosted decision domain | DRAFT / PROPOSED / REJECTED / APPROVED / ARCHIVED / DELETED |
| Scenario | DecisionScenario | `scenarioId` | CC:9 | `nexora.decision-domain.v1`; Hosted decision domain | PROPOSED / APPROVED / ARCHIVED / DELETED |
| Execution Plan | ExecutionPlan | `planId` | CC:11 | `nexora.decision-domain.v1`; Hosted decision domain | PLANNED / ARCHIVED / DELETED |
| Problem | CanonicalProblem | `problemId` | none for Executive workflow | `nexora.problem.v1`; Hosted `hosted_problem` | PROPOSED / CONFIRMED / DISMISSED / CLOSED / REOPENED |
| Investigation | CausalInvestigation | `investigationId` | none | `nexora.causal-investigation.v1`; Hosted business snapshot `investigations` | DRAFT / UNDER_REVIEW / ACCEPTED_FOR_SCENARIO / ARCHIVED / DELETED |
| Analysis | CausalHypothesis | `hypothesisId` | none | investigation store | PROPOSED through ARCHIVED |
| Object | Canonical Object | `canonicalObjectId` | none | object registry; Hosted objects | ACTIVE / ARCHIVED / DELETED |
| Indicator definition | KPI catalog | `kpiId` | none | catalog | ACTIVE |
| Indicator assignment | Goal-KPI relationship or Object selection | `relationshipId` or object-assignment id | none | selection and Goal-KPI keys; Hosted snapshot | APPROVED / UNCLASSIFIED |
| Strategy / Action / Result | unavailable | none | not implemented | none | unavailable |

Name matching never resolves Goal or other management identity. Ambiguous identities remain unresolved. Dual Goal and dual Decision stacks were not merged or deleted.

---

## D. Reuse / Extend / Repair / Create Matrix

| Decision | Component | Justification |
|---|---|---|
| REUSE | Decision Goal, Manager Decision, Decision Scenario, Execution Plan | Existing Executive workflow authority |
| REUSE | Canonical Object registry, KPI catalog, `computeNexoraKPI` | Existing identity and calculation authority |
| REUSE | Goal-KPI relationships and Object KPI selection | Contextual assignment authority from NEM-IND-01 |
| REUSE | Problem store, investigation store, Decision Domain relationships | Existing relationship sources |
| REUSE | Historical Truth contract and refusal rules | Existing historical foundation |
| REUSE | HOST-06 business snapshot, Local storage keys | Existing persistence authority |
| REUSE | Advisor Assist / management context | Existing conversational architecture |
| EXTEND | Investigation record with optional `problemId` | Additive identity reference; legacy records remain readable |
| EXTEND | Problem `links.investigations` writer | Existing empty-capable list now has an authorized writer |
| EXTEND | Hosted business snapshot `investigations` | Additive field on the existing snapshot; omitted writes preserve stored investigations |
| EXTEND | Historical Truth with `admitCanonicalManagementHistory` | Canonical scene-org facts can be admitted without admitting presentation claims |
| EXTEND | Advisor decision subject and Details panel | Consume the new context contract |
| REPAIR | Investigation-to-Problem relationship | NEM-MGT-01 gap: no reliable `problemId` |
| CREATE | Entity reference, relationship projection, Path, Traceability, event projection, context resolution | Existing stores did not provide a shared read contract. These modules persist nothing. |

CREATE is limited to read projections and the explicit Investigation-Problem association helper.

---

## E. Management Relationship Contract

Canonical references carry entity type, canonical identity, authority domain, Workspace, and Deck where applicable.

Relationships are projected from authoritative records:

| Relationship | Source of truth | Persistence |
|---|---|---|
| Object responsible for indicator | Object KPI selection | Already persisted |
| Goal measured by indicator assignment | Goal-KPI relationship | Already persisted |
| Assignment references definition | Assignment `kpiId` | Derivable |
| Object contributes to Goal | Goal-KPI relationship | Derivable |
| Problem affects Object / threatens Goal / evidenced by indicator | Problem links | Already persisted |
| Investigation investigates Problem | Investigation `problemId` plus Problem `links.investigations` | Additive repair |
| Analysis supports Investigation | Hypothesis `investigationId` | Already persisted |
| Scenario supports Goal | Decision relationship `EVALUATED_BY` | Already persisted |
| Scenario originates from Investigation | Scenario `causalOrigin` | Already persisted when present |
| Decision selects Scenario | Decision relationship `SUPPORTS` | Already persisted |
| Execution Plan authorized by Decision | Decision relationship `AUTHORIZES` | Already persisted |
| Evidence supports record | Problem evidence links and observation dataset references | Already persisted when present |
| Strategy / Action / Result relationships | unavailable | Not fabricated |

Provenance distinguishes AUTHORITATIVE, MANAGER_APPROVED, DERIVED, SUGGESTED, HYPOTHETICAL, and UNVERIFIED. Approval state is copied from the source record. Manager-approved relationships do not establish causation.

Integrity rules:

- Invalid or dangling references are reported as unresolved.
- Workspace and Deck scope are required.
- Goal Path queries do not inherit another Goal's Problem through a shared Object or shared indicator definition.
- Shared indicator definitions do not fan out to unrelated assignments unless the subject is the definition or an assignment.
- Archived Objects remain historically interpretable when `includeArchived` is requested.
- Legacy Investigations without `problemId` remain unlinked.

---

## F. Management Path Contract

Supported starting subjects: Object, Goal, contextual Indicator Assignment, Problem, Investigation, Analysis, Scenario, Decision, Execution Plan. Strategy, Action, and Result resolve as unavailable.

Query inputs: subject, Workspace, Deck, FORWARD / REVERSE / BIDIRECTIONAL, relationship-type filter, entity-type filter, approval-state filter, `includeArchived`, bounded depth 1–8.

Forward traversal follows lifecycle downstream. Reverse traversal follows lifecycle upstream. Lateral and many-to-many relationships are reached through bidirectional traversal. Cycle and duplicate-node protection are implemented. Unresolved references remain in the result.

Output: selected subject, nodes, relationships, provenance, approval states, evidence references, unresolved relationships, lifecycle/resolution status, and limitations.

Local browser certification showed the Details panel Management Path section after Object selection, refresh, and Deck switch. In that fixture no KPI was approved, so related Goals correctly remained None.

---

## G. Management Traceability Contract

`traceManagementRecord` returns available rationale, approval, Scenario alternatives, Execution Plan linkage, indicator calculation evidence, and missing-information statements.

Missing Decision rationale, missing approver identity, missing Problem evidence, unlinked Investigations, and missing Scenario origin stay missing. The foundation does not invent historical rationale. `establishesCausation` is always false.

Historical identity is preserved across Goal rename. Archived records remain distinguishable. Current evidence is not substituted for unavailable historical evidence.

---

## H. Historical Truth and Event Contract

Existing CC:10 / CC:11 Historical Truth projection is unchanged. Presentation `problem-identified` remains refused. `nexo-cause` remains a forbidden chronology source.

`admitCanonicalManagementHistory` admits canonical scene-org sources: Decision Goal, Goal-KPI relationship, Canonical Problem, Causal Investigation, Decision Scenario, Manager Decision, Execution Plan, Canonical Object. Missing timestamps stay unknown. Actor identity is not invented.

`listManagementEvents` reconstructs supported events from those records. Event identity is stable. Repeated queries do not mint new ids. Reconstructed events are labeled `RECONSTRUCTED`. Problem lifecycle events reuse recorded Problem event ids and are labeled `RECORDED`.

Supported reconstructed or recorded events include Goal created/updated, indicator assignment approved/changed, Problem lifecycle, Investigation initiated, Scenario proposed, Decision approved/proposed, Execution Plan created, and Object archived.

Unavailable: Action events, execution-result events, invented manager identities, and a complete audit log. Decision Memory remains session-only.

---

## I. Local and Hosted Persistence

**Local.** Unit tests restored Investigation `problemId`, Problem investigation links, and Goal assignment classification from the existing storage keys. Isolated Local browser certification on port 3073 restored the Management Path Details section after refresh and Deck switch.

**Hosted.** Isolated PGlite tests persisted Investigation `problemId` and Problem investigation links, restored them, preserved investigations when a legacy write omitted the field, and rejected cross-user authorization. Isolated Hosted browser certification on port 3074 persisted the approved Goal KPI assignment, exposed the investigations snapshot field, survived refresh, recovered the assignment in an independent Chrome profile, and returned 404 for user B.

Hosted browser certification did not create an Investigation through the Executive UI. Investigation-to-Problem Hosted recovery was certified by the isolated PGlite test. Canonical organizational relationships and Decision Goal Key Results remain outside this Hosted snapshot, as before.

No production migration was executed.

---

## J. Advisor Integration

`resolveManagementContext` and `explainAdvisorManagementContext` consume Path and Traceability. The Decision Advisor subject uses that explanation when the Decision resolves in the current Workspace and Deck. Approved relationships are not treated as proof of cause. Missing Problems or Goals are reported as not stored.

Scenario K was certified through the context-resolution layer. A free-form conversational turn was not required.

---

## K. Certification Scenarios

| Scenario | Outcome | Evidence |
|---|---|---|
| A — Connected Production context | Passed in domain tests. Goal A Path resolved KPI assignment, Problem, and Object. 80% was computed by `computeNexoraKPI`. Problem was confirmed explicitly and was not auto-activated. | `managementPathFoundation.test.ts` |
| B — Investigation relationship | Passed. Explicit association wrote Investigation `problemId` and Problem `links.investigations`. Reverse Path resolved the Problem. Legacy Investigations stayed unlinked. | Domain tests; Local restore test |
| C — Scenario and Decision traceability | Passed for available records. Reverse Path from Decision resolved Scenario and Goal. Forward Path from Goal resolved Decision and Execution Plan. Analysis was not fabricated. | Domain tests |
| D — Alternative Scenarios | Partially supported. Two Scenarios remained discoverable. Archive distinguished the alternative. A dedicated Scenario reject writer is still unavailable. | Domain tests |
| E — Contextual indicator independence | Passed. Goal A retained KPI, Goal B retained RI, same definition. Goal B Path did not inherit Goal A's Problem. | Domain tests |
| F — Reverse management engineering | Passed for available context. Missing rationale and approver identity stayed missing. | Domain tests |
| G — Historical Truth | Passed. Event ids stayed stable, actors stayed unknown, presentation Problem claims stayed refused, canonical admission accepted a missing timestamp as unknown. | Domain tests |
| H — Historical relationship preservation | Passed. Goal rename kept `goalId`. Archived Object remained resolvable and distinguishable. | Domain tests |
| I — Workspace isolation | Passed. Second Workspace Path and events did not expose the first Workspace. Demo Workspace relationships for the certification Deck were empty. Hosted user B received 404. | Domain tests; Hosted browser |
| J — Local and Hosted recovery | Passed for implemented capabilities. Local unit restore and Local browser refresh/Deck switch passed. Hosted PGlite restore, Hosted refresh, and independent-profile assignment recovery passed. | Unit, Local browser, Hosted PGlite, Hosted browser |
| K — Advisor context | Passed through context resolution. Advisor explanation used authoritative Goal relationships and did not invent approval or causation. | Domain tests |

---

## L. Test and Build Results

### Commands executed

```
npx tsx --test app/lib/scene-org/managementPathFoundation.test.ts \
  app/lib/scene-org/canonicalCausalInvestigationDomain.test.ts \
  app/lib/scene-org/problemManagement.test.ts \
  app/lib/scene-org/canonicalDecisionDomain.test.ts \
  app/lib/scene-org/indicatorClassificationIntelligence.test.ts \
  app/lib/scene-org/canonicalObjectKpiSelection.test.ts \
  app/lib/historical-truth/historicalTruthProjection.test.ts \
  app/lib/historical-truth/historicalTruthContract.test.ts \
  app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts \
  app/lib/workspace-auth/hostedBusinessPersistence.test.ts \
  app/lib/data-reality/kpiComputation.test.ts \
  app/lib/manager-object/nua3AdvisorIntegration.test.ts

NODE_OPTIONS='--max-old-space-size=8192' npm run typecheck
npx eslint <MGT-02 implementation files>
npm run nxa:funnel -- --level 1
npm run nxa:funnel -- --level 2
npm run nxa:funnel -- --level 3
NEXORA_NEXT_DIST_DIR=.next-mgt02-build npm run build
npx tsx scripts/nem-mgt-02-isolated-cert.ts
npx tsx scripts/nem-mgt-02-hosted-cert.ts
```

### Results

| Suite | Result |
|---|---|
| Focused MGT-02 plus owning-layer regression | 131 passed, 0 failed, 0 skipped |
| Typecheck | exit 0 |
| ESLint on MGT-02 files | 0 errors |
| Funnel Level 1 | passed, 0 failed, 0 skipped |
| Funnel Level 2 | passed, 0 failed, 0 skipped |
| Funnel Level 3 | passed, 0 failed, 0 skipped |
| Production build | exit 0; `/executive` present |
| Local browser cert | 3 passed, 0 failed |
| Hosted browser cert | 5 passed, 0 failed |

Funnel Level 4 was not run. Typecheck, lint, and production build were executed directly.

### Browser verification

Local screenshot: `screenshots/local-path.png`.  
Hosted screenshot: `screenshots/hosted-refresh.png`.  
Results: `test-results/browser-local.json`, `test-results/browser-hosted.json`.

### Verification limitations

- Isolated Local browser fixture did not approve a KPI, so Details showed Related Goals: None.
- Isolated Hosted browser fixture did not create an Investigation in the UI.
- Scenario K used context resolution, not a free-form chat question.
- Hosted certification used isolated PGlite, not live Render.
- Scenario reject remains unavailable; archive was used as the historical distinction.

---

## M. Changed Files

Created:

- `frontend/app/lib/scene-org/managementEntityReference.ts`
- `frontend/app/lib/scene-org/investigationProblemLink.ts`
- `frontend/app/lib/scene-org/managementRelationshipProjection.ts`
- `frontend/app/lib/scene-org/managementPathQuery.ts`
- `frontend/app/lib/scene-org/managementTraceability.ts`
- `frontend/app/lib/scene-org/managementEventProjection.ts`
- `frontend/app/lib/scene-org/managementContextResolution.ts`
- `frontend/app/lib/scene-org/managementPathFoundation.test.ts`
- `frontend/scripts/nem-mgt-02-isolated-cert.ts`
- `frontend/scripts/nem-mgt-02-hosted-cert.ts`
- `frontend/artifacts/executive-master/NEM-MGT-02/`

Extended:

- `frontend/app/lib/scene-org/canonicalCausalInvestigationDomain.ts`
- `frontend/app/lib/scene-org/problemManagement.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessContract.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessPersistence.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessHttp.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessClient.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessPersistence.test.ts`
- `frontend/app/lib/historical-truth/historicalTruthContract.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts`
- `frontend/app/executive/nex-mvp/NexoraExecutiveDetailsPanel.tsx`

`frontend/tsconfig.json` was restored after Next.js added isolated build and dev include paths.

---

## N. Architectural Integrity

| Competing authority | Introduced? |
|---|---|
| Goal model | No. DecisionGoal remains Executive Goal authority. |
| Decision model | No. ManagerDecision remains Executive Decision authority. |
| Object registry | No. |
| Indicator engine | No. `computeNexoraKPI` remains the calculation authority. |
| Relationship store | No. Path and Traceability are projections. |
| Event store | No. Events are reconstructed. |
| Historical Truth system | No. Canonical admission extends the existing contract. |
| Advisor | No. Existing Advisor context consumes the new contracts. |
| Persistence subsystem | No. Local keys and the HOST-06 snapshot remain the stores. |
| Visualization engine | No. Only a minimal Details inspection section was added. |

---

## O. Remaining Risks

- Dual Goal and dual Decision/Execution stacks remain. CC:10 / CC:11 and Workspace OKR records are not merged by name.
- Strategy, first-class Actions, and Results are unavailable.
- Execution Plans remain `PLANNED`.
- Decision Memory remains session-only.
- Scenario `APPROVED` exists as a status, but no dedicated approve/reject writer was added.
- Analysis is available only when hypotheses exist.
- Hosted snapshot now includes Investigations. Other Hosted limitations from earlier phases remain.
- Actor identity is not stored on reconstructed management events.
- CC Historical Truth projection still does not place scene-org Problem rows on the existing timeline projection. Canonical admission is available for later Timeline work.

---

## P. NEM-MGT-03 + NEM-IND-02 Readiness

Reusable contracts:

- `resolveManagementEntity`, `MANAGEMENT_AUTHORITY_MATRIX` — `frontend/app/lib/scene-org/managementEntityReference.ts`
- `listManagementRelationships` — `frontend/app/lib/scene-org/managementRelationshipProjection.ts`
- `queryManagementPath` — `frontend/app/lib/scene-org/managementPathQuery.ts`
- `traceManagementRecord` — `frontend/app/lib/scene-org/managementTraceability.ts`
- `listManagementEvents` — `frontend/app/lib/scene-org/managementEventProjection.ts`
- `resolveManagementContext` — `frontend/app/lib/scene-org/managementContextResolution.ts`
- `associateInvestigationWithProblem`, `listInvestigationsForProblem` — `frontend/app/lib/scene-org/investigationProblemLink.ts`
- `admitCanonicalManagementHistory` — `frontend/app/lib/historical-truth/historicalTruthContract.ts`
- `explainAdvisorManagementContext` — `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts`
- Hosted management API: `GET/PUT /api/nexora/workspaces/[workspaceId]/management`

No blocker prevents Intelligent Management Map, Contextual Workflow, Indicator Visualization, Performance Solar, Advisor context integration, or forward/reverse navigation from consuming this foundation. Those UI capabilities were not implemented in this phase.

NEM-MGT-03 and NEM-IND-02 were not started.
