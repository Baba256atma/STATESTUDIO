/**
 * NF-03 — request-scoped evidence readiness.
 * Reads the CSV store, confirmed mappings, Object source links, and saved
 * KPI selections. It does not persist evidence or calculate a finding.
 */

import { listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { getCsvRealDataImport, type CsvCommittedImport } from "../data-reality/csvRealDataImportStore.ts";
import { CSV_MAPPING_TARGETS, csvMappingRole, type CsvColumnMapping, type CsvMappingTarget } from "../data-reality/csvRealDataVerticalSlice.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import { getCanonicalObject } from "../scene-org/canonicalObjectRegistry.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { type NexoFamilyCapabilityId } from "./nexoFamilyBoundary.ts";
import type { NexoParetoObservation } from "./nexoParetoEngine.ts";

const PRODUCT_TARGET = "production.product";
const DEFECTIVE_TARGET = "production.defective";
const DATE_TARGET = "date";

export type NexoFamilyEvidenceStatus = "sufficient" | "incomplete" | "invalid" | "not-applicable";

export type NexoFamilyConfirmedInput = Readonly<{
  targetId: string;
  label: string;
  sourceColumn: string;
  role: "dimension" | "measure" | "date" | "kpi";
  aggregation: CsvMappingTarget["aggregation"] | "kpi";
  unit: string | null;
  additive: boolean;
}>;

export type NexoFamilyEvidenceReadiness = Readonly<{
  capabilityId: NexoFamilyCapabilityId;
  workspaceId: string;
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  datasetId: string | null;
  importId: string | null;
  approvedKpiIds: readonly string[];
  kpiResolution: "none" | "explicit" | "saved" | "ambiguous" | "unapproved";
  confirmedInputs: readonly NexoFamilyConfirmedInput[];
  recordIds: readonly string[];
  provenance: string | null;
  requestedTimeScope: Readonly<{ from: string; to: string }> | "relative-unresolved" | null;
  availableDateRange: Readonly<{ from: string; to: string }> | null;
  historicalSeriesAuthority: false;
  rowIdentityStableAcrossReplacement: false;
  evidenceStatus: NexoFamilyEvidenceStatus;
  limitations: readonly string[];
  engineImplemented: false;
  executionEligible: false;
  analysisExecuted: false;
  findings: readonly [];
  analyticalDimension: Readonly<{ targetId: string; label: string }> | null;
  analyticalMeasure: Readonly<{ targetId: string; label: string; unit: string | null; additive: true }> | null;
  analyticalObservations: readonly NexoParetoObservation[] | null;
}>;

type EvidenceBase = Omit<NexoFamilyEvidenceReadiness, "datasetId" | "importId" | "confirmedInputs" | "recordIds" | "provenance" | "availableDateRange" | "evidenceStatus" | "limitations" | "analyticalDimension" | "analyticalMeasure" | "analyticalObservations">;

function unique(items: readonly string[]): readonly string[] {
  return Object.freeze(items.filter((item, index) => item.length > 0 && items.indexOf(item) === index));
}

function confirmedMapping(imported: CsvCommittedImport, targetId: string): CsvColumnMapping | null {
  return imported.prepared.mapping.mappings.find((entry) =>
    entry.confirmed && !entry.ignored && entry.targetId === targetId) ?? null;
}

function targetFor(targetId: string): CsvMappingTarget | null {
  return CSV_MAPPING_TARGETS.find((entry) => entry.targetId === targetId) ?? null;
}

function additive(target: CsvMappingTarget): boolean {
  return target.aggregation === "sum" && target.unit !== "ratio" && target.unit !== "score" && target.unit !== "percent";
}

function requestedTime(
  utterance: string,
  selectedPeriod: Readonly<{ from: string; to: string }> | null,
): NexoFamilyEvidenceReadiness["requestedTimeScope"] {
  const dates = utterance.match(/\d{4}-\d{2}-\d{2}/g);
  if (dates && dates.length > 0) {
    const sorted = [...dates].sort();
    return Object.freeze({ from: sorted[0]!, to: sorted[sorted.length - 1]! });
  }
  if (/\b(?:last|past) six months\b/i.test(utterance)) return "relative-unresolved";
  if (/\b(?:this|selected|current) week\b/i.test(utterance) && selectedPeriod?.from && selectedPeriod.to) {
    return Object.freeze({ from: selectedPeriod.from, to: selectedPeriod.to });
  }
  return null;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

export function resolveNexoFamilyEvidence(input: Readonly<{
  capabilityId: NexoFamilyCapabilityId;
  workspaceId: string;
  deckId: string | null;
  canonicalObjectId: string | null;
  dataObjectId: string | null;
  explicitDatasetIds: readonly string[];
  explicitKpiIds: readonly string[];
  utterance: string;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
}>): NexoFamilyEvidenceReadiness {
  const limitations: string[] = [];
  const object = input.canonicalObjectId
    ? getCanonicalObject(input.workspaceId, input.canonicalObjectId)
    : null;
  if (input.canonicalObjectId && (!object || object.workspaceId !== input.workspaceId)) {
    limitations.push("unknown-object");
  }
  if (object?.lifecycleStatus === "DELETED") limitations.push("stale-object");

  const saved = object && object.lifecycleStatus === "ACTIVE"
    ? getCanonicalObjectKpiSelection(input.workspaceId, object.canonicalObjectId)
    : null;
  const savedIds = saved?.kpiIds ?? [];
  let kpiResolution: NexoFamilyEvidenceReadiness["kpiResolution"] = "none";
  let approvedKpiIds: readonly string[] = [];
  if (input.explicitKpiIds.length > 0) {
    const accepted = input.explicitKpiIds.filter((kpiId) => savedIds.includes(kpiId));
    approvedKpiIds = Object.freeze(accepted);
    kpiResolution = accepted.length === input.explicitKpiIds.length ? "explicit" : "unapproved";
    if (accepted.length !== input.explicitKpiIds.length) limitations.push("unapproved-kpi");
  } else if (saved && savedIds.length > 1) {
    approvedKpiIds = Object.freeze([...savedIds]);
    kpiResolution = "ambiguous";
    limitations.push("ambiguous-kpi");
  } else if (saved && savedIds.length === 1) {
    approvedKpiIds = Object.freeze([...savedIds]);
    kpiResolution = "saved";
  }

  const linked = object && object.lifecycleStatus === "ACTIVE"
    ? unique([...(object.datasetIds ?? []), ...object.sourceLinks.map((link) => link.datasetId)])
    : [];
  const selected = input.dataObjectId?.startsWith("csv:") ? [input.dataObjectId] : [];
  let datasetIds: readonly string[] = [];
  if (input.explicitDatasetIds.length > 0 && selected.length > 0 && input.explicitDatasetIds.some((id) => !selected.includes(id))) {
    limitations.push("conflicting-dataset");
  } else if (input.explicitDatasetIds.length > 0) {
    datasetIds = unique(input.explicitDatasetIds);
  } else if (selected.length === 1) {
    datasetIds = selected;
  } else if (linked.length === 1) {
    datasetIds = linked;
  } else if (linked.length > 1) {
    limitations.push("ambiguous-dataset");
  } else {
    limitations.push("missing-dataset");
  }

  const authorized = input.deckId ? new Set(listManagerDeckDatasetIds(input.workspaceId, input.deckId)) : null;
  if (datasetIds.length > 0 && !input.deckId) limitations.push("deck-context-required");
  if (authorized) {
    for (const datasetId of datasetIds) {
      if (!authorized.has(datasetId)) limitations.push("unauthorized-dataset");
    }
  }
  const readable = datasetIds.length === 1 && input.deckId && authorized?.has(datasetIds[0]!) && !limitations.includes("conflicting-dataset")
    ? datasetIds[0]!
    : null;

  const base = {
    capabilityId: input.capabilityId,
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    canonicalObjectId: object?.canonicalObjectId ?? null,
    dataObjectId: input.dataObjectId,
    approvedKpiIds,
    kpiResolution,
    requestedTimeScope: requestedTime(input.utterance, input.selectedPeriod ?? null),
    historicalSeriesAuthority: false as const,
    rowIdentityStableAcrossReplacement: false as const,
    engineImplemented: false as const,
    executionEligible: false as const,
    analysisExecuted: false as const,
    findings: Object.freeze([]) as readonly [],
  };

  if (input.capabilityId === "NexoSync") {
    return finish(base, null, [], [], [...limitations, "synchronization-not-enabled", "external-source-configuration-missing"], "not-applicable");
  }
  if (input.capabilityId === "NexoCause") {
    return finish(base, null, [], [], [...limitations, "investigation-lifecycle-separate"], "not-applicable");
  }
  if (!readable) {
    return finish(base, null, [], [], limitations, limitations.includes("unauthorized-dataset") || limitations.includes("stale-object") ? "invalid" : "incomplete");
  }

  const imported = getCsvRealDataImport(input.workspaceId, readable);
  if (!imported || imported.workspaceId !== input.workspaceId) {
    return finish(base, null, [], [], [...limitations, "unknown-dataset"], "invalid");
  }
  return inspectDataset(base, imported, object?.lifecycleStatus === "ACTIVE" ? object.sourceLinks.filter((link) => link.datasetId === readable).map((link) => link.sourceKey) : [], limitations, input.utterance);
}

function finish(
  base: EvidenceBase,
  imported: CsvCommittedImport | null,
  confirmedInputs: readonly NexoFamilyConfirmedInput[],
  recordIds: readonly string[],
  limitations: readonly string[],
  evidenceStatus: NexoFamilyEvidenceStatus,
): NexoFamilyEvidenceReadiness {
  const folded = unique(limitations);
  return Object.freeze({
    ...base,
    datasetId: imported?.sourceContextId ?? null,
    importId: imported?.importId ?? null,
    confirmedInputs: Object.freeze(confirmedInputs),
    recordIds: Object.freeze(recordIds),
    provenance: imported ? `${imported.workspaceId}/${imported.sourceContextId}/${imported.importId}` : null,
    availableDateRange: null,
    analyticalDimension: null,
    analyticalMeasure: null,
    analyticalObservations: null,
    evidenceStatus,
    limitations: folded,
  });
}

export function asksHighestDailyTotal(utterance: string): boolean {
  const text = utterance.toLowerCase();
  const cost = /\boperating costs?\b/.test(text);
  const day = /\b(?:daily|on which day|which day)\b/.test(text);
  const highest = /\b(?:highest|maximum)\b/.test(text);
  return cost && day && highest;
}

export function asksDateGroupedComparison(utterance: string): boolean {
  const text = utterance.toLowerCase();
  const date = /\b(?:by date|per date|each date|across dates|daily)\b/.test(text);
  const product = /\bproducts?\b/.test(text);
  return date && !product;
}

function namedDimension(utterance: string): "production.product" | "organization.department" | "both" | "none" {
  const product = /\bproducts?\b/i.test(utterance);
  const department = /\bdepartments?\b/i.test(utterance);
  if (product && department) return "both";
  if (product) return "production.product";
  if (department) return "organization.department";
  return "none";
}

function namedMeasure(utterance: string): "production.defective" | "cost.operating" | "both" | "none" {
  const defect = /\bdefect/i.test(utterance);
  const cost = /\boperating costs?\b/i.test(utterance);
  if (defect && cost) return "both";
  if (defect) return "production.defective";
  if (cost) return "cost.operating";
  return "none";
}

function inspectDataset(
  base: EvidenceBase,
  imported: CsvCommittedImport,
  linkedKeys: readonly string[],
  limitations: string[],
  utterance: string,
): NexoFamilyEvidenceReadiness {
  const inputs: NexoFamilyConfirmedInput[] = [];
  for (const mapping of imported.prepared.mapping.mappings) {
    if (!mapping.confirmed || mapping.ignored || !mapping.targetId) continue;
    const target = targetFor(mapping.targetId);
    if (!target) continue;
    const analytical = csvMappingRole(target);
    if (analytical === "identifier") continue;
    const role = analytical === "temporal" ? "date" as const : analytical === "dimension" ? "dimension" as const : "measure" as const;
    inputs.push(Object.freeze({
      targetId: target.targetId,
      label: target.label,
      sourceColumn: mapping.sourceColumn,
      role,
      aggregation: target.aggregation,
      unit: target.unit,
      additive: analytical === "additive-measure",
    }));
  }
  for (const kpiId of base.approvedKpiIds) {
    const definition = getExecutiveOperationsKpiDefinitions().find((entry) => entry.id === kpiId);
    inputs.push(Object.freeze({
      targetId: kpiId,
      label: definition?.name ?? kpiId,
      sourceColumn: "",
      role: "kpi" as const,
      aggregation: "kpi" as const,
      unit: null,
      additive: false,
    }));
  }

  const dimensions = inputs.filter((entry) => entry.role === "dimension");
  const needsPareto = base.capabilityId === "NexoPareto";
  const needsTime = base.capabilityId === "NexoTime";
  const needsBars = base.capabilityId === "NexoBars";
  let paretoDimension: CsvColumnMapping | null = null;
  let paretoMeasure: CsvColumnMapping | null = null;
  if (needsPareto && (asksHighestDailyTotal(utterance) || asksDateGroupedComparison(utterance))) {
    const dateGrouping = confirmedMapping(imported, DATE_TARGET);
    if (dateGrouping) paretoDimension = dateGrouping;
    else limitations.push("missing-confirmed-dimension");
    const measureName = namedMeasure(utterance);
    const additiveMeasures = inputs.filter((entry) => entry.role === "measure" && entry.additive);
    const selectedMeasureId = measureName === "both" || measureName === "none"
      ? null
      : additiveMeasures.some((entry) => entry.targetId === measureName) ? measureName : null;
    if (measureName === "both") limitations.push("ambiguous-measure");
    else if (selectedMeasureId) paretoMeasure = confirmedMapping(imported, selectedMeasureId);
    else limitations.push("missing-confirmed-measure");
  } else if (needsPareto) {
    const named = namedDimension(utterance);
    const selectedId = named === "both" || named === "none"
      ? null
      : dimensions.some((entry) => entry.targetId === named) ? named : null;
    if (named === "both" || (named === "none" && dimensions.length > 1)) limitations.push("ambiguous-grouping");
    else if (selectedId) paretoDimension = confirmedMapping(imported, selectedId);
    else if (named === "none" && dimensions.length === 1 && dimensions[0]) paretoDimension = confirmedMapping(imported, dimensions[0].targetId);
    else limitations.push("missing-confirmed-dimension");
    const measureName = namedMeasure(utterance);
    const additiveMeasures = inputs.filter((entry) => entry.role === "measure" && entry.additive);
    const selectedMeasureId = measureName === "both" || measureName === "none"
      ? null
      : additiveMeasures.some((entry) => entry.targetId === measureName) ? measureName : null;
    if (measureName === "both" || (measureName === "none" && additiveMeasures.length > 1)) limitations.push("ambiguous-measure");
    else if (selectedMeasureId) paretoMeasure = confirmedMapping(imported, selectedMeasureId);
    else if (measureName === "none" && additiveMeasures.length === 1 && additiveMeasures[0]) paretoMeasure = confirmedMapping(imported, additiveMeasures[0].targetId);
    else limitations.push("missing-confirmed-measure");
  } else if (dimensions.length > 1) {
    limitations.push("ambiguous-grouping");
  }
  const product = dimensions.length === 1 && dimensions[0]?.targetId === PRODUCT_TARGET
    ? confirmedMapping(imported, PRODUCT_TARGET)
    : null;
  const defective = confirmedMapping(imported, DEFECTIVE_TARGET);
  const date = confirmedMapping(imported, DATE_TARGET);
  const selectedMeasureTarget = paretoMeasure?.targetId ? targetFor(paretoMeasure.targetId) : null;
  const measureTargets = selectedMeasureTarget
    ? inputs.filter((entry) => entry.role === "measure" && entry.targetId === selectedMeasureTarget.targetId)
    : inputs.filter((entry) => entry.role === "measure");
  if (!selectedMeasureTarget) {
    const defectiveTarget = defective ? targetFor(DEFECTIVE_TARGET) : null;
    if (defectiveTarget && !additive(defectiveTarget)) limitations.push("nonadditive-measure");
  }
  const units = unique(measureTargets.map((entry) => entry.unit ?? ""));
  if (measureTargets.some((entry) => !entry.additive)) limitations.push("nonadditive-measure");
  if (units.filter((unit) => unit.length > 0).length > 1) limitations.push("incompatible-units");
  if (measureTargets.some((entry) => entry.unit == null)) limitations.push("unit-unknown");

  const dates: string[] = [];
  const recordIds: string[] = [];
  let invalidNumber = false;
  let missingValue = false;
  let negative = false;
  let invalidDate = false;
  const scope = base.requestedTimeScope;
  if (scope === "relative-unresolved") limitations.push("requested-time-unresolved");
  const scopeColumn = needsPareto ? paretoDimension : product;
  const rows = imported.prepared.parse.records.filter((record) => {
    if (!scopeColumn || linkedKeys.length === 0) return true;
    const raw = record.values[scopeColumn.columnIndex];
    return linkedKeys.includes(typeof raw === "string" ? raw.trim() : "");
  });
  if (scopeColumn && linkedKeys.length > 0 && rows.length === 0) limitations.push("no-linked-rows");
  const observations: NexoParetoObservation[] = [];
  let missingGroup = false;
  for (const record of rows) {
    if (date) {
      const parsed = isoDate(record.values[date.columnIndex]);
      if (record.values[date.columnIndex] != null && record.values[date.columnIndex] !== "" && !parsed) invalidDate = true;
      if (parsed) dates.push(parsed);
      if (scope && typeof scope === "object" && parsed && (parsed < scope.from || parsed > scope.to)) continue;
    }
    const measured = needsPareto ? paretoMeasure : defective;
    if (measured) {
      const raw = record.values[measured.columnIndex];
      if (raw == null || raw === "") {
        missingValue = true;
        continue;
      }
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        invalidNumber = true;
        continue;
      }
      if (raw < 0) negative = true;
      if (needsPareto && paretoDimension) {
        const groupRaw = record.values[paretoDimension.columnIndex];
        const group = typeof groupRaw === "string" ? groupRaw.trim() : "";
        if (!group) missingGroup = true;
        else observations.push(Object.freeze({ group, value: raw, recordId: record.recordId }));
      }
    }
    recordIds.push(record.recordId);
  }
  if (missingGroup) limitations.push("missing-dimension-value");
  if (missingValue) limitations.push("missing-values");
  if (invalidNumber) limitations.push("invalid-number");
  if (negative) limitations.push("negative-measure");
  if (invalidDate) limitations.push("invalid-date");
  const available = dates.length > 0
    ? Object.freeze({ from: [...dates].sort()[0]!, to: [...dates].sort()[dates.length - 1]! })
    : null;
  if (scope && typeof scope === "object" && available && (scope.from > available.to || scope.to < available.from)) {
    limitations.push("outside-time-coverage");
  }
  if (imported.prepared.parse.records.length === 0) limitations.push("empty-dataset");

  if (needsBars) {
    if (!product) limitations.push("missing-confirmed-dimension");
    if (!defective) limitations.push("missing-confirmed-measure");
  }
  if (needsTime) limitations.push("historical-series-authority-missing");
  if (!needsPareto && !needsTime && !needsBars && base.capabilityId !== "NexoChart") {
    limitations.push("capability-model-missing");
  }
  if (base.capabilityId === "NexoChart" && inputs.filter((entry) => entry.role === "measure" || entry.role === "dimension").length === 0) {
    limitations.push("missing-presentation-evidence");
  }

  const blocking = limitations.some((item) =>
    item === "missing-confirmed-dimension" ||
    item === "ambiguous-grouping" ||
    item === "ambiguous-measure" ||
    item === "missing-dimension-value" ||
    item === "missing-confirmed-measure" ||
    item === "requested-time-unresolved" ||
    item === "missing-values" ||
    item === "invalid-number" ||
    item === "invalid-date" ||
    item === "negative-measure" ||
    item === "nonadditive-measure" ||
    item === "incompatible-units" ||
    item === "empty-dataset" ||
    item === "no-linked-rows" ||
    item === "outside-time-coverage" ||
    item === "historical-series-authority-missing" ||
    item === "capability-model-missing" ||
    item === "missing-presentation-evidence" ||
    item === "stale-object" ||
    item === "unauthorized-dataset");
  const evidenceStatus: NexoFamilyEvidenceStatus = blocking
    ? limitations.some((item) => item === "invalid-number" || item === "invalid-date" || item === "negative-measure" || item === "incompatible-units" || item === "nonadditive-measure")
      ? "invalid"
      : "incomplete"
    : "sufficient";
  const usable = evidenceStatus === "sufficient" && needsPareto && paretoDimension?.targetId && paretoMeasure?.targetId && !missingGroup;
  const dimensionTarget = usable && paretoDimension?.targetId ? targetFor(paretoDimension.targetId) : null;
  const measureTarget = usable && paretoMeasure?.targetId ? targetFor(paretoMeasure.targetId) : null;
  const result = finish(base, imported, inputs, evidenceStatus === "sufficient" ? recordIds : [], limitations, evidenceStatus);
  return Object.freeze({
    ...result,
    availableDateRange: available,
    analyticalDimension: dimensionTarget ? Object.freeze({ targetId: dimensionTarget.targetId, label: dimensionTarget.label }) : null,
    analyticalMeasure: measureTarget ? Object.freeze({ targetId: measureTarget.targetId, label: measureTarget.label, unit: measureTarget.unit, additive: true as const }) : null,
    analyticalObservations: usable ? Object.freeze(observations) : null,
  });
}
