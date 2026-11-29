# NF-04R — Director visualization integration

The original NF-04 finding is unchanged: a structured Pareto presentation existed, and a rendered chart did not. This note records the connection that now carries that presentation to the existing Stage, and the browser observation of the production chart. It does not replace `frontend/artifacts/nexo-family/NF-04/NEXOPARETO-ENGINE.md`. Later runtime evidence, including the axis-label correction, is in `frontend/artifacts/nexo-family/NF-04V/RUNTIME-VERIFICATION.md`. Closure of the remaining scenarios is in `frontend/artifacts/nexo-family/NF-04V-R/RUNTIME-CERTIFICATION-CLOSURE.md`.

## Root cause

`presentNexoPareto` attached a presentation object to the Advisor route. `executeNexoraConversationalExperience` returned speech only. The Stage rendered `NexoraEvidenceVisualView` for a single-series `NexoraVisualView`. That view has one value axis, so contribution quantities and a 0–100 cumulative percentage cannot share it. `selectNexoraDirectorNexoFamily` selects DTH-EXP recipe families and does not include NexoPareto. Nothing mounted `paretoPresentation`.

A second gap appeared once the shell supplied the authorized dataset as the conversational subject. `answerCanonicalSubjectTurn` answered a data-source subject whose intent was `explain` before `answerAdvisorDataInquiry`. The Pareto question then received the source description and never reached the family route. `recognizesNexoFamilyAdvisorInquiry` now returns null from that subject turn so the existing family route still owns the question. Ordinary explain-this-source questions are unchanged.

## Existing owners

| Concern | Owner |
| --- | --- |
| Calculation | `calculateNexoPareto` in `nexoParetoEngine.ts` |
| Presentation copy | `presentNexoPareto` in `nexoParetoPresentation.ts` |
| Director selection | `directNexoParetoPresentation` in `nexoParetoDirectorPresentation.ts` |
| Renderer | `NexoraParetoVisualView`, mounted by `NexoraParetoDirectorSurface` from `Nexora3DExecutiveStage` |
| Active chart state | `paretoPresentation` in `NexoraExecutiveShell` |
| Admission | `admitNexoFamilyAnalyticalRequest` |
| Evidence | `resolveNexoFamilyEvidence` |
| Advisor speech | `routeNexoFamilyAdvisorInquiry` |

`directNexoParetoPresentation` is a selector. It returns null when the presentation is missing, refused, or `recalculates` is not false. It stamps `directorIdentity` `nexora.director.semantic-presentation` and `rendererId` `nexora-pareto-visual`. It does not import the engine. `rendered` stays false on the transport object. The DOM attribute `data-pareto-rendered="true"` is set only when the status is calculated, bars exist, and the total is greater than zero.

## Transport

```
answerAdvisorDataInquiry
  → routeNexoFamilyAdvisorInquiry
    → resolveNexoFamilyEvidence
    → admitNexoFamilyAnalyticalRequest
    → calculateNexoPareto
    → presentNexoPareto
  → executeNexoraConversationalExperience finalize
    → directNexoParetoPresentation
  → NexoraExecutiveShell paretoPresentation
  → NexoraStageMount
  → Nexora3DExecutiveStage
  → NexoraParetoDirectorSurface
  → NexoraParetoVisualView
```

The shell replaces the active chart on every conversational turn. A turn without a Pareto presentation clears it. A workspace or deck mismatch clears it. The surface hides bars when the stored CSV revision, workspace, or deck does not match, and marks `data-pareto-stale="true"`. No Saved Scene stores the analytical result. No second presentation store exists.

## Visualization

The renderer is a small SVG. It does not group rows, sum contributions, or compute percentages. Bar height is `contribution / max(contribution)`. Cumulative line position is the supplied `cumulativePercent / 100`. The threshold line is the supplied `thresholdPercent / 100`. The primary axis is the measurement unit and starts at zero for nonnegative bars. The secondary axis is 0%–100%. The legend names Contribution, Cumulative contribution, and the threshold. An accessible table lists rank, contribution, both percentages, threshold membership, and record ids. Selecting a group is local component state. It does not create or replace a canonical Object, and Advisor does not yet receive that selection.

## Capability status

`engineImplemented` and `executionEligible` remain false on every catalog record. Those fields remain the NF-01 recipe and execution seal. `calculationImplemented` is true only for NexoPareto, because `NEXO_PARETO_ENGINE_IMPLEMENTED` is true. `directorPresentationAvailable` is true only for NexoPareto. Classification stays `NOT IMPLEMENTED` for Pareto because the recipe contract is unchanged. A rendered chart is not claimed by either flag.

The thirteen capabilities keep catalog `engineImplemented: false` and `executionEligible: false`. Only an admitted NexoPareto request can execute. The other twelve stay execution-ineligible.

## Browser observation

Disposable workspace `NF04R Disposable`, deck Executive, file `nf04r-production.csv`, revision `RDI-66324a6c`.

Advisor, after “Which products contribute most to defective units?”:

> Across 5 records in dataset csv:nf04r_disposable_mx14hclb:nf04r-production-csv revision RDI-66324a6c, the analytical total is 21 Defective Units. Product A contributes 13 (61.90%), and the cumulative contribution is 61.90%. Product B contributes 7 (33.33%), and the cumulative contribution is 95.24%. Product C contributes 1 (4.76%), and the cumulative contribution is 100.00%. The 80% reference threshold is reached by Product A and Product B.

The visible chart had `data-pareto-rendered="true"`, total 21, unit Defective Units, threshold 80, three bars (13, 7, 1), three cumulative points (61.90%, 95.24%, 100.00%), the threshold line, and the legend. Inspection of Product A read: Rank 1, Defective Units 13, contribution 61.90%, cumulative 61.90%, included in the 80% set, records row-2 and row-5. The same chart was readable in the day theme and at an 800px viewport. Screenshots: `nf04r-pareto-dark-raised.png`, `nf04r-pareto-day.png`, `nf04r-pareto-800.png` in the browser screenshot store.

“What is plan attainment?” did not keep the Pareto chart. Advisor answered through the existing production-dataset route: this deck has no confirmed production dataset for that KPI question. The multi-product file was not redirected into Pareto and was not published as combined plan attainment.

## Remaining limits

Department, date-filtered, object-scoped, all-zero, and single-group charts were verified by `renderToStaticMarkup`, not by a second browser import. Workspace switch, deck switch, dataset replacement, deletion, detachment, meaning change, and object deletion were not repeated in the browser. The surface and shell implement those checks. Selecting a chart group does not focus Advisor. Record ids are shown; row-level navigation into the Data page was not added. The card scrolls when the accessible table exceeds the card height. Browser-local authority, server-side multiuser authorization, and the previously recorded NF-04 risks remain.

## Reusable pattern

A future Nexo Family engine returns a validated result. The existing presentation function copies that result. Director selects one renderer id through the conversational result. The existing Stage mounts that renderer. The renderer paints supplied values. Evidence, admission, Advisor speech, and calculation stay with their current owners. This gate does not add a second Director, a charting dependency, or a persistent analytical-result store.
