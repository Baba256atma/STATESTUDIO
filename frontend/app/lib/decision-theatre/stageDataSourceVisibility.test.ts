import assert from "node:assert/strict";
import test from "node:test";
import {
  readStageDataSourceVisibility,
  stageDataSourcePreferenceId,
  writeStageDataSourceVisibility,
} from "./stageDataSourceVisibility.ts";

test("manager decks hide data sources until the manager shows them", () => {
  const memory = new Map<string, string>();
  const storage = {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  assert.equal(readStageDataSourceVisibility("company-a", "finance", true), false);
  assert.equal(readStageDataSourceVisibility("company-a", "finance", false), true);
  writeStageDataSourceVisibility("company-a", "finance", true);
  assert.equal(readStageDataSourceVisibility("company-a", "finance", true), true);
  assert.equal(readStageDataSourceVisibility("company-a", "operations", true), false);
  assert.equal(stageDataSourcePreferenceId("company-a", "finance") !== stageDataSourcePreferenceId("company-b", "finance"), true);
});
