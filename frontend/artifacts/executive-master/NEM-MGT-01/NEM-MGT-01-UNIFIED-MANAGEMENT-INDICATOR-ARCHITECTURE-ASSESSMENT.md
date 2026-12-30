# NEM-MGT-01 — Unified Management & Indicator Architecture Assessment

Read-only assessment. No application source, schema, migration, or authoritative data was modified. No commit, push, or deployment was performed. This document is not implementation certification and not live Render certification.

Date: 2026-12-29  
Repository: `/Users/bahadoors/Documents/StateStudio`  
Branch: `main`  
HEAD: `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3`  
HEAD message: `Repair Hosted Problem creation and cross-browser persistence`

---

## A. Executive Verdict

**READY WITH CONDITIONS.**

Nexora already has one live KPI calculation engine, manager-approved KPI selection, Goal-to-KPI links, Canonical Objects, Problems, Decision Goals, Scenarios, Manager Decisions, Execution Plans, NexoFamily analytical routing, Stage/Solar projections, and a read-only Historical Truth timeline. Those authorities can be extended into a connected management lifecycle.

NEM-IND-01 may begin after explicit manager authorization, provided classification is added as a contextual management assignment on the existing KPI identity and formula, and no second indicator engine, Goal store, Decision store, relationship store, event store, Advisor, or Stage is created.

Conditions that do not block NEM-IND-01, but must be respected later:

- Dual Decision/Execution stacks exist: scene-org `ManagerDecision` / `ExecutionPlan` versus conversational-control CC:10 / CC:11, plus Hosted `hosted_decision` / `hosted_execution`.
- Dual Goal stacks exist: `DecisionGoal` versus Workspace OKR / Decision Goal Key Result bridge.
- Historical Truth currently projects CC:10/CC:11 and observations; scene-org Problem and Scenario claims stay outside that projection.
- Hosted business persistence covers KPI selection, Decision Domain, Goal-KPI links, and Problems. Canonical organizational relationships, causal investigations, and Decision Goal Key Results remain browser-account records.
- Execution Plans stay `PLANNED`. Child Actions are not implemented.
- Causal investigations have no `problemId`. Problem `investigations` is stored as an empty-capable id list with no writer.
- Live Render certification of the current HEAD was not performed in this assessment.

No architectural blocker was found that requires a prerequisite repair before NEM-IND-01.

---

## B. Repository Baseline

| Item | Verified value |
|---|---|
| Repository root | `/Users/bahadoors/Documents/StateStudio` |
| Branch | `main` |
| HEAD SHA | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` |
| Working tree | Dirty. Uncommitted NEM-UI-02A / UI-02B / UI-02B-R Executive UI work, plus unrelated backend pyc/replay artifacts. All existing manager changes were preserved. |
| Live Executive path | `/executive` → `NexoraExecutiveShell` |
| Architecture docs | `frontend/artifacts/executive-master/NEM-01/` (ADR-01, ADR-02, ADR-03, ADR-15 **APPROVED** 2026-12-15; ADR-04 through ADR-14 **PROPOSED**) |
| UI contract | `frontend/artifacts/executive-master/UI-REFERENCE/MASTER-REFERENCE-V1.md` |
| Prior Hosted reports | NEM-HOST-05 live certification 2026-12-23; NEM-GIT-06 2026-12-24 recorded Render deploy and live Problem certification as pending manager Manual Deploy. Those reports were not re-certified here. |

### Current application architecture

Canonical management authorities live in:

- `frontend/app/lib/workspace`, `deck`, `scene-org`, `data-reality`, `workspace-auth`
- Advisor/NexoFamily consume those records; they do not own them
- Stage/Solar/NMI/Historical Truth are projections

### Persistence

| Mode | Mechanism |
|---|---|
| Local | Browser keys listed in `NEXORA_LEGACY_BUSINESS_STORAGE_KEYS` (`hostedAccountStorage.ts`) |
| Hosted | PostgreSQL tables in `hostedManagementSchema.ts`; business snapshot in `hosted_business_management.payload_json` plus identity tables |
| Hosted cache | Account-namespaced browser storage; Hosted comment in `hostedBusinessPersistence.ts`: browser storage is a cache only for the HOST-06 business snapshot |

### Known relevant blockers and gaps

These are verified gaps, not live-runtime failures:

1. No KRI / RI / PI classification in source.
2. KPI definition has no classification, target, threshold, owner, or formula version.
3. No first-class Strategy record.
4. Execution Plan has no Actions and cannot leave `PLANNED`.
5. Investigation is not keyed to Problem.
6. Historical Truth does not admit scene-org Problem/Scenario facts.
7. Hosted schema has no tables for canonical relationships, causal investigations, or key results.
8. Stage Decision Memory is session-only.
9. Parallel KPI registries exist (`frontend/app/lib/kpi/kpiRegistry.ts` and DS-4 workspace KPI helpers) and must not become a second live engine.

### Test coverage inspected

Focused Node tests were executed. See section Verification. Full-system certification was not run.

### Status vocabulary used below

Implemented / Tested / Partially implemented / Documented only / Missing / Not verified.

---

## C. Existing Architecture Inventory

| Entity | Canonical model | Identity | Scope | Persistence | Lifecycle | Status |
|---|---|---|---|---|---|---|
| Workspace / Company | `Workspace` in `workspaceRegistryContract.ts`; Hosted `hosted_workspace` | `workspaceId` | Company/project via `kind` | Local registry; Hosted workspace store | `active` / `archived` | Implemented. Hosted isolation previously certified in HOST reports; not re-certified live here. |
| Deck | `nexoraDeckRegistry.ts`; Hosted `hosted_deck` | workspace + `deckId` | Deck is management context | Local registry; Hosted deck client | `ACTIVE` / `ARCHIVED` | Implemented. |
| Data Source | CSV import store; `sourceContextId`; Hosted `hosted_data_source` | dataset / source id | Workspace; Deck references | Local + Hosted data source | import revisions | Implemented. |
| Semantic Meaning | confirmed mapping on CSV import (`confirmedMeaning`) | column on dataset | Deck via dataset reference | import snapshot | confirmed / awaiting | Implemented. |
| Object | `canonicalObjectRegistry.ts`; Hosted `hosted_canonical_object` | `org:{workspaceId}:o{n}` | Workspace; `deckIds` | Local + Hosted | ACTIVE / ARCHIVED / DELETED | Implemented. |
| Strategy | none | — | — | — | — | Missing as a management record. Deck description and Goal text currently carry direction. |
| Goal / OKR | `DecisionGoal` in `canonicalDecisionDomain.ts`; Key Result bridge `decisionGoalKeyResult.ts` → `workspaceOkrContract.ts` | `goalId`; `resultId` | Deck | Decision Domain Hosted payload; Key Result browser key | Goal ACTIVE / ARCHIVED / DELETED | Partially implemented. Dual Goal/OKR vocabulary. |
| Indicator / KPI | catalog `executiveOperationsKPIDefinitions.ts`; computation `kpiComputation.ts`; approval `canonicalObjectKpiSelection.ts` | `kpiId` such as `kpi.shipping.on-time-rate` | Object selection; Goal link is Deck-scoped | selection Hosted `hosted_kpi_selection` | never reviewed / saved set | Implemented as KPI. Classification Missing. |
| Problem | `problemManagement.ts`; Hosted `hosted_problem` | `problemId` | Deck | Local + Hosted | PROPOSED / CONFIRMED / DISMISSED / CLOSED / REOPENED | Implemented. Source currently written as `MANAGER_REPORTED`. `SIGNAL_SUGGESTED` and `GOAL_DEVIATION_SUGGESTED` exist in the type list only. |
| Analysis | `canonicalCausalInvestigationDomain.ts` plus NexoFamily analytical path | `investigationId` | Deck | browser key `nexora.causal-investigation.v1` | DRAFT / UNDER_REVIEW / ACCEPTED_FOR_SCENARIO / ARCHIVED / DELETED | Partially implemented. No Hosted table. No `problemId`. Acceptance is not causation (`causalProof: false`). |
| Scenario | `DecisionScenario` | `scenarioId` | Deck | Decision Domain Hosted payload | PROPOSED / APPROVED / ARCHIVED / DELETED | Partially implemented. Status includes APPROVED; Decision controls have no Approve-scenario action. |
| Decision | scene-org `ManagerDecision`; also CC:10 `NexoraExecutiveDecision`; Hosted `hosted_decision` for CC records | `decisionId` | Deck for scene-org | Decision Domain payload; separate operational Hosted tables | DRAFT / PROPOSED / REJECTED / APPROVED / ARCHIVED / DELETED | Implemented with competing concepts. Live Executive approval writer is `approveManagerDecision`. |
| Execution / Action | `ExecutionPlan`; CC:11 `NexoraCanonicalExecution`; Hosted `hosted_execution` | `planId` | Deck | Decision Domain payload | Plan PLANNED / ARCHIVED / DELETED | Partially implemented. Plan requires APPROVED decision. No Actions. Plan stays PLANNED. |
| Event | record timestamps, Problem lifecycle events, causal review events | per-record | Workspace/Deck | owning stores | per entity | Partially implemented. No unified management event list. ADR-09 remains PROPOSED. |
| Timeline | `historicalTruthContract.ts` + `historicalTruthProjection.ts` + `ExecutiveTimelineDock` | projection keys | Workspace | read projection; does not store events | timestamp semantics include UNKNOWN | Partially implemented. Tested as a read contract. Scene-org Problem/Scenario stay outside. |
| Evidence | references on Problems, causal observations, KPI contributing dataset, NexoFamily readiness | dataset id + revision | Deck dataset authorization | derived from owning stores | missing / ready / awaiting | Partially implemented. No first-class Evidence store. |
| Advisor | `nexoraAdvisorManagementContext.ts` | selected subject id | Workspace/Deck | read-only facts | does not approve | Implemented for Object, Goal, Problem, Scenario, Decision, Execution surfaces. |
| NexoFamily | `nexoFamilyAdvisorRoute.ts`, `nexoFamilyAnalyticalPath.ts`, `nexoFamilyBoundary.ts` | capability id | Deck/Object/dataset | results are not approvals | admission gated | Partially implemented. Analytical path can calculate; boundary still reports `engineImplemented: false` for capability admission. Pareto is not cause. |

### KPI engine detail

`NexoraKPIDefinition` (`dataRealityContracts.ts`):

- `id`, `objectKey`, `name`, `requiredMetrics`, `unit`, `computationKind`

Catalog currently contains 11 definitions, including:

- `kpi.shipping.on-time-rate` — On-Time Delivery Rate
- `kpi.production.plan-attainment` — Production Plan Attainment
- `kpi.production.variance` — Production Variance
- finance AP KPIs

Missing from the live catalog, relative to the assessment scenario: Actual Production as its own indicator, Critical Machine Downtime, Maintenance Completion Rate. Actual Production exists as a semantic metric (`production.actual`) used by formulas, not as a catalog indicator.

Approval store: `nexora.canonicalObjectKpiSelection.v1`. Absence means never reviewed. Empty set means the manager saved zero KPIs.

Goal-KPI: `nexora.deckGoalKpiRelationship.v1`. Link requires an already approved Object KPI.

Guidance: `canonicalObjectKpiGuidance.ts` is read-only. It matches Object responsibility and Goal phrases, distinguishes missing / awaiting-confirmation / not-calculated, and returns `value: null` when evidence is not ready.

Zero versus missing: computation refuses missing or non-finite metrics; a computed `0` is a finite value. Guidance keeps `value: null` unless readiness is ready.

No source match for `KRI`, `Key Result Indicator`, or `Parmenter`. “Key Result” in this repository is OKR vocabulary.

---

## D. Reuse and Extension Matrix

| Component | Existing implementation | Classification | Required change | Evidence |
|---|---|---|---|---|
| KPI catalog and formulas | `executiveOperationsKPIDefinitions.ts`, `kpiComputation.ts` | REUSE | Keep ids, formulas, computation kinds | `NexoraKPIDefinition`; `computeNexoraKPI` |
| KPI approval | `canonicalObjectKpiSelection.ts` | EXTEND | Optional assignment metadata; keep selection identity | storage key `nexora.canonicalObjectKpiSelection.v1` |
| Goal-KPI relationship | `deckGoalKpiRelationship.ts` | EXTEND | Carry contextual classification, target, threshold, direction | Hosted `hosted_goal_kpi_relationship` |
| KPI guidance | `canonicalObjectKpiGuidance.ts` | EXTEND | Suggest classification; keep suggestions unapproved | read-only guidance |
| Parallel KPI registries | `kpi/kpiRegistry.ts`, DS-4 helpers | REUSE as non-authority | Do not promote to live engine | ADR-15 |
| Canonical Object | `canonicalObjectRegistry.ts` | REUSE | Responsibility remains the recommendation input | `org:{workspaceId}:o{n}` |
| Decision Goal | `canonicalDecisionDomain.ts` | REUSE | Do not add a second Goal store | `listDecisionGoals` |
| Workspace OKR / Key Result | `workspaceOkrContract.ts`, `decisionGoalKeyResult.ts` | EXTEND | Keep as measurable-result bridge; do not make it the Goal authority | Key Result current value derived from approved KPI |
| Strategy | none | CREATE only if manager requires a first-class Strategy record | Prefer Deck/Goal direction until then | no Strategy model in scene-org |
| Problem | `problemManagement.ts` | EXTEND | Deviation suggestion; investigation writer; keep manager confirm | `confirmProblem`; sources typed but writes `MANAGER_REPORTED` |
| Investigation | `canonicalCausalInvestigationDomain.ts` | EXTEND | Optional `problemId`; Hosted persistence later | no `problemId` in source |
| Scenario / Decision / Plan | `canonicalDecisionDomain.ts` | EXTEND | Scenario review, Actions, outcome evaluation | `approveManagerDecision`; `createExecutionPlan` |
| CC:10 / CC:11 Decision and Execution | conversational-control + `hosted_decision` / `hosted_execution` | REUSE as distinct conversation runtime | Map, do not merge silently, do not create a third Decision | `hostedOperationalPersistence.ts` |
| Org relationship graph | `canonicalRelationshipGraph.ts` | REUSE | Organizational topology only; `causal: false` | `DEPENDS_ON` etc. |
| Problem links | `ProblemLinks` | REUSE / EXTEND | Writers exist for Object, KPI, Goal, Key Result, Evidence; investigations/scenarios/decisions lists lack dedicated writers | `linkProblemObject` … `linkProblemEvidence` |
| Decision Domain relationships | `EVALUATED_BY`, `SUPPORTS`, `AUTHORIZES`, `TARGETS` | REUSE | Keep as Goal/Scenario/Decision/Plan graph | `DECISION_RELATIONSHIP_TYPES` |
| NMI Management Map | `nmiManagementMapCompose.ts`, `extractNmiRelationshipChain` | EXTEND | Feed live scene-org authorities; remain a projection | `inventedRelationships: false`; reverse traversal tested |
| NMI live host | `nmiLiveHost.ts` | EXTEND | Currently composes from MVP catalog, not live scene-org stores; Executive Shell does not call it | `composerNotAuthority: true` |
| Historical Truth | `historicalTruthProjection.ts` | EXTEND | Admit scene-org Goal/KPI/Problem/Decision/Plan facts | projection `persists: false`; Problem claims refused |
| Stage Decision Memory | `executiveStageDecisionMemory.ts` | EXTEND | Session-only today; Decision Memory must read durable Decision records | “Persistence: session/runtime” |
| Stage / Solar | `organizationalSolarView.ts`, `decisionSolarProjection.ts` | EXTEND | Management Map / Performance Solar as modes | Solar tests passed |
| Advisor context | `nexoraAdvisorManagementContext.ts` | EXTEND | Indicator classification and Path context | subject kinds object/goal/problem/scenario/decision/execution |
| NexoFamily | analytical path + advisor route | REUSE / EXTEND | Keep one registry; route indicator questions to existing formulas | `routeNexoFamilyAdvisorInquiry` |
| Hosted business snapshot | `hostedBusinessPersistence.ts` | EXTEND | Later: relationships, investigations, key results, assignment fields | HOST-06 tables |
| Unified event list | none | EXTEND first | Reconstruct from owning records; CREATE one append-only list only if ADR-09 is approved and record fields cannot answer actor/authorization | ADR-09 PROPOSED |
| Evidence store | none | REUSE references | Do not create a second Evidence database | Problem evidence links; KPI contributing dataset |

No CREATE is recommended for a second KPI engine, Goal store, Decision store, Advisor, NexoFamily registry, Stage, or Timeline product.

---

## E. Unified Indicator Architecture

### Classification support

The existing KPI architecture can support KRI, RI, PI, and KPI as management classifications of the same indicator identity.

KRI in this assessment means Key Result Indicator. It is not Key Risk Indicator.

Parmenter’s 10/80/10 distribution is an optional management recommendation. It must not become a system constraint.

### Preserve the existing engine

Keep:

- catalog ids
- `computeNexoraKPI`
- `nexora.canonicalObjectKpiSelection.v1`
- `nexora.deckGoalKpiRelationship.v1`
- Hosted `hosted_kpi_selection` and `hosted_goal_kpi_relationship`
- Advisor/NexoFamily formula reuse

Do not rename KPI models, APIs, storage keys, or tables.

Do not create four calculation engines.

### Definition versus assignment

**Indicator Definition** remains the catalog record: stable id, formula/computation kind, required semantic inputs, unit. Formula version, aggregation, and validation constraints can be added to the definition later without changing identity.

**Indicator Management Assignment** is the contextual record. Classification belongs here, not on the formula.

Recommended assignment fields, added without duplicating formulas:

- related Object
- related Goal
- related Deck
- classification: KRI / RI / PI / KPI
- criticality
- owner
- target
- threshold
- desired direction
- evaluation frequency
- approval status
- action policy

Example: On-Time Delivery Rate remains `kpi.shipping.on-time-rate`. In one Deck it may be assigned as RI; in another as KPI. The formula stays one.

A default classification may be suggested from the definition, but the manager-approved assignment is the management authority.

Current selection stores only `kpiIds`. Goal-KPI stores `goalId`, `canonicalObjectId`, `kpiId`, `reason`. Neither stores classification, target, or threshold. Goal `targetValue` and Key Result `targetValue` are the current target locations.

### Indicator intelligence

Already available:

- recommend from confirmed meanings and Object responsibility
- recommend from Goal phrases
- distinguish missing evidence from a calculated value
- refuse invented numbers
- NexoFamily on-time delivery and plan attainment calculations

Missing:

- classification suggestion
- 10/80/10 optional distribution view
- threshold deviation as a first-class assignment evaluation
- automatic Problem proposal from verified deviation (`GOAL_DEVIATION_SUGGESTED` is typed, not written)
- indicator-to-Problem-to-Scenario-to-Decision Path

Advisor must continue to refuse invented formulas, numbers, causes, and approvals.

### Distribution

The catalog can grow. Activation remains manager-approved selection per Object. A large library with a small active set is already the selection-store design. 10/80/10 can be a later advisory count, not a gate.

---

## F. Management Relationship Architecture

Conceptual relationships mapped to current infrastructure:

| Source | Relationship | Target | Current status |
|---|---|---|---|
| Data Source | provides | Semantic Meaning | Implemented on CSV mapping |
| Semantic Meaning | supports | Indicator | Implemented as required metrics / confirmed meanings |
| Object | has responsibility for | Indicator | Implemented as KPI selection |
| Strategy | defines direction for | Goal | Missing Strategy record |
| Goal | measured by | Indicator | Implemented as `DeckGoalKpiRelationship` |
| Object | contributes to | Goal | Implicit through Goal-KPI Object id; no separate Object-Goal link |
| Problem | affects | Object | Implemented `linkProblemObject` |
| Problem | threatens | Goal | Implemented `linkProblemGoal` |
| Problem | evidenced by | Indicator | Implemented `linkProblemKpiContext` |
| Analysis | investigates | Problem | Missing durable `problemId`; Problem `investigations` has no writer |
| Analysis | evaluates | Indicator | Partial via observations / NexoFamily evidence |
| Scenario | addresses | Problem | Problem `scenarios` id list; no dedicated writer found |
| Scenario | supports | Goal | `EVALUATED_BY` Goal → Scenario |
| Scenario | evaluates impact on | Indicator | Missing impact rows (ADR-04 PROPOSED) |
| Decision | selects or rejects | Scenario | `SUPPORTS` Scenario → Decision; Decision approval is separate |
| Decision | authorizes | Action | `AUTHORIZES` Decision → Plan; Actions missing |
| Action | implements | Decision | Missing Actions |
| Action | affects | Object | Plan `TARGETS` Object |
| Action | evaluated through | Indicator | Missing outcome evaluation |
| Evidence | supports | Analysis or management record | Problem evidence links; causal dataset references |

Organizational graph relationships (`DEPENDS_ON`, `REPORTS_TO`, `SUPPLIES_TO`, `MONITORS`, `CONTAINS`, `ASSOCIATED_WITH`) are Object-to-Object topology. They are not management-lifecycle relationships. All are `causal: false`.

NMI vocabulary already includes `supports`, `measures`, `affects`, `threatens`, `addresses`, `evidenced_by`, `evaluated_by`, `selected_as`, `executed_by`. NMI is a projection vocabulary, not a second store.

### Persistence and approval

Must remain explicit and manager-approved:

- KPI selection
- Goal-KPI link
- Problem confirmation and Problem links
- Decision approval
- Plan creation after Decision approval

May be derived safely:

- reverse navigation of a stored directed link
- KPI value from formula + confirmed facts
- Goal progress from approved KPI calculation
- Path projection from stored links

Must never be inferred without evidence:

- causation
- Scenario approval from Decision proposal
- Decision approval from Scenario status
- Problem confirmation from a KPI deviation
- indicator classification as a verified organizational fact without manager assignment

Many-to-many is already the Problem-link and Goal-KPI pattern. Keep that. Do not force a linear workflow.

Canonical relationships are Workspace-owned and currently not Hosted-table-backed. That is a Hosted Path condition for later stages.

---

## G. Path, Traceability and Timeline

These three capabilities must share owning records. None of them may become a source of truth.

### Management Path

Reuse:

- NMI chain extraction: forward and reverse traversal, cycle-safe visited sets, max hops default 6, `inventedRelationships: false`
- Decision Solar projection of Goal / Scenario / Decision / Plan
- Problem links and Goal-KPI links

Required extension:

- compose Path from live scene-org authorities, not only NMI fixture/MVP catalog
- include Object, Indicator, Problem, Investigation, Evidence
- Workspace and Deck isolation
- missing-link handling that shows the gap rather than inventing a hop

NMI live host currently reads `NexoraMVPObjectInteractionCatalog` and is not called from `NexoraExecutiveShell`. Path must not treat NMI as authority.

### Management Traceability

Traceability answers why a record exists and what evidence supports it.

Current support:

- KPI value → formula + required metrics + contributing dataset when ready
- Goal-KPI reason
- Problem evidence dataset/revision links
- Causal observations with dataset references
- Decision `approvedAt` and `MANAGER_APPROVED` provenance
- Investigation acceptance explicitly not causation

Required distinctions in any later UI:

- verified
- manager-approved
- AI-suggested
- derived
- hypothetical causal
- missing / unverified

Historical preservation already used: archive rather than rewrite; Problem lifecycle keeps earlier reasons; KPI withdrawal archives dependent Goal-KPI links. Formula change and data-source replacement need assignment/evidence refs to keep old dataset ids, as ADR-12 proposes.

### Management Timeline

Historical Truth is the correct Timeline foundation: read contract, no event ownership, forbidden chronology sources listed, unknown time remains unknown.

Gap: tests confirm “problem, scenario, and blocked-at claims stay outside the projection.” Scene-org management history is therefore not yet a unified Timeline.

Recommended approach:

1. Extend Historical Truth admission to scene-org Goal, KPI selection, Problem lifecycle, Investigation review, Scenario, Manager Decision, and Execution Plan timestamps.
2. Keep Timeline as a projection.
3. Do not adopt full event sourcing.
4. If actor, previous/new state, or approval cannot be reconstructed, then add one append-only event list in the owning module, as ADR-09 proposes, after manager approval of that ADR.

Backend `event_log` and `decision_memory_store` are unused by Executive and must not become a second Timeline.

---

## H. Executive UI and Advisor Integration

Approved Master Reference V1: header, workflow Overview / Problem / Scenario / Decision / Execution, left nav including Goals & OKRs and Timeline, Stage / Solar / Decision Map / NexoCause, Advisor on the right.

Current workflow bar in `NexoraManagementWorkflowBar.tsx`: Overview, Problem, Advisor, Stage, Data. Scenario, Decision, and Execution are not the current primary workflow destinations. That is a UI-integration condition for NEM-MGT-03, not an IND-01 blocker. This assessment does not redesign the Executive UI.

Reusable UI:

- `NexoraExecutiveShell`
- Stage selection / `selectedSubject`
- Organizational Solar and Decision Solar
- Decision Domain controls
- Advisor right panel
- Details / Evidence / Goals panels from uncommitted UI-02 work
- `ExecutiveTimelineDock`

Contextual workflow should reuse existing selection. Selecting a Goal already has Advisor subject kind `goal`. The missing piece is relationship-driven navigation across destinations, not a new context store.

Management Map should extend Stage or Solar. Organizational Solar is Object topology. Decision Solar is Goal/Scenario/Decision/Plan. Performance Solar, if approved later, should be a visualization mode over indicator assignments, not a new engine.

Advisor already distinguishes Object, Goal, Problem, Scenario, Decision, and Execution questions at the management-context layer. Indicator questions currently route through KPI/NexoFamily language (`this indicator`, `this kpi`, on-time, delivery rate). Classification-aware Indicator questions are an extension.

NexoFamily analytical path can calculate on-time delivery, plan attainment, trends, and Pareto from confirmed meanings. Capability boundary still marks engines unimplemented for admission. Routing must keep existing KPI and NexoCause routes first (`existingAuthoritativeRoute`).

---

## I. Local and Hosted Authority

### Verified Hosted ownership

Hosted schema currently includes:

- `hosted_workspace`, `hosted_data_source`
- `hosted_deck`, `hosted_deck_dataset`
- `hosted_canonical_object`, `hosted_deck_object`, `hosted_object_dataset`
- `hosted_business_management`, `hosted_kpi_selection`, `hosted_decision_goal`, `hosted_goal_kpi_relationship`, `hosted_problem`
- operational `hosted_decision`, `hosted_execution`, `hosted_saved_scene`

HOST-06 client writes and hydrates KPI selections, the full Decision Domain bucket, Goal-KPI relationships, and Problems. `hostedBusinessPersistence.ts` states browser storage is a cache only for that snapshot.

### Not Hosted-table-backed

Account-storage keys with no matching Hosted business table or Hosted client hydration found:

- `nexora.canonical-relationships.v1`
- `nexora.causal-investigation.v1`
- `nexora.decisionGoalKeyResult.v1`
- `nexora.workspaceObjectives.v1` / `nexora.workspaceKeyResults.v1`

These remain browser-account records in Hosted mode. Same-browser refresh is not proof of server persistence. Independent-browser recovery of those records was not verified in this assessment.

### Isolation and recovery

Workspace and Deck isolation are enforced in the owning stores (`cross-workspace`, `wrong-deck`, `out-of-scope`). Demo workspaces are mutation-protected.

Hosted independent-browser recovery of KPI/Goal/Problem was previously reported in HOST/GIT documents. This assessment did not re-run live Render certification. GIT-06 recorded Render deploy as pending manager Manual Deploy as of 2026-12-24.

### Authority divergence relevant to this roadmap

| Record | Local | Hosted | Roadmap effect |
|---|---|---|---|
| KPI selection / Goal / Goal-KPI / Problem / Decision Domain | yes | yes, HOST-06 | IND-01 can persist classification on these records |
| Canonical relationships | yes | not verified as server-owned | MGT-02 Hosted Path condition |
| Causal investigation | yes | not verified as server-owned | MGT-02/04 Hosted Traceability condition |
| Key Results | yes | not verified as server-owned | Goal measurement Hosted condition |
| Stage Decision Memory | session | session | MGT-04 must not treat it as durable memory |

Do not introduce a new storage mechanism. Extend HOST-06 / existing Hosted clients when later stages require Hosted Path and Traceability.

Do not block NEM-IND-01 on unrelated persistence issues.

---

## J. Governance and Risk Register

Governance principle remains: **Nexora proposes. The manager approves.**

Current protections:

- KPI guidance cannot save selection
- Goal-KPI approval refuses unapproved KPI
- Problem confirmation is an explicit manager action
- `approveManagerDecision` is the Decision approval writer
- Plan creation requires an APPROVED Decision
- Investigation acceptance does not establish causation
- Advisor actions do not approve records (Advisor context tests)

Current governance gaps:

- Scenario status can be APPROVED in the model, but Decision controls have no Approve-scenario action
- Problem suggestion from deviation is not implemented; writes remain `MANAGER_REPORTED`
- Execution has no Action authorization lifecycle
- AI classification suggestions must remain unapproved until manager save

### Confirmed risks

| ID | Risk | Severity | Evidence | Remediation stage |
|---|---|---|---|---|
| R1 | Competing KPI registries could be mistaken for the live engine | HIGH | `kpi/kpiRegistry.ts` ids `delivery_on_time` etc. versus catalog `kpi.shipping.on-time-rate` | IND-01: keep catalog as sole calculation authority |
| R2 | Dual Goal models: Decision Goal vs Workspace OKR | HIGH | `decisionGoalKeyResult.ts` writes `workspaceOkrContract` | IND-01/MGT-02: Decision Goal remains Goal authority |
| R3 | Dual Decision/Execution: scene-org vs CC:10/CC:11 vs `hosted_decision`/`hosted_execution` | HIGH | `canonicalDecisionDomain.ts`; `hostedOperationalPersistence.ts`; Historical Truth reads CC types | MGT-02: map identities; do not create a third Decision |
| R4 | Historical Truth omits scene-org Problem/Scenario | HIGH | `historicalTruthProjection.test.ts` refuses `problem-identified` | MGT-02/MGT-04 |
| R5 | Hosted gaps for relationships, investigations, key results | HIGH | keys in `hostedAccountStorage.ts`; no Hosted client match | MGT-02 Hosted Path/Traceability |
| R6 | Investigation not linked to Problem | HIGH | no `problemId`; no `linkProblemInvestigation` | MGT-02 |
| R7 | Execution Plan has no Actions and stays PLANNED | HIGH | `ExecutionPlanStatus`; module comment | MGT-04 |
| R8 | Stage Decision Memory is session-only | HIGH | `executiveStageDecisionMemory.ts` | MGT-04 |
| R9 | NMI live host is not the Executive Path composer | MEDIUM | `nmiLiveHost.ts`; Shell does not import it | MGT-03 |
| R10 | Workflow bar does not match Master Reference Scenario/Decision/Execution destinations | MEDIUM | `NexoraManagementWorkflowBar.tsx` | MGT-03 |
| R11 | Scenario APPROVED unused by Decision UI | MEDIUM | `NexoraDecisionDomainControls.tsx` lists PROPOSED or APPROVED scenarios; no approve-scenario button | MGT-04 |
| R12 | Catalog lacks downtime and maintenance indicators named in the scenario | MEDIUM | 11-definition catalog | IND-01 library extension, same engine |
| R13 | Problem deviation sources typed but unused | MEDIUM | `PROBLEM_SOURCES` vs write path `MANAGER_REPORTED` | MGT-02 |
| R14 | Demo/real contamination | LOW for this assessment | demo mutation fence exists; not re-certified live | preserve existing fences |
| R15 | Incorrect causal claims | HIGH if Path/Advisor upgrade association | org graph `causal: false`; NMI `causal: false`; investigation `causalProof: false` | all stages: keep these flags |

No confirmed BLOCKER was found for starting NEM-IND-01.

Hypothetical risks without current source evidence were not registered as defects.

---

## K. Proposed Architecture Contracts

These contracts are proposed. They are not approved architectural changes.

### Contract A — Unified Indicator Intelligence

- Identity remains existing `kpiId`.
- One formula, one computation path: `computeNexoraKPI` / existing NexoFamily formula helpers that already reuse those meanings.
- Classification, target, threshold, direction, owner, frequency, and criticality live on the management assignment.
- Assignment approval remains manager save of selection and Goal-KPI link.
- Evidence remains confirmed metrics, dataset id, period, and formula result. Missing stays unknown. Zero remains a calculated value.
- Existing storage keys, APIs, and Hosted tables stay. New fields are additive.
- Parallel KPI registries stay non-authoritative.

### Contract B — Management Relationships

- Entity identity remains the owning store id: `canonicalObjectId`, `goalId`, `kpiId`, `problemId`, `investigationId`, `scenarioId`, `decisionId`, `planId`.
- Relationship ownership stays with the store that already owns the link: org graph, Problem links, Goal-KPI, Decision Domain relationships.
- Do not add a universal relationship table unless a later Hosted persistence design proves the current owners cannot support Hosted recovery.
- Integrity: same Workspace; Deck rules already used by Problem and Goal-KPI; archived endpoints remain historically readable.
- Traversal is a projection: forward and reverse, cycle-safe, no invented hops.
- Approval status is the owning record’s status, not a Path status.
- Historical preservation: archive links; keep old ids; do not rewrite approved Decision text when formulas or data change.

### Contract C — Management Events

- Prefer reconstruction from owning records and Problem/Investigation lifecycle arrays.
- Event identity, if an append-only list is later approved: stable id, type, workspace, deck, entity ids, actor, timestamp, previous/new state, evidence refs, approval info.
- Timeline remains a Historical Truth projection.
- No second event infrastructure. No full event sourcing unless later evidence requires it.
- Historical integrity: events are append-only; corrections are new events.

### Contract D — Contextual Management Workflow

- Selected management subject remains the existing Executive selection.
- Context resolution reads owning stores for the current Workspace and Deck.
- Navigation uses verified relationships.
- Management Map is a Stage/Solar/NMI projection.
- Indicator visualization groups by assignment classification.
- Advisor context consumes the selected subject and Path facts; it does not own them.
- Reuse Master Reference V1 surfaces. No new visualization engine.

### Contract E — Local and Hosted Authority

- Canonical ownership stays with the current stores.
- Hosted customer workspaces: server snapshot is authority; browser is cache for records already in HOST-06.
- Later Hosted Path requires server ownership of any record the Path must recover in an independent browser.
- Workspace isolation and authorization fences stay.
- Historical references keep original dataset, formula, and entity ids.
- Local and Hosted must not silently diverge. Conflict handling already used by HOST-06 remains the pattern.
- Authorization: manager approval writers stay the only path from suggestion to active record.

---

## L. Consolidated Implementation Roadmap

The four remaining stages are technically reasonable if each stage keeps its named boundary. No additional named phase is required.

Smallest adjustment if MGT-03+IND-02 proves too large during implementation: certify contextual navigation and Management Map before Performance Solar, still inside that same stage. Do not merge Map work into IND-01.

### NEM-IND-01 — Unified Indicator Classification & Intelligence

**Objectives**

- Extend the existing KPI architecture with KRI / RI / PI / KPI classification.
- Store classification on contextual assignment.
- Preserve formulas, ids, storage keys, and Hosted KPI tables.
- Extend recommendation to suggest classification.
- Preserve manager approval.
- Keep backward compatibility: existing selections remain valid with classification absent until assigned.

**Reuse**

- catalog, `computeNexoraKPI`, selection store, Goal-KPI store, guidance, NexoFamily formulas, Advisor KPI routes

**Extensions**

- assignment fields
- classification suggestion
- optional 10/80/10 advisory counts
- catalog additions only through the same definition registry if the manager wants downtime/maintenance indicators

**Repairs**

- none required as a prerequisite
- keep parallel KPI registries from being used as the live engine

**CREATE**

- none

**Dependencies**

- manager authorization of this assessment and Contract A
- uncommitted UI-02 work remains preserved

**Files / modules**

- `dataRealityContracts.ts`
- `executiveOperationsKPIDefinitions.ts`
- `canonicalObjectKpiSelection.ts`
- `deckGoalKpiRelationship.ts`
- `canonicalObjectKpiGuidance.ts`
- `hostedBusinessContract.ts` / Hosted client if assignment fields must round-trip
- focused tests beside those modules

**Acceptance**

- existing KPI ids still compute
- one formula can have different classifications in different assignments
- suggestions remain unapproved
- missing evidence still yields unknown, not zero
- Hosted selection still round-trips
- no second engine

**Tests**

- existing KPI computation, guidance, selection, Goal-KPI, Hosted business persistence
- new assignment/classification tests
- backward-compatibility tests for records without classification

**Manager-visible outcome**

- Manager can approve an indicator for an Object/Goal and see KRI/RI/PI/KPI as a management assignment, with the same calculated value as today.

### NEM-MGT-02 — Management Path, Traceability & Event Foundation

**Objectives**

- Unified relationship contracts over existing owners
- Forward and reverse Path projection
- Evidence traceability labels
- Extend Historical Truth / event foundation
- Persistence and governance foundations for Path

**Reuse**

- Problem links, Goal-KPI, Decision Domain relationships, org graph, NMI chain extraction, Historical Truth, owning record timestamps

**Extensions**

- live Path composer from scene-org authorities
- investigation `problemId` or Problem investigation writer
- Historical Truth admission of scene-org facts
- Hosted persistence for any Path record that must survive independent-browser recovery

**Repairs**

- map scene-org Decision/Plan to CC:10/CC:11 without merging stores
- Problem investigation link gap

**CREATE**

- Path projection module only if existing NMI compose cannot read live scene-org records
- append-only event list only if record reconstruction cannot answer actor/authorization, and only after ADR-09 approval

**Dependencies**

- IND-01 assignment identity, or at least stable `kpiId` context tuples
- manager decision on Hosted persistence scope

**Acceptance**

- selecting Goal, Indicator, Problem, Decision, or Plan shows stored related records
- reverse Path from Decision reaches Goal/Problem/Evidence when links exist
- missing links are shown as missing
- suggested links are not shown as verified
- Path writes nothing

**Tests**

- relationship integrity, NMI reverse traversal, Historical Truth isolation, Problem links, Decision Domain, Hosted persistence for any newly hosted record

**Manager-visible outcome**

- Manager can open a connected Path and see why a record is linked, with evidence status.

### NEM-MGT-03 + NEM-IND-02 — Intelligent Management Map, Contextual Workflow & Indicator Visualization

**Objectives**

- Extend Executive UI
- Contextual navigation from the selected subject
- Management Map on Stage/Solar
- Indicator classification visualization
- Advisor/NexoFamily integration
- Forward and reverse exploration

**Reuse**

- Shell, selection, Organizational Solar, Decision Solar, Advisor context, NexoFamily route, Master Reference V1

**Extensions**

- relationship navigation
- Map mode distinct from organizational topology
- classification grouping/filtering
- optional Performance Solar mode

**Repairs**

- workflow destinations if manager requires Master Reference Scenario/Decision/Execution as primary workflow
- NMI live host wiring if used

**CREATE**

- none for a new visualization engine

**Dependencies**

- MGT-02 Path projection
- IND-01 classification

**Acceptance**

- selecting a Goal exposes related Objects, Indicators, Problems, Analysis, Scenarios, Decisions, Execution, Timeline
- selecting a Scenario shows why it exists and which Decision references it
- Map does not invent edges
- UI Master Reference remains the visual authority

**Tests**

- selection/context tests, Solar tests, Advisor context tests, browser verification of the changed Executive flows

**Manager-visible outcome**

- Manager can explore the management network from Stage/Solar without leaving the Executive shell.

### NEM-MGT-04 + NEM-MGT-05 — Interactive Timeline, Decision Memory, Governance & End-to-End Certification

**Objectives**

- Interactive Timeline
- durable Decision Memory
- Execution tracking / Actions
- historical traceability
- governance integration
- Local and Hosted verification
- manager-testable end-to-end workflow

**Reuse**

- Historical Truth dock, `approveManagerDecision`, `createExecutionPlan`, Problem lifecycle, Hosted business snapshot

**Extensions**

- Timeline admission of scene-org events
- Decision Memory from durable Decision records
- Plan Actions per ADR-07 if manager approves that ADR
- outcome evaluation against original Goal/Indicator

**Repairs**

- session-only Stage Decision Memory
- Plan stuck in PLANNED
- Scenario review if still missing

**CREATE**

- Action child records inside the existing Decision Domain snapshot, not a task product
- outcome evaluation rows only if existing Goal/KPI assessment cannot record manager evaluation

**Dependencies**

- MGT-02 events/traceability
- MGT-03 navigation
- Hosted persistence for any record claimed recoverable across browsers
- ADR-07 / ADR-08 / ADR-09 manager decisions where those ADRs are still PROPOSED

**Acceptance**

- Timeline answers what happened, when, who authorized, and what followed
- Decision Memory survives refresh from authoritative records
- Action cannot start without approved Decision
- end-to-end scenario can be manager-tested without fabricated results
- Local and Hosted claims are separately evidenced

**Tests**

- Timeline, Decision Domain, Problem, KPI, Hosted persistence, focused Executive browser certification
- Level 4 only at this milestone, not after every edit

**Manager-visible outcome**

- Manager can run the Production / On-Time Delivery journey and inspect Path, Traceability, Timeline, Evidence, Decisions, and Actions from any relevant entity.

---

## M. Manager-Testable Scenario Coverage

Scenario: Production Object → Goal “Improve On-Time Delivery Performance” → recommended indicators → classification → approval → deviation → Problem → investigation → Scenarios → Decision → Actions → performance evaluation → Path / Traceability / Timeline, including reverse navigation.

| Step | Assessment |
|---|---|
| Create or select a Production Object | Currently supported. Canonical Object registry and Stage inspection exist. Runtime of the uncommitted UI-02 shell was not re-certified in this assessment. |
| Define Goal “Improve On-Time Delivery Performance” | Currently supported as Decision Goal. Goal phrase matching for on-time delivery exists in guidance. |
| Recommend On-Time Delivery Rate | Currently supported. Catalog id `kpi.shipping.on-time-rate`; guidance patterns include on-time delivery. |
| Recommend Actual Production | Partially supported. Actual Production is a semantic metric and NexoFamily input, not a catalog indicator. |
| Recommend Production Plan Attainment | Currently supported. `kpi.production.plan-attainment`. |
| Recommend Critical Machine Downtime | Missing from the live catalog. |
| Recommend Maintenance Completion Rate | Missing from the live catalog. |
| Propose classifications from management context | Missing. No KRI/RI/PI/KPI classification. |
| Manager reviews and approves indicator assignments | Partially supported. KPI selection and Goal-KPI approval exist. Classification assignment does not. |
| Detect verified performance deviation | Partially supported. Values and missing evidence can be assessed. Threshold/target live on Goal/Key Result, not on KPI assignment. Deviation does not propose a Problem. |
| Recommend reviewing a potential Problem | Missing as an automated suggestion. Manager can report a Problem. |
| Manager approves the Problem | Currently supported. `confirmProblem`. |
| Advisor and NexoFamily investigate evidence | Partially supported. Analytical path and NexoCause exist. Investigation is not keyed to Problem. Boundary admission still reports engines unimplemented. |
| Alternative Scenarios proposed | Partially supported. Manager can create Scenarios; NexoCause handoff exists. Advisor does not auto-approve. |
| Manager reviews Scenarios and approves a Decision | Partially supported. Decision proposal and `approveManagerDecision` exist. Scenario approve UI is missing. |
| Decision authorizes one or more Actions | Partially supported. Plan can be created after approval and targets an Object. Actions are missing. Plan stays PLANNED. |
| Execution progress tracked | Missing for scene-org Plans. CC:11 execution runtime is a separate stack. |
| Performance evaluated against original Goal | Partially supported. Goal-KPI and Key Result can derive current KPI value. Outcome evaluation record is missing. |
| Select any entity and inspect Path, Traceability, Timeline, Evidence, Decisions, Actions | Partially supported in fragments. Unified Path/Timeline across scene-org records is missing. |
| Navigate backward from Decision or execution result to Goal, Problem, Analysis, source data | Partially supported in Decision Domain and Problem links. Investigation and source-data reverse Path are incomplete. NMI reverse traversal exists as a projection capability and is tested, but is not the live Executive Path. |

This scenario was not executed as a live manager journey in this assessment.

---

## N. Final Recommendation

- **NEM-IND-01 is ready to begin** after explicit manager authorization.
- **No prerequisite repair is required** before NEM-IND-01, provided IND-01 extends the existing KPI engine and assignment stores.
- **The five-stage consolidated roadmap remains appropriate**: this assessment plus IND-01, MGT-02, MGT-03+IND-02, and MGT-04+MGT-05.
- **Preserve**: Canonical Object registry; executive KPI catalog and `computeNexoraKPI`; KPI selection; Goal-KPI relationships; Decision Goal; Problem store; Decision Domain; causal investigation store; NexoFamily registry; Advisor; Stage/Solar; Historical Truth; Hosted workspace/deck/object/business persistence; ADR-15 no-duplicates rule.
- **Manager approval required** for: starting NEM-IND-01; Contract A classification-on-assignment; any catalog additions; later Hosted persistence of relationships/investigations/key results; ADR-04 through ADR-14 if those proposed ADRs are to be implemented; any first-class Strategy record; any append-only event list; Performance Solar as a visualization mode; UI workflow alignment with Master Reference V1.

Stop. Do not start NEM-IND-01 without explicit manager authorization.

---

## Verification

### Commands executed

```text
git rev-parse --show-toplevel
git branch --show-current
git rev-parse HEAD
git status --short
git log -1 --oneline

npx tsx --test \
  app/lib/data-reality/kpiComputation.test.ts \
  app/lib/data-reality/canonicalObjectKpiGuidance.test.ts \
  app/lib/data-reality/deliveryKpiEvidence.test.ts \
  app/lib/scene-org/canonicalObjectKpiSelection.test.ts \
  app/lib/scene-org/deckGoalKpiRelationship.test.ts \
  app/lib/scene-org/decisionGoalKeyResult.test.ts \
  app/lib/scene-org/canonicalDecisionDomain.test.ts \
  app/lib/scene-org/problemManagement.test.ts \
  app/lib/scene-org/problemRelationships.test.ts \
  app/lib/scene-org/problemRelationshipIntegrity.test.ts \
  app/lib/scene-org/canonicalRelationshipGraph.test.ts \
  app/lib/scene-org/canonicalCausalInvestigationDomain.test.ts \
  app/lib/scene-org/causalScenarioHandoff.test.ts \
  app/lib/nmi/nmiRelationshipIntelligence.test.ts \
  app/lib/nmi/nmiManagementMap.test.ts \
  app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts \
  app/lib/nexo-family/nexoFamilyAdvisorRoute.test.ts \
  app/lib/nexo-family/nexoFamilyEvidenceReadiness.test.ts \
  app/lib/nexo-family/nexoFamilyAnalyticalEngine.test.ts \
  app/lib/workspace-auth/hostedBusinessPersistence.test.ts \
  app/lib/deck/nexoraDeckRegistry.test.ts \
  app/lib/scene-org/canonicalObjectRegistry.test.ts

npx tsx --test \
  app/lib/historical-truth/historicalTruthContract.test.ts \
  app/lib/historical-truth/historicalTruthProjection.test.ts \
  app/lib/historical-truth/historicalTruthWorkspaceIsolation.test.ts \
  app/lib/scene-org/organizationalSolarView.test.ts \
  app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts \
  app/lib/nmi/nmiRelationshipIntelligence.test.ts \
  app/lib/nmi/nmiManagementMap.test.ts
```

Working directory for tests: `/Users/bahadoors/Documents/StateStudio/frontend`

### Actual results

| Run | Tests | Pass | Fail | Skipped |
|---|---|---|---|---|
| Focused management-domain batch | 179 | 179 | 0 | 0 |
| Timeline / Solar / NMI / Advisor batch | 82 | 82 | 0 | 0 |

Advisor and NMI tests were included in both batches; unique coverage is the union of those files. No unexecuted test is reported as passed.

### Source paths and symbols inspected

- `frontend/app/lib/data-reality/dataRealityContracts.ts` — `NexoraKPIDefinition`
- `frontend/app/lib/data-reality/demo/executiveOperationsKPIDefinitions.ts`
- `frontend/app/lib/data-reality/kpiComputation.ts` — `computeNexoraKPI`
- `frontend/app/lib/data-reality/canonicalObjectKpiGuidance.ts` — `assessCanonicalObjectKpi`
- `frontend/app/lib/scene-org/canonicalObjectKpiSelection.ts`
- `frontend/app/lib/scene-org/deckGoalKpiRelationship.ts`
- `frontend/app/lib/scene-org/canonicalObjectRegistry.ts`
- `frontend/app/lib/scene-org/canonicalDecisionDomain.ts` — `approveManagerDecision`, `createExecutionPlan`
- `frontend/app/lib/scene-org/problemManagement.ts` — `ProblemLinks`, `confirmProblem`
- `frontend/app/lib/scene-org/canonicalCausalInvestigationDomain.ts`
- `frontend/app/lib/scene-org/canonicalRelationshipGraph.ts`
- `frontend/app/lib/scene-org/decisionSolarProjection.ts`
- `frontend/app/lib/nmi/nmiManagementMapContract.ts`, `nmiRelationshipIntelligenceChain.ts`, `nmiLiveHost.ts`
- `frontend/app/lib/historical-truth/historicalTruthContract.ts`, `historicalTruthProjection.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts`
- `frontend/app/lib/nexo-family/nexoFamilyAdvisorRoute.ts`, `nexoFamilyAnalyticalPath.ts`, `nexoFamilyBoundary.ts`
- `frontend/app/lib/workspace-auth/hostedManagementSchema.ts`, `hostedBusinessContract.ts`, `hostedBusinessPersistence.ts`, `hostedBusinessClient.ts`, `hostedAccountStorage.ts`, `hostedOperationalPersistence.ts`
- `frontend/app/executive/nex-mvp/stage/NexoraDecisionDomainControls.tsx`
- `frontend/app/executive/nex-mvp/problem/NexoraManagementWorkflowBar.tsx`
- `frontend/artifacts/executive-master/NEM-01/15-ARCHITECTURE-DECISION-RECORDS.md`
- `frontend/artifacts/executive-master/UI-REFERENCE/MASTER-REFERENCE-V1.md`

### Verification limitations

- Source inspection and Node unit tests are not runtime certification.
- Live Render, independent-browser Hosted recovery, and the Executive UI were not re-certified in this assessment.
- The working tree includes uncommitted UI-02A/02B/02B-R changes; HEAD alone is not the full current Executive UI.
- NEM-01 documents are partially stale: Problem and Problem links are now implemented, while those files still mark them proposed.
- Historical Truth isolation tests reset the in-process workspace registry; Node registry storage is `window`-gated and did not write the browser registry.
- No production data was modified by this assessment.
- Full-system Level 4 certification was not run, by instruction.
