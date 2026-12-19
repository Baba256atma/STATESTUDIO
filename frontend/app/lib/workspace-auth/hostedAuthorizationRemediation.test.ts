import assert from "node:assert/strict";
import { test } from "node:test";

import {
  bindNexoraAccountStorage,
  nexoraAccountStorageGeneration,
  nexoraHostedBrowserPersistenceActive,
  readNexoraBusinessStorage,
  resetNexoraAccountStorageForTests,
} from "./hostedAccountStorage.ts";
import { readHostedSessionWatch } from "./hostedSessionWatch.ts";
import { hostedResponseStillCurrent } from "./hostedStaleResponse.ts";

class MemoryStorage implements Storage {
  readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

test("session watch distinguishes expiration from an unavailable principal route", async () => {
  const expired = await readHostedSessionWatch("dev:user_a", async () => new Response(JSON.stringify({ authenticated: false }), { status: 200 }));
  assert.equal(expired.state, "expired");
  const unavailable = await readHostedSessionWatch("dev:user_a", async () => new Response("no", { status: 503 }));
  assert.equal(unavailable.state, "unavailable");
  const network = await readHostedSessionWatch("dev:user_a", async () => { throw new Error("offline"); });
  assert.equal(network.state, "unavailable");
  const confirmed = await readHostedSessionWatch("dev:user_a", async () => new Response(JSON.stringify({ authenticated: true, userId: "dev:user_a" }), { status: 200 }));
  assert.deepEqual(confirmed, { state: "confirmed", userId: "dev:user_a" });
});

test("an obsolete account generation is rejected even when the same account returns", () => {
  resetNexoraAccountStorageForTests();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:user_a" });
  const first = nexoraAccountStorageGeneration();
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:user_b" });
  bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:user_a" });
  assert.equal(hostedResponseStillCurrent({
    startedGeneration: first,
    currentGeneration: nexoraAccountStorageGeneration(),
    startedWorkspaceId: "ws_aaaaaaaaaaaaaaaa",
    currentWorkspaceId: "ws_aaaaaaaaaaaaaaaa",
    startedUserId: "dev:user_a",
    currentUserId: "dev:user_a",
  }), false);
  resetNexoraAccountStorageForTests();
});

test("hosted mode does not read unscoped objective or csv status records", () => {
  const memory = new MemoryStorage();
  const previous = globalThis.window;
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: memory } });
  try {
    resetNexoraAccountStorageForTests();
    memory.setItem("nexora.workspaceObjectives.v1", JSON.stringify({ legacy: "objective" }));
    memory.setItem("nexora.workspaceCsvUploadStatuses.v1", JSON.stringify({ legacy: "csv" }));
    bindNexoraAccountStorage({ deploymentMode: "hosted", userId: "dev:user_b" });
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.workspaceObjectives.v1"), null);
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.workspaceCsvUploadStatuses.v1"), null);
    assert.equal(memory.getItem("nexora.workspaceObjectives.v1")?.includes("legacy"), true);
    assert.equal(nexoraHostedBrowserPersistenceActive(), true);
    bindNexoraAccountStorage({ deploymentMode: "local", userId: null });
    assert.equal(nexoraHostedBrowserPersistenceActive(), false);
    assert.equal(readNexoraBusinessStorage()?.getItem("nexora.workspaceObjectives.v1")?.includes("legacy"), true);
  } finally {
    resetNexoraAccountStorageForTests();
    if (previous === undefined) delete (globalThis as { window?: unknown }).window;
    else Object.defineProperty(globalThis, "window", { configurable: true, value: previous });
  }
});
