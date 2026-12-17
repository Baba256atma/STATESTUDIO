import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { NexoraExecutiveStageFooter } from "./NexoraExecutiveStageFooter.tsx";

test("footer names a saved scene only when it is not modified", () => {
  const saved = renderToStaticMarkup(
    React.createElement(NexoraExecutiveStageFooter, {
      sceneName: "Finance overview",
      sceneModified: false,
      sceneSaved: true,
    }),
  );
  assert.match(saved, /Finance overview/);
  assert.match(saved, /Scene saved/);
  assert.doesNotMatch(saved, /100%/);

  const dirty = renderToStaticMarkup(
    React.createElement(NexoraExecutiveStageFooter, {
      sceneName: "Finance overview",
      sceneModified: true,
      sceneSaved: false,
    }),
  );
  assert.match(dirty, /Unsaved changes/);
  assert.doesNotMatch(dirty, /✓ Scene saved/);
});

test("footer does not invent a scene name", () => {
  const html = renderToStaticMarkup(
    React.createElement(NexoraExecutiveStageFooter, {
      sceneName: null,
      sceneModified: false,
      sceneSaved: false,
    }),
  );
  assert.match(html, /Unsaved scene/);
  assert.doesNotMatch(html, /✓ Scene saved/);
});
