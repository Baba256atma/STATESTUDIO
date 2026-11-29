# NF-03 — Evidence and data readiness

Status: local readiness contract. Not an engine, a commit, or a deployment.

## Before

Advisor called `admitNexoFamilyAnalyticalRequest` with explicit `csv:` and `kpi.` tokens only. A selected data source stayed diagnostic. Approved KPI selections were not read unless the manager typed a KPI id. Admission treated an empty evidence list as missing evidence. No request-scoped readiness result existed.

## After

`routeNexoFamilyAdvisorInquiry` calls `resolveNexoFamilyEvidence` and then the same admission function. The resolver reads:

- `getCsvRealDataImport` for the current revision
- confirmed mappings in `CSV_MAPPING_TARGETS`
- `getCanonicalObject` and `sourceLinks`
- `getCanonicalObjectKpiSelection`
- `listManagerDeckDatasetIds`
- `getExecutiveOperationsKpiDefinitions` for labels only

It returns a request-scoped result. It does not persist rows, approve a KPI, confirm a meaning, or calculate a finding. `executionEligible` stays false. Evidence refs are passed to admission only when readiness is sufficient, so a ready request still carries `engine-not-implemented`.

## Resolution rules

A selected `csv:` subject is a data source. It is not copied into the canonical Object id. An Object dataset is used only from that Object’s source links. One link can resolve. More than one link is ambiguity, and the rows are not combined. A Deck assignment alone does not make a dataset relevant. Explicit `kpi.` ids are checked against the saved selection. When the manager saved exactly one KPI, that id is carried as a calculated KPI, not as a raw measure. Suggested bindings are not read. Two saved KPIs stay listed and are not reduced to one.

At the time of NF-03, `productionSemanticIntegration.test.ts` required the Product column to stay unmapped. NF-03R later added a confirmable Product dimension. See `frontend/artifacts/nexo-family/NF-03R/SEMANTIC-DIMENSION-REMEDIATION.md`. Unconfirmed Product still does not satisfy readiness.

## Time and provenance

Requested dates, the selected period, and the dates present on the confirmed Date column stay separate fields. `historicalSeriesAuthority` is false. A relative phrase such as “last six months” stays unresolved. Record ids are the current parse ids. `rowIdentityStableAcrossReplacement` is false. Replacing the import changes `importId`, and the next resolution reads that revision.

## Capability requirements

| Capability | Readiness rule | Engine |
|---|---|---|
| NexoPareto | Confirmed Product, confirmed additive Defective Units, authorized revision | Not implemented |
| NexoBars | Same comparable measure and dimension, one unit family | Not implemented |
| NexoTime | Dated rows may be described; historical KPI series authority is missing | Not implemented |
| NexoChart | Confirmed presentation inputs only | Not implemented |
| NexoCause | Existing investigation lifecycle; generic evidence is not applicable | Not an analytical execution |
| NexoSync | External configuration is missing; no provider is contacted | Not implemented |
| NexoBubble, NexoFlow, NexoImpact, NexoRisk, NexoExecution, NexoOutcome, NexoLoop | No authorized model; readiness stays incomplete | Not implemented |

## NexoPareto reference

A committed one-product production file exposes its revision, confirmed Defective Units, and the missing Product target. The Advisor states that the grouping meaning is not confirmed and does not rank products or emit a percentage. A file with more than one product is refused by `productionQuantityAggregate` before commit. Invalid dates and non-numeric quantities are refused by that same import authority and are not published as rows. Row ids are withheld while a required meaning is missing.

## Subject phrase

`extractedObjectName` in `nexoraAdvisorDataInquiry.ts` treats the text after “plan attainment for” as an Object name. “What is the production plan attainment for this week?” therefore looks for an Object named “this week” when no Object name is present. That owner was not changed. The production KPI route still owns the sentence.

## Synchronous path

`resolveNexoFamilyEvidence` returns a value. There is no asynchronous evidence task, so an older response cannot overwrite a newer context on this path.
