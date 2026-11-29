# NF-02 — Nexo Family intelligence routing

Status: local integration. Not a commit, deployment, or engine implementation.

## Before

Manager text entered `executeNexoraConversationalExperience`. Canonical subject handling ran first. Otherwise `answerAdvisorDataInquiry` owned data, KPI, and NexoCause reading. Accounts Payable and production plan attainment returned before any family admission existed. Director recipe selection through `selectNexoraDirectorNexoFamily` could report `supportState: "supported"` for a scene recipe. That status was not analytical execution. NF-01 admission had no Advisor caller.

## After

The same Advisor function calls `routeNexoFamilyAdvisorInquiry` only after Accounts Payable, NexoCause reading, and the existing production KPI or cause replies. The route recognizes an explicit capability phrase, builds Workspace, Deck, Object, and data-source context from the current turn, resolves request-scoped evidence, and calls `admitNexoFamilyAnalyticalRequest`. The spoken reply is the admission limitation and the readiness result. Findings stay empty. All thirteen capabilities remain `executionEligible: false`. Evidence readiness is recorded in `frontend/artifacts/nexo-family/NF-03/EVIDENCE-READINESS.md`.

Ordinary plan-attainment questions, “Explain this data source.”, and “Why did production performance decline?” return null from the route and keep their previous owners. An ambiguous pair of capability phrases asks the manager to choose and does not call admission.

## Context

| Field | Source | Invalidation |
|---|---|---|
| Workspace | `advisorDataWorkspaceId` or the runtime workspace | A focused Object id is kept only when that Workspace still holds it |
| Deck | `readActiveDeckId` | Dataset ids must be in that Deck’s authorized references |
| Canonical Object | Stage subject reference or focused subject id | A display name is used only when it matches one Object. A previous Workspace’s focus is dropped |
| Data source | Subject kind `data-source` or a `csv:` focus id | It is not copied into the canonical Object list |
| KPI | An explicit `kpi.` id in the request | Unapproved ids are refused. The selection store is not written |
| Evidence | None is invented | Missing evidence remains a limitation |

There is no analytical result store, so a later turn cannot overwrite the current subject with a previous admission.

## Director and NexoCause

Director selection remains `dthExpSelectDirectorNexoFamily`. A supported recipe is not an execution. `nexoFamilyRecipeImplemented` and `calculatesKpi` stay false. No Director execution route was found, so none was created.

NexoCause evidence and show questions stay in `nexoraAdvisorDataInquiry`. Asking why production declined still uses the existing “does not establish a cause” reply and does not create an investigation. A protected Demo or the Executive Deck still receives the existing NexoCause notices when an explicit NexoCause engine request reaches admission.

## Call sites

`executeNexoraConversationalExperience` builds one routing context for the turn at `conversationalExperienceOrchestrator.ts` and passes it into both `answerAdvisorDataInquiry` calls. `answerAdvisorDataInquiry` calls `routeNexoFamilyAdvisorInquiry` only after Accounts Payable, NexoCause show and evidence, and the production-performance or production-unavailable return. `routeNexoFamilyAdvisorInquiry` calls `admitNexoFamilyAnalyticalRequest`. The diagnostic record stays on the answer. It is not written to Advisor memory.

## NexoSync

An explicit synchronization request is admitted as NexoSync. Synchronization stays disabled. No provider is contacted and no dataset is written.
