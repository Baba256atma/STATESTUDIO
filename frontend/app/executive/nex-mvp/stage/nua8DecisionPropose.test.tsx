/**
 * The Propose decision control must run inside the shared mutation fence.
 * Outside that fence a browser write is refused and no decision is stored.
 */
import assert from "node:assert/strict";
import test from "node:test";
import React from "react";

import { NEXORA_EXECUTIVE_DECK_ID } from "@/app/lib/deck/nexoraDeckIdentityContract.ts";
import { ensureManagerExecutiveDeck } from "@/app/lib/deck/nexoraDeckRegistryAuthority.ts";
import { resetDeckRegistryForTests, setDeckRegistryStorageForTests } from "@/app/lib/deck/nexoraDeckRegistry.ts";
import { resetDeckDatasetReferencesForTests, setDeckDatasetReferenceStorageForTests } from "@/app/lib/deck/nexoraDeckDatasetReferenceRegistry.ts";
import {
  createDecisionGoal,
  createDecisionScenario,
  createManagerDecision,
  getManagerDecision,
  listManagerDecisions,
  resetDecisionDomainForTests,
} from "@/app/lib/scene-org/canonicalDecisionDomain.ts";
import { resetCanonicalMutationJournalForTests } from "@/app/lib/scene-org/canonicalMutationJournal.ts";
import { resetCanonicalObjectsForTests } from "@/app/lib/scene-org/canonicalObjectRegistry.ts";
import { createManagerWorkspaceFromEntry } from "@/app/lib/workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "@/app/lib/workspace/workspaceRegistryStore.ts";
import { NexoraDecisionDomainControls } from "./NexoraDecisionDomainControls.tsx";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

test("Propose decision uses the mutation fence and leaves the record PROPOSED", async () => {
  const storage = new MemoryStorage();
  setDeckRegistryStorageForTests(storage);
  setDeckDatasetReferenceStorageForTests(storage);
  resetDeckRegistryForTests();
  resetDeckDatasetReferencesForTests();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalMutationJournalForTests(storage);
  resetDecisionDomainForTests(storage);
  const company = createManagerWorkspaceFromEntry({ name: "NUA Propose", kind: "BUSINESS" });
  assert.ok(company);
  setActiveWorkspace(company.workspaceId);
  ensureManagerExecutiveDeck(company.workspaceId);
  const goal = createDecisionGoal({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    name: "Ship Goal",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(goal.ok, true);
  if (!goal.ok) return;
  const scenario = createDecisionScenario({
    workspaceId: company.workspaceId,
    deckId: NEXORA_EXECUTIVE_DECK_ID,
    name: "Ship Scenario",
    goalId: goal.value.goalId,
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(scenario.ok, true);
  if (!scenario.ok) return;

  const dom = installTestDom();
  (globalThis as { window: { navigator: { locks: { request: (name: string, callback: () => unknown) => Promise<unknown> } } } }).window.navigator = {
    locks: { request: (_name, callback) => Promise.resolve(callback()) },
  };
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const inspected: string[] = [];
  try {
    const outside = createManagerDecision({
      workspaceId: company.workspaceId,
      deckId: NEXORA_EXECUTIVE_DECK_ID,
      name: "Unfenced Decision",
      scenarioId: scenario.value.scenarioId,
      now: "2026-11-16T00:00:00.000Z",
    });
    assert.equal(outside.ok, false);
    if (!outside.ok) assert.equal(outside.reason, "invalid-workspace");
    assert.equal(listManagerDecisions(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).length, 0);

    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = dom.document.createElement("div");
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(NexoraDecisionDomainControls, {
        workspaceId: company.workspaceId,
        deckId: NEXORA_EXECUTIVE_DECK_ID,
        onInspect: (id: string) => { inspected.push(id); },
      }));
    });
    const button = findByTestId(container, "nexora-decision-create");
    assert.ok(button);
    let form = button.parentNode;
    while (form && form.nodeName !== "FORM") form = form.parentNode;
    assert.ok(form);
    const propsKey = Object.keys(form).find((key) => key.startsWith("__reactProps"));
    assert.ok(propsKey);
    const onSubmit = (form as unknown as Record<string, { onSubmit?: (event: { preventDefault: () => void; currentTarget: { fields: Record<string, string> }; nativeEvent: object }) => void }>)[propsKey];
    const previousFormData = globalThis.FormData;
    globalThis.FormData = class {
      private readonly fields: Record<string, string>;
      constructor(target: { fields?: Record<string, string> }) {
        this.fields = target.fields ?? {};
      }
      get(name: string) { return this.fields[name] ?? ""; }
    } as unknown as typeof FormData;
    try {
      await act(async () => {
        onSubmit.onSubmit?.({
          preventDefault() {},
          currentTarget: { fields: { decision: "Ship Decision", scenarioId: scenario.value.scenarioId } },
          nativeEvent: {},
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    } finally {
      globalThis.FormData = previousFormData;
    }
    assert.equal(findByTestId(container, "nexora-decision-message")?.textContent, "Decision proposed");
    const proposed = listManagerDecisions(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID);
    assert.equal(proposed.length, 1);
    assert.equal(proposed[0]?.name, "Ship Decision");
    assert.equal(proposed[0]?.lifecycleStatus, "PROPOSED");
    assert.equal(inspected[0], proposed[0]?.decisionId);
    assert.equal(getManagerDecision(company.workspaceId, proposed[0]!.decisionId)?.lifecycleStatus, "PROPOSED");
    assert.equal(listManagerDecisions(company.workspaceId, NEXORA_EXECUTIVE_DECK_ID).some((decision) => decision.name === "Unfenced Decision"), false);
    await act(async () => { root.unmount(); });
  } finally {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    dom.restore();
    resetDecisionDomainForTests(null);
    resetWorkspaceRegistryForTests();
  }
});

function findByTestId(node: DomNode, testId: string): DomNode | null {
  if (node.getAttribute?.("data-testid") === testId) return node;
  for (const child of node.childNodes ?? []) {
    const found = findByTestId(child, testId);
    if (found) return found;
  }
  return null;
}

type DomNode = {
  nodeType: number;
  nodeName: string;
  childNodes: DomNode[];
  parentNode: DomNode | null;
  ownerDocument: TestDocument | null;
  textContent: string;
  getAttribute: (name: string) => string | null;
  appendChild: (child: DomNode) => DomNode;
  removeChild: (child: DomNode) => DomNode;
  insertBefore: (child: DomNode, before: DomNode | null) => DomNode;
};

type TestDocument = {
  createElement: (tag: string) => DomNode;
  body: DomNode;
};

function installTestDom(): { document: TestDocument; restore: () => void } {
  const previous = {
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
  };
  function createNode(nodeType: number, nodeName: string) {
    const attributes = new Map<string, string>();
    const node = {
      nodeType,
      nodeName,
      tagName: nodeName,
      childNodes: [] as DomNode[],
      parentNode: null,
      ownerDocument: null,
      style: { setProperty() {} },
      namespaceURI: "http://www.w3.org/1999/xhtml",
      get textContent() {
        if (node.childNodes.length === 0) return attributes.get("#text") ?? "";
        return node.childNodes.map((child) => child.textContent).join("");
      },
      set textContent(value: string) {
        node.childNodes = [];
        attributes.set("#text", value);
      },
      getAttribute(name: string) { return attributes.has(name) ? attributes.get(name) ?? null : null; },
      setAttribute(name: string, value: string) { attributes.set(name, String(value)); },
      removeAttribute(name: string) { attributes.delete(name); },
      hasAttribute(name: string) { return attributes.has(name); },
      get options() { return node.childNodes; },
      appendChild(child: DomNode) {
        child.parentNode = node;
        node.childNodes.push(child);
        return child;
      },
      removeChild(child: DomNode) {
        node.childNodes = node.childNodes.filter((entry) => entry !== child);
        child.parentNode = null;
        return child;
      },
      insertBefore(child: DomNode, before: DomNode | null) {
        if (!before) return node.appendChild(child);
        const index = node.childNodes.indexOf(before);
        child.parentNode = node;
        node.childNodes.splice(index < 0 ? node.childNodes.length : index, 0, child);
        return child;
      },
      contains(other: DomNode) {
        let current: DomNode | null = other;
        while (current) {
          if (current === node) return true;
          current = current.parentNode;
        }
        return false;
      },
      addEventListener() {},
      removeEventListener() {},
      focus() {},
    };
    return node as DomNode;
  }
  const document = {
    nodeType: 9,
    createElement(tag: string) {
      const element = createNode(1, tag.toUpperCase());
      element.ownerDocument = document;
      return element;
    },
    createTextNode(text: string) {
      const textNode = createNode(3, "#text");
      textNode.textContent = text;
      return textNode;
    },
    createComment() { return createNode(8, "#comment"); },
    createElementNS(_namespace: string, tag: string) { return document.createElement(tag); },
    addEventListener() {},
    removeEventListener() {},
    body: createNode(1, "BODY"),
    documentElement: createNode(1, "HTML"),
    defaultView: null as unknown,
  };
  document.body.ownerDocument = document;
  document.documentElement.ownerDocument = document;
  const windowObject = {
    document,
    navigator: undefined as unknown,
    localStorage: new MemoryStorage(),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    requestAnimationFrame: (callback: FrameRequestCallback) => setTimeout(() => callback(0), 0),
    cancelAnimationFrame: (handle: number) => clearTimeout(handle),
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    dispatchEvent() {},
    addEventListener() {},
    removeEventListener() {},
    HTMLElement: class HTMLElement {},
    HTMLIFrameElement: class HTMLIFrameElement {},
    HTMLInputElement: class HTMLInputElement {},
    HTMLButtonElement: class HTMLButtonElement {},
    HTMLSelectElement: class HTMLSelectElement {},
    Element: class Element {},
    Node: class Node {},
    SVGElement: class SVGElement {},
  };
  document.defaultView = windowObject;
  Object.assign(globalThis, { window: windowObject, document });
  return {
    document,
    restore() {
      restoreGlobal("window", previous.window);
      restoreGlobal("document", previous.document);
    },
  };
}

function restoreGlobal(name: "window" | "document", descriptor: PropertyDescriptor | undefined) {
  if (!descriptor) {
    delete (globalThis as { window?: unknown; document?: unknown })[name];
    return;
  }
  Object.defineProperty(globalThis, name, descriptor);
}
