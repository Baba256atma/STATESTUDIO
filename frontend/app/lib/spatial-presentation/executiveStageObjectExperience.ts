/**
 * NEM-UI-02B — Executive Stage object experience.
 *
 * Presentation only. Reuses canonical Objects, approved KPI assessment,
 * saved Scene coordinates, and existing topology/Solar engines.
 * Does not create Objects, approve KPIs, invent relationships, or persist
 * automatic viewport adjustments as Scene changes.
 */

import {
  assessCanonicalObjectKpi,
  readWorkspaceProductionMetricEvidence,
} from "../data-reality/canonicalObjectKpiGuidance.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { formatExecutiveKpiValue } from "../nex-mvp/nexoraExecutiveMasterOverview.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { SCENE_ORG_STAGE_PLANE_LIMIT } from "../scene-org/sceneOrgSavedSceneSpatialState.ts";

export const executiveStageObjectExperienceIdentity =
  "NEM-UI-02B/ExecutiveStageObjectExperience" as const;

export const EXECUTIVE_STAGE_OBJECT_MESH_RADIUS = 0.42 as const;

export type ExecutiveStageLayoutId =
  | "automatic"
  | "star"
  | "ring"
  | "mesh"
  | "bus"
  | "tree"
  | "hybrid"
  | "solar"
  | "manual";

export type ExecutiveStagePlanePoint = Readonly<{ x: number; y: number }>;

export type ExecutiveStageKpiPresentation = Readonly<{
  kpiId: string | null;
  name: string | null;
  valueText: string | null;
  unit: string | null;
  status: "ready" | "missing-evidence" | "unapproved" | "none";
  statusLabel: string;
  tone: "green" | "amber" | "red" | "gray";
}>;

export const EXECUTIVE_STAGE_LAYOUT_OPTIONS: readonly Readonly<{
  id: ExecutiveStageLayoutId;
  label: string;
  description: string;
}>[] = Object.freeze([
  { id: "automatic", label: "Automatic", description: "Readable arrangement using available space and Object count." },
  { id: "star", label: "Star", description: "Emphasize a selected central Object. Neutral when no hub is verified." },
  { id: "ring", label: "Ring", description: "Balanced circular positioning." },
  { id: "mesh", label: "Mesh", description: "Place Objects with verified connections. Does not invent links." },
  { id: "bus", label: "Bus", description: "Arrange Objects along a shared visual axis. Neutral layout." },
  { id: "tree", label: "Tree", description: "Represent existing supported hierarchy or dependencies." },
  { id: "hybrid", label: "Hybrid", description: "Combine applicable layout patterns for a readable presentation." },
  { id: "solar", label: "Solar", description: "Established Nexora Organizational Solar arrangement." },
  { id: "manual", label: "Manual", description: "Preserve manager-defined Object coordinates." },
]);

const BUSINESS_ICON_RULES: readonly Readonly<{ pattern: RegExp; icon: string; label: string }>[] = Object.freeze([
  { pattern: /account.?payable|payable|treasury|cash|finance|budget|cost/i, icon: "finance", label: "Finance" },
  { pattern: /procure|purchas|supplier|vendor/i, icon: "procurement", label: "Procurement" },
  { pattern: /produc|manufactur|plant|packag/i, icon: "production", label: "Production" },
  { pattern: /qualit|defect|inspect/i, icon: "quality", label: "Quality" },
  { pattern: /inventor|warehouse|stock/i, icon: "inventory", label: "Inventory" },
  { pattern: /mainten|repair/i, icon: "maintenance", label: "Maintenance" },
  { pattern: /deliver|logistic|ship/i, icon: "delivery", label: "Delivery" },
  { pattern: /human.?resource|people|workforce|staff/i, icon: "people", label: "Human Resources" },
  { pattern: /project|schedule|milestone/i, icon: "project", label: "Projects" },
  { pattern: /sale|customer|revenue/i, icon: "sales", label: "Sales" },
  { pattern: /equip|machine|asset/i, icon: "equipment", label: "Equipment" },
  { pattern: /operat/i, icon: "operations", label: "Operations" },
  { pattern: /risk|contract/i, icon: "risk", label: "Risk" },
]);

function clampPlane(value: number): number {
  const limit = SCENE_ORG_STAGE_PLANE_LIMIT - 0.35;
  return Math.round(Math.max(-limit, Math.min(limit, value)) * 1000) / 1000;
}

export function resolveExecutiveStageObjectScale(input: {
  readonly objectCount: number;
  readonly selected: boolean;
  readonly focused?: boolean;
}): number {
  const count = Math.max(1, input.objectCount);
  let supporting = 2.12;
  if (count === 1) supporting = 2.48;
  else if (count >= 6 && count <= 12) supporting = 1.62;
  else if (count >= 13 && count <= 20) supporting = 1.28;
  else if (count > 20 && count <= 30) supporting = 1.02;
  else if (count > 30 && count <= 50) supporting = 0.82;
  else if (count > 50) supporting = 0.66;
  const emphasis = input.focused ? 1.22 : input.selected ? 1.14 : 1;
  return Math.round(supporting * emphasis * 1000) / 1000;
}

export function managerFacingObjectTypeLabel(objectType: string | null | undefined): string {
  const token = (objectType ?? "").trim().toUpperCase();
  if (token === "ORGANIZATION_UNIT") return "Organizational Unit";
  if (token === "PERSON_ROLE") return "Role";
  if (!token || token === "MACHINE" || token === "SYSTEM" || token === "DATASET" || token === "OBJECT") {
    return "Business Object";
  }
  return token
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function resolveExecutiveStageLabelFontPx(input: {
  readonly objectCount: number;
  readonly selected: boolean;
}): number {
  const count = Math.max(1, input.objectCount);
  if (count > 30) return input.selected ? 14 : 12;
  if (count > 20) return input.selected ? 15 : 13;
  if (count > 12) return input.selected ? 16 : 14;
  return input.selected ? 18 : 15;
}

export function resolveExecutiveStageBusinessIcon(name: string): Readonly<{ icon: string; label: string }> {
  const match = BUSINESS_ICON_RULES.find((rule) => rule.pattern.test(name));
  return match ? Object.freeze({ icon: match.icon, label: match.label }) : Object.freeze({ icon: "object", label: "Business Object" });
}

export function resolveExecutiveStageObjectKpi(input: {
  readonly workspaceId: string;
  readonly canonicalObjectId: string;
}): ExecutiveStageKpiPresentation {
  const selection = getCanonicalObjectKpiSelection(input.workspaceId, input.canonicalObjectId);
  const kpiId = selection?.kpiIds[0] ?? null;
  if (!kpiId) {
    return Object.freeze({
      kpiId: null,
      name: null,
      valueText: null,
      unit: null,
      status: "none",
      statusLabel: "Evidence unavailable",
      tone: "gray",
    });
  }
  const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId);
  const assessed = assessCanonicalObjectKpi({
    canonicalObjectId: input.canonicalObjectId,
    kpiId,
    evidence: readWorkspaceProductionMetricEvidence(input.workspaceId),
  });
  if (!assessed || assessed.value == null) {
    return Object.freeze({
      kpiId,
      name: definition?.name ?? assessed?.name ?? kpiId,
      valueText: null,
      unit: assessed?.unit ?? null,
      status: "missing-evidence",
      statusLabel: "Evidence unavailable",
      tone: "gray",
    });
  }
  return Object.freeze({
    kpiId,
    name: assessed.name,
    valueText: formatExecutiveKpiValue(assessed.value, assessed.unit),
    unit: assessed.unit,
    status: "ready",
    statusLabel: "Approved KPI",
    tone: "gray",
  });
}

function placeCircle(
  ids: readonly string[],
  radius: number,
  center: ExecutiveStagePlanePoint = { x: 0, y: 0 },
): Record<string, ExecutiveStagePlanePoint> {
  const positions: Record<string, ExecutiveStagePlanePoint> = {};
  ids.forEach((id, index) => {
    const angle = ids.length === 1 ? -Math.PI / 2 : -Math.PI / 2 + (index * 2 * Math.PI) / ids.length;
    positions[id] = {
      x: clampPlane(center.x + radius * Math.cos(angle)),
      y: clampPlane(center.y + radius * Math.sin(angle)),
    };
  });
  return positions;
}

function ringRadiusFor(count: number, objectScale: number): number {
  if (count <= 1) return 0;
  const visualRadius = EXECUTIVE_STAGE_OBJECT_MESH_RADIUS * 1.08 * objectScale;
  const needed = (visualRadius * 2 + 1.55) / (2 * Math.sin(Math.PI / count));
  return Math.min(SCENE_ORG_STAGE_PLANE_LIMIT - 0.35, Math.max(2.45, needed));
}

export function executiveStageLabelVisible(input: {
  readonly objectCount: number;
  readonly selected: boolean;
  readonly hovered?: boolean;
}): boolean {
  if (input.selected || input.hovered) return true;
  return input.objectCount <= 16;
}

export function executiveStageHasDurablePositions(
  positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>,
): boolean {
  return Object.keys(positions).length > 0;
}

export function applyExecutiveStagePresentationLayout(input: {
  readonly objectIds: readonly string[];
  readonly layout: ExecutiveStageLayoutId;
  readonly selectedObjectId?: string | null;
  readonly relationships?: readonly Readonly<{ sourceObjectId: string; targetObjectId: string }>[];
  readonly current: Readonly<Record<string, ExecutiveStagePlanePoint>>;
  readonly durable: boolean;
}): Readonly<Record<string, ExecutiveStagePlanePoint>> {
  if (input.durable || input.layout === "manual" || input.layout === "solar") {
    return input.current;
  }
  const projected = projectExecutiveStageVisualLayout({
    objectIds: input.objectIds,
    layout: input.layout,
    selectedObjectId: input.selectedObjectId,
    relationships: input.relationships,
  });
  return Object.keys(projected).length > 0 ? projected : input.current;
}

export function projectExecutiveStageVisualLayout(input: {
  readonly objectIds: readonly string[];
  readonly layout: ExecutiveStageLayoutId;
  readonly selectedObjectId?: string | null;
  readonly relationships?: readonly Readonly<{ sourceObjectId: string; targetObjectId: string }>[];
}): Readonly<Record<string, ExecutiveStagePlanePoint>> {
  const ids = [...new Set(input.objectIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return Object.freeze({});
  const scale = resolveExecutiveStageObjectScale({ objectCount: ids.length, selected: false });
  if (input.layout === "manual") return Object.freeze({});
  if (ids.length === 1) {
    return Object.freeze({ [ids[0]!]: Object.freeze({ x: 0, y: 0 }) });
  }

  if (input.layout === "star") {
    const centerId = input.selectedObjectId && ids.includes(input.selectedObjectId) ? input.selectedObjectId : ids[0]!;
    const peripherals = ids.filter((id) => id !== centerId);
    return Object.freeze({
      [centerId]: Object.freeze({ x: 0, y: 0 }),
      ...placeCircle(peripherals, ringRadiusFor(Math.max(ids.length, peripherals.length, 2), scale)),
    });
  }

  if (input.layout === "bus") {
    const spacing = Math.min(2.15, 7.2 / Math.max(1, ids.length - 1));
    const positions: Record<string, ExecutiveStagePlanePoint> = {};
    ids.forEach((id, index) => {
      positions[id] = {
        x: clampPlane((index - (ids.length - 1) / 2) * spacing),
        y: 0,
      };
    });
    return Object.freeze(positions);
  }

  if (input.layout === "tree") {
    const related = new Map<string, string[]>();
    for (const id of ids) related.set(id, []);
    for (const edge of input.relationships ?? []) {
      if (!related.has(edge.sourceObjectId) || !related.has(edge.targetObjectId)) continue;
      related.get(edge.sourceObjectId)!.push(edge.targetObjectId);
    }
    const roots = ids.filter((id) => ![...related.values()].some((children) => children.includes(id)));
    const rootIds = roots.length > 0 ? roots : [ids[0]!];
    const positions: Record<string, ExecutiveStagePlanePoint> = {};
    rootIds.forEach((id, index) => {
      positions[id] = { x: clampPlane((index - (rootIds.length - 1) / 2) * 1.6), y: 1.7 };
    });
    const remaining = ids.filter((id) => positions[id] == null);
    Object.assign(positions, placeCircle(remaining, ringRadiusFor(Math.max(remaining.length, 2), scale), { x: 0, y: -0.4 }));
    return Object.freeze(positions);
  }

  if (input.layout === "hybrid") {
    const hub = input.selectedObjectId && ids.includes(input.selectedObjectId) ? input.selectedObjectId : ids[0]!;
    const rest = ids.filter((id) => id !== hub);
    const inner = rest.slice(0, Math.min(6, rest.length));
    const outer = rest.slice(inner.length);
    return Object.freeze({
      [hub]: Object.freeze({ x: 0, y: 0 }),
      ...placeCircle(inner, ringRadiusFor(Math.max(inner.length, 2), scale)),
      ...placeCircle(outer, Math.min(SCENE_ORG_STAGE_PLANE_LIMIT - 0.4, ringRadiusFor(Math.max(inner.length, 2), scale) + 1.35)),
    });
  }

  if (input.layout === "mesh") {
    const connected = new Set<string>();
    for (const edge of input.relationships ?? []) {
      connected.add(edge.sourceObjectId);
      connected.add(edge.targetObjectId);
    }
    const linked = ids.filter((id) => connected.has(id));
    const isolated = ids.filter((id) => !connected.has(id));
    const positions = {
      ...placeCircle(linked.length > 0 ? linked : ids, ringRadiusFor(Math.max((linked.length > 0 ? linked : ids).length, 2), scale)),
    };
    isolated.forEach((id, index) => {
      if (positions[id]) return;
      positions[id] = {
        x: clampPlane((index - (isolated.length - 1) / 2) * 1.4),
        y: clampPlane(-2.4),
      };
    });
    return Object.freeze(positions);
  }

  const radius = ids.length <= 5 ? ringRadiusFor(ids.length, scale) : ringRadiusFor(Math.min(ids.length, 8), scale);
  if (ids.length <= 12) return Object.freeze(placeCircle(ids, radius));
  const inner = ids.slice(0, 8);
  const outer = ids.slice(8);
  return Object.freeze({
    ...placeCircle(inner, ringRadiusFor(inner.length, scale)),
    ...placeCircle(outer, Math.min(SCENE_ORG_STAGE_PLANE_LIMIT - 0.28, ringRadiusFor(inner.length, scale) + 1.15)),
  });
}

export function executiveStageFocusIds(input: {
  readonly selectedObjectId: string;
  readonly objectIds: readonly string[];
  readonly relationships: readonly Readonly<{ sourceObjectId: string; targetObjectId: string }>[];
}): readonly string[] {
  const related = new Set<string>([input.selectedObjectId]);
  for (const edge of input.relationships) {
    if (edge.sourceObjectId === input.selectedObjectId) related.add(edge.targetObjectId);
    if (edge.targetObjectId === input.selectedObjectId) related.add(edge.sourceObjectId);
  }
  return Object.freeze(input.objectIds.filter((id) => related.has(id)));
}

export function executiveStageObjectMatchesQuery(input: {
  readonly label: string;
  readonly query: string;
  readonly category?: string | null;
  readonly kpiName?: string | null;
}): boolean {
  const query = input.query.trim().toLowerCase();
  if (!query) return true;
  return [input.label, input.category ?? "", input.kpiName ?? ""].some((value) => value.toLowerCase().includes(query));
}
