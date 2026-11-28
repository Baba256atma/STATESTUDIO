/**
 * Shared Actions menu presentation. Availability stays on the existing resolver.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
  projectStageProdOverlayRects,
  resolveStageProdOverlayPlacement,
} from "@/app/lib/stage-prod/stageProdOverlayPlacement.ts";
import type { NexoraMVPPresentationAvailableAction } from "@/app/lib/nex-mvp/nexoraMVPPresentationState.ts";
import { deriveNexoraMVPPresentationViewModel } from "@/app/lib/nex-mvp/nexoraMVPPresentationState.ts";
import {
  activateSubjectOperation,
  NexoraSubjectOperation,
} from "./NexoraSubjectOperation.tsx";

function view(label: string) {
  const derived = deriveNexoraMVPPresentationViewModel({
    presentationState: "operation",
    workspace: "overview",
    environmentIntent: "neutral",
    subjectId: "obj-capacity",
    subjectKind: "object",
    subjectLabel: label,
  });
  return { ...derived, showOperationSurface: true, subjectLabel: label };
}

function action(
  id: string,
  label: string,
  available: boolean,
  reason?: string,
): NexoraMVPPresentationAvailableAction {
  return {
    id,
    label,
    kind: "review",
    available,
    ...(reason ? { disabledReason: reason } : {}),
  };
}

const UNAVAILABLE = [
  action("investigate", "Investigate Problem", false, "NexoCause is unavailable in a protected Demo."),
  action("review", "Review Decision", false, "No Decision is available for review in this Demo."),
  action(
    "scenario",
    "Open Scenario",
    false,
    "No Scenario is associated with this object in this Demo. The explanation is long enough to wrap inside the action control.",
  ),
];

describe("shared Actions menu presentation", () => {
  it("keeps three unavailable actions visible, readable, and non-executable", () => {
    const calls: string[] = [];
    const html = renderToStaticMarkup(
      React.createElement(NexoraSubjectOperation, {
        viewModel: { ...view("Production"), availableActions: UNAVAILABLE },
        onAction: (entry) => { calls.push(entry.id); },
      }),
    );
    assert.match(html, /Production/);
    assert.match(html, /Investigate Problem/);
    assert.match(html, /Review Decision/);
    assert.match(html, /Open Scenario/);
    assert.match(html, /NexoCause is unavailable in a protected Demo/);
    assert.match(html, /No Decision is available for review in this Demo/);
    assert.match(html, /No Scenario is associated with this object/);
    assert.match(html, /disabled/);
    assert.match(html, /aria-disabled="true"/);
    assert.match(html, /data-action-state="unavailable"/);
    assert.match(html, /overflow-y:auto/);
    assert.match(html, /overflow-wrap:anywhere/);
    assert.equal(html.includes("opacity:0.65"), false);
    assert.equal(html.includes("max-height:40%"), false);
    for (const entry of UNAVAILABLE) {
      activateSubjectOperation(entry, () => { calls.push(entry.id); });
    }
    assert.deepEqual(calls, []);
  });

  it("keeps an available action interactive and labeled for another object", () => {
    const calls: string[] = [];
    const available = action("open", "Review Decision", true);
    const html = renderToStaticMarkup(
      React.createElement(NexoraSubjectOperation, {
        viewModel: { ...view("Line 1"), availableActions: [available] },
        onAction: (entry) => { calls.push(entry.label); },
      }),
    );
    assert.match(html, /Line 1/);
    assert.match(html, /data-action-state="available"/);
    assert.equal(html.includes('disabled=""'), false);
    assert.match(html, /aria-disabled="false"/);
    activateSubjectOperation(available, (entry) => { calls.push(entry.label); });
    assert.deepEqual(calls, ["Review Decision"]);
  });

  it("gives the Actions card the remaining Stage column at each representative viewport", () => {
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1024, 768],
      [800, 600],
    ] as const) {
      const placement = resolveStageProdOverlayPlacement({
        investigation: false,
        report: false,
        operation: true,
        chart: false,
        viewportWidth: width,
        viewportHeight: height,
      });
      assert.match(placement.operation?.maxHeight ?? "", /^calc\(100%/);
      assert.equal((placement.operation?.maxHeight ?? "").includes("40%"), false);
      const rects = projectStageProdOverlayRects({
        investigation: false,
        report: false,
        operation: true,
        chart: false,
        viewportWidth: width,
        viewportHeight: height,
      });
      const operation = rects.rects.operation;
      assert.ok(operation);
      assert.ok(operation.y + operation.height <= height);
      assert.ok(operation.height > 220, `${width}x${height} still uses the old 220px cap`);
      const withChart = projectStageProdOverlayRects({
        investigation: false,
        report: false,
        operation: true,
        chart: true,
        viewportWidth: width,
        viewportHeight: height,
      });
      const card = withChart.rects.operation;
      const chart = withChart.rects.chart;
      assert.ok(card && chart);
      assert.ok(card.y + card.height <= chart.y);
    }
  });
});
