import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { NexoraStageIntelligenceNav } from "./NexoraStageIntelligenceNav.tsx";
import {
  CAUSAL_INVESTIGATION_VIEW,
  DECISION_SOLAR_VIEW,
  ORGANIZATIONAL_SOLAR_VIEW,
  STAGE_PRESENTATION_VIEW,
} from "@/app/lib/scene-org/organizationalSolarView.ts";

test("intelligence navigation uses one group and the authoritative stage view", () => {
  const html = renderToStaticMarkup(React.createElement(NexoraStageIntelligenceNav, {
    stageView: DECISION_SOLAR_VIEW,
    onSelect: () => undefined,
  }));
  assert.match(html, /role="radiogroup"/);
  assert.match(html, /aria-label="Intelligence environment"/);
  assert.match(html, /data-testid="nexora-stage-view-stage"/);
  assert.match(html, /data-testid="nexora-stage-view-solar"/);
  assert.match(html, /data-testid="nexora-stage-view-decision"/);
  assert.match(html, /data-testid="nexora-stage-view-causal"/);
  assert.match(html, /data-testid="nexora-stage-view-map"/);
  assert.match(html, /data-testid="nexora-stage-view-performance"/);
  assert.equal(html.match(/<button[^>]*aria-pressed="true"/g)?.length, 1);
  assert.match(html, /aria-pressed="true" data-testid="nexora-stage-view-decision"/);
  assert.doesNotMatch(html, /Simulation|War Room|Nexora Timeline/);
  assert.equal(STAGE_PRESENTATION_VIEW, "stage");
  assert.equal(ORGANIZATIONAL_SOLAR_VIEW, "organizational-solar");
  assert.equal(CAUSAL_INVESTIGATION_VIEW, "causal-investigation");
});
