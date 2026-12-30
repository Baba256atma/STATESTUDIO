import assert from "node:assert/strict";
import test from "node:test";

import {
  executiveStageFocusIds,
  executiveStageObjectMatchesQuery,
  projectExecutiveStageVisualLayout,
  resolveExecutiveStageBusinessIcon,
  resolveExecutiveStageLabelFontPx,
  resolveExecutiveStageObjectScale,
  applyExecutiveStagePresentationLayout,
  managerFacingObjectTypeLabel,
} from "./executiveStageObjectExperience.ts";

test("adaptive scale keeps small models large and dense models readable", () => {
  const one = resolveExecutiveStageObjectScale({ objectCount: 1, selected: true });
  const five = resolveExecutiveStageObjectScale({ objectCount: 5, selected: false });
  const twenty = resolveExecutiveStageObjectScale({ objectCount: 20, selected: false });
  const fifty = resolveExecutiveStageObjectScale({ objectCount: 50, selected: false });
  assert.ok(one > five);
  assert.ok(five > twenty);
  assert.ok(twenty > fifty);
  assert.ok(one >= 2.2);
  assert.ok(five >= 1.9);
  const durable = applyExecutiveStagePresentationLayout({
    objectIds: ["ap", "proc"],
    layout: "automatic",
    current: { ap: { x: 1.2, y: -0.4 }, proc: { x: -1.1, y: 0.8 } },
    durable: true,
  });
  assert.deepEqual(durable.ap, { x: 1.2, y: -0.4 });
  const preview = applyExecutiveStagePresentationLayout({
    objectIds: ["ap", "proc", "cash", "sup", "treas"],
    layout: "automatic",
    current: {},
    durable: false,
  });
  assert.equal(Object.keys(preview).length, 5);
  assert.equal(managerFacingObjectTypeLabel("MACHINE"), "Business Object");
  assert.equal(managerFacingObjectTypeLabel("ORGANIZATION_UNIT"), "Organizational Unit");
});

test("labels stay larger for executive models", () => {
  assert.ok(resolveExecutiveStageLabelFontPx({ objectCount: 5, selected: true }) >= 16);
  assert.ok(resolveExecutiveStageLabelFontPx({ objectCount: 10, selected: false }) >= 13);
});

test("a single Object is centered and five Objects use a balanced ring", () => {
  const single = projectExecutiveStageVisualLayout({ objectIds: ["ap"], layout: "automatic" });
  assert.deepEqual(single.ap, { x: 0, y: 0 });
  const five = projectExecutiveStageVisualLayout({
    objectIds: ["ap", "proc", "cash", "sup", "treas"],
    layout: "automatic",
  });
  const points = Object.values(five);
  assert.equal(points.length, 5);
  const unique = new Set(points.map((point) => `${point.x},${point.y}`));
  assert.equal(unique.size, 5);
  assert.equal(points.some((point) => point.x === 0 && point.y === 0), false);
  const selectedAutomatic = projectExecutiveStageVisualLayout({
    objectIds: ["ap", "proc", "cash", "sup", "treas"],
    layout: "automatic",
    selectedObjectId: "ap",
  });
  assert.deepEqual(selectedAutomatic, five);
  const star = projectExecutiveStageVisualLayout({
    objectIds: ["ap", "proc", "cash", "sup", "treas"],
    layout: "star",
    selectedObjectId: "ap",
  });
  assert.deepEqual(star.ap, { x: 0, y: 0 });
});

test("mesh layout does not invent positions that imply missing Objects", () => {
  const layout = projectExecutiveStageVisualLayout({
    objectIds: ["a", "b", "c"],
    layout: "mesh",
    relationships: [{ sourceObjectId: "a", targetObjectId: "b" }],
  });
  assert.ok(layout.a && layout.b && layout.c);
});

test("focus keeps the selected Object and verified neighbors only", () => {
  const ids = executiveStageFocusIds({
    selectedObjectId: "prod",
    objectIds: ["prod", "qual", "inv", "hr"],
    relationships: [{ sourceObjectId: "prod", targetObjectId: "qual" }],
  });
  assert.deepEqual([...ids], ["prod", "qual"]);
});

test("search matches business names and icons stay presentation-only", () => {
  assert.equal(executiveStageObjectMatchesQuery({ label: "Accounts Payable", query: "payable" }), true);
  assert.equal(resolveExecutiveStageBusinessIcon("Accounts Payable").icon, "finance");
  assert.equal(resolveExecutiveStageBusinessIcon("Custom Desk").icon, "object");
});
