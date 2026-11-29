# NF-04 — NexoPareto

## Discovery

No Pareto calculator, contribution percentage, or cumulative-percentage implementation existed. `productionQuantityAggregate` still withholds a dataset-wide production total when more than one product is present. `resolveNexoraVisualView` draws trends and comparison bars from a different evidence bundle. It does not rank contribution groups.

## Contract

`resolveNexoFamilyEvidence` remains the evidence reader. For a Pareto request it projects confirmed dimension and measure cells as `{ group, value, recordId }`. The engine receives that list and does not open the CSV store.

`admitNexoFamilyAnalyticalRequest` is the only execution gate. Catalog `executionEligible` stays false for all thirteen capabilities. A NexoPareto request is `admitted` only when the projected observations are sufficient, nonnegative, authorized, and the other admission limitations are absent. The other twelve capabilities stay ineligible.

`calculateNexoPareto` groups exact values, sums the measure, sorts by contribution and then by name, and divides by that analytical total. The default threshold is 80. Percentages stay at full precision until `formatAnalyticalPercent` formats speech. An all-zero total returns `no-contribution` and null percentages. The result sets `calculatesKpi` and `publishesOrganizationalQuantity` to false.

`presentNexoPareto` copies bar values, cumulative percentages, and threshold membership from that result. It does not add or divide. No chart component was added, and the existing Director renderer was not given a Pareto representation.

The route is synchronous. A result is not stored, so a later dataset, deck, or workspace change cannot display the previous result as the current analysis.

## Reference results

The committed five-row production file produces an analytical total of 21. Product A is 13 (61.90%, cumulative 61.90%, records row-2 and row-5). Product B is 7 (33.33%, cumulative 95.24%, records row-3 and row-6). Product C is 1 (4.76%, cumulative 100.00%, record row-4). The 80% set is Product A and Product B. No defective-units production fact is published.

The Department and Operating Cost file produces 10000. The 80% set is Production, Maintenance, and Logistics. The same `calculateNexoPareto` function is used.

A Product A source link yields 13 and one group. A request that names neither Product nor Department while both are confirmed is not executed.

## Remaining presentation limit

NF-04 found that the structured presentation exists and that a rendered Pareto chart, with bars and a cumulative line on a Director surface, does not. That finding stays here. NF-04R is the follow-up and is recorded in `frontend/artifacts/nexo-family/NF-04R/DIRECTOR-VISUALIZATION-INTEGRATION.md`. NF-04V runtime evidence is in `frontend/artifacts/nexo-family/NF-04V/RUNTIME-VERIFICATION.md`. The remaining-scenario closure is in `frontend/artifacts/nexo-family/NF-04V-R/RUNTIME-CERTIFICATION-CLOSURE.md`.
