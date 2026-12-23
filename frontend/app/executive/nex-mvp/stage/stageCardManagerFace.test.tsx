import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { projectCsvImportAsDecisionTheatreDataObject } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectProjection.ts";
import {
  commitPreparedCsvRealDataImport,
  resetCsvRealDataImportStoreForTests,
} from "@/app/lib/data-reality/csvRealDataImportStore.ts";
import { interpretCsvSemantics } from "@/app/lib/data-reality/csvSemanticUnderstanding.ts";
import { parseCsvDeterministically, prepareCsvRealDataImport, suggestCsvColumnMappings } from "@/app/lib/data-reality/csvRealDataVerticalSlice.ts";
import {
  createCanonicalObject,
  linkCanonicalObjectDataset,
  presentCanonicalObjectForStage,
  resetCanonicalObjectsForTests,
} from "@/app/lib/scene-org/canonicalObjectRegistry.ts";
import {
  resetCanonicalObjectKpiSelectionsForTests,
  saveCanonicalObjectKpiSelection,
} from "@/app/lib/scene-org/canonicalObjectKpiSelection.ts";
import { coordinateWorkspaceMutation } from "@/app/lib/workspace/workspaceAuthorityFence.ts";
import { createManagerWorkspaceFromEntry } from "@/app/lib/workspace/managerWorkspaceEntry.ts";
import { resetWorkspaceRegistryForTests, setActiveWorkspace } from "@/app/lib/workspace/workspaceRegistryStore.ts";
import { NexoraStageDataObjectInspection } from "./NexoraStageDataObjectInspection.tsx";
import { StageCardWindowFrame } from "./StageCardWindowFrame.tsx";

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

function card(node: React.ReactElement, title: string, width: number) {
  return renderToStaticMarkup(
    <div style={{ width }}>
      <StageCardWindowFrame
        cardId="card"
        objectId="object"
        scopeKey="scope"
        title={title}
        status="normal"
        position={{ x: 12, y: 12 }}
        zIndex={2}
        onMinimize={() => undefined}
        onMaximize={() => undefined}
        onRestore={() => undefined}
        onClose={() => undefined}
        onFocus={() => undefined}
        onMove={() => undefined}
        onNudge={() => undefined}
      >
        {node}
      </StageCardWindowFrame>
    </div>,
  );
}

test("an organizational card shows the manager facts once and keeps topology in Details", async () => {
  const storage = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  const workspace = createManagerWorkspaceFromEntry({ name: "Card Face", kind: "BUSINESS" });
  assert.ok(workspace);
  setActiveWorkspace(workspace.workspaceId);
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "PRODUCT",
    displayName: "Producs",
    responsibility: "Makes the finished product",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const saved = await coordinateWorkspaceMutation({ workspaceId: workspace.workspaceId }, () => saveCanonicalObjectKpiSelection({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    kpiIds: ["kpi.production.plan-attainment"],
  }));
  assert.equal(saved.ok, true, saved.ok ? "" : saved.reason);
  const html = card(
    <NexoraStageDataObjectInspection
      dataObject={presentCanonicalObjectForStage(created.value)}
      onRemoveFromStage={() => undefined}
      onOpenDataRail={() => undefined}
      onAskNexora={() => undefined}
      relationshipInspection={{
        authorityStatus: "ready",
        relationships: [],
        candidates: [],
        onCreate: () => undefined,
        onEditType: () => undefined,
        onArchive: () => undefined,
        onRestore: () => undefined,
        onDelete: () => undefined,
        topologyMembership: {
          presentation: "STAR",
          role: "member",
          explanation: "Two nodes do not establish a unique Star.",
          hierarchyClaim: false,
        },
      }}
    />,
    "Producs",
    280,
  );
  const face = html.slice(0, html.indexOf('data-testid="nexora-stage-card-details"'));
  assert.match(face, /<strong[^>]*>Producs<\/strong>/);
  assert.equal((face.match(/<strong[^>]*>Producs<\/strong>/g) ?? []).length, 1);
  assert.match(face, /PRODUCT/);
  const summary = face.slice(face.indexOf('data-testid="nexora-stage-card-summary"'));
  assert.match(summary, /Responsibility · Makes the finished product/);
  assert.match(summary, /Approved KPIs · Production Plan Attainment/);
  assert.match(summary, /No Dataset linked/);
  assert.doesNotMatch(summary, /No confirmed data link/);
  assert.doesNotMatch(summary, /unique Star/);
  assert.doesNotMatch(summary, /org:/);
  assert.match(html, /Two nodes do not establish a unique Star/);
  assert.match(html, /data-testid="nexora-stage-object-view-kpis"/);
  assert.match(html, /View KPIs/);
  assert.doesNotMatch(html, />Open Data</);
  assert.match(html, /data-testid="nexora-stage-data-object-ask"/);
  assert.match(html, /min\(22rem, calc\(100% - 1rem\)\)/);
  resetCanonicalObjectsForTests(null);
  resetCanonicalObjectKpiSelectionsForTests(null);
  resetWorkspaceRegistryForTests();
});

test("a CSV card shows row and field counts without an organizational summary", () => {
  resetWorkspaceRegistryForTests();
  resetCsvRealDataImportStoreForTests();
  const workspace = createManagerWorkspaceFromEntry({ name: "CSV Card", kind: "BUSINESS" });
  assert.ok(workspace);
  setActiveWorkspace(workspace.workspaceId);
  const csvText = "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Producs,120,100\n";
  const workspaceId = workspace.workspaceId;
  const input = Object.freeze({
    workspaceId,
    fileName: "production.csv",
    fileSize: csvText.length,
    csvText,
    importId: "production.csv",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true);
  if (!committed.committed || committed.current == null) return;
  const dataObject = projectCsvImportAsDecisionTheatreDataObject(committed.current);
  const html = card(
    <NexoraStageDataObjectInspection
      dataObject={dataObject}
      onRemoveFromStage={() => undefined}
      onOpenDataRail={() => undefined}
      onAskNexora={() => undefined}
    />,
    dataObject.label,
    280,
  );
  const face = html.slice(0, html.indexOf('data-testid="nexora-stage-card-details"'));
  assert.match(face, new RegExp(`${dataObject.recordCount} rows · ${dataObject.columnCount} fields`));
  assert.doesNotMatch(face, /Responsibility ·/);
  assert.match(html, /data-testid="nexora-stage-data-object-open-data"/);
  assert.match(html, />Open Data</);
  assert.doesNotMatch(html, /View KPIs/);
  assert.match(html, /data-testid="nexora-stage-data-object-ask"/);
  resetCsvRealDataImportStoreForTests();
});

test("a hosted-style Object Dataset link is shown even when sourceLinks are empty", () => {
  const storage = new MemoryStorage();
  resetWorkspaceRegistryForTests();
  resetCanonicalObjectsForTests(storage);
  resetCanonicalObjectKpiSelectionsForTests(storage);
  resetCsvRealDataImportStoreForTests();
  const workspace = createManagerWorkspaceFromEntry({ name: "Hosted Link", kind: "BUSINESS" });
  assert.ok(workspace);
  setActiveWorkspace(workspace.workspaceId);
  const csvText = "Date,Product,Planned_Production,Actual_Production\n2026-11-01,Product A,120,100\n";
  const input = Object.freeze({
    workspaceId: workspace.workspaceId,
    fileName: "production.csv",
    fileSize: csvText.length,
    csvText,
    importId: "production.csv",
    importedAt: "2026-11-16T00:00:00.000Z",
  });
  const parse = parseCsvDeterministically(csvText);
  const prepared = prepareCsvRealDataImport(input, interpretCsvSemantics({
    input,
    parse,
    structural: suggestCsvColumnMappings(parse.columns, "production.csv"),
  }));
  assert.equal(prepared.ready, true, prepared.errors.join("\n"));
  const committed = commitPreparedCsvRealDataImport({
    prepared,
    expectedWorkspaceId: workspace.workspaceId,
    mode: "new",
    committedAt: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(committed.committed, true);
  if (!committed.committed || committed.current == null) return;
  const created = createCanonicalObject({
    workspaceId: workspace.workspaceId,
    objectType: "ORGANIZATION_UNIT",
    displayName: "Pilot Production Line",
    responsibility: "Produce planned output",
    now: "2026-11-16T00:00:00.000Z",
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;
  const linked = linkCanonicalObjectDataset({
    workspaceId: workspace.workspaceId,
    canonicalObjectId: created.value.canonicalObjectId,
    datasetId: committed.current.sourceContextId,
  });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  assert.equal(linked.value.sourceLinks.length, 0);
  const html = card(
    <NexoraStageDataObjectInspection
      dataObject={presentCanonicalObjectForStage(linked.value)}
      onRemoveFromStage={() => undefined}
      onOpenDataRail={() => undefined}
      onAskNexora={() => undefined}
    />,
    "Pilot Production Line",
    280,
  );
  const summary = html.slice(html.indexOf('data-testid="nexora-stage-card-summary"'), html.indexOf('data-testid="nexora-stage-card-details"'));
  assert.match(summary, /Dataset linked · production\.csv/);
  assert.match(summary, /Confirmed Dataset meanings available. No explicit row-level relationship for this Object/);
  assert.doesNotMatch(summary, /Semantic meaning not confirmed for this Object/);
  assert.doesNotMatch(summary, /No confirmed data link/);
  assert.doesNotMatch(summary, /No Dataset linked/);
  assert.match(html, /nexora-stage-data-object-analyze/);
  assert.match(html, />Analyze</);
  resetCanonicalObjectsForTests(null);
  resetCanonicalObjectKpiSelectionsForTests(null);
  resetCsvRealDataImportStoreForTests();
  resetWorkspaceRegistryForTests();
});
