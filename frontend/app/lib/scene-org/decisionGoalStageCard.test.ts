import assert from "node:assert/strict";
import { test } from "node:test";

import { assessCanonicalObjectKpi } from "../data-reality/canonicalObjectKpiGuidance.ts";
import { projectDecisionGoalStageCard } from "./decisionGoalStageCard.ts";

const REASON = "On-Time Delivery Rate measures on-time delivery. It relates to “Complete deliveries on time.” and to this Object’s responsibility “Track on-time delivery”.";

test("a goal card shows only the selected goal's approved KPI, object, reason, and unset value", () => {
  const delivery = projectDecisionGoalStageCard({
    goal: { goalId: "goal-1", name: "Complete deliveries on time." },
    relationships: [
      { goalId: "goal-1", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: REASON },
      { goalId: "goal-2", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: "Project 2 reason" },
    ],
    objects: [{ canonicalObjectId: "object-1", displayName: "Schedule", sourceLinks: [] }],
    assessments: [{
      kpiId: "kpi.shipping.on-time-rate",
      canonicalObjectId: "object-1",
      name: "On-Time Delivery Rate",
      readiness: "missing",
      missing: ["on time deliveries", "total deliveries"],
      gaps: [],
      value: null,
      unit: null,
      reportingMonth: null,
    }],
  });
  assert.equal(delivery?.goalName, "Complete deliveries on time.");
  assert.equal(delivery?.rows.length, 1);
  assert.equal(delivery?.rows[0]?.kpiName, "On-Time Delivery Rate");
  assert.equal(delivery?.rows[0]?.objectName, "Schedule");
  assert.equal(delivery?.rows[0]?.reason, REASON);
  assert.equal(delivery?.rows[0]?.evidenceStatus, "Evidence missing");
  assert.deepEqual(delivery?.rows[0]?.missingInputs, ["on time deliveries", "total deliveries"]);
  assert.equal(delivery?.rows[0]?.value, null);
  assert.equal(delivery?.rows[0]?.evidenceSource, "none");
  assert.equal(delivery?.rows[0]?.evidenceSourceId, null);

  const budget = projectDecisionGoalStageCard({
    goal: { goalId: "goal-2", name: "Keep materials costs within budget." },
    relationships: [
      { goalId: "goal-1", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: REASON },
    ],
    objects: [{ canonicalObjectId: "object-1", displayName: "Schedule", sourceLinks: [] }],
    assessments: [],
  });
  assert.equal(budget?.goalName, "Keep materials costs within budget.");
  assert.deepEqual(budget?.rows, []);
  assert.equal(projectDecisionGoalStageCard({
    goal: null,
    relationships: [],
    objects: [],
    assessments: [],
  }), null);
});

test("a calculated object KPI keeps its value, unit, and the one linked evidence source", () => {
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: "object-1",
    kpiId: "kpi.shipping.on-time-rate",
    evidence: [
      { metricKey: "onTimeDeliveries", confirmation: "confirmed", scopeId: "object-1", value: 8 },
      { metricKey: "totalDeliveries", confirmation: "confirmed", scopeId: "object-1", value: 10 },
    ],
  });
  assert.equal(assessed?.readiness, "ready");
  assert.equal(assessed?.value, 80);
  assert.equal(assessed?.unit, "%");
  const card = projectDecisionGoalStageCard({
    goal: { goalId: "goal-1", name: "Complete deliveries on time." },
    relationships: [{ goalId: "goal-1", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: REASON }],
    objects: [{ canonicalObjectId: "object-1", displayName: "Schedule", sourceLinks: [{ datasetId: "csv:deliveries" }] }],
    assessments: assessed ? [{ ...assessed, canonicalObjectId: "object-1" }] : [],
  });
  assert.equal(card?.rows[0]?.value, 80);
  assert.equal(card?.rows[0]?.unit, "%");
  assert.equal(card?.rows[0]?.evidenceSource, "linked");
  assert.equal(card?.rows[0]?.evidenceSourceId, null);
  const identified = projectDecisionGoalStageCard({
    goal: { goalId: "goal-1", name: "Complete deliveries on time." },
    relationships: [{ goalId: "goal-1", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: REASON }],
    objects: [{ canonicalObjectId: "object-1", displayName: "Schedule", sourceLinks: [{ datasetId: "csv:deliveries" }] }],
    assessments: assessed ? [{ ...assessed, canonicalObjectId: "object-1", contributingDatasetId: "csv:deliveries" }] : [],
  });
  assert.equal(identified?.rows[0]?.evidenceSource, "identified");
  assert.equal(identified?.rows[0]?.evidenceSourceId, "csv:deliveries");
  const many = projectDecisionGoalStageCard({
    goal: { goalId: "goal-1", name: "Complete deliveries on time." },
    relationships: [{ goalId: "goal-1", kpiId: "kpi.shipping.on-time-rate", canonicalObjectId: "object-1", reason: REASON }],
    objects: [{ canonicalObjectId: "object-1", displayName: "Schedule", sourceLinks: [{ datasetId: "csv:a" }, { datasetId: "csv:b" }] }],
    assessments: assessed ? [{ ...assessed, canonicalObjectId: "object-1" }] : [],
  });
  assert.equal(many?.rows[0]?.evidenceSource, "many");
  assert.equal(many?.rows[0]?.evidenceSourceId, null);
});
