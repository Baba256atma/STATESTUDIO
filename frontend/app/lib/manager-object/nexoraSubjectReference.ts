/**
 * NUA-2 — one subject reference shared by Stage, Advisor, and Director.
 * Reads the canonical Object registry, committed sources, and the decision
 * domain. It does not store a second context or approve anything.
 */
import type { NexoraConversationalSubjectRecord } from "@/app/lib/conversational-control/conversationalContext.ts";
import type { NexoraDecisionTheatreDataObject } from "@/app/lib/decision-theatre/nexoraDecisionTheatreDataObjectProjection.ts";
import { listCsvRealDataImports } from "@/app/lib/data-reality/csvRealDataImportStore.ts";
import { listManagerDeckDatasetIds } from "@/app/lib/deck/nexoraDeckDatasetReferenceAuthority.ts";
import {
  adviseCanonicalObjectResponsibility,
  assessCanonicalObjectKpi,
  readWorkspaceProductionMetricEvidence,
  type ResponsibilityKpiSuggestion,
} from "@/app/lib/data-reality/canonicalObjectKpiGuidance.ts";
import { CSV_MAPPING_TARGETS } from "@/app/lib/data-reality/csvRealDataVerticalSlice.ts";
import { requestedAccountsPayableKpiId } from "@/app/lib/data-reality/accountsPayableKpiFormula.ts";
import { getExecutiveOperationsKpiDefinitions } from "@/app/lib/data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  getDecisionScenario,
  getManagerDecision,
  listDecisionGoals,
  listExecutionPlans,
} from "@/app/lib/scene-org/canonicalDecisionDomain.ts";
import { nexoCauseEvidenceQuestion, nexoCauseShowQuestion } from "@/app/lib/manager-object/nexoraAdvisorDataInquiry.ts";
import { recognizesNexoFamilyAdvisorInquiry } from "@/app/lib/nexo-family/nexoFamilyAdvisorRoute.ts";
import { formatAdvisorObservation } from "@/app/lib/nex-mvp/nexoraAdvisorManagementContext.ts";
import { listActiveDeckGoalKpiRelationships } from "@/app/lib/scene-org/deckGoalKpiRelationship.ts";
import { getCanonicalObjectKpiSelection } from "@/app/lib/scene-org/canonicalObjectKpiSelection.ts";
import { getCanonicalProblem, getProblemRelationships, listProblemsForObject } from "@/app/lib/scene-org/problemManagement.ts";
import {
  getCanonicalObject,
  listCanonicalObjects,
  type CanonicalOrganizationalObject,
} from "@/app/lib/scene-org/canonicalObjectRegistry.ts";
import {
  answerAdvisorDataInquiry,
  classifyAdvisorDataConversation,
  emptyAdvisorDataDialogue,
  type AdvisorDataInquiryAnswer,
} from "./nexoraAdvisorDataInquiry.ts";

export type NexoraRuntimeSubjectKind =
  | "organizational-object"
  | "data-source"
  | "management-subject"
  | "kpi"
  | "scenario"
  | "decision";

export type NexoraRuntimeSubjectReference = Readonly<{
  workspaceId: string;
  deckId?: string | null;
  kind: NexoraRuntimeSubjectKind;
  canonicalObjectId?: string | null;
  sourceId?: string | null;
  label: string;
  intent?: "explain" | "show" | "kpis" | null;
  period?: Readonly<{ from: string; to: string }> | null;
}>;

type TurnInput = Readonly<{
  utterance: string;
  advisorDataWorkspaceId?: string | null;
  runtimeWorkspace: string;
  focusedSubjectId?: string | null;
  activeObjectId?: string | null;
  subjectReference?: NexoraRuntimeSubjectReference | null;
}>;

function workspaceOf(input: TurnInput): string {
  return input.advisorDataWorkspaceId || input.runtimeWorkspace;
}

function activeObjects(workspaceId: string): readonly CanonicalOrganizationalObject[] {
  return listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE");
}

function escapeName(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function nameInUtterance(utterance: string, name: string): boolean {
  return new RegExp(`\\b${escapeName(name)}\\b`, "i").test(utterance);
}

function namedObjects(utterance: string, objects: readonly CanonicalOrganizationalObject[]) {
  const hits = objects.filter((object) => nameInUtterance(utterance, object.displayName));
  return hits.filter((object) => !hits.some((other) =>
    other.canonicalObjectId !== object.canonicalObjectId
    && other.displayName.length > object.displayName.length
    && nameInUtterance(other.displayName, object.displayName)
    && nameInUtterance(utterance, other.displayName)));
}

function showRequest(utterance: string): boolean {
  return /^\s*(?:please\s+)?show\b/i.test(utterance) && !/\bexplain\b/i.test(utterance);
}

function kpiRequest(utterance: string): boolean {
  return /\bkpis?\b/i.test(utterance);
}

function explainRequest(utterance: string): boolean {
  return /\bexplain\b/i.test(utterance);
}

function responsibilityRequest(utterance: string): boolean {
  return /\bresponsib/i.test(utterance);
}

function evidenceRequest(utterance: string): boolean {
  return /\b(?:data|evidence|sources?|supports?|links?)\b/i.test(utterance);
}

function pronounRequest(utterance: string): boolean {
  return /\b(?:it|its|this object|that object)\b/i.test(utterance);
}

function unavailable(label: string): string {
  return `${label} is no longer available in this Workspace, so I will not reuse that reference.`;
}

function kpiName(kpiId: string): string {
  return getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === kpiId)?.name ?? kpiId;
}

function approvedIds(object: CanonicalOrganizationalObject): readonly string[] | null {
  return getCanonicalObjectKpiSelection(object.workspaceId, object.canonicalObjectId)?.kpiIds ?? null;
}

function guidanceFor(object: CanonicalOrganizationalObject) {
  return adviseCanonicalObjectResponsibility({
    canonicalObjectId: object.canonicalObjectId,
    displayName: object.displayName,
    objectType: object.objectType,
    responsibility: object.responsibility,
    evidence: readWorkspaceProductionMetricEvidence(object.workspaceId),
  });
}

function responsibilityText(object: CanonicalOrganizationalObject): string {
  const responsibility = object.responsibility?.trim();
  return responsibility
    ? `Responsibility for ${object.displayName}: ${responsibility}.`
    : `No responsibility is saved for ${object.displayName}.`;
}

function kpiText(object: CanonicalOrganizationalObject): string {
  const selection = approvedIds(object);
  if (!selection) {
    return `KPI selection for ${object.displayName} has not been reviewed. I did not treat any KPI as approved.`;
  }
  if (selection.length === 0) {
    return `${object.displayName} has a reviewed KPI selection with no KPIs approved.`;
  }
  return `Approved KPIs for ${object.displayName}: ${selection.map(kpiName).join(", ")}.`;
}

function readinessText(name: string, readiness: ResponsibilityKpiSuggestion["readiness"], gaps: readonly string[] = []): string {
  if (readiness === "ready") {
    return `${name} is approved and ready for calculation from confirmed evidence.`;
  }
  if (readiness === "awaiting-confirmation") {
    return `${name} is approved and awaiting confirmation.`;
  }
  if (readiness === "missing") {
    return `${name} is approved and awaiting data.`;
  }
  if (readiness === "broader-scope") {
    return `${name} is approved, but the evidence is not linked to this Object.`;
  }
  const gap = gaps.length > 0 ? ` ${gaps.join(", ")} ${gaps.length === 1 ? "is" : "are"} incomplete or ambiguous.` : "";
  return `${name} is approved and the linked inputs did not produce a calculation.${gap}`;
}

function approvedAssessments(object: CanonicalOrganizationalObject) {
  const selection = approvedIds(object);
  const evidence = readWorkspaceProductionMetricEvidence(object.workspaceId);
  return (selection ?? []).map((kpiId) => assessCanonicalObjectKpi({
    canonicalObjectId: object.canonicalObjectId,
    kpiId,
    evidence,
  })).filter((entry): entry is NonNullable<typeof entry> => entry != null);
}

function fieldText(object: CanonicalOrganizationalObject): string {
  const imports = listCsvRealDataImports(object.workspaceId).filter((item) => item.prepared.ready);
  const linkedIds = new Set(object.sourceLinks.map((link) => link.datasetId));
  const linked = imports.filter((item) => linkedIds.has(item.sourceContextId) || linkedIds.has(item.prepared.handoff?.dataset.id ?? ""));
  const files = linked.length > 0 ? linked : imports;
  if (files.length === 0) return `No committed source is available for ${object.displayName}.`;
  const lines = files.map((item) => {
    const names = item.prepared.mapping.mappings
      .filter((mapping) => mapping.confirmed && !mapping.ignored)
      .map((mapping) => CSV_MAPPING_TARGETS.find((target) => target.targetId === mapping.targetId)?.label ?? mapping.sourceColumn);
    return `${item.prepared.fileName}: ${names.join(", ") || "no confirmed fields"}.`;
  });
  const scope = linked.length > 0
    ? `Confirmed fields on the sources linked to ${object.displayName}.`
    : `These confirmed fields are not linked to ${object.displayName}.`;
  return `${scope} ${lines.join(" ")}`;
}

function recordText(object: CanonicalOrganizationalObject): string {
  if (object.sourceLinks.length === 0) {
    return `No source record is confirmed as belonging to ${object.displayName}.`;
  }
  const records = object.sourceLinks.map((link) => link.sourceKey).join(", ");
  return `Source records confirmed for ${object.displayName}: ${records}.`;
}

function relevanceText(object: CanonicalOrganizationalObject): string {
  const suggestion = guidanceFor(object).suggestions.find((entry) => entry.kpiId === "kpi.production.plan-attainment");
  if (!suggestion) {
    return `The saved responsibility does not identify Production Plan Attainment. ${kpiText(object)}`;
  }
  return suggestion.explanation;
}

function missingText(object: CanonicalOrganizationalObject): string {
  const assessments = approvedAssessments(object);
  if (approvedIds(object) == null) return kpiText(object);
  if (assessments.length === 0) return `${kpiText(object)} ${linkText(object)}`;
  return assessments.map((assessment) => {
    if (assessment.readiness === "ready") return `${assessment.name} has the confirmed inputs it requires.`;
    if (assessment.missing.length > 0) return `${assessment.name} is still missing ${assessment.missing.join(", ")}.`;
    if (assessment.gaps.length > 0) return `${assessment.name} is still missing a complete ${assessment.gaps.join(", ")} total for the linked records.`;
    if (assessment.readiness === "broader-scope") return `${assessment.name} still needs a confirmed Object link for ${assessment.broader.join(", ")}.`;
    if (assessment.awaiting.length > 0) return `${assessment.name} is still waiting for confirmation of ${assessment.awaiting.join(", ")}.`;
    return `${assessment.name} is not ready to calculate.`;
  }).join(" ");
}

function readyText(object: CanonicalOrganizationalObject): string {
  const selection = approvedIds(object);
  if (selection == null || selection.length === 0) return kpiText(object);
  const assessments = approvedAssessments(object);
  if (assessments.length === 0) return `${kpiText(object)} This evidence check does not cover the approved KPIs.`;
  return assessments.map((assessment) => readinessText(assessment.name, assessment.readiness, assessment.gaps)).join(" ");
}

function linkText(object: CanonicalOrganizationalObject): string {
  if (object.sourceLinks.length === 0) {
    return `No confirmed source link is saved for ${object.displayName}.`;
  }
  const links = object.sourceLinks.map((link) => link.sourceKey).join(", ");
  return `Confirmed source links for ${object.displayName}: ${links}.`;
}

function evidenceText(object: CanonicalOrganizationalObject): string {
  const selection = approvedIds(object);
  const selectionLine = selection == null
    ? "KPI selection has not been reviewed, so no KPI is treated as ready, awaiting data, or approved."
    : selection.length === 0
      ? "No KPI is approved, so none is ready for calculation or awaiting data."
      : readyText(object);
  return `${linkText(object)} ${fieldText(object)} ${selectionLine}`;
}

function explainObject(object: CanonicalOrganizationalObject): string {
  const selection = approvedIds(object);
  const guidance = guidanceFor(object);
  const approved = new Set(selection ?? []);
  const suggested = guidance.suggestions.filter((suggestion) => !approved.has(suggestion.kpiId));
  const covered = guidance.suggestions.filter((suggestion) => approved.has(suggestion.kpiId));
  const parts = [
    `${object.displayName} is a ${object.objectType} Object in this Workspace.`,
    responsibilityText(object),
    kpiText(object),
  ];
  if (suggested.length > 0) {
    parts.push(`Suggested by Advisor and not approved: ${suggested.map((suggestion) => suggestion.name).join(", ")}.`);
  }
  parts.push(linkText(object));
  parts.push(...covered.map((suggestion) => readinessText(suggestion.name, suggestion.readiness)));
  return parts.join(" ");
}

function knowledgeRequest(utterance: string): "relevance" | "ready" | "missing" | "fields" | "records" | null {
  if (/\bwhy\b/i.test(utterance) && /\b(relevant|plan attainment|responsibility)\b/i.test(utterance)) return "relevance";
  if (/\bready\b/i.test(utterance)) return "ready";
  if (/\bmissing\b/i.test(utterance)) return "missing";
  if (/\bfields?\b/i.test(utterance)) return "fields";
  if (/\b(records?|belong)\b/i.test(utterance)) return "records";
  return null;
}

function observationWords(name: string): string[] {
  return name.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 2 && !["the", "and", "for", "with"].includes(token));
}

function rankedAssessments(object: CanonicalOrganizationalObject) {
  return approvedAssessments(object).map((assessment) => {
    const words = observationWords(assessment.name);
    return { assessment, words };
  });
}

function wordOverlaps(text: string, word: string): boolean {
  if (text.includes(word)) return true;
  const stem = word.replace(/(?:ies|es|s|y)$/i, "");
  return stem.length >= 4 && text.includes(stem);
}

function matchedAssessments(object: CanonicalOrganizationalObject, utterance: string) {
  const text = utterance.toLowerCase();
  const ranked = rankedAssessments(object).map((entry) => ({
    ...entry,
    score: entry.words.filter((word) => wordOverlaps(text, word)).length,
  })).filter((entry) => entry.score > 0);
  const best = Math.max(0, ...ranked.map((entry) => entry.score));
  return ranked.filter((entry) => entry.score === best);
}

function sourceFileName(workspaceId: string, sourceId: string | null): string | null {
  if (!sourceId) return null;
  return listCsvRealDataImports(workspaceId).find((source) => source.sourceContextId === sourceId)?.prepared.fileName ?? null;
}

function currentPeriodKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function requestedPeriod(utterance: string, now = new Date()): string | null {
  const named = utterance.match(/\b(20\d{2})-(\d{2})\b/);
  if (named) return `${named[1]}-${named[2]}`;
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  const month = months.findIndex((name) => utterance.toLowerCase().includes(name));
  const year = utterance.match(/\b(20\d{2})\b/);
  if (month >= 0) return `${year?.[1] ?? now.getFullYear()}-${String(month + 1).padStart(2, "0")}`;
  if (/\bthis week\b|\btoday\b|\blast month\b/i.test(utterance)) {
    const cursor = new Date(now);
    if (/\blast month\b/i.test(utterance)) cursor.setMonth(cursor.getMonth() - 1);
    return currentPeriodKey(cursor);
  }
  return null;
}

function observationSentence(object: CanonicalOrganizationalObject, assessment: ReturnType<typeof approvedAssessments>[number], utterance: string): string {
  const shown = formatAdvisorObservation(assessment.value, assessment.unit);
  const file = sourceFileName(object.workspaceId, assessment.contributingDatasetId);
  const period = assessment.reportingMonth;
  const asksCurrent = /\b(current|latest|this week|today|now)\b/i.test(utterance);
  const askedPeriod = requestedPeriod(utterance);
  const periodLabel = period ? ` for ${period}` : "";
  const sourceLabel = file ? ` Source ${file}.` : "";
  if (assessment.value == null || !Number.isFinite(assessment.value)) {
    const reason = assessment.missing.length > 0
      ? assessment.missing.join(", ")
      : assessment.gaps.length > 0
        ? assessment.gaps.join(", ")
        : assessment.readiness;
    return `${assessment.name} is ${shown}. ${reason}. No other measurement was substituted.`;
  }
  if (askedPeriod && period && askedPeriod !== period) {
    return `No ${assessment.name} observation is available for ${askedPeriod}. The latest available observation is ${shown}${periodLabel}.${sourceLabel}`;
  }
  if (asksCurrent && period && period !== currentPeriodKey()) {
    return `The latest available ${assessment.name} is ${shown}${periodLabel}. No current-period observation is available.${sourceLabel}`;
  }
  if (/\bhow many\b/i.test(utterance) && assessment.unit === "%") {
    return `The approved ${assessment.name} observation is ${shown}${periodLabel}. A separate count is not stored with this observation.${sourceLabel}`;
  }
  return `The approved ${assessment.name} observation is ${shown}${periodLabel}.${sourceLabel}`;
}

function goalSentence(object: CanonicalOrganizationalObject, deckId: string | null): string {
  if (!deckId) return "A Deck is required before a Goal relationship can be read.";
  const links = listActiveDeckGoalKpiRelationships({
    workspaceId: object.workspaceId,
    deckId,
    canonicalObjectId: object.canonicalObjectId,
  });
  if (links.length === 0) return `No approved Goal relationship is saved for ${object.displayName}.`;
  const goals = listDecisionGoals(object.workspaceId, deckId);
  const lines = links.map((link) => {
    const goal = goals.find((entry) => entry.goalId === link.goalId);
    const kpi = kpiName(link.kpiId);
    const title = (goal?.name ?? link.goalId).replace(/[.]+$/, "");
    return `${title} is an approved Goal for ${kpi}.`;
  });
  return lines.join(" ");
}

function problemSentence(object: CanonicalOrganizationalObject, deckId: string | null): string {
  if (!deckId) return "A Deck is required before a Problem relationship can be read.";
  const listed = listProblemsForObject(object.workspaceId, deckId, object.canonicalObjectId);
  if (!listed.ok || listed.value.length === 0) return `No active Problem relationship is saved for ${object.displayName}.`;
  return listed.value.map((hit) => {
    const problem = getCanonicalProblem(object.workspaceId, deckId, hit.problemId);
    if (!problem.ok) return `${hit.problemId} is ${hit.problemStatus}.`;
    const relations = getProblemRelationships(object.workspaceId, deckId, hit.problemId);
    const kpi = relations.ok
      ? relations.value.kpiContexts.filter((entry) => entry.validity === "active").map((entry) => `${kpiName(entry.relationship.kpiId)}${entry.relationship.period ? ` for ${entry.relationship.period}` : ""}`)
      : [];
    const kpiLine = kpi.length > 0
      ? ` It is linked to ${kpi.join(", ")}, but that link does not store the current Object measurement.`
      : " No KPI measurement is stored on the Problem.";
    const label = problem.value.title ?? "This Problem";
    return `${label} is ${problem.value.status}. ${problem.value.statement}${kpiLine}`;
  }).join(" ");
}

export function managementObservationIntent(utterance: string): boolean {
  if (recognizesNexoFamilyAdvisorInquiry(utterance)) return false;
  return /\b(rate|percent|percentage|value|indicator|kpi|observation|performance|deliver\w*|costs?|period|goal|problems?|evidence|missing|unknown|supports|source file)\b/i.test(utterance)
    || (/\bdata source\b/i.test(utterance) && /\b(this|that|indicator|kpi|result|measurement|support)\b/i.test(utterance));
}

function asksToChooseDataset(utterance: string): boolean {
  return /\b(which|what)\b/i.test(utterance)
    && /\b(data source|dataset|file|csv)\b/i.test(utterance)
    && /\b(review|use|select|choose|should)\b/i.test(utterance)
    && !/\b(indicator|kpi|result|measurement|supports|where did)\b/i.test(utterance);
}

function managementReply(object: CanonicalOrganizationalObject, utterance: string, deckId: string | null): string | null {
  if (asksToChooseDataset(utterance)) return null;
  if (knowledgeRequest(utterance) != null) return null;
  if (evidenceRequest(utterance) && /\bkpis?\b/i.test(utterance)) return null;
  if (/\bshould i create\b/i.test(utterance) && /\bproblem\b/i.test(utterance)) {
    return "I will not create a Problem from this question. Creating a Problem needs a separate manager approval.";
  }
  if (/\bgoal\b/i.test(utterance)) return goalSentence(object, deckId);
  if (/\bproblems?\b/i.test(utterance)) return problemSentence(object, deckId);
  if (!managementObservationIntent(utterance) && !/\b(file|source|period|unknown|missing)\b/i.test(utterance)) return null;
  const matches = matchedAssessments(object, utterance);
  if (matches.length > 1) {
    return `More than one approved indicator could answer that. Which indicator should I use: ${matches.map((entry) => entry.assessment.name).join(", ")}?`;
  }
  if (matches.length === 1) {
    const assessment = matches[0]!.assessment;
    if (/\b(file|source|supports|where did)\b/i.test(utterance)) {
      const file = sourceFileName(object.workspaceId, assessment.contributingDatasetId);
      return file
        ? `${assessment.name} is supported by ${file}.`
        : `${assessment.name} does not have a contributing source.`;
    }
    if (/\bperiod\b/i.test(utterance)) {
      return assessment.reportingMonth
        ? `${assessment.name} is reported for ${assessment.reportingMonth}.`
        : `${assessment.name} does not have a reporting period on this observation.`;
    }
    return observationSentence(object, assessment, utterance);
  }
  const approved = rankedAssessments(object);
  const ready = approved.filter((entry) => entry.assessment.value != null && Number.isFinite(entry.assessment.value));
  if (/\b(file|source|supports|where did|period)\b/i.test(utterance) && ready.length === 1) {
    const assessment = ready[0]!.assessment;
    if (/\bperiod\b/i.test(utterance)) {
      return assessment.reportingMonth
        ? `${assessment.name} is reported for ${assessment.reportingMonth}.`
        : `${assessment.name} does not have a reporting period on this observation.`;
    }
    const file = sourceFileName(object.workspaceId, assessment.contributingDatasetId);
    return file ? `${assessment.name} is supported by ${file}.` : `${assessment.name} does not have a contributing source.`;
  }
  if (/\b(this indicator|this kpi|its value|the value)\b/i.test(utterance) && approved.length !== 1) {
    return approved.length === 0
      ? `No KPI is approved for ${object.displayName}.`
      : `More than one indicator is approved. Which indicator should I use: ${approved.map((entry) => entry.assessment.name).join(", ")}?`;
  }
  if (approved.length === 1 && /\b(value|indicator|kpi|rate|observation|performance|deliver\w*|costs?)\b/i.test(utterance)) {
    return observationSentence(object, approved[0]!.assessment, utterance);
  }
  if (managementObservationIntent(utterance) && approved.length > 1) {
    return `More than one indicator is approved. Which indicator should I use: ${approved.map((entry) => entry.assessment.name).join(", ")}?`;
  }
  if (managementObservationIntent(utterance) && approved.length === 0) {
    return `No KPI is approved for ${object.displayName}.`;
  }
  return null;
}

function objectAnswer(object: CanonicalOrganizationalObject, utterance: string, deckId: string | null = null): string {
  const management = managementReply(object, utterance, deckId);
  if (management) return management;
  const knowledge = knowledgeRequest(utterance);
  if (knowledge === "relevance") return relevanceText(object);
  if (knowledge === "ready") return readyText(object);
  if (knowledge === "missing") return missingText(object);
  if (knowledge === "fields") return fieldText(object);
  if (knowledge === "records") return recordText(object);
  if (evidenceRequest(utterance)) return evidenceText(object);
  if (responsibilityRequest(utterance) && !kpiRequest(utterance)) return responsibilityText(object);
  if (kpiRequest(utterance) && !explainRequest(utterance)) return kpiText(object);
  return explainObject(object);
}

function reply(text: string, dialogue = emptyAdvisorDataDialogue): AdvisorDataInquiryAnswer {
  return Object.freeze({
    text,
    dialogue,
    clarification: null,
    mutatesStage: false,
    mutatesDataReality: false,
  });
}

function sourceFieldAnswer(workspaceId: string, sourceId: string, label: string): string {
  const source = listCsvRealDataImports(workspaceId).find((item) => item.sourceContextId === sourceId);
  if (!source) return unavailable(label);
  const names = source.prepared.mapping.mappings
    .filter((mapping) => mapping.confirmed && !mapping.ignored)
    .map((mapping) => CSV_MAPPING_TARGETS.find((target) => target.targetId === mapping.targetId)?.label ?? mapping.sourceColumn);
  return `Confirmed fields in ${source.prepared.fileName}: ${names.join(", ") || "none"}.`;
}

export function followUpSubjectReference(input: Readonly<{
  utterance: string;
  remembered: NexoraRuntimeSubjectReference | null;
  workspaceId: string;
  deckId?: string | null;
}>): NexoraRuntimeSubjectReference | null {
  const remembered = input.remembered;
  if (!remembered || remembered.workspaceId !== input.workspaceId) return null;
  const utterance = input.utterance;
  const sourceFollowUp = remembered.kind === "data-source" && (
    /\b(?:this|that) source\b/i.test(utterance) ||
    (knowledgeRequest(utterance) === "fields" && /\bsource\b/i.test(utterance))
  );
  if (!sourceFollowUp && !pronounRequest(utterance)) return null;
  if (remembered.kind === "data-source") {
    const sourceId = remembered.sourceId;
    if (!sourceId || !listCsvRealDataImports(input.workspaceId).some((item) => item.sourceContextId === sourceId)) return null;
    if (input.deckId && !listManagerDeckDatasetIds(input.workspaceId, input.deckId).includes(sourceId)) return null;
    return remembered;
  }
  if (remembered.deckId && input.deckId && remembered.deckId !== input.deckId) return null;
  return decisionAlive(remembered) || remembered.kind === "organizational-object" ? remembered : null;
}

function sourceAnswer(workspaceId: string, sourceId: string, label: string): AdvisorDataInquiryAnswer | null {
  const source = listCsvRealDataImports(workspaceId).find((item) => item.sourceContextId === sourceId);
  if (!source) return reply(unavailable(label));
  return answerAdvisorDataInquiry({
    workspaceId,
    utterance: `Explain ${source.prepared.fileName}.`,
    dialogue: Object.freeze({
      sourceContextId: source.sourceContextId,
      fieldColumn: null,
      listedSourceContextIds: Object.freeze([source.sourceContextId]),
    }),
    focusedObjectLabel: source.prepared.fileName,
    selectedPeriod: null,
  });
}

function decisionAlive(reference: NexoraRuntimeSubjectReference): boolean {
  const id = reference.sourceId ?? reference.canonicalObjectId;
  if (!id) return false;
  if (reference.kind === "decision") return getManagerDecision(reference.workspaceId, id) != null;
  if (reference.kind === "scenario") return getDecisionScenario(reference.workspaceId, id) != null;
  if (reference.kind === "management-subject" && reference.deckId) {
    return listDecisionGoals(reference.workspaceId, reference.deckId).some((goal) => goal.goalId === id)
      || listExecutionPlans(reference.workspaceId, reference.deckId).some((plan) => plan.planId === id);
  }
  return false;
}

function referenceAnswer(reference: NexoraRuntimeSubjectReference, workspaceId: string, utterance: string): AdvisorDataInquiryAnswer {
  if (reference.workspaceId !== workspaceId) return reply(unavailable(reference.label));
  if (showRequest(utterance)) return reply("");
  if (reference.kind === "organizational-object") {
    const object = reference.canonicalObjectId
      ? activeObjects(workspaceId).find((item) => item.canonicalObjectId === reference.canonicalObjectId) ?? null
      : null;
    if (!object) return reply(unavailable(reference.label));
    return reply(objectAnswer(object, utterance, reference.deckId ?? null));
  }
  if (reference.kind === "data-source") {
    const sourceId = reference.sourceId;
    if (!sourceId) return reply(unavailable(reference.label));
    if (knowledgeRequest(utterance) === "fields" || /\b(?:this|that) source\b/i.test(utterance)) {
      return reply(sourceFieldAnswer(workspaceId, sourceId, reference.label));
    }
    return sourceAnswer(workspaceId, sourceId, reference.label) ?? reply(unavailable(reference.label));
  }
  if (reference.kind === "kpi") return reply(unavailable(reference.label));
  if (!decisionAlive(reference)) return reply(unavailable(reference.label));
  const kind = reference.kind === "scenario" ? "scenario" : reference.kind === "decision" ? "decision" : "management subject";
  return reply(`${reference.label} is a ${kind} in this Workspace.`);
}

export function subjectReferenceFromStageParticipant(
  dataObject: NexoraDecisionTheatreDataObject,
): NexoraRuntimeSubjectReference {
  if (dataObject.sourceType === "organizational-object") {
    return Object.freeze({
      workspaceId: dataObject.workspaceId,
      deckId: dataObject.organizational?.deckIds[0] ?? null,
      kind: "organizational-object",
      canonicalObjectId: dataObject.id,
      sourceId: null,
      label: dataObject.label,
      intent: "explain",
    });
  }
  if (dataObject.sourceType === "csv") {
    return Object.freeze({
      workspaceId: dataObject.workspaceId,
      kind: "data-source",
      canonicalObjectId: null,
      sourceId: dataObject.sourceId,
      label: dataObject.label,
      intent: "explain",
    });
  }
  const domainKind = dataObject.decisionDomain?.kind;
  const kind: NexoraRuntimeSubjectKind = domainKind === "SCENARIO"
    ? "scenario"
    : domainKind === "DECISION"
      ? "decision"
      : "management-subject";
  return Object.freeze({
    workspaceId: dataObject.workspaceId,
    deckId: dataObject.decisionDomain?.deckId ?? null,
    kind,
    canonicalObjectId: null,
    sourceId: dataObject.id,
    label: dataObject.label,
    intent: "explain",
  });
}

export function stageAskNexoraRequest(dataObject: NexoraDecisionTheatreDataObject): Readonly<{
  utterance: string;
  reference: NexoraRuntimeSubjectReference;
}> {
  const reference = subjectReferenceFromStageParticipant(dataObject);
  return Object.freeze({
    utterance: `Explain ${reference.label}.`,
    reference,
  });
}

export function stageParticipantFocusId(dataObject: NexoraDecisionTheatreDataObject): string {
  const reference = subjectReferenceFromStageParticipant(dataObject);
  return reference.canonicalObjectId ?? reference.sourceId ?? dataObject.id;
}

export function canonicalObjectsAsConversationalSubjects(
  workspaceId: string,
): readonly NexoraConversationalSubjectRecord[] {
  return Object.freeze(activeObjects(workspaceId).map((object) => Object.freeze({
    subjectId: object.canonicalObjectId,
    subjectKind: "object" as const,
    canonicalName: object.displayName,
    businessKey: object.canonicalObjectId,
  })));
}

export function canonicalShowTarget(
  workspaceId: string,
  utterance: string,
): Readonly<{ id: string; label: string }> | null {
  if (!showRequest(utterance) || nexoCauseShowQuestion(utterance)) return null;
  const named = namedObjects(utterance, activeObjects(workspaceId));
  if (named.length !== 1) return null;
  return Object.freeze({ id: named[0].canonicalObjectId, label: named[0].displayName });
}

export function usesVisibleOrganizationalSubject(utterance: string): boolean {
  if (recognizesNexoFamilyAdvisorInquiry(utterance)) return false;
  return pronounRequest(utterance)
    || responsibilityRequest(utterance)
    || kpiRequest(utterance)
    || explainRequest(utterance)
    || knowledgeRequest(utterance) != null
    || managementObservationIntent(utterance);
}

export function publishCanonicalSubjectsForUtterance(
  utterance: string,
  subjectReference?: NexoraRuntimeSubjectReference | null,
): boolean {
  if (subjectReference) return true;
  if (classifyAdvisorDataConversation(utterance) === "production-performance") return false;
  return /\b(?:explain|show|kpi|it|its|ready|missing|fields?|records?|belong|relevant)\b/i.test(utterance);
}

export function answerCanonicalSubjectTurn(input: TurnInput): AdvisorDataInquiryAnswer | null {
  const workspaceId = workspaceOf(input);
  const utterance = input.utterance;
  if (nexoCauseEvidenceQuestion(utterance)) return null;
  if (recognizesNexoFamilyAdvisorInquiry(utterance)) return null;
  if (requestedAccountsPayableKpiId(utterance) != null) return null;
  const named = namedObjects(utterance, activeObjects(workspaceId));
  if (named.length > 1 && !showRequest(utterance)) {
    const labels = named.map((object) => `${object.displayName} (${object.canonicalObjectId})`).join(", ");
    return reply(`More than one Object in this Workspace matches that name. Which Object should I use: ${labels}?`);
  }
  if (named.length === 1) {
    if (showRequest(utterance)) return null;
    if (classifyAdvisorDataConversation(utterance) === "production-performance" && knowledgeRequest(utterance) !== "relevance") return null;
    if (explainRequest(utterance) || kpiRequest(utterance) || managementObservationIntent(utterance)) {
      return reply(objectAnswer(named[0], utterance, input.subjectReference?.deckId ?? null));
    }
  }
  if (input.subjectReference && input.subjectReference.intent !== "show") {
    const answered = referenceAnswer(input.subjectReference, workspaceId, utterance);
    return answered.text ? answered : null;
  }
  if (classifyAdvisorDataConversation(utterance) === "production-performance" && knowledgeRequest(utterance) !== "relevance") return null;
  if (!pronounRequest(utterance) && !explainRequest(utterance) && !kpiRequest(utterance) && knowledgeRequest(utterance) == null && !managementObservationIntent(utterance)) return null;
  const id = input.focusedSubjectId && input.focusedSubjectId !== "executive-overview"
    ? input.focusedSubjectId
    : input.activeObjectId ?? null;
  if (!id) return null;
  const object = activeObjects(workspaceId).find((item) => item.canonicalObjectId === id) ?? null;
  if (id.startsWith("org:")) {
    if (!object) return reply(unavailable("That Object"));
    if (showRequest(utterance)) return null;
    return reply(objectAnswer(object, utterance, input.subjectReference?.deckId ?? null));
  }
  const source = listCsvRealDataImports(workspaceId).find((item) => item.sourceContextId === id);
  if (source && (explainRequest(utterance) || pronounRequest(utterance))) {
    return sourceAnswer(workspaceId, source.sourceContextId, source.prepared.fileName);
  }
  if (!source && id.startsWith("csv:")) return reply(unavailable("That data source"));
  if (!source && input.activeObjectId === id && !object) {
    const missing = getCanonicalObject(workspaceId, id);
    if (missing && missing.lifecycleStatus !== "ACTIVE") return reply(unavailable(missing.displayName));
  }
  return null;
}
