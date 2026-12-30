import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { createCanonicalObject, resetCanonicalObjectsForTests, updateCanonicalObjectResponsibility } from "@/app/lib/scene-org/canonicalObjectRegistry.ts";
import {
  ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
  OUTSTANDING_PAYABLES_KPI_ID,
  OVERDUE_PAYABLES_KPI_ID,
} from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY,
  getCanonicalObjectKpiSelection,
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection.ts";
import { resetWorkspaceRegistryForTests, upsertWorkspace } from "@/app/lib/workspace/workspaceRegistryStore.ts";
import { NexoraOrganizationalObjectControls } from "./NexoraOrganizationalObjectControls.tsx";

const here = dirname(fileURLToPath(import.meta.url));

function memory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear() { values.clear(); },
    getItem(key: string) { return values.get(key) ?? null; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    removeItem(key: string) { values.delete(key); },
    setItem(key: string, value: string) { values.set(key, value); },
  };
}

test("Object Explorer offers a hand-create action before any object or Deck change", () => {
  resetCanonicalObjectsForTests(memory());
  const html = renderToStaticMarkup(React.createElement(NexoraOrganizationalObjectControls, {
    workspaceId: "company-a",
    deckId: "executive",
    deckName: "Executive",
    onInspect: () => undefined,
  }));
  assert.match(html, /data-testid="nexora-org-empty"/);
  assert.match(html, /data-testid="nexora-org-add"/);
  assert.match(html, /A file is not required/);
  assert.doesNotMatch(html, /data-testid="nexora-org-create"/);
  assert.doesNotMatch(html, /data-testid="nexora-org-show-on-deck"/);
  const source = readFileSync(join(here, "NexoraOrganizationalObjectControls.tsx"), "utf8");
  const cancel = source.slice(source.indexOf('data-testid="nexora-org-cancel"'), source.indexOf("Cancel", source.indexOf('data-testid="nexora-org-cancel"')));
  assert.doesNotMatch(cancel, /createCanonicalObject/);
  assert.match(source, /deckId: showOnDeck \? deckId : null/);
  const shell = readFileSync(join(here, "../NexoraExecutiveShell.tsx"), "utf8");
  const stageControls = shell.slice(shell.indexOf("stageControls={"), shell.indexOf("<NexoraStageMount"));
  assert.match(shell, /explorerKind === "objects" && managerDecksEligible/);
  assert.doesNotMatch(stageControls, /NexoraOrganizationalObjectControls/);
});

test("an existing Explorer row shows one membership action and renames the same canonical id", () => {
  resetWorkspaceRegistryForTests();
  upsertWorkspace({
    workspaceId: "company-a",
    workspaceName: "Company A",
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  resetCanonicalObjectsForTests(memory());
  const held = createCanonicalObject({ workspaceId: "company-a", objectType: "PRODUCT", displayName: "Draft Product" });
  assert.equal(held.ok, true);
  if (!held.ok) return;
  const offDeck = renderToStaticMarkup(React.createElement(NexoraOrganizationalObjectControls, {
    workspaceId: "company-a",
    deckId: "executive",
    deckName: "Executive",
    onInspect: () => undefined,
  }));
  assert.match(offDeck, new RegExp(`data-testid="nexora-org-row-show-${held.value.canonicalObjectId}"`));
  assert.match(offDeck, /Show on Executive/);
  assert.match(offDeck, /Not on this Deck/);
  assert.match(offDeck, new RegExp(`data-testid="nexora-org-row-rename-${held.value.canonicalObjectId}"`));
  assert.doesNotMatch(offDeck, /Remove from Executive/);
  const source = readFileSync(join(here, "NexoraOrganizationalObjectControls.tsx"), "utf8");
  assert.match(source, /assignCanonicalObjectToDeck\(\{[\s\S]*canonicalObjectId: object\.canonicalObjectId,[\s\S]*deckId,/);
  assert.match(source, /removeCanonicalObjectFromDeck\(\{[\s\S]*canonicalObjectId: object\.canonicalObjectId,[\s\S]*deckId,/);
  assert.match(source, /renameCanonicalObject\(\{[\s\S]*canonicalObjectId: object\.canonicalObjectId,/);
  const renameCancel = source.slice(source.indexOf("nexora-org-row-rename-cancel"), source.indexOf("Cancel", source.indexOf("nexora-org-row-rename-cancel")));
  assert.doesNotMatch(renameCancel, /renameCanonicalObject|assignCanonicalObjectToDeck|removeCanonicalObjectFromDeck/);
});

const KPI_SAVE_FAILED = "KPI selection was not saved. Your choices are still here. Try saving again.";

test("a failed KPI save keeps a dirty draft and shows the failure instead of the unsaved label", async () => {
  const values = new Map<string, string>();
  let failSelectionWrite = false;
  const store: Storage = {
    get length() { return values.size; },
    clear() { values.clear(); },
    getItem(key: string) { return values.get(key) ?? null; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    removeItem(key: string) { values.delete(key); },
    setItem(key: string, value: string) {
      if (failSelectionWrite && key === CANONICAL_OBJECT_KPI_SELECTION_STORAGE_KEY) {
        failSelectionWrite = false;
        throw new Error("full");
      }
      values.set(key, value);
    },
  };
  resetWorkspaceRegistryForTests();
  upsertWorkspace({
    workspaceId: "company-a",
    workspaceName: "Company A",
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  resetCanonicalObjectsForTests(store);
  resetCanonicalObjectKpiSelectionsForTests(store);
  const created = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "MACHINE",
    displayName: "Output Cell",
    responsibility: "Meet the daily packaging plan and report production variance",
    deckId: "executive",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const other = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "MACHINE",
    displayName: "Pack Cell",
    responsibility: "Manage packaging",
    deckId: "executive",
  });
  assert.equal(other.ok, true);
  if (!other.ok) return;
  const objectId = created.value.canonicalObjectId;
  const saved = saveCanonicalObjectKpiSelection({
    workspaceId: "company-a",
    canonicalObjectId: objectId,
    kpiIds: ["kpi.production.plan-attainment"],
  });
  assert.equal(saved.ok, true);

  const dom = installTestDom();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = dom.document.createElement("div");
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(NexoraOrganizationalObjectControls, {
        workspaceId: "company-a",
        deckId: "executive",
        deckName: "Executive",
        onInspect: () => undefined,
      }));
    });
    const call = (testId: string, handler: "onClick" | "onChange") => {
      const node = findByTestId(container, testId);
      assert.ok(node, testId);
      const propsKey = Object.keys(node).find((key) => key.startsWith("__reactProps"));
      assert.ok(propsKey, testId);
      const props = node[propsKey] as { onClick?: () => void; onChange?: () => void };
      props[handler]?.();
    };
    const status = () => findByTestId(container, "nexora-org-kpi-status")?.textContent ?? "";
    const checked = (kpiId: string) => findByTestId(container, `nexora-org-kpi-${kpiId}`)?.getAttribute("data-checked");

    await act(async () => { call(`nexora-org-inspect-${objectId}`, "onClick"); });
    assert.equal(status(), "Saved KPI selection");
    assert.equal(checked("kpi.production.plan-attainment"), "true");
    assert.equal(checked("kpi.production.variance"), "false");

    await act(async () => { call("nexora-org-kpi-check-kpi.production.variance", "onChange"); });
    assert.equal(status(), "Unsaved KPI selection");
    assert.equal(checked("kpi.production.plan-attainment"), "true");
    assert.equal(checked("kpi.production.variance"), "true");
    assert.deepEqual(getCanonicalObjectKpiSelection("company-a", objectId)?.kpiIds, ["kpi.production.plan-attainment"]);

    failSelectionWrite = true;
    await act(async () => {
      call("nexora-org-kpi-save", "onClick");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(status(), KPI_SAVE_FAILED);
    assert.equal(checked("kpi.production.plan-attainment"), "true");
    assert.equal(checked("kpi.production.variance"), "true");
    const saveButton = findByTestId(container, "nexora-org-kpi-save");
    assert.ok(saveButton);
    assert.notEqual(saveButton.disabled, true);
    assert.deepEqual(getCanonicalObjectKpiSelection("company-a", objectId)?.kpiIds, ["kpi.production.plan-attainment"]);

    await act(async () => {
      call("nexora-org-kpi-save", "onClick");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.equal(status(), "Saved KPI selection");
    assert.deepEqual(getCanonicalObjectKpiSelection("company-a", objectId)?.kpiIds, [
      "kpi.production.variance",
      "kpi.production.plan-attainment",
    ]);

    await act(async () => { call(`nexora-org-inspect-${other.value.canonicalObjectId}`, "onClick"); });
    assert.equal(status().includes("was not saved"), false);
    assert.equal(status(), "KPI selection has not been reviewed");

    await act(async () => { root.unmount(); });
  } finally {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    dom.restore();
  }
});

test("an unreviewed payable responsibility preselects a draft and only Save persists it", async () => {
  resetWorkspaceRegistryForTests();
  upsertWorkspace({
    workspaceId: "company-a",
    workspaceName: "Company A",
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  resetCanonicalObjectsForTests(memory());
  resetCanonicalObjectKpiSelectionsForTests(memory());
  const responsibility = "Pay approved supplier invoices on time, track outstanding balances, and follow up on overdue invoices.";
  const created = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Accounts Payable",
    responsibility,
    deckId: "executive",
  });
  const vague = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Supplier Desk",
    responsibility: "Look after suppliers",
    deckId: "executive",
  });
  assert.equal(created.ok && vague.ok, true);
  if (!created.ok || !vague.ok) return;
  const objectId = created.value.canonicalObjectId;
  const dom = installTestDom();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = dom.document.createElement("div");
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(NexoraOrganizationalObjectControls, {
        workspaceId: "company-a",
        deckId: "executive",
        deckName: "Executive",
        onInspect: () => undefined,
      }));
    });
    const call = (testId: string, handler: "onClick" | "onChange") => {
      const node = findByTestId(container, testId);
      assert.ok(node, testId);
      const propsKey = Object.keys(node).find((key) => key.startsWith("__reactProps"));
      assert.ok(propsKey, testId);
      const props = node[propsKey] as { onClick?: () => void; onChange?: () => void };
      props[handler]?.();
    };
    const checked = (kpiId: string) => findByTestId(container, `nexora-org-kpi-${kpiId}`)?.getAttribute("data-checked");
    await act(async () => { call(`nexora-org-inspect-${objectId}`, "onClick"); });
    assert.equal(checked(ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID), "true");
    assert.equal(checked(OUTSTANDING_PAYABLES_KPI_ID), "true");
    assert.equal(checked(OVERDUE_PAYABLES_KPI_ID), "true");
    assert.match(findByTestId(container, `nexora-org-kpi-reason-${OVERDUE_PAYABLES_KPI_ID}`)?.textContent ?? "", /Overdue payables fits/);
    assert.equal(getCanonicalObjectKpiSelection("company-a", objectId), null);
    await act(async () => { call(`nexora-org-kpi-check-${OUTSTANDING_PAYABLES_KPI_ID}`, "onChange"); });
    assert.equal(checked(OUTSTANDING_PAYABLES_KPI_ID), "false");
    assert.equal(getCanonicalObjectKpiSelection("company-a", objectId), null);
    await act(async () => {
      call("nexora-org-kpi-save", "onClick");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    assert.deepEqual(getCanonicalObjectKpiSelection("company-a", objectId)?.kpiIds, [
      ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
      OVERDUE_PAYABLES_KPI_ID,
    ]);
    await act(async () => {
      updateCanonicalObjectResponsibility({
        workspaceId: "company-a",
        canonicalObjectId: objectId,
        responsibility: `${responsibility} Meet the daily packaging plan.`,
      });
    });
    assert.deepEqual(getCanonicalObjectKpiSelection("company-a", objectId)?.kpiIds, [
      ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID,
      OVERDUE_PAYABLES_KPI_ID,
    ]);
    assert.equal(checked("kpi.production.plan-attainment"), "false");
    assert.match(findByTestId(container, "nexora-org-kpi-reason-kpi.production.plan-attainment")?.textContent ?? "", /Plan attainment fits/);
    await act(async () => { call(`nexora-org-inspect-${vague.value.canonicalObjectId}`, "onClick"); });
    assert.match(findByTestId(container, `nexora-org-responsibility-question-${vague.value.canonicalObjectId}`)?.textContent ?? "", /Which result should Supplier Desk be accountable for/);
    assert.equal(getCanonicalObjectKpiSelection("company-a", vague.value.canonicalObjectId), null);
    assert.equal(findByTestId(container, `nexora-org-kpi-check-${ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID}`), null);
    await act(async () => { root.unmount(); });
  } finally {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    dom.restore();
  }
});

test("object focus and KPI drafts stay inside the current workspace catalog", async () => {
  resetWorkspaceRegistryForTests();
  for (const workspaceId of ["company-a", "company-b"]) {
    upsertWorkspace({
      workspaceId,
      workspaceName: workspaceId,
      status: "active",
      createdAt: "2026-11-10T00:00:00.000Z",
      updatedAt: "2026-11-10T00:00:00.000Z",
      lastOpenedAt: "2026-11-10T00:00:00.000Z",
      metadata: { authorityGeneration: 1 },
    });
  }
  resetCanonicalObjectsForTests(memory());
  resetCanonicalObjectKpiSelectionsForTests(memory());
  const responsibility = "Pay approved supplier invoices on time, track outstanding balances, and follow up on overdue invoices.";
  const created = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Accounts Payable",
    responsibility,
    deckId: "executive",
  });
  const sibling = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Treasury",
    responsibility: "Manage cash",
    deckId: "project",
  });
  const foreign = createCanonicalObject({
    workspaceId: "company-b",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Foreign Payables",
    responsibility,
    deckId: "executive",
  });
  assert.equal(created.ok && sibling.ok && foreign.ok, true);
  if (!created.ok || !sibling.ok || !foreign.ok) return;
  const dom = installTestDom();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = dom.document.createElement("div");
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    const render = (props: { workspaceId: string; deckId: string; focus: { canonicalObjectId: string; request: number } | null }) => {
      root.render(React.createElement(NexoraOrganizationalObjectControls, {
        workspaceId: props.workspaceId,
        deckId: props.deckId,
        deckName: props.deckId,
        onInspect: () => undefined,
        kpiFocus: props.focus,
      }));
    };
    await act(async () => { render({ workspaceId: "company-a", deckId: "executive", focus: { canonicalObjectId: created.value.canonicalObjectId, request: 1 } }); });
    assert.ok(findByTestId(container, `nexora-org-advice-${created.value.canonicalObjectId}`));
    assert.equal(findByTestId(container, `nexora-org-kpi-${OUTSTANDING_PAYABLES_KPI_ID}`)?.getAttribute("data-checked"), "true");
    assert.equal(findByTestId(container, "nexora-org-kpi-status")?.textContent, "Unsaved KPI selection");
    assert.equal(getCanonicalObjectKpiSelection("company-a", created.value.canonicalObjectId), null);

    const call = (testId: string) => {
      const node = findByTestId(container, testId);
      assert.ok(node, testId);
      const propsKey = Object.keys(node).find((key) => key.startsWith("__reactProps"));
      assert.ok(propsKey);
      (node[propsKey] as { onChange?: () => void }).onChange?.();
    };
    await act(async () => { call(`nexora-org-kpi-check-${OUTSTANDING_PAYABLES_KPI_ID}`); });
    await act(async () => { render({ workspaceId: "company-a", deckId: "executive", focus: { canonicalObjectId: created.value.canonicalObjectId, request: 1 } }); });
    assert.equal(findByTestId(container, `nexora-org-kpi-${OUTSTANDING_PAYABLES_KPI_ID}`)?.getAttribute("data-checked"), "false");
    assert.equal(findByTestId(container, `nexora-org-kpi-${ON_TIME_INVOICE_PAYMENT_RATE_KPI_ID}`)?.getAttribute("data-checked"), "true");

    await act(async () => { render({ workspaceId: "company-a", deckId: "project", focus: null }); });
    assert.ok(findByTestId(container, `nexora-org-advice-${created.value.canonicalObjectId}`));
    assert.equal(findByTestId(container, `nexora-org-row-${sibling.value.canonicalObjectId}`)?.getAttribute("data-on-deck"), "true");
    assert.equal(findByTestId(container, `nexora-org-advice-${foreign.value.canonicalObjectId}`), null);

    await act(async () => { render({ workspaceId: "company-b", deckId: "executive", focus: { canonicalObjectId: created.value.canonicalObjectId, request: 2 } }); });
    assert.equal(findByTestId(container, `nexora-org-advice-${created.value.canonicalObjectId}`), null);
    assert.ok(findByTestId(container, `nexora-org-row-${foreign.value.canonicalObjectId}`));
    await act(async () => { root.unmount(); });
  } finally {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    dom.restore();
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
  tagName?: string;
  childNodes: DomNode[];
  parentNode: DomNode | null;
  ownerDocument: TestDocument | null;
  textContent: string;
  style: { setProperty: () => void };
  disabled?: boolean;
  getAttribute: (name: string) => string | null;
  setAttribute: (name: string, value: string) => void;
  appendChild: (child: DomNode) => DomNode;
  removeChild: (child: DomNode) => DomNode;
  insertBefore: (child: DomNode, before: DomNode | null) => DomNode;
  addEventListener: () => void;
  removeEventListener: () => void;
  [key: string]: unknown;
};

type TestDocument = {
  createElement: (tag: string) => DomNode;
  createTextNode: (text: string) => DomNode;
  body: DomNode;
  documentElement: DomNode;
  nodeType: number;
};

function installTestDom(): { document: TestDocument; restore: () => void } {
  const previous = {
    window: Object.getOwnPropertyDescriptor(globalThis, "window"),
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
  };
  function createNode(nodeType: number, nodeName: string): DomNode {
    const attributes = new Map<string, string>();
    const node = {
      nodeType,
      nodeName,
      tagName: nodeName,
      childNodes: [] as DomNode[],
      parentNode: null as DomNode | null,
      ownerDocument: null as TestDocument | null,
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
    return node;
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
      textNode.ownerDocument = document;
      return textNode;
    },
    createComment() { return createNode(8, "#comment"); },
    createElementNS(_namespace: string, tag: string) { return document.createElement(tag); },
    getElementById() { return null; },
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
    navigator: undefined,
    localStorage: storeSafe(),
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

function storeSafe(): Storage {
  const values = new Map<string, string>();
  return {
    get length() { return values.size; },
    clear() { values.clear(); },
    getItem(key: string) { return values.get(key) ?? null; },
    key(index: number) { return [...values.keys()][index] ?? null; },
    removeItem(key: string) { values.delete(key); },
    setItem(key: string, value: string) { values.set(key, value); },
  };
}

function restoreGlobal(name: "window" | "document", descriptor: PropertyDescriptor | undefined) {
  if (!descriptor) {
    delete (globalThis as { window?: unknown; document?: unknown })[name];
    return;
  }
  Object.defineProperty(globalThis, name, descriptor);
}

test("IND-01 approved KPI review shows unclassified assignment and saves classification only on explicit save", async () => {
  resetWorkspaceRegistryForTests();
  upsertWorkspace({
    workspaceId: "company-a",
    workspaceName: "Company A",
    status: "active",
    createdAt: "2026-11-10T00:00:00.000Z",
    updatedAt: "2026-11-10T00:00:00.000Z",
    lastOpenedAt: "2026-11-10T00:00:00.000Z",
    metadata: { authorityGeneration: 1 },
  });
  resetCanonicalObjectsForTests(memory());
  resetCanonicalObjectKpiSelectionsForTests(memory());
  const created = createCanonicalObject({
    workspaceId: "company-a",
    objectType: "ORGANIZATION_UNIT",
    displayName: "Production",
    responsibility: "Maintain reliable production operations and meet customer delivery commitments.",
    deckId: "executive",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const objectId = created.value.canonicalObjectId;
  const delivery = "kpi.shipping.on-time-rate";
  assert.equal(saveCanonicalObjectKpiSelection({ workspaceId: "company-a", canonicalObjectId: objectId, kpiIds: [delivery] }).ok, true);
  const { getCanonicalObjectIndicatorAssignment } = await import("@/app/lib/scene-org/canonicalObjectKpiSelection.ts");
  const dom = installTestDom();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  try {
    const { createRoot } = await import("react-dom/client");
    const { act } = await import("react");
    const container = dom.document.createElement("div");
    dom.document.body.appendChild(container);
    const root = createRoot(container as unknown as Element);
    await act(async () => {
      root.render(React.createElement(NexoraOrganizationalObjectControls, {
        workspaceId: "company-a",
        deckId: "executive",
        deckName: "Executive",
        onInspect: () => undefined,
      }));
    });
    const call = (testId: string, handler: "onClick" | "onChange", value?: string) => {
      const node = findByTestId(container, testId);
      assert.ok(node, testId);
      const propsKey = Object.keys(node).find((key) => key.startsWith("__reactProps"));
      assert.ok(propsKey, testId);
      const props = node[propsKey] as { onClick?: () => void; onChange?: (event: { target: { value: string } }) => void };
      if (handler === "onChange") props.onChange?.({ target: { value: value ?? "" } });
      else props.onClick?.();
    };
    await act(async () => { call(`nexora-org-inspect-${objectId}`, "onClick"); });
    assert.equal(findByTestId(container, `nexora-org-kpi-classification-${delivery}`)?.getAttribute("data-classification"), "UNCLASSIFIED");
    assert.ok(findByTestId(container, `nexora-indicator-classification-${delivery}`));
    await act(async () => { call(`nexora-indicator-classification-${delivery}`, "onChange", "KPI"); });
    assert.equal(getCanonicalObjectIndicatorAssignment("company-a", objectId, delivery)?.classification, null);
    assert.equal(findByTestId(container, `nexora-org-kpi-classification-${delivery}`)?.getAttribute("data-classification"), "UNCLASSIFIED");
    await act(async () => {
      call(`nexora-org-kpi-assignment-save-${delivery}`, "onClick");
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assert.equal(getCanonicalObjectIndicatorAssignment("company-a", objectId, delivery)?.classification, "KPI");
    assert.equal(findByTestId(container, `nexora-org-kpi-classification-${delivery}`)?.getAttribute("data-classification"), "KPI");
    await act(async () => { call(`nexora-indicator-classification-${delivery}`, "onChange", "RI"); });
    await act(async () => { call(`nexora-org-kpi-assignment-cancel-${delivery}`, "onClick"); });
    assert.equal(getCanonicalObjectIndicatorAssignment("company-a", objectId, delivery)?.classification, "KPI");
    assert.equal(findByTestId(container, `nexora-org-kpi-classification-${delivery}`)?.getAttribute("data-classification"), "KPI");
    await act(async () => { root.unmount(); });
  } finally {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    dom.restore();
  }
});

test("IND-01 review surfaces keep suggested classification distinct from approved classification", () => {
  const controls = readFileSync(join(here, "NexoraOrganizationalObjectControls.tsx"), "utf8");
  const details = readFileSync(join(here, "../NexoraExecutiveDetailsPanel.tsx"), "utf8");
  const advisor = readFileSync(join(here, "../intelligence/NexoraAdvisorView.tsx"), "utf8");
  assert.match(controls, /Suggested classification/);
  assert.match(controls, /Save assignment/);
  assert.match(controls, /Cancel assignment edit/);
  assert.match(controls, /Approve goal relationship/);
  assert.match(controls, /assignment: goalAssignmentDrafts/);
  assert.match(details, /Approved classification/);
  assert.match(advisor, /Approved classification/);
});

test("hosted Object creation reuses one operation identity until the create succeeds", () => {
  const source = readFileSync(join(here, "NexoraOrganizationalObjectControls.tsx"), "utf8");
  assert.match(source, /createOperationId\.current \?\?= `obj_/);
  assert.match(source, /operationId: createOperationId\.current/);
  assert.match(source, /createOperationId\.current = null/);
  assert.doesNotMatch(source, /operationId: `obj_\$\{Date\.now\(\)\}/);
});
