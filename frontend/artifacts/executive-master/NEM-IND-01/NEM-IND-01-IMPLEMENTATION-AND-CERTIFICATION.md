# NEM-IND-01 — Unified Indicator Classification & Intelligence

Implementation and certification report. No commit, push, deploy, or production database migration was performed. UI-02A, UI-02B, UI-02B-R, and unrelated working-tree changes were preserved.

Date: 2026-12-29  
Repository: `/Users/bahadoors/Documents/StateStudio`  
Branch: `main`  
HEAD: `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3`  
Isolated Local origin: `http://127.0.0.1:3071`  
Isolated Hosted origin: `http://127.0.0.1:3072`  
Manager application on port 3000: left running  

This is isolated Local and isolated Hosted certification. It is not live Render certification.

---

## A. Executive Verdict

**CERTIFIED.**

Nexora now classifies indicators at the contextual management assignment. The existing 11-definition catalog and `computeNexoraKPI` remain the single calculation authority. The same canonical indicator can be approved as KPI for one Goal and RI for another. Legacy approved selections remain valid and unclassified until the manager confirms a classification. Suggestions stay unapproved. Local persistence, isolated Hosted persistence, workspace isolation, and Goal isolation were verified.

Certification is based on unit, UI, isolated Local browser, and isolated Hosted browser evidence. Browser fixtures in this phase did not import delivery data, so the 80% On-Time Delivery Rate calculation was certified through `computeNexoraKPI` and existing assessment, not through a populated Stage value. Scenario I was certified through Advisor Assist context for the selected Goal, not through a free-form conversational turn.

---

## B. Repository Baseline

| Item | Initial | Final |
|---|---|---|
| Repository root | `/Users/bahadoors/Documents/StateStudio` | `/Users/bahadoors/Documents/StateStudio` |
| Branch | `main` | `main` |
| HEAD | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` | `edb7feaeb332d96d650e36e9f35bcfbeeb3613e3` |
| Working tree | Dirty. UI-02A / UI-02B / UI-02B-R and unrelated manager work already present | Still dirty. IND-01 files added or extended. Unrelated work preserved. No commit. |

Assessment findings verified against the current repository before modification:

- Catalog: 11 definitions in `frontend/app/lib/data-reality/demo/executiveOperationsKPIDefinitions.ts`, including `kpi.shipping.on-time-rate`.
- Calculation entry: `computeNexoraKPI` in `frontend/app/lib/data-reality/kpiComputation.ts`.
- Object KPI approval: `canonicalObjectKpiSelection.ts`, storage key `nexora.canonicalObjectKpiSelection.v1`.
- Goal-KPI relationships: `deckGoalKpiRelationship.ts`, storage key `nexora.deckGoalKpiRelationship.v1`.
- Hosted authority: HOST-06 snapshot in `hostedBusinessPersistence.ts`.
- Canonical Goal path used here: Decision Goal plus Deck Goal-KPI relationship. Dual Goal / dual Decision stacks were not resolved.

---

## C. Implementation Summary

Implemented capabilities:

- Contextual classifications `KRI`, `RI`, `PI`, `KPI`, and unclassified.
- Assignment metadata: classification, criticality, owner label, target, threshold, desired direction, range, evaluation frequency, custom frequency, and rationale.
- Deterministic classification suggestions that remain unapproved.
- Performance status distinct from classification, criticality, approval, and evidence readiness.
- Explicit manager save/approve for Object and Goal assignments.
- Local and Hosted persistence of approved assignment metadata on existing stores.
- Minimal review UI on existing Object KPI and Goal-KPI surfaces.
- Advisor Assist consumption of approved versus suggested classification for the selected Goal.

Not implemented, by scope: Management Path, Timeline, Performance Solar, new dashboards, automatic Problem activation, schedulers, catalog expansion, and NEM-MGT-02.

---

## D. Reuse / Extend / Repair / Create Matrix

| Component | Action | Reason |
|---|---|---|
| `executiveOperationsKPIDefinitions.ts` | REUSE | Canonical 11 identities and formulas unchanged |
| `kpiComputation.ts` / `computeNexoraKPI` | REUSE | Single calculation engine |
| `canonicalObjectKpiSelection.ts` | EXTEND | Optional `assignments` map; schema version remains 1 |
| `deckGoalKpiRelationship.ts` | EXTEND | Optional `assignment` on the existing Goal-KPI link |
| `canonicalObjectKpiGuidance.ts` | EXTEND | Delivery-commitment and delivery-result matching for existing catalog identity |
| `hostedBusinessContract.ts` / `hostedBusinessPersistence.ts` | EXTEND | Persist optional assignment metadata; no new tables |
| `nexoraAdvisorManagementContext.ts` | EXTEND | Consume contextual classification and performance facts |
| Object KPI review, Details, Goals, Advisor view | EXTEND | Minimal manager configuration and display |
| `indicatorAssignmentContract.ts` | CREATE | Shared validation for assignment values; does not own selections |
| `indicatorAssignmentResolution.ts` | CREATE | Deterministic Goal-over-Object resolution and performance status |
| `indicatorClassificationGuidance.ts` | CREATE | Deterministic suggestions; writes nothing |
| `NexoraIndicatorAssignmentEditor.tsx` | CREATE | Reused editor for Object and Goal assignment drafts |

No second catalog, calculation engine, assignment authority, Goal model, Advisor, or persistence subsystem was created.

---

## E. Indicator Architecture

**Canonical identity.** Existing `kpiId` values remain the indicator identity. Classification does not create a new definition.

**Contextual classification.** Classification lives on the Object KPI selection assignment or the Goal-KPI relationship assignment. The definition stays unclassified globally.

**Assignment ownership.**

- Object assignment identity: workspace + canonical Object + `kpiId`.
- Goal assignment identity: workspace + Deck + Goal + Object + `kpiId`.

**Formula reuse.** Both Goal A and Goal B continue to call `computeNexoraKPI` for `kpi.shipping.on-time-rate`.

**Context-resolution rule.** If a Goal-specific relationship exists for the selected Goal, that approved assignment is used. Object classification is never copied onto a Goal. Missing classification displays as Unclassified.

**Legacy compatibility.** Records without assignment metadata remain readable. Missing classification is not treated as KPI. Approval status is preserved.

**Optional 10/80/10 guidance.** Compatible as a later guideline. No quota, rejection, or automatic reclassification was added.

---

## F. Governance

Nexora proposes. The manager approves.

- Suggestions do not write storage.
- Draft edits do not overwrite the approved classification.
- Cancel restores the approved display.
- Explicit Save / Approve persists the assignment.
- Object KPI save, Goal-KPI approval, and assignment save remain separate actions.
- Goal approval without an explicit assignment stores an empty/unclassified assignment, not the suggestion.
- Invalid classification, non-finite numbers, and incomplete ranges are rejected.
- Cross-workspace writes remain rejected by existing workspace authority.

Performance deviation may recommend management review. It does not create or activate a Problem.

---

## G. Local and Hosted Persistence

**Local.** Isolated browser certification on `http://127.0.0.1:3071` restored approved Goal A classification KPI after refresh, Object switch, Deck switch, and Workspace switch. Unit tests restored Goal assignment classification from the existing relationship store. Storage keys were not renamed. Schema version remains 1.

**Hosted.** Isolated Hosted certification on `http://127.0.0.1:3072` used PGlite at `/tmp/nem-ind01-hosted-db`. Approved Goal assignment `KPI` / `HIGH` / target `95` / `WEEKLY` persisted on the server, survived refresh, recovered in an independent Chrome profile through the management API and UI, and returned 404 for user B. Hosted unit tests persisted independent Goal KPI and RI assignments and restored a legacy unclassified relationship.

Hosted browser persistence is isolated-environment certification, not live Render certification. No production migration was executed.

---

## H. UI and Advisor Integration

Manager-visible changes:

- Object KPI review shows approved classification, including Unclassified for legacy selections.
- Classification, criticality, direction, owner, target, threshold, range, frequency, and rationale are editable in the existing review surface.
- Goal-KPI review distinguishes Suggested classification from Approved classification.
- Details and Advisor KPI cards show approved classification and performance status.
- Goals list shows the Goal assignment classification.
- Selecting a Goal record focuses Advisor Assist on that Goal.

No Executive Master Shell redesign, Workflow Bar change, global Indicator page, or dashboard was added. Performance coloring was not tied to classification type.

Advisor Assist for the selected Goal reports the approved classification for that Goal. Switching from Goal A to Goal B changed the displayed classification from KPI to RI. Conversational routing was not expanded.

---

## I. Test Results

### Commands executed

```text
npx tsx --test app/lib/scene-org/indicatorClassificationIntelligence.test.ts \
  app/lib/scene-org/canonicalObjectKpiSelection.test.ts \
  app/lib/scene-org/deckGoalKpiRelationship.test.ts \
  app/lib/data-reality/deliveryKpiEvidence.test.ts \
  app/lib/workspace-auth/hostedBusinessPersistence.test.ts \
  app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts \
  app/executive/nex-mvp/stage/nexoraOrganizationalObjectControls.test.tsx

npx tsx --test app/lib/data-reality/kpiComputation.test.ts \
  app/lib/data-reality/canonicalObjectKpiGuidance.test.ts \
  app/lib/data-reality/accountsPayableKpiFormula.test.ts \
  app/lib/data-reality/publishedKpiObservedDirection.test.ts

NODE_OPTIONS='--max-old-space-size=8192' npm run typecheck
npx eslint <IND-01 implementation files>
npm run nxa:funnel -- --level 1
npm run nxa:funnel -- --level 2
npm run nxa:funnel -- --level 3
NEXORA_NEXT_DIST_DIR=.next-ind01-build npm run build
npx tsx scripts/nem-ind-01-isolated-cert.ts
npx tsx scripts/nem-ind-01-hosted-cert.ts
```

### Results

| Suite | Result |
|---|---|
| Focused IND-01 plus owning KPI / Hosted / UI / Advisor tests | 59 passed, 0 failed, 0 skipped |
| Existing KPI calculation and guidance regression | 50 passed, 0 failed, 0 skipped |
| Typecheck | exit 0 |
| ESLint on IND-01 files | 0 errors; 38 pre-existing warnings in Shell and Object controls |
| Funnel Level 1 | passed, 0 failed, 0 skipped |
| Funnel Level 2 | passed, 0 failed, 0 skipped |
| Funnel Level 3 | passed, 0 failed, 0 skipped |
| Production build | exit 0; `/executive` present |
| Local browser cert | 17 passed, 0 failed |
| Hosted browser cert | 6 passed, 0 failed |

Funnel Level 4 was not run. Typecheck, lint, and production build were executed directly.

### Browser verification

Local screenshots: `screenshots/01-unclassified-object.png` through `05-advisor.png`.  
Hosted screenshots: `screenshots/hosted-refresh.png`, `screenshots/hosted-independent.png`.  
Results: `test-results/browser-local.json`, `test-results/browser-hosted.json`.

### Verification limitations

- Isolated browser fixtures did not import delivery evidence, so Stage values remained Unknown. Calculation integrity was certified by unit tests.
- Scenario I used Advisor Assist for the selected Goal. A free-form chat question was not required for this certification.
- Hosted certification used an isolated local Hosted environment, not live Render.
- Pre-existing ESLint warnings were not repaired.

---

## J. Certification Scenario Results

| Scenario | Outcome | Evidence |
|---|---|---|
| A — Existing calculation | Passed. 8 / 10 = 80%. Classification did not change the formula. | `indicatorClassificationIntelligence.test.ts` Scenario A; `computeNexoraKPI` |
| B — Object recommendation | Passed. Production responsibility identified On-Time Delivery Rate. Classification guidance generated. | Unit Scenario B; Local `B-recommend` |
| C — Goal classification | Passed. Suggestion unapproved; manager approval persisted KPI / High / 95 / Weekly. 80% is outside target 95. No Problem created. | Unit Scenarios C D E F; Local C-* checks. Browser value Unknown because evidence was not imported. |
| D — Contextual independence | Passed. Goal A KPI, Goal B RI, same `kpi.shipping.on-time-rate`. | Unit resolution; Local D-* checks |
| E — Approval protection | Passed. Draft PI left approved KPI unchanged; cancel preserved KPI; explicit save required. | Unit draft check; Local E-*; UI test |
| F — Legacy compatibility | Passed. Approved selection without classification remained approved and Unclassified. | Unit legacy tests; Local `F-legacy-unclassified`; Hosted legacy restore |
| G — Zero versus unknown | Passed. 0% remains a value. Missing data and zero denominator stay unknown. Unknown does not recommend review. | Unit Scenario G; `deliveryKpiEvidence.test.ts` |
| H — Persistence | Passed. Local refresh, Object, Deck, and Workspace restore. Hosted server, refresh, independent profile, and isolation. | Local H-*; Hosted HST-* |
| I — Advisor guidance | Passed for selected-Goal Assist context. Goal A showed Approved classification KPI. Goal B showed Approved classification RI. | Unit Scenario I; Local I-*; Advisor unit test |

---

## K. Changed Files

Created:

- `frontend/app/lib/scene-org/indicatorAssignmentContract.ts`
- `frontend/app/lib/scene-org/indicatorAssignmentResolution.ts`
- `frontend/app/lib/data-reality/indicatorClassificationGuidance.ts`
- `frontend/app/executive/nex-mvp/stage/NexoraIndicatorAssignmentEditor.tsx`
- `frontend/app/lib/scene-org/indicatorClassificationIntelligence.test.ts`
- `frontend/scripts/nem-ind-01-isolated-cert.ts`
- `frontend/scripts/nem-ind-01-hosted-cert.ts`
- `frontend/artifacts/executive-master/NEM-IND-01/`

Extended:

- `frontend/app/lib/scene-org/canonicalObjectKpiSelection.ts`
- `frontend/app/lib/scene-org/deckGoalKpiRelationship.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessContract.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessPersistence.ts`
- `frontend/app/lib/workspace-auth/hostedBusinessPersistence.test.ts`
- `frontend/app/lib/data-reality/canonicalObjectKpiGuidance.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts`
- `frontend/app/lib/nex-mvp/nexoraAdvisorManagementContext.test.ts`
- `frontend/app/executive/nex-mvp/stage/NexoraOrganizationalObjectControls.tsx`
- `frontend/app/executive/nex-mvp/stage/nexoraOrganizationalObjectControls.test.tsx`
- `frontend/app/executive/nex-mvp/NexoraExecutiveDetailsPanel.tsx`
- `frontend/app/executive/nex-mvp/NexoraExecutiveGoalsPanel.tsx`
- `frontend/app/executive/nex-mvp/NexoraAdvisorInsightRegion.tsx`
- `frontend/app/executive/nex-mvp/intelligence/NexoraAdvisorView.tsx`
- `frontend/app/executive/nex-mvp/NexoraExecutiveShell.tsx`

`frontend/tsconfig.json` was restored after Next.js added isolated build include paths.

---

## L. Architectural Integrity

| Competing authority | Introduced? |
|---|---|
| Calculation engine | No. `computeNexoraKPI` remains the only engine. |
| Indicator catalog | No. The 11 existing definitions remain the catalog. |
| Assignment authority | No. Object selection and Goal-KPI relationship stores remain the assignment authorities. |
| Goal model | No. Decision Goal plus Deck Goal-KPI relationship remain the canonical path used here. |
| Advisor | No. Existing Advisor Assist consumes the new metadata. |
| Persistence mechanism | No. Local keys and Hosted HOST-06 snapshot remain the stores. |

---

## M. Remaining Risks and Dependencies

- Dual Goal and dual Decision stacks remain. This phase used Decision Goal and Deck Goal-KPI relationships only.
- Isolated browser certification did not import delivery evidence, so manager-visible calculated 80% was not shown in those fixtures.
- Conversational Advisor routing was not expanded. Classification explanation is available through Advisor Assist and `explainAdvisorIndicatorClassification`.
- Hosted certification is isolated PGlite, not live Render.
- Evaluation frequency is persisted configuration only. No scheduler was added.
- Pre-existing Shell ESLint warnings remain.

None of these items reclassify legacy records, duplicate formulas, or auto-approve assignments.

---

## N. NEM-MGT-02 Readiness

NEM-MGT-02 can reuse:

| Contract | Authority |
|---|---|
| Canonical indicator identity | Existing `kpiId` |
| Contextual assignment identity | Object: workspace + Object + `kpiId`. Goal: workspace + Deck + Goal + Object + `kpiId` |
| Object references | Canonical Object id |
| Goal references | Decision Goal id on the Deck Goal-KPI relationship |
| Classification | Assignment `classification`, or Unclassified when absent |
| Approval state | Existing Object KPI selection and Goal-KPI approval |
| Evidence references | Existing KPI assessment and evidence readiness |
| Persistence authority | Local selection/relationship stores; Hosted HOST-06 snapshot |

No unresolved IND-01 defect blocks NEM-MGT-02. Dual Goal / dual Decision resolution remains a NEM-MGT-02 concern and was not attempted here. Management Path was not implemented.

Stop. Waiting for explicit manager authorization. Do not commit, push, deploy, migrate production, or start NEM-MGT-02.
