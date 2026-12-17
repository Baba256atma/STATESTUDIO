import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const shell = readFileSync(
  new URL("../../executive/nex-mvp/NexoraExecutiveShell.tsx", import.meta.url),
  "utf8",
);
const collection = readFileSync(
  new URL("../../executive/nex-mvp/NexoraSavedSceneCollectionAccess.tsx", import.meta.url),
  "utf8",
);

test("default restoration waits for hydration and runs once per workspace and deck", () => {
  const effect = shell.slice(
    shell.indexOf("if (!sceneModified) return;"),
    shell.indexOf("const guardSceneLeave"),
  );
  assert.match(effect, /savedSceneHydration\.status === "pending"/);
  assert.match(effect, /!csvHydrated \|\| deckStageCatalogMode === "loading"/);
  assert.match(effect, /defaultRestoreContextRef\.current === contextKey/);
  assert.match(effect, /selectAutomaticDefaultScene\(managerSavedScenes, explicitSceneRequested\)/);
  assert.match(effect, /explicitSceneRequestRef\.current = false/);
  assert.doesNotMatch(effect, /activeSavedSceneId/);
});

test("in-place save keeps identity and Save As refuses a duplicate deck name", () => {
  const save = shell.slice(shell.indexOf('case "SAVE_SCENE"'), shell.indexOf('case "OPEN_SCENE"'));
  assert.match(save, /savedSceneNameTaken\(/);
  assert.match(save, /requestedUpdate\?\.sceneId/);
  assert.match(save, /previousScene\?\.kind === "DEFAULT_MANAGER"/);
  assert.match(save, /savedSceneRecordLayoutKey\(previousScene\) === savedSceneRecordLayoutKey\(scene\)/);
  assert.ok(save.indexOf("const contextStillOwns") < save.indexOf("contextStillOwns()"));
  assert.match(shell, /action: "SAVE_SCENE",\s*sceneName: activeSavedScene\.name,\s*sceneId: activeSavedScene\.sceneId/);
});

test("leaving a modified layout can save, discard, or cancel", () => {
  assert.match(shell, /beforeunload/);
  assert.match(shell, /beforeDeckChange/);
  assert.match(shell, /beforeWorkspaceChange/);
  assert.match(collection, /Discard Changes/);
  assert.match(collection, /nexora-saved-scene-leave-cancel/);
  assert.match(collection, /Restore Layout/);
  assert.match(collection, /Unsaved changes/);
});
