/**
 * NEX-MVP:8 — pure executive flow integration tests.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyNexoraMVPFlowDomainAction,
  beginNexoraMVPFlowPendingAction,
  createInitialNexoraMVPFlowDomainState,
  deriveNexoraMVPExecutiveFlowChain,
  deriveNexoraMVPExecutiveFlowContext,
  getNexoraMVPExecutiveFlowIntegrationIdentity,
  mapNexoraMVPJournalEntries,
  mapNexoraMVPTimelinePacks,
  NEXORA_MVP_FLOW_BOUNDARY,
  recommendNexoraMVPWorkspaceForSubjectKind,
  resolveNexoraMVPFlowPresentationActions,
  resolveNexoraMVPFlowPresentationFallback,
  resolveNexoraMVPTimelinePackSubjectId,
  verifyNexoraMVPExecutiveFlowIntegration,
} from "./nexoraMVPExecutiveFlow.ts";
import { createNexoraCanonicalExecutionRuntime } from "../conversational-control/executiveExecutionRuntimeAdapter.ts";
import { createNexoraMVPFlowSeededDecisionRuntime } from "./nexoraMVPExecutiveDecisionCommitment.ts";
import type { NexoraMVPPresentationAvailableAction } from "./nexoraMVPPresentationState.ts";

describe("NEX-MVP:8 Executive Flow Integration", () => {
  it("1. executive flow-chain derivation", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-decision-reprice",
    });
    assert.equal(chain.object?.id, "obj-revenue");
    assert.equal(chain.problem?.id, "ctx-problem-margin");
    assert.equal(chain.scenario?.id, "ctx-scenario-pricing");
    assert.equal(chain.decision?.id, "ctx-decision-reprice");
    assert.equal(chain.execution?.id, "ctx-execution-rollout");
    assert.match(chain.summaryLine, /Revenue/);
  });

  it("2. Object → Problem context", () => {
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "overview",
      presentationState: "report",
      focusedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object",
        label: "Capacity",
      }),
      selectedSubject: Object.freeze({
        id: "obj-capacity",
        kind: "object",
        label: "Capacity",
      }),
    });
    assert.equal(context.sourceObject?.id, "obj-capacity");
    assert.equal(context.problem?.id, "ctx-problem-capacity");
  });

  it("3. Problem → Scenario context", () => {
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "problem",
      presentationState: "report",
      focusedSubject: Object.freeze({
        id: "ctx-problem-capacity",
        kind: "problem",
        label: "Capacity Gap",
      }),
      selectedSubject: Object.freeze({
        id: "ctx-problem-capacity",
        kind: "problem",
        label: "Capacity Gap",
      }),
    });
    assert.ok(
      context.linkedScenarios.some(
        (entry) => entry.id === "ctx-scenario-capacity",
      ),
    );
  });

  it("4. Scenario → Decision context", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-scenario-pricing",
    });
    assert.equal(chain.decision?.id, "ctx-decision-reprice");
  });

  it("5. Decision → Execution context", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-decision-reprice",
    });
    assert.equal(chain.execution?.id, "ctx-execution-rollout");
  });

  it("6. incomplete chains", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "obj-inventory",
    });
    assert.equal(chain.object?.id, "obj-inventory");
    assert.equal(chain.problem, null);
    assert.equal(chain.scenario, null);
  });

  it("7. multiple linked scenarios", () => {
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "scenario",
      presentationState: "report",
      focusedSubject: Object.freeze({
        id: "ctx-problem-margin",
        kind: "problem",
        label: "Margin Pressure",
      }),
      selectedSubject: Object.freeze({
        id: "ctx-problem-margin",
        kind: "problem",
        label: "Margin Pressure",
      }),
    });
    assert.ok(context.linkedScenarios.length >= 2);
  });

  it("8. multiple linked decisions/executions where supported", () => {
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "decision",
      presentationState: "operation",
      focusedSubject: Object.freeze({
        id: "ctx-scenario-pricing",
        kind: "scenario",
        label: "Pricing Response",
      }),
      selectedSubject: Object.freeze({
        id: "ctx-scenario-pricing",
        kind: "scenario",
        label: "Pricing Response",
      }),
    });
    assert.ok(
      context.linkedDecisions.some(
        (entry) => entry.id === "ctx-decision-reprice",
      ),
    );
  });

  it("9. workspace preservation / recommendation is advisory", () => {
    assert.equal(
      recommendNexoraMVPWorkspaceForSubjectKind("scenario"),
      "scenario",
    );
    assert.equal(recommendNexoraMVPWorkspaceForSubjectKind("object"), null);
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "overview",
      presentationState: "minimum",
      focusedSubject: Object.freeze({
        id: "ctx-decision-reprice",
        kind: "decision",
        label: "Approve Repricing",
      }),
      selectedSubject: Object.freeze({
        id: "ctx-decision-reprice",
        kind: "decision",
        label: "Approve Repricing",
      }),
    });
    assert.equal(context.workspace, "overview");
  });

  it("10. presentation-state preservation", () => {
    const context = deriveNexoraMVPExecutiveFlowContext({
      workspace: "problem",
      presentationState: "report",
      focusedSubject: Object.freeze({
        id: "ctx-scenario-capacity",
        kind: "scenario",
        label: "Capacity Expansion Plan",
      }),
      selectedSubject: Object.freeze({
        id: "ctx-scenario-capacity",
        kind: "scenario",
        label: "Capacity Expansion Plan",
      }),
    });
    assert.equal(context.presentationState, "report");
  });

  it("11. fallback from unsupported Operation", () => {
    assert.equal(
      resolveNexoraMVPFlowPresentationFallback({
        requested: "operation",
        supportsReport: true,
        supportsOperation: false,
      }),
      "report",
    );
    assert.equal(
      resolveNexoraMVPFlowPresentationFallback({
        requested: "operation",
        supportsReport: false,
        supportsOperation: false,
      }),
      "minimum",
    );
  });

  it("12. back-chain derivation", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-execution-rollout",
    });
    assert.equal(chain.decision?.id, "ctx-decision-reprice");
    assert.equal(chain.problem?.id, "ctx-problem-margin");
    assert.equal(chain.object?.id, "obj-revenue");
  });

  it("13. invalid/stale relation handling", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-missing-subject",
    });
    assert.equal(chain.links.length, 0);
    const state = createInitialNexoraMVPFlowDomainState();
    const result = applyNexoraMVPFlowDomainAction(state, {
      actionId: "act-decision-approve",
      subjectId: "ctx-missing",
      kind: "approve-decision",
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, "invalid-subject");
    }
  });

  it("14. deterministic entity ordering", () => {
    const a = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-decision-reprice",
    });
    const b = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-decision-reprice",
    });
    assert.deepEqual(a, b);
  });

  it("15. Timeline event mapping", () => {
    const state = createInitialNexoraMVPFlowDomainState();
    const packs = mapNexoraMVPTimelinePacks(state);
    assert.ok(packs.length >= 3);
    assert.ok(packs.every((pack) => pack.subjectId && pack.title));
  });

  it("16. Journal Pack mapping", () => {
    const state = createInitialNexoraMVPFlowDomainState();
    const entries = mapNexoraMVPJournalEntries(state);
    assert.ok(entries.some((entry) => entry.packKind === "decision"));
  });

  it("17. no duplicate domain-state creation on failed action", () => {
    const state = createInitialNexoraMVPFlowDomainState();
    const decisionRuntime = createNexoraMVPFlowSeededDecisionRuntime();
    const before = state.timelineEvents.length;
    const failed = applyNexoraMVPFlowDomainAction(
      state,
      {
        actionId: "act-decision-approve",
        subjectId: "ctx-decision-reprice",
        kind: "approve-decision",
      },
      { decisionRuntime: decisionRuntime.adapter },
    );
    assert.equal(failed.ok, true);
    if (!failed.ok) return;
    const duplicate = applyNexoraMVPFlowDomainAction(
      failed.state,
      {
        actionId: "act-decision-approve",
        subjectId: "ctx-decision-reprice",
        kind: "approve-decision",
      },
      { decisionRuntime: decisionRuntime.adapter },
    );
    assert.equal(duplicate.ok, false);
    assert.equal(failed.state.timelineEvents.length, before + 1);
    if (!duplicate.ok) {
      assert.equal(duplicate.state.timelineEvents.length, before + 1);
    }
  });

  it("records workspace Execution state without claiming live delivery intelligence", () => {
    const initial = createInitialNexoraMVPFlowDomainState();
    const decisionRuntime = createNexoraMVPFlowSeededDecisionRuntime();
    const executionRuntime = createNexoraCanonicalExecutionRuntime({
      decisionRuntime: decisionRuntime.adapter,
    });
    const approved = applyNexoraMVPFlowDomainAction(
      initial,
      {
        actionId: "act-decision-approve",
        subjectId: "ctx-decision-capacity",
        kind: "approve-decision",
      },
      { decisionRuntime: decisionRuntime.adapter },
    );
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    const started = applyNexoraMVPFlowDomainAction(
      approved.state,
      {
        actionId: "act-exec-cap-start-exec",
        subjectId: "ctx-execution-capacity",
        kind: "start-execution",
      },
      {
        decisionRuntime: decisionRuntime.adapter,
        executionRuntime,
      },
    );
    assert.equal(started.ok, true);
    if (!started.ok) return;
    assert.equal(
      executionRuntime.findExecutionByDecisionId("ctx-decision-capacity")?.status,
      "in-progress",
    );
    assert.equal(
      started.state.executions.find((entry) => entry.id === "ctx-execution-capacity")
        ?.status,
      "in-progress",
    );
    assert.match(
      started.message,
      /Nexora recorded Capacity Expansion as in progress/,
    );
    assert.doesNotMatch(started.message, /CC:11|NEX-MVP:8|flowDomain|adapter/i);
    const completed = applyNexoraMVPFlowDomainAction(
      started.state,
      {
        actionId: "act-exec-complete",
        subjectId: "ctx-execution-capacity",
        kind: "complete-execution",
      },
      {
        decisionRuntime: decisionRuntime.adapter,
        executionRuntime,
      },
    );
    assert.equal(completed.ok, true);
    if (!completed.ok) return;
    assert.equal(
      executionRuntime.findExecutionByDecisionId("ctx-decision-capacity")?.status,
      "completed",
    );
    assert.match(completed.message, /as complete/);
    assert.match(completed.message, /Outcome evidence is not available yet/);
  });

  it("action: approve / disabled / pending / success", () => {
    const initial = createInitialNexoraMVPFlowDomainState();
    const actions: readonly NexoraMVPPresentationAvailableAction[] =
      Object.freeze([
        Object.freeze({
          id: "act-decision-approve",
          label: "Approve",
          kind: "review" as const,
          available: true,
        }),
      ]);
    const underReview = resolveNexoraMVPFlowPresentationActions(
      actions,
      initial,
      "ctx-decision-reprice",
    );
    assert.equal(underReview[0]?.available, true);

    const pending = beginNexoraMVPFlowPendingAction(
      initial,
      "other-action",
    );
    const decisionRuntime = createNexoraMVPFlowSeededDecisionRuntime();
    const blocked = applyNexoraMVPFlowDomainAction(pending, {
      actionId: "act-decision-approve",
      subjectId: "ctx-decision-reprice",
      kind: "approve-decision",
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, "pending");

    const approved = applyNexoraMVPFlowDomainAction(
      initial,
      {
        actionId: "act-decision-approve",
        subjectId: "ctx-decision-reprice",
        kind: "approve-decision",
      },
      { decisionRuntime: decisionRuntime.adapter },
    );
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(
      approved.state.decisions.find((entry) => entry.id === "ctx-decision-reprice")
        ?.status,
      "approved",
    );
    assert.ok(
      approved.state.timelineEvents.some(
        (event) => event.kind === "decision-approved",
      ),
    );
    assert.ok(
      approved.state.journalPacks.some((pack) =>
        pack.id.includes("approved"),
      ),
    );

    const after = resolveNexoraMVPFlowPresentationActions(
      actions,
      approved.state,
      "ctx-decision-reprice",
    );
    assert.equal(after[0]?.available, false);
  });

  it("failed action does not fabricate successful history", () => {
    const state = createInitialNexoraMVPFlowDomainState();
    const beforeEvents = state.timelineEvents.length;
    const beforePacks = state.journalPacks.length;
    const result = applyNexoraMVPFlowDomainAction(state, {
      actionId: "act-exec-cap-start-exec",
      subjectId: "ctx-execution-capacity",
      kind: "start-execution",
    });
    assert.equal(result.ok, false);
    assert.equal(result.state.timelineEvents.length, beforeEvents);
    assert.equal(result.state.journalPacks.length, beforePacks);
  });

  it("timeline pack resolves subject", () => {
    const state = createInitialNexoraMVPFlowDomainState();
    const subjectId = resolveNexoraMVPTimelinePackSubjectId(
      state,
      "tl-margin-identified",
    );
    assert.equal(subjectId, "ctx-problem-margin");
  });

  it("capacity chain derives end-to-end", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-execution-capacity",
    });
    assert.equal(chain.object?.id, "obj-capacity");
    assert.equal(chain.problem?.id, "ctx-problem-capacity");
    assert.equal(chain.scenario?.id, "ctx-scenario-capacity");
    assert.equal(chain.decision?.id, "ctx-decision-capacity");
    assert.equal(chain.execution?.id, "ctx-execution-capacity");
  });

  it("identity and boundary", () => {
    const identity = getNexoraMVPExecutiveFlowIntegrationIdentity();
    assert.equal(identity.id, "NEX-MVP:8/NexoraExecutiveFlowIntegration");
    assert.equal(identity.version, "1.8.0");
    assert.equal(
      identity.namespace,
      "nexora.mvp.executive-flow-integration",
    );
    assert.equal(NEXORA_MVP_FLOW_BOUNDARY.ownsWorkflowEngine, false);
    assert.equal(verifyNexoraMVPExecutiveFlowIntegration().ok, true);
  });

  it("active catalog owns the header chain when Production reuses a Capacity id", () => {
    const production = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "obj-capacity",
      catalog: {
        objects: Object.freeze([{ id: "obj-capacity", label: "Production" }]),
        contextSubjects: Object.freeze([]),
      },
    });
    assert.equal(production.object?.label, "Production");
    assert.equal(production.problem, null);
    assert.equal(production.scenario, null);
    assert.equal(production.decision, null);
    assert.equal(production.execution, null);
    assert.equal(production.summaryLine, "Production");
    assert.equal(production.summaryLine.includes("Capacity Gap"), false);

    const capacity = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "obj-capacity",
    });
    assert.equal(capacity.object?.label, "Capacity");
    assert.equal(capacity.problem?.label, "Capacity Gap");
    assert.equal(capacity.scenario?.label, "Capacity Expansion Plan");
    assert.equal(capacity.decision?.label, "Expand Capacity");
    assert.equal(capacity.execution?.label, "Capacity Expansion");
  });

  it("an explicit catalog relationship keeps the selected label distinct from the thread", () => {
    const chain = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "obj-capacity",
      catalog: {
        objects: Object.freeze([{ id: "obj-capacity", label: "Production" }]),
        contextSubjects: Object.freeze([
          { id: "ctx-problem-capacity", label: "Capacity Gap", kind: "problem" },
          { id: "ctx-scenario-capacity", label: "Capacity Expansion Plan", kind: "scenario" },
          { id: "ctx-decision-capacity", label: "Expand Capacity", kind: "decision" },
          { id: "ctx-execution-capacity", label: "Capacity Expansion", kind: "execution" },
        ]),
      },
    });
    assert.equal(chain.object?.label, "Production");
    assert.equal(chain.problem?.label, "Capacity Gap");
    assert.match(chain.summaryLine, /^Production → Capacity Gap/);
  });

  it("catalog switches drop a thread the new context does not admit", () => {
    const manufacturing = {
      objects: Object.freeze([{ id: "obj-capacity", label: "Production" }]),
      contextSubjects: Object.freeze([]),
    };
    const project = {
      objects: Object.freeze([{ id: "obj-capacity", label: "Schedule" }]),
      contextSubjects: Object.freeze([]),
    };
    const company = {
      objects: Object.freeze([{ id: "org:acme:line", label: "Line 1" }]),
      contextSubjects: Object.freeze([]),
    };
    const selected = deriveNexoraMVPExecutiveFlowContext({
      workspace: "overview",
      presentationState: "minimum",
      focusedSubject: { id: "obj-capacity", kind: "object", label: "Production" },
      selectedSubject: { id: "obj-capacity", kind: "object", label: "Production" },
      catalog: manufacturing,
    });
    assert.equal(selected.chain.summaryLine, "Production");
    assert.equal(selected.linkedScenarios.length, 0);
    const switched = deriveNexoraMVPExecutiveFlowContext({
      workspace: "overview",
      presentationState: "minimum",
      focusedSubject: { id: "obj-capacity", kind: "object", label: "Production" },
      selectedSubject: selected.selectedSubject,
      catalog: project,
    });
    assert.equal(switched.chain.summaryLine, "Schedule");
    assert.equal(switched.chain.summaryLine.includes("Capacity"), false);
    const restored = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "obj-capacity",
      catalog: manufacturing,
    });
    assert.equal(restored.summaryLine, "Production");
    const detached = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "ctx-problem-capacity",
      catalog: manufacturing,
    });
    assert.equal(detached.links.length, 0);
    const canonical = deriveNexoraMVPExecutiveFlowChain({
      focusedSubjectId: "org:acme:line",
      catalog: company,
    });
    assert.equal(canonical.summaryLine, "Line 1");
    assert.equal(canonical.summaryLine.includes("Capacity"), false);
  });
});
