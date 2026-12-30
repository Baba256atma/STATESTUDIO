import assert from "node:assert/strict";
import test from "node:test";
import { advisorMessagesForScope, replaceAdvisorMessagesForScope } from "./nexoraMVPExecutiveIntelligence.ts";
import {
  formatAdvisorObservation,
  projectAdvisorManagementSubject,
  stampAdvisorTurnMessages,
  type AdvisorIndicatorFact,
  type AdvisorManagementSurface,
} from "./nexoraAdvisorManagementContext.ts";

const deck = { workspaceId: "ws-a", deckId: "deck-a", deckName: "Executive" };

function surface(extra: Partial<AdvisorManagementSurface> = {}): AdvisorManagementSurface {
  return { kind: "overview", ...deck, navigation: "home", ...extra };
}

const machine = {
  id: "obj-a",
  name: "Packaging Machine A",
  objectType: "MACHINE",
  responsibility: "Keep the line running",
  deckIds: ["deck-a"],
  lifecycleStatus: "ACTIVE",
};

test("SR01 overview without a selection keeps the existing overview subject", () => {
  assert.equal(projectAdvisorManagementSubject(surface()), null);
});

test("SR02 and SR03 object identity replaces the previous object", () => {
  const first = projectAdvisorManagementSubject(surface({ object: machine }));
  const second = projectAdvisorManagementSubject(surface({
    object: { ...machine, id: "obj-b", name: "Packaging Machine B", responsibility: "Pack finished goods" },
  }));
  assert.equal(first?.subjectId, "object:obj-a");
  assert.equal(first?.title, "Packaging Machine A");
  assert.match(first?.summary ?? "", /Keep the line running/);
  assert.equal(second?.subjectId, "object:obj-b");
  assert.doesNotMatch(second?.title ?? "", /Machine A/);
});

test("SR04 data source identity is the source id, not only the filename", () => {
  const alpha = projectAdvisorManagementSubject(surface({
    dataSource: { sourceId: "csv:ws-a:alpha-orders.csv", fileName: "orders.csv", workspaceId: "ws-a" },
  }));
  const beta = projectAdvisorManagementSubject(surface({
    dataSource: { sourceId: "csv:ws-a:beta-orders.csv", fileName: "orders.csv", workspaceId: "ws-a" },
  }));
  assert.equal(alpha?.title, "orders.csv");
  assert.notEqual(alpha?.subjectId, beta?.subjectId);
  assert.match(alpha?.subjectId ?? "", /alpha-orders/);
});

test("SR05 goal identity stays on the goal id", () => {
  const subject = projectAdvisorManagementSubject(surface({
    navigation: "goals",
    goal: { id: "goal-a", name: "Reduce material cost", description: "Lower spend", status: "ACTIVE", deckId: "deck-a" },
  }));
  assert.equal(subject?.subjectId, "goal:goal-a");
  assert.equal(subject?.title, "Reduce material cost");
});

test("SR06 and SR07 problem workflow and selected problem id", () => {
  const empty = projectAdvisorManagementSubject({
    kind: "problem",
    ...deck,
    pending: 2,
    active: 1,
    history: 0,
    selected: null,
  });
  const selected = projectAdvisorManagementSubject({
    kind: "problem",
    ...deck,
    pending: 2,
    active: 1,
    history: 0,
    selected: { id: "problem-a", title: "Late supplier payments", status: "Pending review" },
    object: machine,
    dataSource: { sourceId: "csv:ws-a:alpha.csv", fileName: "alpha.csv", workspaceId: "ws-a" },
  });
  assert.equal(empty?.title, "Problem Management");
  assert.match(empty?.summary ?? "", /Pending review 2/);
  assert.equal(selected?.subjectId, "problem:problem-a");
  assert.equal(selected?.title, "Late supplier payments");
  assert.doesNotMatch(`${selected?.title} ${selected?.summary}`, /Executive Overview|alpha\.csv|Packaging Machine/);
});

test("SR08 a second problem replaces the first", () => {
  const subject = projectAdvisorManagementSubject({
    kind: "problem",
    ...deck,
    selected: { id: "problem-b", title: "Scrap rate", status: "Confirmed" },
  });
  assert.equal(subject?.subjectId, "problem:problem-b");
  assert.equal(subject?.title, "Scrap rate");
});

test("SR09 SR10 SR11 selected scenario decision and plan keep their ids", () => {
  const scenario = projectAdvisorManagementSubject({
    kind: "scenario",
    ...deck,
    scenario: { id: "sc-1", name: "Alternative supplier", status: "PROPOSED", deckId: "deck-a", description: "Try a second supplier" },
  });
  const decision = projectAdvisorManagementSubject({
    kind: "decision",
    ...deck,
    decision: { id: "dec-1", name: "Approve the supplier", status: "DRAFT", deckId: "deck-a" },
  });
  const plan = projectAdvisorManagementSubject({
    kind: "execution",
    ...deck,
    plan: { id: "plan-1", name: "Switch supplier", status: "PLANNED", deckId: "deck-a", description: "Start next month" },
  });
  assert.equal(scenario?.subjectId, "scenario:sc-1");
  assert.equal(decision?.subjectId, "decision:dec-1");
  assert.equal(plan?.subjectId, "plan:plan-1");
  assert.match(plan?.evidence ?? "", /progress percentage/i);
});

test("SR12 missing records fall back to the surface", () => {
  assert.equal(projectAdvisorManagementSubject({ kind: "scenario", ...deck })?.title, "Scenario");
  assert.equal(projectAdvisorManagementSubject({ kind: "decision", ...deck })?.title, "Decision");
  assert.equal(projectAdvisorManagementSubject({ kind: "execution", ...deck })?.title, "Execution");
  assert.equal(projectAdvisorManagementSubject(surface({ navigation: "goals" }))?.title, "Goals & OKRs");
  assert.equal(projectAdvisorManagementSubject(surface({ navigation: "timeline" }))?.title, "Timeline");
});

test("CI01 CI02 a stage object or csv cannot override Problem", () => {
  const subject = projectAdvisorManagementSubject({
    kind: "problem",
    ...deck,
    pending: 0,
    active: 0,
    history: 0,
    object: machine,
    dataSource: { sourceId: "csv:ws-a:alpha.csv", fileName: "alpha.csv", workspaceId: "ws-a" },
  });
  assert.equal(subject?.subjectKind, "problem-management");
});

test("CI03 a problem is not the overview subject", () => {
  assert.equal(projectAdvisorManagementSubject(surface())?.title, undefined);
});

test("CI04 a problem from another deck is not current", () => {
  const subject = projectAdvisorManagementSubject({
    kind: "problem",
    workspaceId: "ws-a",
    deckId: "deck-b",
    deckName: "Finance",
    scopeWorkspaceId: "ws-a",
    scopeDeckId: "deck-a",
    pending: 4,
    selected: { id: "problem-a", title: "Late supplier payments", status: "Pending review" },
  });
  assert.equal(subject?.title, "Problem Management");
  assert.doesNotMatch(subject?.summary ?? "", /Late supplier|Pending review 4/);
});

test("an object list can name an object that is not on the current deck", () => {
  const subject = projectAdvisorManagementSubject(surface({
    navigation: "objects",
    object: { ...machine, id: "obj-off", name: "Holding Bin", deckIds: ["deck-b"] },
  }));
  assert.equal(subject?.title, "Holding Bin");
  assert.match(subject?.support ?? "", /Not on Deck Executive/);
  assert.match(subject?.actions ?? "", /does not place/i);
});

test("CI05 CI08 an object outside the deck or no longer active is not the subject", () => {
  assert.equal(projectAdvisorManagementSubject(surface({
    object: { ...machine, deckIds: ["deck-b"] },
  })), null);
  assert.equal(projectAdvisorManagementSubject(surface({
    object: { ...machine, lifecycleStatus: "DELETED" },
  })), null);
});

test("CI06 a shared object does not display another deck goal", () => {
  const subject = projectAdvisorManagementSubject(surface({
    deckId: "deck-b",
    deckName: "Operations",
    object: { ...machine, deckIds: ["deck-a", "deck-b"] },
    goal: { id: "goal-a", name: "Finance goal", description: "", status: "ACTIVE", deckId: "deck-a" },
  }));
  assert.equal(subject?.subjectId, "object:obj-a");
  assert.doesNotMatch(subject?.title ?? "", /Finance goal/);
});

test("CI07 the same filename in another workspace is not this source", () => {
  assert.equal(projectAdvisorManagementSubject(surface({
    dataSource: { sourceId: "csv:ws-b:orders.csv", fileName: "orders.csv", workspaceId: "ws-b" },
  })), null);
});

test("CI09 CI10 an empty source identity is not evidence", () => {
  assert.equal(projectAdvisorManagementSubject(surface({
    navigation: "data",
    dataSource: { sourceId: "", fileName: "orders.csv", workspaceId: "ws-a" },
  }))?.title, "Data");
});

test("DI01 DI02 DI03 problem copy does not use the overview or prepare story", () => {
  const subject = projectAdvisorManagementSubject({ kind: "problem", ...deck, pending: 0, active: 0, history: 0 });
  const text = `${subject?.title} ${subject?.summary} ${subject?.evidence} ${subject?.actions}`;
  assert.doesNotMatch(text, /Executive Overview|PREPARE|Data incomplete/);
  assert.match(subject?.evidence ?? "", /No individual problem/);
});

test("DI04 DI05 DI06 no invented number, person, or status", () => {
  const subject = projectAdvisorManagementSubject(surface({ object: { ...machine, responsibility: null } }));
  const text = `${subject?.summary} ${subject?.evidence}`;
  assert.doesNotMatch(text, /95%|85%|70%|BA\b|improving/i);
  assert.match(text, /No responsibility|Missing evidence/);
});

test("GA actions do not approve records", () => {
  const subjects = [
    projectAdvisorManagementSubject(surface({ object: machine })),
    projectAdvisorManagementSubject(surface({ dataSource: { sourceId: "csv:1", fileName: "a.csv", workspaceId: "ws-a" } })),
    projectAdvisorManagementSubject({ kind: "problem", ...deck, selected: { id: "p", title: "P", status: "Pending review" } }),
    projectAdvisorManagementSubject({ kind: "decision", ...deck, decision: { id: "d", name: "D", status: "DRAFT", deckId: "deck-a" } }),
  ];
  for (const subject of subjects) {
    assert.match(subject?.actions ?? "", /does not/i);
  }
});

test("RI06 a late reply keeps the subject captured when the question was sent", () => {
  const previous = [{ id: "m1", text: "older", aboutSubjectId: "object:obj-a", aboutSubjectTitle: "Machine A" }];
  const stamped = stampAdvisorTurnMessages(previous, [
    ...previous,
    { id: "m2", text: "answer about A" },
  ], { id: "object:obj-a", title: "Machine A" });
  const reply = stamped[1];
  assert.equal(reply && "aboutSubjectId" in reply ? reply.aboutSubjectId : undefined, "object:obj-a");
  const afterSwitch = stampAdvisorTurnMessages(stamped, stamped, { id: "object:obj-b", title: "Machine B" });
  const kept = afterSwitch[1];
  assert.equal(kept && "aboutSubjectTitle" in kept ? kept.aboutSubjectTitle : undefined, "Machine A");
});

function indicator(partial: Partial<AdvisorIndicatorFact> & Pick<AdvisorIndicatorFact, "kpiId" | "name">): AdvisorIndicatorFact {
  return {
    approved: true,
    readiness: "ready",
    value: null,
    unit: null,
    reportingMonth: null,
    sourceId: null,
    sourceName: null,
    missing: [],
    ...partial,
  };
}

test("B03 multiple approved indicators stay distinct and suggestions stay unapproved", () => {
  const subject = projectAdvisorManagementSubject(surface({
    object: machine,
    objectBrief: {
      indicators: [
        indicator({ kpiId: "kpi.shipping.on-time-rate", name: "On-Time Delivery Rate", value: 80, unit: "%", reportingMonth: "2026-03", sourceId: "csv:deliveries", sourceName: "deliveries.csv" }),
        indicator({ kpiId: "kpi.shipping.on-time-rate", name: "On-Time Delivery Rate", value: 80, unit: "%" }),
        indicator({ kpiId: "kpi.cost.monthly-operating-cost", name: "Monthly Operating Cost", readiness: "missing", missing: ["operating cost"] }),
      ],
      suggestions: [indicator({ kpiId: "kpi.production.capacity-utilization", name: "Capacity Utilization", approved: false })],
      goals: [{ id: "goal-b", name: "Other deck goal", deckId: "deck-b" }],
      problems: [{ id: "p1", name: "Late deliveries", active: true }, { id: "p2", name: "Archived", active: false }],
      keyResults: [],
    },
  }));
  assert.equal(subject?.indicators?.map((entry) => entry.kpiId).join(","), "kpi.shipping.on-time-rate,kpi.cost.monthly-operating-cost");
  assert.match(subject?.summary ?? "", /80%/);
  assert.match(subject?.summary ?? "", /Monthly Operating Cost: Unknown/);
  assert.match(subject?.summary ?? "", /Suggested indicators: Capacity Utilization/);
  assert.doesNotMatch(subject?.summary ?? "", /Other deck goal|Archived|Target 95|Baseline 85/);
  assert.equal(subject?.suggestions?.[0]?.approved, false);
  assert.equal(subject?.actionItems?.find((action) => action.id === "open-data")?.recordId, "csv:deliveries");
  assert.equal(formatAdvisorObservation(0, "%"), "0%");
  assert.equal(formatAdvisorObservation(null, "%"), "Unknown");
});

test("IND-01 Goal Advisor summary uses the selected Goal classification", () => {
  const subject = projectAdvisorManagementSubject(surface({
    navigation: "goals",
    goal: { id: "goal-a", name: "Improve On-Time Delivery Performance.", description: "", status: "ACTIVE", deckId: "deck-a" },
    goalBrief: {
      indicators: [indicator({
        kpiId: "kpi.shipping.on-time-rate",
        name: "On-Time Delivery Rate",
        value: 80,
        unit: "%",
        approvedClassification: "KPI",
        suggestedClassification: "KPI",
        classificationRationale: "Goal A rationale.",
        performanceStatus: "OUTSIDE_TARGET",
      })],
      keyResults: [],
    },
  }));
  assert.match(subject?.summary ?? "", /Approved classification KPI/);
  assert.match(subject?.summary ?? "", /Goal A rationale/);
  assert.match(subject?.summary ?? "", /outside target/);
  assert.doesNotMatch(subject?.summary ?? "", /Approved classification RI/);
});

test("problem links stay on the selected problem", () => {
  const subject = projectAdvisorManagementSubject({
    kind: "problem",
    ...deck,
    selected: { id: "prob-1", title: "Late deliveries", status: "Pending review" },
    problemLinks: { objects: ["Schedule"], goals: ["Complete deliveries on time"], kpis: ["kpi.shipping.on-time-rate"] },
  });
  assert.match(subject?.summary ?? "", /Schedule/);
  assert.match(subject?.evidence ?? "", /Archived links stay out/);
  assert.match(subject?.actions ?? "", /does not confirm/);
});

test("RI07 RI08 a reply stored for one scope is not visible in another", () => {
  const log = replaceAdvisorMessagesForScope([], "ws-a|deck-a", [{ id: "reply", text: "deck A" }]);
  assert.equal(advisorMessagesForScope(log, "ws-b|deck-a").length, 0);
  assert.equal(advisorMessagesForScope(log, "ws-a|deck-b").length, 0);
  assert.equal(advisorMessagesForScope(log, "ws-a|deck-a")[0]?.text, "deck A");
});
