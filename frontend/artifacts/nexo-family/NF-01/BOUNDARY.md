# NF-01 — Nexo Family architectural boundary

Status: local seal. Not a commit, deployment, or NF-02 implementation.

## Rule

Nexo Family consumes Workspace, Deck, Object, Dataset, Meaning, KPI, Decision, and Stage authority. It does not replace those owners.

`admitNexoFamilyAnalyticalRequest` is the execution admission for a named capability. A scene-recipe projection, a Director family selection, or a presentation route is not an analytical execution. The admission result has no successful execution state.

## Readiness

The nine scene families keep `DTH_EXP_NEXO_FAMILY_IMPLEMENTATION` and `nexoFamilyRecipeImplemented: false`. `calculatesKpi` remains the existing DTH-EXP:3B flag. NexoChart, NexoLoop, and NexoSync have no recipe and no engine. NexoSync is a data-integration name with synchronization disabled. `backend/app/services/loop_engine.py` is a separate legacy evaluator and is not NexoLoop. NF-04 adds the NexoPareto calculator. The catalog flags `engineImplemented` and `executionEligible` stay false for every capability, including NexoPareto. A request becomes eligible only inside this admission function, and the admission result still does not calculate.

NexoCause investigations remain in `canonicalCausalInvestigationDomain`. This boundary does not create, approve, or rewrite them. Protected Demo and Executive Deck notices are the existing NexoCause sentences.

## Authority

| Domain | Owner used by this boundary |
|---|---|
| Workspace objects | `canonicalObjectRegistry` |
| Deck datasets | `listManagerDeckDatasetIds` |
| Approved KPI selection | `getCanonicalObjectKpiSelection` |
| KPI formulas | existing formula modules; this boundary does not call them |
| Confirmed meanings | CSV semantic review; a request cannot reinterpret them |
| Stage | unchanged; this boundary does not place objects or move the camera |
