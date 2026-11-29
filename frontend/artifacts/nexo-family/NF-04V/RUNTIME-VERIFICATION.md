# NF-04V — Runtime verification

This note records browser observations on the final NF-04V source. It does not replace the NF-04 or NF-04R reports. The later closure attempt is `frontend/artifacts/nexo-family/NF-04V-R/RUNTIME-CERTIFICATION-CLOSURE.md`. The partial finding in this file stays as it was.

## Environment

- URL: `http://localhost:3000/executive`
- Mode: existing Next dev server, local browser data
- HEAD: `5dcc9aa5dee2ea818dfd03c0c327d8d77b775629`
- Disposable workspaces: `NF04V Production` (`nf04v_production_mx26i1zb`), `NF04V Isolation B` (`nf04v_isolation_b_mx26qyrn`), `NF04V Department` (`nf04v_department_mx26tm63`)
- Deck used: Executive
- Themes observed: night, then day

## Observed production result

Dataset `csv:nf04v_production_mx26i1zb:nf04v-production-csv`, revision `RDI-c97fac1e`.

Advisor and the chart both reported total 21 Defective Units: Product A 13 / 61.90% / 61.90% records row-2, row-5; Product B 7 / 33.33% / 95.24% row-3, row-6; Product C 1 / 4.76% / 100.00% row-4. Threshold set: Product A and Product B. Renderer `nexora-pareto-visual`. Inspection of Product A matched those values. On Stage stayed 0 organizational objects.

November 1, 2026: total 12, Product A 8 / 66.67%, Product B 3 / 91.67%, Product C 1 / 100.00%. The chart context included `during 2026-11-01`.

## Observed department result

Dataset `csv:nf04v_department_mx26tm63:nf04v-department-csv`, revision `RDI-4c8c8ee4`. Same renderer. Total 10000 USD. Production 5000 / 50% / 50%, Maintenance 2500 / 25% / 75%, Logistics 1500 / 15% / 90%, Administration 1000 / 10% / 100%. Threshold set: Production, Maintenance, Logistics. Primary axis max 5000 and baseline 0. Currency USD comes from the existing Operating Cost mapping.

## Isolation

Switching to empty `NF04V Isolation B` removed the chart. Asking that workspace to analyze the production dataset id returned: the dataset is not authorized for this Deck. No production record ids appeared. Returning to `NF04V Production` and asking again restored total 21.

## Axis correction

The left axis previously had the word Contribution and no numeric baseline. The right axis already read 100% and 0%. The NF-04R phrase “primary axis starting at 0%” described the right-hand label. The renderer now prints the largest supplied contribution and `0` on the left, and keeps `100%` / `0%` on the right. Production shows 13 and 0. Department shows 5000 and 0.

## Capability speech

“Can Nexora perform Pareto analysis?” answered that calculation and Director presentation exist, that a request still needs confirmed evidence and admission, and that it does not approve a decision. The chart was not drawn for that question. Catalog `engineImplemented` and `executionEligible` stay false. Classification stays `NOT IMPLEMENTED` as the recipe seal.

A refused foreign-dataset request no longer says the engine is not executable. It states that the request was not run and that the dataset is not authorized.

## Unresolved period

“Show a Pareto analysis of defective units over the last six months.” was answered by the existing visual route: “I don’t have supported observations to show yet.” The previous chart was cleared. The full-dataset total of 21 was not reused.

## Not observed in this browser session

Dataset replacement, deck switch, unconfirmed Product, meaning change, detachment, deletion, object scope, zero contribution, single group, a numerical 70% plan-attainment answer, an existing non-Pareto chart, NexoCause, a viewport narrower than the captured desktop slice, and an overlapping-request race.

Closing the department chart left 1 data source and 0 organizational objects.

## Analytical focus

Group selection stays inside the chart. “Explain this contribution” is not connected to Advisor. That remains deferred. Record ids are listed. Direct row navigation into Data was not added.
