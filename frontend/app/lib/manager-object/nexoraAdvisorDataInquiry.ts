/**
 * DATA-ADV:1 — manager-initiated data questions over Advisor Data Context.
 * Conversation reasons; semantic writes stay applyCsvSemanticClarification.
 */
import type { CsvSemanticClarification, CsvSemanticClarificationResult } from "../data-reality/csvSemanticUnderstanding.ts";
import { applyCsvSemanticClarification } from "../data-reality/csvSemanticUnderstanding.ts";
import { getCsvImportCandidate, listCsvRealDataImports, saveCsvImportCandidate } from "../data-reality/csvRealDataImportStore.ts";
import { answerAccountsPayableInquiry } from "../data-reality/accountsPayableKpiFormula.ts";
import { computeNexoraKPI } from "../data-reality/kpiComputation.ts";
import { getExecutiveOperationsKpiDefinitions } from "../data-reality/demo/executiveOperationsKPIDefinitions.ts";
import {
  CSV_MAPPING_TARGETS,
  productionQuantityAggregate,
  type CsvColumnMapping,
  type CsvParseResult,
  type CsvPreparedImport,
} from "../data-reality/csvRealDataVerticalSlice.ts";
import { listWorkspaceDecks } from "../deck/nexoraDeckRegistry.ts";
import { listCanonicalObjects, type CanonicalOrganizationalObject } from "../scene-org/canonicalObjectRegistry.ts";
import {
  listCausalHypotheses,
  listCausalInvestigations,
  listCausalObservations,
} from "../scene-org/canonicalCausalInvestigationDomain.ts";
import { resolveCausalInvestigationEvidence, type CausalEvidenceItem } from "../scene-org/causalInvestigationEvidenceResolver.ts";
import { getCanonicalObjectKpiSelection } from "../scene-org/canonicalObjectKpiSelection.ts";
import { listManagerDeckDatasetIds } from "../deck/nexoraDeckDatasetReferenceAuthority.ts";
import { NEXORA_EXECUTIVE_DECK_ID } from "../deck/nexoraDeckIdentityContract.ts";
import { managerDeckWorkspaceEligible } from "../deck/nexoraDeckRegistryAuthority.ts";
import { readActiveDeckId } from "../deck/nexoraDeckRegistry.ts";
import {
  compactDataToken,
  projectAdvisorDataContext,
  type AdvisorDataContext,
  type AdvisorDataField,
  type AdvisorDataSource,
} from "./nexoraAdvisorDataContext.ts";
import type { ConversationContinuitySnapshot } from "./contextualManagerMeaning.ts";
import type { WorkspaceId } from "../workspace/workspaceRegistryContract.ts";
import {
  routeNexoFamilyAdvisorInquiry,
  type NexoFamilyAdvisorRoutingContext,
} from "../nexo-family/nexoFamilyAdvisorRoute.ts";

export const nexoraAdvisorDataInquiryIdentity = "DATA-ADV:1/AdvisorDataInquiry" as const;

export type AdvisorDataDialogue = Readonly<{
  sourceContextId: string | null;
  fieldColumn: string | null;
  listedSourceContextIds?: readonly string[];
}>;

export const emptyAdvisorDataDialogue: AdvisorDataDialogue = Object.freeze({
  sourceContextId: null,
  fieldColumn: null,
  listedSourceContextIds: Object.freeze([] as string[]),
});

export type AdvisorDataConversationKind =
  | "inventory"
  | "csv-availability"
  | "source-inventory"
  | "concept-data"
  | "concept-data-source"
  | "explain-all-csv"
  | "specific-source"
  | "source-status"
  | "source-contents"
  | "source-semantics"
  | "source-relationships"
  | "object-provenance"
  | "investigation-availability"
  | "capability-csv"
  | "pending-inventory"
  | "historical-status"
  | "existing-data-bridge"
  | "field-coverage"
  | "field-values"
  | "analytical-capability"
  | "evidence-relevance"
  | "bounded-interpretation"
  | "production-performance"
  | "production-unavailable";

export type AdvisorDataInquiryDiagnostics = Readonly<{
  dataConversationIntent: AdvisorDataConversationKind | null;
  dataLibraryQueryDetected: boolean;
  dataConceptQueryDetected: boolean;
  dataSourceQueryDetected: boolean;
  specificSourceReference: string | null;
  dataLibrarySourceCount: number;
  activeSourceCount: number;
  pendingSourceCount: number;
  historicalSourceCount: number;
  resolvedSourceIds: readonly string[];
  resolvedSourceNames: readonly string[];
  sourceStatus: readonly string[];
  semanticTrustSummary: string;
  dataAdvProjectionConsumed: true;
  dataRealityConsumed: boolean;
  provenanceConsumed: boolean;
  advisorDataRoute: "DATA-ADV:1/AdvisorDataInquiry";
  genericEntityFallbackUsed: false;
  outcomeClarificationUsed: false;
  stageFallbackUsed: false;
  productFallbackUsed: false;
}>;

export type AdvisorDataInquiryAnswer = Readonly<{
  text: string;
  dialogue: AdvisorDataDialogue;
  clarification: CsvSemanticClarification | null;
  mutatesStage: false;
  mutatesDataReality: false;
  diagnostics?: AdvisorDataInquiryDiagnostics;
  nexoFamilyRoute?: import("../nexo-family/nexoFamilyAdvisorRoute.ts").NexoFamilyAdvisorRouteRecord;
}>;

const ASSISTANT_INTRODUCED_DATA_KINDS = new Set<AdvisorDataConversationKind>([
  "csv-availability",
  "inventory",
  "source-inventory",
  "pending-inventory",
  "explain-all-csv",
  "specific-source",
  "source-contents",
  "source-semantics",
  "source-status",
]);

export function assistantIntroducedDataSourceIds(
  answer: AdvisorDataInquiryAnswer | null | undefined,
): readonly string[] {
  const kind = answer?.diagnostics?.dataConversationIntent ?? null;
  if (!kind || !ASSISTANT_INTRODUCED_DATA_KINDS.has(kind)) return [];
  return answer?.diagnostics?.resolvedSourceIds ?? [];
}

function listingDialogue(
  dialogue: AdvisorDataDialogue,
  listed: readonly AdvisorDataSource[],
): AdvisorDataDialogue {
  const ids = Object.freeze(listed.map((entry) => entry.sourceContextId));
  const unique = listed.length === 1 ? listed[0] : null;
  return Object.freeze({
    sourceContextId: unique?.sourceContextId ?? (listed.length === 0 ? dialogue.sourceContextId : null),
    fieldColumn: unique || listed.length > 0 ? null : dialogue.fieldColumn,
    listedSourceContextIds: ids,
  });
}

function isCurrentReferentDeictic(query: string): boolean {
  const text = query.replace(/[.?!]+$/g, "").trim();
  return /^(?:explain|show|describe) (?:it|that|this|this one|that one)$/.test(text)
    || /^(?:tell me more about|what(?:'s| is) going on with|what about) (?:it|that|this|this one|that one)$/.test(text)
    || /^(?:investigate) (?:it|that|this)$/.test(text);
}

function recoverExplainVerb(text: string): string {
  const [first, ...rest] = text.split(" ");
  if (!first || first === "explain") return text;
  if (first.length !== "explain".length) return text;
  const differences: number[] = [];
  for (let index = 0; index < first.length; index += 1) {
    if (first[index] !== "explain"[index]) differences.push(index);
  }
  if (
    differences.length === 2 &&
    differences[1] === differences[0]! + 1 &&
    first[differences[0]!] === "explain"[differences[1]!] &&
    first[differences[1]!] === "explain"[differences[0]!]
  ) {
    return ["explain", ...rest].join(" ");
  }
  return text;
}

function prepared(utterance: string): string {
  return recoverExplainVerb(
    utterance
      .trim()
      .toLowerCase()
      .replace(/^[,\s]*nexora[,\s]+/i, "")
      .replace(/[.?!]+$/g, "")
      .replace(/\s+/g, " "),
  );
}

function hasCsvOrLibraryTarget(query: string): boolean {
  const withoutFilenames = query.replace(/[^\s\\/]+\.csv\b/gi, " ");
  return /\b(?:data library|csv(?:s|\s+files?|\s+file names?|\s+sources?)?|data sources?|uploaded files?|imported files?|data files?)\b/.test(withoutFilenames);
}

function isBusinessCollectionAsk(query: string): boolean {
  return (
    /\b(?:problems?|scenarios?|risks?|decisions?|executions?|outcomes?|goals?)\b/.test(query) &&
    !hasCsvOrLibraryTarget(query)
  );
}

function isObjectDataAskNotLibrary(query: string): boolean {
  if (/\b(?:need to investigate|investigate this)\b/.test(query)) return true;
  if (/\bhow many files\b/.test(query) && /\binvestigate\b/.test(query)) return true;
  return (
    /\b(?:supports?|using|used by)\b/.test(query) &&
    /\b(?:csv|data)\b/.test(query) &&
    !/\b(?:data library|how many|list|file names|status of each)\b/.test(query)
  );
}

function isCsvContentAsk(query: string): boolean {
  return (
    /\b(?:columns?|fields?|kpi|kpis|calculate|conclude|cannot conclude|evidence|values?|range|rows?|average|inside this|unclear|understood|understand|still learn|still tell)\b/.test(query) ||
    /\bwhat does [a-z0-9_]+\b/.test(query) ||
    /\bwhat is [a-z0-9_]+\b/.test(query) && !/\bwhat is (?:on|the status|data)\b/.test(query)
  );
}

function isDataLibraryInventoryRequest(query: string): boolean {
  if (/\bdata (?:sources?|objects?)\b/.test(query) && /\b(?:on|in) (?:the )?stage\b/.test(query)) return false;
  if (isBusinessCollectionAsk(query) || isObjectDataAskNotLibrary(query)) return false;
  if (isCsvContentAsk(query) && !/\bdata library\b/.test(query)) return false;
  if (!hasCsvOrLibraryTarget(query)) return false;
  return /\b(?:how many|count|list(?: all)?|names?|status(?:es)?|available|check|which|what|have|any|show|tell me|give me|every|uploaded)\b/.test(query);
}

function sourceLifecyclePhrase(source: AdvisorDataSource): string {
  if (source.lifecycle === "pending") return "pending review";
  if (source.lifecycle === "committed") return "in use";
  if (source.lifecycle === "connected") return "connected";
  if (source.lifecycle === "historical") return "removed";
  return source.statusLabel.toLowerCase();
}

function inventoryCensus(context: AdvisorDataContext, query: string): string {
  const csv = csvSources(context);
  if (csv.length === 0) {
    return "There are currently no CSV files in the Data Library.";
  }
  const items = csv.map((source) => `${source.label} — ${sourceLifecyclePhrase(source)}`);
  const countLine = `There are ${csv.length} CSV file${csv.length === 1 ? "" : "s"} in the current Data Library`;
  const libraryScope = /\bdata library\b/.test(query);
  const wantsCount = /\b(?:how many|count|file count)\b/.test(query) || (libraryScope && /\bcheck\b/.test(query));
  const wantsNames = /\b(?:list|names?|every|which)\b/.test(query) || /\bfile names\b/.test(query);
  const wantsStatus = /\bstatus(?:es)?\b/.test(query) || /\bin use\b/.test(query);
  if (libraryScope || (wantsCount && wantsNames) || (wantsNames && wantsStatus) || (wantsCount && wantsStatus)) {
    return `${countLine}: ${items.join("; ")}.`;
  }
  if (wantsCount && !wantsNames && !wantsStatus) {
    return `${countLine}.`;
  }
  if (wantsNames && !wantsStatus) {
    return `The current Data Library contains ${joinNames(csv.map((entry) => entry.label))}.`;
  }
  if (wantsStatus) {
    return csv.map((source) => `${source.label} is ${sourceLifecyclePhrase(source)}.`).join(" ");
  }
  return `${countLine}: ${items.join("; ")}.`;
}

function csvSources(context: AdvisorDataContext): readonly AdvisorDataSource[] {
  return context.sources.filter((entry) => entry.sourceType === "csv" && entry.lifecycle !== "historical");
}

function historicalSources(context: AdvisorDataContext): readonly AdvisorDataSource[] {
  return context.sources.filter((entry) => entry.lifecycle === "historical");
}

function joinNames(names: readonly string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, and ${names[names.length - 1]}`;
}

export function classifyAdvisorDataConversation(utterance: string): AdvisorDataConversationKind | null {
  const query = prepared(utterance);
  if (!query) return null;
  if (/\bproduction line\b/.test(query) || /\bwhich line performed\b/.test(query)) return "production-unavailable";
  if (/\bwhat caused the production\b/.test(query) || /\bwhy did production\b/.test(query) || /\bcause of the production\b/.test(query)) {
    return "production-unavailable";
  }
  if (/\bwhat should management do\b/.test(query) || (/\bwhat should we do\b/.test(query) && /\bproduction\b/.test(query))) {
    return "production-unavailable";
  }
  if (
    /\bhow much did we plan to produce\b/.test(query) ||
    /\bhow much did we actually produce\b/.test(query) ||
    /\bdid (?:we|production) meet (?:its |the )?(?:production )?target\b/.test(query) ||
    /\bproduction variance\b/.test(query) ||
    /\bpercentage of the (?:production )?plan\b/.test(query) ||
    /\bpercent(?:age)? of (?:its|their|this|that|a|an|the) (?:production )?plan\b/.test(query) ||
    /\b(?:share|portion) of (?:its|their|the) (?:production )?plan\b/.test(query) ||
    /\bproduction plan\b.*\b(?:achieve|achieved|attainment)\b/.test(query) ||
    /\b(?:achieve|achieved)\b.*\bproduction plan\b/.test(query) ||
    /\bplan attainment\b/.test(query) ||
    /\b(?:are we|is production) meeting (?:our |the |its )?(?:production )?plan\b/.test(query)
  ) {
    return "production-performance";
  }
  if (
    /\b(?:can|does|could) (?:this|the|my|our) (?:csv|file|data(?: source)?|source)\b/.test(query) &&
    /\b(?:support|tell (?:us|me) about|evidence|help (?:with|us understand)|capacity gap|problem)\b/.test(query)
  ) {
    return "evidence-relevance";
  }
  if (
    /\b(?:what (?:fields|columns) (?:do you|do we|are) (?:know|have|there)|what don'?t you understand|which (?:fields|columns).*(?:unclear|unknown|unresolved))\b/.test(
      query,
    )
  ) {
    return "field-coverage";
  }
  if (
    /\b(?:explain (?:the )?(?:csv )?file you currently have|what do you understand from (?:it|this|the file)|tell me about (?:my |our |the )?data|what data (?:are|is) you using|what can you learn from this (?:file|csv|source)|does this source tell)\b/.test(
      query,
    )
  ) {
    return "source-semantics";
  }
  if (/\bwhat data (?:is|are) this using\b/.test(query) || /\bwhat data (?:is|are) you using\b/.test(query) || /\bwhat data supports\b/.test(query) || /\bwhere did .+(come from|from)\b/.test(query)) {
    return "object-provenance";
  }
  if (/\blist\b/.test(query) && /\b(?:supported\s+)?observations?\b/.test(query)) {
    return "object-provenance";
  }
  if (/\bcurrently selected\b/.test(query) && /\b(?:observations?|evidence)\b/.test(query) && /\b(?:list|show|explain)\b/.test(query)) {
    return "object-provenance";
  }
  if (/^show(?: me)? (?:its|the current) evidence$/.test(query)) {
    return "object-provenance";
  }
  if (
    /\b(?:what|which) csv\b/.test(query) &&
    /\b(?:using|used by|supports?)\b/.test(query) &&
    !/\b(?:how many|list|data library|file names)\b/.test(query)
  ) {
    return "object-provenance";
  }
  if (/\bdo we already have (?:that |this |the )?data\b/.test(query)) return "existing-data-bridge";
  if (/^(?:can you|could you|are you able to)\b/.test(query) && /\bcsv\b/.test(query) && /\b(?:read|use|import|open)\b/.test(query)) {
    return "capability-csv";
  }
  if (/\bwhich files?\b/.test(query) && /\b(?:waiting|pending|under review|review)\b/.test(query)) return "pending-inventory";
  if (/\bdo you still (?:have|use)\b/.test(query) && /\.csv\b/.test(query)) return "historical-status";
  if (/\bexplain all csv\b/.test(query) || /\bexplain (?:the )?(?:csv files|files you have)\b/.test(query) || /\btell me about (?:all )?(?:the )?csv\b/.test(query)) {
    return "explain-all-csv";
  }
  if (/\b(?:do you have|have you got) any (?:file like )?csv\b/.test(query) || /\bany (?:file like )?csv\b/.test(query) || /\bfile like csv\b/.test(query) || /\bdo you have (?:any )?csv files?\b/.test(query) || /\bwhat csv files\b/.test(query)) {
    return "csv-availability";
  }
  if (/^(?:explain|what is|what's|whats) (?:a )?data source\b/.test(query) && !/\b(?:sources|my|our)\b/.test(query)) {
    return "concept-data-source";
  }
  if (/^(?:explain|what is|what's|whats) data\b/.test(query) && !/\b(?:source|sources|csv|files?|library|using|for)\b/.test(query)) {
    return "concept-data";
  }
  if (/\bwhat data does nexora have\b/.test(query) || /\bwhat data (?:do (?:you|we) have|have (?:you|we) got)\b/.test(query) && !/\bfor\b/.test(query) && !/\busing\b/.test(query)) {
    return "inventory";
  }
  if (/\b(?:what (?:data |files |sources )?(?:do (?:you|we) have|have (?:you|we) got)|which files|what sources|my data sources|our data sources|explain (?:my |our |the )?data sources)\b/.test(query) && !/\bfor\b/.test(query) && !/\busing\b/.test(query)) {
    return /\bdata sources?\b/.test(query) && !/\bcsv\b/.test(query) ? "source-inventory" : "inventory";
  }
  if (/\bwhat data can help\b/.test(query) || /\bdo we have data to investigate\b/.test(query) || (/\binvestigate\b/.test(query) && /\b(?:csv|data source|data library|accepted data|what data)\b/.test(query))) {
    return "investigation-availability";
  }
  if (/\b(?:which columns|which fields|columns you understand|fields you understand|unclear business meaning|unclear meaning)\b/.test(query)) {
    return "field-coverage";
  }
  if (/\b(?:kpi|kpis|calculate)\b/.test(query) && !/\bhow many\b/.test(query)) return "analytical-capability";
  if (/\b(?:provide evidence|evidence related|evidence for|help (?:us )?understand|tell (?:us |me )?about)\b/.test(query) && !/\bwhat csv is\b/.test(query)) {
    return "evidence-relevance";
  }
  if (/\b(?:conclude|cannot conclude|can you not conclude|still (?:learn|tell) (?:me )?(?:from|about)|still missing|information is still missing)\b/.test(query)) {
    return "bounded-interpretation";
  }
  if (/\b(?:values?|range|rows?|average|minimum|maximum|how many rows)\b/.test(query) && !/\bhow many csv\b/.test(query)) {
    return "field-values";
  }
  if (/[^\s\\/]+\.csv/i.test(query) && !isDataLibraryInventoryRequest(query)) return "specific-source";
  if (isDataLibraryInventoryRequest(query)) return "inventory";
  return null;
}

export function isAdvisorDataConversationUtterance(utterance: string): boolean {
  return classifyAdvisorDataConversation(utterance) != null
    || /\b(?:csv|data library|data source|uploaded file|imported file)\b/.test(prepared(utterance));
}

function findSourcesByLabel(context: AdvisorDataContext, query: string): readonly AdvisorDataSource[] {
  const compact = compactDataToken(query);
  return context.sources.filter((source) => {
    if (source.sourceType !== "csv") return false;
    const label = compactDataToken(source.label);
    return label === compact || compact.includes(label) || label.includes(compact) || query.includes(source.label.toLowerCase());
  });
}

function fieldMatches(field: AdvisorDataField, query: string): boolean {
  const compactQuery = compactDataToken(query);
  const compactColumn = compactDataToken(field.column);
  if (compactColumn.length < 2) return false;
  const queryTerms = query.split(/\s+/).map(compactDataToken).filter(Boolean);
  if (queryTerms.includes(compactColumn) || compactColumn === compactQuery) return true;
  const spaced = field.column.replace(/[_-]+/g, " ").toLowerCase();
  if (query.includes(spaced) && spaced.length > 2) return true;
  const meaning = compactDataToken(field.confirmedMeaning ?? "");
  if (meaning.length > 4 && compactQuery.includes(meaning)) return true;
  return false;
}

function findFields(context: AdvisorDataContext, query: string, dialogue: AdvisorDataDialogue): readonly AdvisorDataField[] {
  const all = csvSources(context).flatMap((source) => source.fields);
  const named = all.filter((field) => fieldMatches(field, query));
  if (named.length > 0) return named;
  if (/\b(?:it|that|this field|this)\b/.test(query) && dialogue.fieldColumn) {
    return all.filter((field) => field.column === dialogue.fieldColumn && (!dialogue.sourceContextId || field.sourceContextId === dialogue.sourceContextId));
  }
  return [];
}

function sourceById(context: AdvisorDataContext, sourceContextId: string | null): AdvisorDataSource | null {
  return context.sources.find((entry) => entry.sourceContextId === sourceContextId) ?? null;
}

function describeField(field: AdvisorDataField, source: AdvisorDataSource): string {
  const pendingNote = source.lifecycle === "pending" ? " This source is still under review and is not accepted evidence yet." : "";
  if (field.confidence === "confirmed" || field.confidence === "authoritative") {
    const how = field.confidence === "authoritative" ? "from the existing mapping" : "confirmed for this source";
    return `${field.column} means ${field.confirmedMeaning} in ${source.label}. That meaning is ${how}.${pendingNote}`;
  }
  if (field.confidence === "likely" && field.proposedMeaning) {
    return `${field.column} is a field in ${source.label}. Nexora thinks it may mean ${field.proposedMeaning}, but that meaning has not been confirmed yet.${pendingNote} Does ${field.column} mean ${field.proposedMeaning}?`;
  }
  if (field.confidence === "ambiguous") {
    const meanings = field.semanticResolution.candidates.map((candidate) => candidate.meaning);
    return `${field.column} is a field in ${source.label}. It could refer to ${meanings.join(" or ")}, but neither meaning is confirmed.${pendingNote} Which meaning is correct for this source?`;
  }
  return `${field.column} is a field in ${source.label}, but I don't have enough information to suggest its business meaning.${pendingNote} What does it represent?`;
}

function clarificationFor(field: AdvisorDataField, source: AdvisorDataSource, workspaceId: WorkspaceId): CsvSemanticClarification | null {
  if (source.lifecycle !== "pending" || !field.fieldId) return null;
  if (field.confidence === "confirmed" || field.confidence === "authoritative") return null;
  return Object.freeze({
    fieldId: field.fieldId,
    sourceColumn: field.column,
    sourceContextId: source.sourceContextId,
    workspaceId,
    question: field.proposedMeaning
      ? `Does ${field.column} represent ${field.proposedMeaning.toLowerCase()}?`
      : `What does ${field.column} represent?`,
    proposedMeaning: field.proposedMeaning,
  });
}

function listLibrary(context: AdvisorDataContext, csvOnly = false): string {
  const csv = csvSources(context);
  const connected = context.sources.filter((entry) => entry.lifecycle === "connected");
  const ready = csv.filter((entry) => entry.lifecycle === "committed");
  const pending = csv.filter((entry) => entry.lifecycle === "pending");
  if (csv.length === 0 && (csvOnly || connected.length === 0)) {
    return csvOnly
      ? "No CSV files are currently available in the Data Library."
      : "I don't see any data sources in this workspace yet.";
  }
  const csvPart = csv.length
    ? `You currently have ${csv.length} CSV source${csv.length === 1 ? "" : "s"}${connected.length && !csvOnly ? ` and ${connected.length} connected source${connected.length === 1 ? "" : "s"}` : ""}: ${joinNames(csv.map((entry) => entry.label))}.`
    : `You have ${connected.length} connected source${connected.length === 1 ? "" : "s"}.`;
  const readyNames = ready.map((entry) => entry.label);
  const pendingNames = pending.map((entry) => entry.label);
  const readyLine = ready.length ? ` ${joinNames(readyNames)} ${ready.length === 1 ? "is" : "are"} currently in use.` : "";
  const pendingLine = pending.length ? ` ${joinNames(pendingNames)} ${pending.length === 1 ? "is" : "are"} still being reviewed.` : "";
  return `${csvPart}${readyLine}${pendingLine}`;
}

function csvAvailability(context: AdvisorDataContext): string {
  const csv = csvSources(context);
  if (csv.length === 0) return "No CSV sources are currently available.";
  return `Yes. I currently have ${csv.length} CSV source${csv.length === 1 ? "" : "s"}: ${joinNames(csv.map((entry) => entry.label))}.`;
}

function explainAllCsv(context: AdvisorDataContext): string {
  const csv = csvSources(context);
  if (csv.length === 0) return "No CSV files are currently available in the Data Library.";
  return `You have ${csv.length} CSV source${csv.length === 1 ? "" : "s"}. ${csv.map((source) => describeSourceContents(source)).join(" ")}`;
}

function dataConcept(context: AdvisorDataContext): string {
  const csv = csvSources(context);
  const base = "Data is where Nexora keeps the sources it can use as evidence, such as CSV imports and their confirmed meanings.";
  if (csv.length === 0) return base;
  return `${base} You currently have ${csv.length} source${csv.length === 1 ? "" : "s"} available.`;
}

function dataSourceConcept(): string {
  return "A Data Source is where Nexora receives business information, such as an imported CSV. Nexora keeps the source separate from the business objects and tracks what its fields mean before using them as evidence.";
}

function csvCapability(): string {
  return "Nexora can import CSV files into the Data Library and use confirmed field meanings as evidence. That is a product capability; it does not mean a CSV file is currently present.";
}

function pendingInventory(context: AdvisorDataContext): string {
  const pending = csvSources(context).filter((entry) => entry.lifecycle === "pending");
  if (pending.length === 0) return "No CSV sources are currently waiting for review.";
  return `${joinNames(pending.map((entry) => entry.label))} ${pending.length === 1 ? "is" : "are"} waiting for review and ${pending.length === 1 ? "is" : "are"} not accepted evidence yet.`;
}

function ordinalIndex(query: string): number | null {
  if (/\b(?:the )?first (?:one|file|source)\b/.test(query)) return 0;
  if (/\b(?:the )?second (?:one|file|source)\b/.test(query)) return 1;
  if (/\b(?:the )?third (?:one|file|source)\b/.test(query)) return 2;
  if (/\b(?:the )?last (?:one|file|source)\b/.test(query)) return -1;
  return null;
}

function diagnosticsFor(
  kind: AdvisorDataConversationKind | null,
  context: AdvisorDataContext,
  sources: readonly AdvisorDataSource[],
): AdvisorDataInquiryDiagnostics {
  const csv = csvSources(context);
  const historical = historicalSources(context);
  return Object.freeze({
    dataConversationIntent: kind,
    dataLibraryQueryDetected: kind === "inventory" || kind === "csv-availability" || kind === "explain-all-csv" || kind === "source-inventory" || kind === "pending-inventory",
    dataConceptQueryDetected: kind === "concept-data",
    dataSourceQueryDetected: kind === "concept-data-source" || kind === "source-inventory",
    specificSourceReference: sources[0]?.label ?? null,
    dataLibrarySourceCount: csv.length,
    activeSourceCount: csv.filter((entry) => entry.lifecycle === "committed").length,
    pendingSourceCount: csv.filter((entry) => entry.lifecycle === "pending").length,
    historicalSourceCount: historical.length,
    resolvedSourceIds: Object.freeze(sources.map((entry) => entry.sourceContextId)),
    resolvedSourceNames: Object.freeze(sources.map((entry) => entry.label)),
    sourceStatus: Object.freeze(sources.map((entry) => entry.lifecycle)),
    semanticTrustSummary: sources.flatMap((entry) => entry.fields.map((field) => `${field.column}:${field.confidence}`)).slice(0, 12).join(",") || "none",
    dataAdvProjectionConsumed: true as const,
    dataRealityConsumed: sources.some((entry) => entry.acceptedEvidence),
    provenanceConsumed: kind === "object-provenance" || kind === "source-relationships" || kind === "investigation-availability" || kind === "existing-data-bridge",
    advisorDataRoute: "DATA-ADV:1/AdvisorDataInquiry" as const,
    genericEntityFallbackUsed: false as const,
    outcomeClarificationUsed: false as const,
    stageFallbackUsed: false as const,
    productFallbackUsed: false as const,
  });
}

function answer(
  text: string,
  dialogue: AdvisorDataDialogue,
  kind: AdvisorDataConversationKind | null,
  context: AdvisorDataContext,
  sources: readonly AdvisorDataSource[] = [],
  clarification: CsvSemanticClarification | null = null,
): AdvisorDataInquiryAnswer {
  return Object.freeze({
    text,
    dialogue,
    clarification,
    mutatesStage: false as const,
    mutatesDataReality: false as const,
    diagnostics: diagnosticsFor(kind, context, sources),
  });
}

function managerFaceConfidence(field: AdvisorDataField): string {
  if (field.confidence === "confirmed" || field.confidence === "authoritative") return "confirmed";
  if (field.confidence === "likely") return "understood but unconfirmed";
  if (field.confidence === "ambiguous") return "ambiguous";
  return "unknown";
}

function pendingSourceClause(source: AdvisorDataSource): string {
  return source.lifecycle === "pending"
    ? ` ${source.label} is pending review, so I can inspect it but I cannot treat it as accepted business evidence.`
    : "";
}

function fieldCoverageAnswer(source: AdvisorDataSource): string {
  const usable = source.fields.filter((field) => field.confidence === "confirmed" || field.confidence === "authoritative");
  const unclear = source.fields.filter((field) => field.confidence === "likely" || field.confidence === "ambiguous" || field.confidence === "unresolved");
  const usableText = usable.length
    ? `Confirmed or usable: ${usable.map((field) => `${field.column} (${field.confirmedMeaning})`).join("; ")}.`
    : "No columns currently have a confirmed business meaning.";
  const unclearText = unclear.length
    ? ` Unclear: ${unclear.map((field) => {
      if (field.confidence === "ambiguous") {
        const meanings = field.semanticResolution.candidates.map((candidate) => candidate.meaning).join(" or ");
        return `${field.column} — candidate meanings exist (${meanings}) but are not confirmed`;
      }
      if (field.confidence === "likely") return `${field.column} — understood but unconfirmed (${field.proposedMeaning})`;
      return `${field.column} — unknown meaning`;
    }).join("; ")}.`
    : "";
  return `In ${source.label}: ${usableText}${unclearText}${pendingSourceClause(source)}`;
}

function valuesAnswer(source: AdvisorDataSource, field: AdvisorDataField | null, wantsRows: boolean): string {
  if (wantsRows && !field) {
    return `${source.label} currently has ${source.recordCount} data row${source.recordCount === 1 ? "" : "s"}.${pendingSourceClause(source)}`;
  }
  if (!field) {
    return `I can inspect ${source.label}, but I need a field name to report values.`;
  }
  const observed = field.observation;
  const numeric = observed.numeric && observed.minimum != null && observed.maximum != null
    ? ` Numeric values range from ${observed.minimum} to ${observed.maximum}.`
    : observed.nonNullCount
      ? ` It has ${observed.nonNullCount} non-empty values (${observed.uniqueCount} unique).`
      : " I don't see stored values for that column.";
  const meaning = field.confidence === "confirmed" || field.confidence === "authoritative"
    ? ` ${field.column} means ${field.confirmedMeaning}.`
    : ` That is a structural observation only; ${field.column} does not have a confirmed business meaning, so I will not interpret the numbers as a KPI.`;
  return `${field.column} in ${source.label}:${numeric}${meaning}${pendingSourceClause(source)}`;
}

function kpiAnswer(source: AdvisorDataSource): string {
  const confirmed = source.fields.filter((field) => field.confidence === "confirmed" || field.confidence === "authoritative");
  const possible = source.fields.filter((field) => field.confidence === "ambiguous" || field.confidence === "likely");
  const unknown = source.fields.filter((field) => field.confidence === "unresolved");
  const supported = confirmed.filter((field) => field.observation.numeric);
  const supportedLine = supported.length
    ? `From confirmed fields I can calculate deterministic numeric summaries such as ${supported.map((field) => `${field.column} (${field.confirmedMeaning}) min/max/average`).join("; ")}. Those summaries are mathematical, and they are business-valid only for the confirmed meanings.`
    : "I cannot calculate a business-valid KPI from confirmed field meanings yet.";
  const possibleLine = possible.length
    ? ` ${possible.map((field) => {
      const meanings = field.semanticResolution.candidates.map((candidate) => candidate.meaning).join(" or ") || field.proposedMeaning || "an unconfirmed meaning";
      return `${field.column} could support a related metric if ${meanings} is confirmed`;
    }).join("; ")}.`
    : "";
  const unknownLine = unknown.length
    ? ` I cannot use ${unknown.map((field) => field.column).join(", ")} as a business KPI because ${unknown.length === 1 ? "its" : "their"} meaning is unknown. A numeric average of an unknown field would be mathematically possible but not a valid KPI.`
    : "";
  return `${supportedLine}${possibleLine}${unknownLine}${pendingSourceClause(source)}`;
}

function evidenceObjectLabel(query: string, focused: string | null): string {
  const named = query.match(/\b(?:related to|evidence for|evidence related to|about|understand|support)\s+(.+?)$/)?.[1]
    ?.replace(/[?]+$/g, "")
    .replace(/\b(?:this risk|this problem)\b/g, "")
    .trim();
  if (named) return named;
  return focused ?? "this object";
}

function evidenceAnswer(source: AdvisorDataSource, objectLabel: string): string {
  const compactObject = compactDataToken(objectLabel);
  const related = source.relatedObjectLabels.some((label) => compactDataToken(label).includes(compactObject) || compactObject.includes(compactDataToken(label)));
  const semanticHits = source.fields.filter((field) => {
    const blob = compactDataToken(`${field.confirmedMeaning ?? ""} ${field.proposedMeaning ?? ""} ${field.semanticResolution.candidates.map((candidate) => candidate.meaning).join(" ")}`);
    return compactObject.length > 3 && blob.includes(compactObject.slice(0, Math.min(8, compactObject.length)));
  });
  if (source.acceptedEvidence && related) {
    return `${source.label} currently supports ${source.relatedObjectLabels.join(", ")} as accepted evidence. That is a data relationship, not a claim that the file caused ${objectLabel}.`;
  }
  if (semanticHits.length && !source.acceptedEvidence) {
    const details = semanticHits.map((field) => {
      if (field.confidence === "ambiguous") {
        return `${field.column} has possible ${field.semanticResolution.candidates.map((candidate) => candidate.meaning).join(" or ")} meanings that are not confirmed`;
      }
      return `${field.column} is ${managerFaceConfidence(field)}`;
    }).join("; ");
    return `${source.label} may be relevant to ${objectLabel} because ${details}. The source is still pending review, so I cannot treat it as evidence for ${objectLabel} yet. Field-name similarity is not a confirmed relationship, and association is not causality.`;
  }
  if (related && source.lifecycle === "pending") {
    return `${source.label} may later relate to ${source.relatedObjectLabels.join(", ")}, but that is not confirmed. The source is still pending, so I cannot treat it as evidence for ${objectLabel} yet.`;
  }
  return `I do not have a confirmed evidence relationship from ${source.label} to ${objectLabel}. I will not infer one from the filename.${pendingSourceClause(source)}`;
}

function conclusionAnswer(source: AdvisorDataSource): string {
  const coverage = fieldCoverageAnswer(source);
  const can = `I can inspect ${source.label}, report its ${source.recordCount} row${source.recordCount === 1 ? "" : "s"}, and distinguish fields whose meanings are known from those still unresolved.`;
  const cannot = `I cannot yet treat unresolved fields as business meaning, treat this pending source as accepted evidence, invent KPIs, assert an object relationship from filename similarity, or draw a causal conclusion.`;
  return `${can} ${coverage} ${cannot}`;
}

function resolveActiveCsv(
  context: AdvisorDataContext,
  query: string,
  dialogue: AdvisorDataDialogue,
): AdvisorDataSource | null {
  const named = query.match(/([^\s\\/]+\.csv)/i)?.[1];
  if (named) {
    const found = findSourcesByLabel(context, named);
    if (found.length === 1) return found[0] ?? null;
  }
  const csv = csvSources(context);
  if (dialogue.sourceContextId) {
    const current = sourceById(context, dialogue.sourceContextId);
    if (current && current.lifecycle !== "historical") return current;
  }
  if (csv.length === 1) return csv[0] ?? null;
  return null;
}

function describeSourceContents(source: AdvisorDataSource): string {
  const confirmed = source.fields.filter((field) => field.confidence === "confirmed" || field.confidence === "authoritative");
  const unresolved = source.fields.filter((field) => field.confidence === "likely" || field.confidence === "ambiguous" || field.confidence === "unresolved");
  const confirmedText = confirmed.length
    ? `Confirmed fields include ${confirmed.map((field) => `${field.column} (${field.confirmedMeaning})`).join(", ")}.`
    : "No business meanings are confirmed yet.";
  const unresolvedText = unresolved.length
    ? ` Still unresolved: ${unresolved.map((field) => field.column).join(", ")}.`
    : "";
  const status = source.lifecycle === "pending"
    ? ` ${source.label} is under review and is not accepted into Data Reality yet.`
    : ` ${source.label} is ready.`;
  const related = source.relatedObjectLabels.length
    ? source.relatedUncertainty
      ? ` Nexora thinks ${source.relatedObjectLabels.join(", ")} may later be relevant, but has not connected them yet.`
      : ` It currently supports ${source.relatedObjectLabels.join(", ")}.`
    : "";
  return `${source.description} ${confirmedText}${unresolvedText}${status}${related}`;
}

function sourcesForTopic(context: AdvisorDataContext, topic: string): readonly AdvisorDataSource[] {
  const compact = compactDataToken(topic);
  if (!compact) return Object.freeze([]);
  return csvSources(context).filter((source) => {
    const relatedHit = source.relatedObjectLabels.some((label) => compactDataToken(label).includes(compact) || compact.includes(compactDataToken(label)));
    const fieldHit = source.fields.some((field) => {
      const meaning = compactDataToken(`${field.confirmedMeaning ?? ""} ${field.proposedMeaning ?? ""} ${field.column}`);
      return meaning.includes(compact) || compact.includes(compactDataToken(field.column));
    });
    const descriptionHit = compactDataToken(source.description).includes(compact) || compactDataToken(source.label).includes(compact);
    return relatedHit || fieldHit || descriptionHit;
  });
}

function investigateAnswer(context: AdvisorDataContext, topic: string): string {
  const relevant = sourcesForTopic(context, topic);
  const accepted = relevant.filter((source) => source.acceptedEvidence);
  const pending = relevant.filter((source) => source.lifecycle === "pending");
  const others = csvSources(context).filter((source) => source.acceptedEvidence && !accepted.includes(source));
  if (accepted.length === 0 && pending.length === 0 && others.length === 0) {
    return `I don't see accepted data that clearly supports investigating ${topic} yet.`;
  }
  const acceptedLine = accepted.length
    ? `We have accepted data in ${accepted.map((source) => `${source.label}${source.relatedObjectLabels.length ? ` (${source.relatedObjectLabels.join(", ")})` : ""}`).join("; ")}.`
    : others.length
      ? `We have accepted data in ${others.map((source) => `${source.label}${source.relatedObjectLabels.length ? ` (${source.relatedObjectLabels.join(", ")})` : ""}`).join("; ")}.`
      : "";
  const pendingLine = pending.length
    ? ` ${pending.map((source) => source.label).join(", ")} ${pending.length === 1 ? "is" : "are"} still under review and should not be treated as accepted evidence.`
    : "";
  const compare = accepted.length && others.length
    ? ` ${others.map((source) => source.label).join(", ")} may be relevant to compare, depending on the question.`
    : "";
  return `${acceptedLine}${pendingLine}${compare} I would start with the accepted evidence, then examine related sources. That is an investigation order, not a claim that one source caused the problem.`.trim();
}

function objectDataAnswer(context: AdvisorDataContext, objectLabel: string): string {
  const matches = csvSources(context).filter((source) =>
    source.relatedObjectLabels.some((label) => compactDataToken(label) === compactDataToken(objectLabel) || compactDataToken(label).includes(compactDataToken(objectLabel))),
  );
  const accepted = matches.filter((source) => source.acceptedEvidence);
  const pending = matches.filter((source) => source.lifecycle === "pending");
  if (accepted.length === 0 && pending.length === 0) {
    return composeGovernedSubjectEvidenceGap({
      subjectLabel: objectLabel,
      requestedOperation: "observations",
      context,
    });
  }
  const acceptedText = accepted.length
    ? `${accepted.map((source) => source.label).join(", ")} ${accepted.length === 1 ? "provides" : "provide"} accepted ${objectLabel} data.`
    : `I don't see an accepted source currently supporting ${objectLabel}.`;
  const pendingText = pending.length
    ? ` ${pending.map((source) => source.label).join(", ")} ${pending.length === 1 ? "is" : "are"} under review and may become relevant, but ${pending.length === 1 ? "is" : "are"} not accepted evidence yet.`
    : "";
  return `${acceptedText}${pendingText}`;
}

export function composeGovernedSubjectEvidenceGap(input: {
  readonly subjectLabel: string;
  readonly requestedOperation: "visualization" | "observations" | "explain";
  readonly workspaceId?: WorkspaceId;
  readonly context?: AdvisorDataContext;
}): string {
  const context = input.context ?? (input.workspaceId ? projectAdvisorDataContext(input.workspaceId) : null);
  const label = input.subjectLabel.trim() || "this subject";
  const csv = context ? csvSources(context) : [];
  const compact = compactDataToken(label);
  const related = csv.filter((source) =>
    source.relatedObjectLabels.some((item) => {
      const token = compactDataToken(item);
      return token === compact || token.includes(compact) || compact.includes(token);
    }),
  );
  const acceptedRelated = related.filter((source) => source.acceptedEvidence);
  if (acceptedRelated.length > 0) {
    return objectDataAnswer(context!, label);
  }
  const requested =
    input.requestedOperation === "visualization"
      ? `I can't create a ${label} visualization yet because ${label} has no accepted numeric observations.`
      : input.requestedOperation === "observations"
        ? `I don't have supported observations for ${label} yet.`
        : `I can focus ${label}, but I don't have accepted evidence to support that request yet.`;
  const pending = csv.filter((source) => source.lifecycle === "pending");
  const pendingUnrelated = pending.filter((source) => !related.includes(source) || !source.acceptedEvidence);
  if (pendingUnrelated.length === 0) {
    return acceptedRelated.length === 0 && csv.length === 0
      ? requested
      : `${requested} No pending source has a confirmed evidence relationship to ${label}.`;
  }
  const names = pendingUnrelated.map((source) => source.label);
  const listed = joinNames(names);
  const verb = names.length === 1 ? "is" : "are";
  const has = names.length === 1 ? "has" : "have";
  return `${requested} ${listed} ${verb} available for inspection, but ${verb} still under review and ${has} no confirmed evidence relationship to ${label}.`;
}

function missingDataAnswer(context: AdvisorDataContext, utterance: string): string {
  const asked = utterance.match(/\b(?:supplier|vendor|weather|quality|schedule|milestone|resource)s?\b/i)?.[0];
  const topic = asked ?? "that";
  const hit = sourcesForTopic(context, topic);
  if (hit.some((source) => source.acceptedEvidence)) {
    return `${hit.filter((source) => source.acceptedEvidence).map((source) => source.label).join(", ")} already provides accepted ${topic} evidence.`;
  }
  const have = csvSources(context).filter((source) => source.acceptedEvidence).map((source) => source.label);
  const haveText = have.length ? `We have ${have.join(", ")}` : "I don't see accepted CSV evidence yet";
  return `${haveText}, but I don't see an accepted ${topic} data source. We would need ${topic} evidence before assessing that hypothesis confidently.`;
}

function formatMeasured(value: number): string {
  if (!Number.isFinite(value)) return "unavailable";
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function productionScopeIds(
  workspaceId: WorkspaceId,
  override: readonly string[] | null | undefined,
): readonly string[] | null {
  if (override === null) return null;
  if (override) return override;
  if (!managerDeckWorkspaceEligible(workspaceId)) return null;
  const deckId = readActiveDeckId(workspaceId) ?? NEXORA_EXECUTIVE_DECK_ID;
  return listManagerDeckDatasetIds(workspaceId, deckId);
}

function productionInquiryAnswer(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  kind: "production-performance" | "production-unavailable";
  authorizedSourceIds?: readonly string[] | null;
  focusedSourceContextId: string | null;
}>): string {
  if (input.kind === "production-unavailable") {
    if (/\bproduction line\b/.test(input.utterance) || /\bwhich line\b/.test(input.utterance)) {
      return "This dataset has no production-line field, so a comparison across production lines is unavailable.";
    }
    if (/\bcaused\b/.test(input.utterance) || /\bwhy did\b/.test(input.utterance)) {
      return "This dataset does not establish a cause. Planned quantity, actual quantity, defects, and cost remain separate observations.";
    }
    return "I can describe the verified production gap. Opening a Problem, Scenario, Decision, or Execution remains a separate manager action.";
  }

  const allowed = productionScopeIds(input.workspaceId, input.authorizedSourceIds);
  const imports = listCsvRealDataImports(input.workspaceId).filter((entry) => {
    if (allowed && !allowed.includes(entry.sourceContextId)) return false;
    if (input.focusedSourceContextId && entry.sourceContextId !== input.focusedSourceContextId) return false;
    const records = entry.prepared.handoff?.dataset.records ?? [];
    return records.some((record) =>
      record.metricKey === "plannedProduction" ||
      record.metricKey === "actualProduction" ||
      record.metricKey === "defectiveUnits",
    );
  });
  if (imports.length === 0) {
    return allowed
      ? "This deck has no confirmed production dataset, so I will not use a dataset from another deck."
      : "I do not have a confirmed production dataset in this workspace.";
  }
  if (imports.length > 1) {
    return `More than one production dataset is in scope: ${imports.map((entry) => entry.prepared.fileName).join(", ")}. Name the file I should use.`;
  }
  const current = imports[0]!;
  const records = current.prepared.handoff?.dataset.records ?? [];
  const fact = (metricKey: string) => records.find((record) => record.objectKey === "production" && record.metricKey === metricKey) ?? null;
  const provenance = current.prepared.handoff?.factProvenance.find((entry) =>
    entry.objectKey === "production" && (entry.metricKey === "plannedProduction" || entry.metricKey === "actualProduction"),
  )?.provenance ?? null;
  const planned = fact("plannedProduction");
  const actual = fact("actualProduction");
  const variance = current.prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.variance") ?? null;
  const attainment = current.prepared.dataReality?.kpis.find((entry) => entry.kpiId === "kpi.production.plan-attainment") ?? null;
  const attainmentIssue = current.prepared.dataReality?.kpiIssues.find((entry) => entry.kpiId === "kpi.production.plan-attainment") ?? null;
  const period = provenance?.reportingPeriod ?? "unspecified period";
  const product = provenance?.productScope ?? "no single product scope";
  const unit = provenance?.unitStatus === "confirmed" ? "confirmed" : "unknown until a manager confirms it";
  const rows = provenance?.contributingSourceRecordIds?.join(", ") || "none recorded";
  const dataset = current.prepared.handoff?.dataset;
  const evidence = `Period ${period}. Product ${product}. Unit ${unit}. Dataset ${current.prepared.fileName}, id ${dataset?.id ?? "unspecified"}, version ${dataset?.version ?? "unspecified"}, import ${current.importId}. Contributing rows ${rows}. Validation ${current.prepared.dataReality?.status ?? "unavailable"}.`;
  const query = input.utterance;
  if (/\bplan to produce\b/.test(query)) {
    return planned
      ? `Planned production is ${formatMeasured(planned.value)}. ${evidence} Definition: sum of Planned Production for additive rows in one period and product scope.`
      : `Planned production is unavailable. ${evidence}`;
  }
  if (/\bactually produce\b/.test(query)) {
    return actual
      ? `Actual production is ${formatMeasured(actual.value)}. ${evidence} Definition: sum of Actual Production for additive rows in one period and product scope.`
      : `Actual production is unavailable. ${evidence}`;
  }
  if (/\bvariance\b/.test(query)) {
    return variance
      ? `Production variance is ${formatMeasured(variance.value)}. Definition: Actual Production − Planned Production. A positive result means production exceeded the plan, zero means it matched the plan, and a negative result means production was below the plan. Capacity utilization stays a separate metric. ${evidence}`
      : `Production variance is unavailable. ${evidence}`;
  }
  if (/\bpercentage\b/.test(query) || /\battainment\b/.test(query)) {
    return attainment
      ? `Production plan attainment is ${formatMeasured(attainment.value)}%. Definition: (Actual Production / Planned Production) × 100. This measures the share of the production plan achieved. Capacity utilization stays a separate metric. ${evidence}`
      : `Production plan attainment is unavailable${attainmentIssue ? `: ${attainmentIssue.message}` : ""}. ${evidence}`;
  }
  if (!variance || !planned || !actual) {
    return `Whether production met the plan is unavailable. ${evidence}`;
  }
  const comparison = variance.value === 0
    ? "Production matched the plan."
    : variance.value > 0
      ? `Production exceeded the plan by ${formatMeasured(variance.value)}.`
      : `Production was below the plan by ${formatMeasured(Math.abs(variance.value))}.`;
  const attainmentText = attainment
    ? ` Plan attainment is ${formatMeasured(attainment.value)}%.`
    : attainmentIssue
      ? ` Plan attainment is unavailable: ${attainmentIssue.message}`
      : "";
  return `${comparison}${attainmentText} ${evidence}`;
}

const PLAN_ATTAINMENT_KPI_ID = "kpi.production.plan-attainment";
const PRODUCTION_VARIANCE_KPI_ID = "kpi.production.variance";

function planAttainmentDefinition() {
  return getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === PLAN_ATTAINMENT_KPI_ID) ?? null;
}

function productionKpiDefinition(kpiId: string) {
  return getExecutiveOperationsKpiDefinitions().find((definition) => definition.id === kpiId) ?? null;
}

export function requestedProductionKpiId(
  utterance: string,
): typeof PLAN_ATTAINMENT_KPI_ID | typeof PRODUCTION_VARIANCE_KPI_ID | "ambiguous" | "unspecified" {
  const query = prepared(utterance);
  const variance = /\bvariance\b/.test(query);
  const attainment = /\bplan attainment\b/.test(query)
    || (/\bpercent(?:age)?\b/.test(query) && /\bplan\b/.test(query))
    || /\b(?:share|portion) of\b/.test(query) && /\bplan\b/.test(query)
    || (/\bproduction plan\b/.test(query) && /\b(?:achieve|achieved|attainment)\b/.test(query))
    || (/\b(?:achieve|achieved)\b/.test(query) && /\bproduction plan\b/.test(query));
  if (variance && attainment) return "ambiguous";
  if (variance) return PRODUCTION_VARIANCE_KPI_ID;
  if (attainment) return PLAN_ATTAINMENT_KPI_ID;
  return "unspecified";
}

function explicitProductionDates(utterance: string): Readonly<{ from: string; to: string }> | null {
  const dates = utterance.match(/\d{4}-\d{2}-\d{2}/g);
  if (!dates || dates.length === 0) return null;
  const sorted = [...dates].sort();
  return Object.freeze({ from: sorted[0]!, to: sorted[sorted.length - 1]! });
}

function phrasePresent(utterance: string, phrase: string): boolean {
  const name = phrase.trim();
  if (name.length < 2) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:[^A-Za-z0-9]|$)`, "i").test(utterance);
}

function extractedObjectName(utterance: string): string | null {
  const patterns = [
    /\bdid\s+([A-Za-z0-9][^?.!]{0,80}?)\s+achieve\b/i,
    /\bplan attainment for\s+([A-Za-z0-9][^?.!]{0,80}?)(?=\s+during|\s+this|\s+in|[?.!]|$)/i,
    /\bproduction plan for\s+([A-Za-z0-9][^?.!]{0,80}?)(?=\s+during|\s+this|\s+in|[?.!]|$)/i,
  ];
  for (const pattern of patterns) {
    const name = utterance.match(pattern)?.[1]?.trim().replace(/[.?!]+$/g, "") ?? "";
    if (!name || /^(?:we|it|they|them|production|the|this|that|its|their|a|an)$/i.test(name)) continue;
    return name;
  }
  return null;
}

function resolveNamedProductionObject(
  workspaceId: WorkspaceId,
  utterance: string,
):
  | { readonly status: "none" }
  | { readonly status: "missing"; readonly name: string }
  | { readonly status: "ambiguous"; readonly name: string; readonly objects: readonly CanonicalOrganizationalObject[] }
  | { readonly status: "resolved"; readonly object: CanonicalOrganizationalObject } {
  const objects = listCanonicalObjects(workspaceId).filter((object) => object.lifecycleStatus === "ACTIVE");
  const hits = objects.filter((object) => phrasePresent(utterance, object.displayName));
  const matches = hits.filter((object) => !hits.some((other) =>
    other.canonicalObjectId !== object.canonicalObjectId &&
    other.displayName.length > object.displayName.length &&
    phrasePresent(other.displayName, object.displayName)));
  if (matches.length > 1) {
    return { status: "ambiguous", name: matches[0]!.displayName, objects: matches };
  }
  if (matches.length === 1) return { status: "resolved", object: matches[0]! };
  const extracted = extractedObjectName(utterance);
  if (!extracted) return { status: "none" };
  const byName = objects.filter((object) => object.displayName.trim().toLowerCase() === extracted.toLowerCase());
  if (byName.length > 1) return { status: "ambiguous", name: extracted, objects: byName };
  if (byName.length === 1) return { status: "resolved", object: byName[0]! };
  return { status: "missing", name: extracted };
}

function asksSelectedWeek(query: string): boolean {
  return /\b(?:selected|current|this) week\b/.test(query);
}

export function nexoCauseEvidenceQuestion(utterance: string): boolean {
  return asksNexoCauseEvidence(prepared(utterance));
}

export function nexoCauseShowQuestion(utterance: string): boolean {
  const query = prepared(utterance);
  return /\bshow\b/.test(query) && /\b(?:nexocause|investigation)\b/.test(query);
}

export type NexoCauseShowTarget = Readonly<{
  deckId: string;
  deckName: string;
  investigationId: string;
  hypothesisId: string;
  canonicalObjectId: string;
}>;

export function nexoCauseShowTarget(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
  focusedObjectLabel?: string | null;
}>): NexoCauseShowTarget | null {
  if (!nexoCauseShowQuestion(input.utterance)) return null;
  const resolved = resolveNexoCauseTurn({ ...input, query: prepared(input.utterance), mode: "show" });
  return resolved.target;
}

function asksNexoCauseEvidence(query: string): boolean {
  if (/\b(?:relevant|responsib)/.test(query)) return false;
  const causal = /\b(?:why|cause|caused|fell below)\b/.test(query);
  const evidence = /\b(?:evidence|fell below|shortfall)\b/.test(query);
  return causal && evidence;
}

function causalPeriod(
  utterance: string,
  query: string,
  selectedPeriod?: Readonly<{ from: string; to: string }> | null,
): Readonly<{ from: string; to: string }> | null {
  return explicitProductionDates(utterance)
    ?? ((/\b(?:this|selected|current) (?:period|week)\b/.test(query) && selectedPeriod?.from && selectedPeriod.to) ? selectedPeriod : null);
}

function observationCoversPeriod(label: string | null, period: Readonly<{ from: string; to: string }> | null): boolean {
  if (!period) return true;
  if (!label) return false;
  const dates = label.match(/\d{4}-\d{2}-\d{2}/g) ?? [];
  if (dates.length === 0) return false;
  return dates.some((date) => historicalTimestampInRange(date, period));
}

function evidenceItemText(item: CausalEvidenceItem): string {
  const period = item.periodLabel ?? "unrecorded";
  const source = item.sourceKey ?? "none";
  const dataset = item.datasetId ?? "none";
  if (item.selectionNote || item.resolvedValue == null) {
    return `${item.observationId}: ${item.selectionNote ?? "The value is withheld."} Source ${source}. Dataset ${dataset}. Period ${period}.`;
  }
  const row = item.recordId ? ` · CSV row ${item.recordId}` : "";
  return `${item.observationId}: ${item.statement || "observation"} · ${item.availability} · ${item.fieldName ?? "no field"} ${item.resolvedValue}${row} · source ${source} · dataset ${dataset} · period ${period}`;
}

function nexoCauseEvidenceAnswer(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  query: string;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
  focusedObjectLabel?: string | null;
}>): string | null {
  if (!asksNexoCauseEvidence(input.query)) return null;
  return resolveNexoCauseTurn({ ...input, mode: "answer" }).text;
}

function resolveNexoCauseTurn(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  query: string;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
  focusedObjectLabel?: string | null;
  mode: "answer" | "show";
}>): Readonly<{ text: string | null; target: NexoCauseShowTarget | null }> {
  const none = { text: null, target: null } as const;
  if (input.mode === "answer" && !asksNexoCauseEvidence(input.query)) return none;
  if (input.mode === "show" && !nexoCauseShowQuestion(input.utterance)) return none;
  let named = resolveNamedProductionObject(input.workspaceId, input.utterance);
  if (named.status === "none" && input.focusedObjectLabel && /\b(?:it|its|this object|that object)\b/i.test(input.utterance)) {
    const focused = listCanonicalObjects(input.workspaceId).filter((object) =>
      object.lifecycleStatus === "ACTIVE" && object.displayName.trim().toLowerCase() === input.focusedObjectLabel?.trim().toLowerCase());
    if (focused.length === 1) named = { status: "resolved", object: focused[0]! };
  }
  const say = (text: string, target: NexoCauseShowTarget | null = null) => ({ text, target });
  if (named.status === "none") return say("Which Object should I inspect in NexoCause?");
  if (named.status === "missing") {
    return say(`I don't see an Object named "${named.name}" in this Workspace, so I will not investigate another subject in its place.`);
  }
  if (named.status === "ambiguous") {
    const labels = named.objects.map((object) => `${object.displayName} (${object.canonicalObjectId})`).join("; ");
    return say(`More than one Object matches that question. Which Object should I inspect: ${labels}?`);
  }
  const object = named.object;
  const period = causalPeriod(input.utterance, input.query, input.selectedPeriod);
  const varianceUtterance = explicitProductionDates(input.utterance)
    ? `What was the production variance for ${object.displayName} on ${explicitProductionDates(input.utterance)!.from}`
    : period
      ? `What was the production variance for ${object.displayName} during the selected week?`
      : `What was the production variance for ${object.displayName}?`;
  const shortfall = objectPlanAttainmentAnswer({
    workspaceId: input.workspaceId,
    utterance: varianceUtterance,
    query: prepared(varianceUtterance),
    selectedPeriod: input.selectedPeriod ?? null,
    focusedObjectLabel: object.displayName,
  });
  const measured = `Measured shortfall: ${shortfall ?? "Production Variance is not available for this Object."} A variance establishes a quantity gap. It does not establish a cause.`;
  const matches: { deckId: string; deckName: string; investigationId: string; title: string; hypothesisId: string; statement: string }[] = [];
  for (const deck of listWorkspaceDecks(input.workspaceId)) {
    if (deck.kind !== "DEPARTMENT") continue;
    for (const investigation of listCausalInvestigations(input.workspaceId, deck.deckId)) {
      if (investigation.lifecycleStatus === "ARCHIVED" || investigation.lifecycleStatus === "DELETED") continue;
      for (const hypothesis of listCausalHypotheses(input.workspaceId, investigation.investigationId)) {
        if (hypothesis.status === "ARCHIVED") continue;
        if (!hypothesis.canonicalObjectIds.includes(object.canonicalObjectId)) continue;
        matches.push({
          deckId: deck.deckId,
          deckName: deck.name,
          investigationId: investigation.investigationId,
          title: investigation.title,
          hypothesisId: hypothesis.hypothesisId,
          statement: hypothesis.statement,
        });
      }
    }
  }
  if (matches.length > 1) {
    const choices = matches.map((match) => `${match.title} (${match.investigationId})`).join("; ");
    return say(`${object.displayName} (${object.canonicalObjectId}) has more than one NexoCause investigation. Which investigation should I read: ${choices}?`);
  }
  if (matches.length === 0) {
    return say(`${object.displayName} (${object.canonicalObjectId}). NexoCause has no investigation for this Object. Open NexoCause on a department Deck and create an investigation there. I did not create one. ${measured}`);
  }
  const match = matches[0]!;
  const reading = resolveCausalInvestigationEvidence({
    workspaceId: input.workspaceId,
    deckId: match.deckId,
    investigationId: match.investigationId,
    hypothesisId: match.hypothesisId,
  });
  if (reading.status !== "ready") {
    return say(`${object.displayName} (${object.canonicalObjectId}). NexoCause could not read investigation ${match.investigationId}: ${reading.reason}. I did not treat that as a cause. ${measured}`);
  }
  const report = reading.report;
  const covered = report.items.filter((item) => observationCoversPeriod(item.periodLabel, period));
  const outside = report.items.length - covered.length;
  const evidence = covered.length === 0
    ? `No NexoCause observation covers ${period ? `${period.from} through ${period.to}` : "the requested period"}. ${outside > 0 ? `${outside} observation${outside === 1 ? " is" : "s are"} outside that period and ${outside === 1 ? "was" : "were"} not used.` : "The investigation has no evidence items."}`
    : covered.map((item) => evidenceItemText(item)).join(" ");
  const rangeText = period ? `${period.from} through ${period.to}` : "the available investigation records";
  const text = [
    `${object.displayName} (${object.canonicalObjectId}) — NexoCause for ${rangeText}.`,
    measured,
    `Investigation ${match.title} (${match.investigationId}) on ${match.deckName}.`,
    `Unverified hypothesis ${match.hypothesisId}: ${match.statement.replace(/[.]+$/g, "")}. Status ${report.hypothesisStatus}.`,
    `Evidence: ${evidence}`,
    `NexoCause reading: ${report.causalStatement} Cause established: ${report.evidenceSupportedCausal ? "yes" : "no"}.`,
  ].join(" ");
  if (input.mode === "show") {
    return say(
      `Showing the NexoCause investigation on ${match.deckName}. The Executive deck does not hold this investigation. ${text}`,
      {
        deckId: match.deckId,
        deckName: match.deckName,
        investigationId: match.investigationId,
        hypothesisId: match.hypothesisId,
        canonicalObjectId: object.canonicalObjectId,
      },
    );
  }
  return say(text);
}

function historicalTimestampInRange(timestamp: string, range: { readonly from: string; readonly to: string }): boolean {
  if (range.from.length > 0 && timestamp < range.from) return false;
  if (range.to.length > 0 && timestamp > range.to) return false;
  return true;
}

function confirmedMapping(prepared: CsvPreparedImport, targetId: string): CsvColumnMapping | null {
  return prepared.mapping.mappings.find((entry) =>
    entry.confirmed && !entry.ignored && entry.targetId === targetId) ?? null;
}

function mappingUnit(mapping: CsvColumnMapping): string {
  const semantic = mapping.semantic?.unit?.trim();
  if (semantic) return semantic;
  return CSV_MAPPING_TARGETS.find((target) => target.targetId === mapping.targetId)?.unit?.trim() ?? "";
}

function objectPlanAttainmentAnswer(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  query: string;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
  focusedObjectLabel?: string | null;
}>): string | null {
  let named = resolveNamedProductionObject(input.workspaceId, input.utterance);
  if (named.status === "none" && input.focusedObjectLabel && /\b(?:it|its|this object|that object)\b/i.test(input.utterance)) {
    const focused = listCanonicalObjects(input.workspaceId).filter((object) =>
      object.lifecycleStatus === "ACTIVE" && object.displayName.trim().toLowerCase() === input.focusedObjectLabel?.trim().toLowerCase());
    if (focused.length === 1) named = { status: "resolved", object: focused[0]! };
  }
  if (named.status === "none") return null;
  const requested = requestedProductionKpiId(input.utterance);
  if (named.status === "missing") {
    return `I don't see an Object named "${named.name}" in this Workspace, so I will not use another subject or the current CSV in its place.`;
  }
  if (named.status === "ambiguous") {
    const labels = named.objects.map((object) => `${object.displayName} (${object.canonicalObjectId})`).join("; ");
    return `More than one Object in this Workspace matches "${named.name}". Which Object should I use: ${labels}?`;
  }
  const object = named.object;
  if (requested === "ambiguous") {
    return `Both Production Plan Attainment (${PLAN_ATTAINMENT_KPI_ID}) and Production Variance (${PRODUCTION_VARIANCE_KPI_ID}) could answer that for ${object.displayName}. Which KPI should I calculate?`;
  }
  const selection = getCanonicalObjectKpiSelection(input.workspaceId, object.canonicalObjectId);
  const approved = selection?.kpiIds ?? [];
  const chosenId = requested === "unspecified"
    ? approved.includes(PLAN_ATTAINMENT_KPI_ID) && approved.includes(PRODUCTION_VARIANCE_KPI_ID)
      ? "ambiguous"
      : approved.includes(PLAN_ATTAINMENT_KPI_ID)
        ? PLAN_ATTAINMENT_KPI_ID
        : approved.includes(PRODUCTION_VARIANCE_KPI_ID)
          ? PRODUCTION_VARIANCE_KPI_ID
          : PLAN_ATTAINMENT_KPI_ID
    : requested;
  if (chosenId === "ambiguous") {
    return `Both Production Plan Attainment (${PLAN_ATTAINMENT_KPI_ID}) and Production Variance (${PRODUCTION_VARIANCE_KPI_ID}) are approved for ${object.displayName}. Which KPI should I calculate?`;
  }
  const definition = productionKpiDefinition(chosenId) ?? planAttainmentDefinition();
  const kpiName = definition?.name ?? "Production Plan Attainment";
  if (!selection) {
    return `KPI selection for ${object.displayName} has not been reviewed. ${kpiName} is not an approved KPI, so I did not calculate it.`;
  }
  if (!definition || !selection.kpiIds.includes(definition.id)) {
    return `${kpiName} is not in the approved KPI selection for ${object.displayName}. I did not calculate it.`;
  }
  if (asksSelectedWeek(input.query) && !explicitProductionDates(input.utterance) && (!input.selectedPeriod?.from || !input.selectedPeriod.to)) {
    return `I need the start and end dates of the selected week before I can calculate ${kpiName} for ${object.displayName}.`;
  }
  const period = explicitProductionDates(input.utterance) ?? (asksSelectedWeek(input.query) ? input.selectedPeriod ?? null : null);
  const allowed = productionScopeIds(input.workspaceId, undefined);
  const imports = listCsvRealDataImports(input.workspaceId).filter((item) =>
    item.prepared.ready && (!allowed || allowed.includes(item.sourceContextId)));
  const scans: Array<{
    fileName: string;
    sourceContextId: string;
    datasetId: string;
    planned: number;
    actual: number;
    rows: readonly string[];
    productTextMatched: boolean;
    gap: string | null;
  }> = [];
  const confirmedFiles: string[] = [];
  let productTextMatched = false;
  let linkedOutsidePeriod = false;
  for (const item of imports) {
    const prepared = item.prepared;
    const plannedMapping = confirmedMapping(prepared, "production.planned");
    const actualMapping = confirmedMapping(prepared, "production.actual");
    const dateMapping = confirmedMapping(prepared, "date");
    if (!plannedMapping || !actualMapping || !dateMapping) continue;
    confirmedFiles.push(prepared.fileName);
    const plannedUnit = mappingUnit(plannedMapping);
    const actualUnit = mappingUnit(actualMapping);
    if (plannedUnit !== actualUnit) {
      scans.push({
        fileName: prepared.fileName,
        sourceContextId: item.sourceContextId,
        datasetId: prepared.handoff?.dataset.id ?? item.sourceContextId,
        planned: 0,
        actual: 0,
        rows: [],
        productTextMatched: false,
        gap: `Planned production (${plannedUnit || "unconfirmed"}) and actual production (${actualUnit || "unconfirmed"}) on ${prepared.fileName} are not compatible, so I did not combine them for ${object.displayName}.`,
      });
      continue;
    }
    const productColumn = prepared.parse.columns.find((column) => column.normalizedName === "product") ?? null;
    const links = object.sourceLinks.filter((link) =>
      link.datasetId === item.sourceContextId || link.datasetId === prepared.handoff?.dataset.id);
    const linkedKeys = new Set(links.map((link) => link.sourceKey));
    const eligible = prepared.parse.records.filter((record) => {
      const rawDate = record.values[dateMapping.columnIndex];
      const date = typeof rawDate === "string" ? rawDate.trim() : "";
      const rawProduct = productColumn ? record.values[productColumn.index] : null;
      const product = typeof rawProduct === "string" ? rawProduct.trim() : "";
      if (product && product.toLowerCase() === object.displayName.trim().toLowerCase()) productTextMatched = true;
      const linked = Boolean(product) && linkedKeys.has(product);
      if (linked && period && !historicalTimestampInRange(date, period)) {
        linkedOutsidePeriod = true;
        return false;
      }
      if (period && !historicalTimestampInRange(date, period)) return false;
      if (!linked) return false;
      const plannedValue = record.values[plannedMapping.columnIndex];
      const actualValue = record.values[actualMapping.columnIndex];
      return typeof plannedValue === "number" && Number.isFinite(plannedValue) &&
        typeof actualValue === "number" && Number.isFinite(actualValue);
    });
    if (eligible.length === 0) continue;
    const filtered: CsvParseResult = { ...prepared.parse, records: eligible };
    const planned = productionQuantityAggregate(
      filtered, prepared.mapping, plannedMapping.columnIndex, plannedMapping.sourceColumn, plannedMapping.quantitySemantics,
    );
    const actual = productionQuantityAggregate(
      filtered, prepared.mapping, actualMapping.columnIndex, actualMapping.sourceColumn, actualMapping.quantitySemantics,
    );
    if (!planned.ok || !actual.ok) {
      scans.push({
        fileName: prepared.fileName,
        sourceContextId: item.sourceContextId,
        datasetId: prepared.handoff?.dataset.id ?? item.sourceContextId,
        planned: 0,
        actual: 0,
        rows: [],
        productTextMatched,
        gap: !planned.ok ? planned.message : actual.ok ? null : actual.message,
      });
      continue;
    }
    const sameRows = planned.recordIds.length === actual.recordIds.length &&
      planned.recordIds.every((recordId, index) => recordId === actual.recordIds[index]);
    if (!sameRows) {
      scans.push({
        fileName: prepared.fileName,
        sourceContextId: item.sourceContextId,
        datasetId: prepared.handoff?.dataset.id ?? item.sourceContextId,
        planned: planned.value,
        actual: actual.value,
        rows: [],
        productTextMatched,
        gap: `Planned and actual rows on ${prepared.fileName} do not refer to the same CSV rows, so I did not combine them for ${object.displayName}.`,
      });
      continue;
    }
    scans.push({
      fileName: prepared.fileName,
      sourceContextId: item.sourceContextId,
      datasetId: prepared.handoff?.dataset.id ?? item.sourceContextId,
      planned: planned.value,
      actual: actual.value,
      rows: planned.recordIds,
      productTextMatched,
      gap: null,
    });
  }
  const usable = scans.filter((scan) => scan.gap == null && scan.rows.length > 0);
  if (usable.length > 1) {
    return `${object.displayName} has linked production rows in more than one source for ${period ? `${period.from} through ${period.to}` : "the available dates"}. Which source should I use: ${usable.map((scan) => scan.fileName).join(", ")}?`;
  }
  if (usable.length === 1) {
    const scan = usable[0]!;
    const computed = computeNexoraKPI(definition, [
      {
        objectKey: definition.objectKey,
        metricKey: "actualProduction",
        value: scan.actual,
        sourceDatasetId: scan.datasetId,
        nexoraObjectId: object.canonicalObjectId,
      },
      {
        objectKey: definition.objectKey,
        metricKey: "plannedProduction",
        value: scan.planned,
        sourceDatasetId: scan.datasetId,
        nexoraObjectId: object.canonicalObjectId,
      },
    ], { calculatedAt: period?.to ?? scans[0]?.datasetId ?? object.updatedAt });
    const rangeText = period
      ? `${period.from} through ${period.to}`
      : "the contributing row dates";
    const quantities = `${object.displayName} — ${kpiName} for ${rangeText}. Planned quantity ${formatMeasured(scan.planned)}. Actual quantity ${formatMeasured(scan.actual)}.`;
    const evidence = `Source ${scan.fileName}. CSV rows ${scan.rows.join(", ")}.`;
    const result = computed.kpis.find((kpi) => kpi.kpiId === definition.id);
    if (result && definition.id === PRODUCTION_VARIANCE_KPI_ID) {
      return `${quantities} Variance ${formatMeasured(result.value)}. Definition: Actual Production − Planned Production. A positive result means production exceeded the plan, zero means it matched the plan, and a negative result means production was below the plan. Unit ${definition.unit}. ${evidence}`;
    }
    if (result) return `${quantities} Attainment ${formatMeasured(result.value)}%. ${evidence}`;
    const issue = computed.issues[0]?.message ?? "the KPI could not be computed from these quantities.";
    const label = definition.id === PRODUCTION_VARIANCE_KPI_ID ? "Variance" : "Attainment";
    return `${quantities} ${label} is unavailable: ${issue} ${evidence}`;
  }
  const blocked = scans.find((scan) => scan.gap);
  if (blocked?.gap) return blocked.gap;
  if (linkedOutsidePeriod && period) {
    return `No linked rows for ${object.displayName} fall within ${period.from} through ${period.to}. I did not use rows from another period.`;
  }
  if (confirmedFiles.length > 0) {
    const productClause = productTextMatched
      ? ` Rows include the product text "${object.displayName}", but a product name is not a confirmed Object link.`
      : "";
    return `Planned production and actual production are confirmed on ${confirmedFiles.join(", ")}.${productClause} None of those rows has a confirmed link to the Object ${object.displayName}. A shared Deck or a company-wide mapping does not establish that link. Object Explorer can link a source record key to this Object. There is no manager control that confirms an entire production file belongs to the Object.`;
  }
  return `I don't have confirmed planned production and actual production columns for ${object.displayName} in this Workspace.`;
}

export function answerAdvisorDataInquiry(input: Readonly<{
  workspaceId: WorkspaceId;
  utterance: string;
  dialogue?: AdvisorDataDialogue;
  focusedObjectLabel?: string | null;
  context?: AdvisorDataContext;
  conversationContinuity?: ConversationContinuitySnapshot | null;
  authorizedSourceIds?: readonly string[] | null;
  selectedPeriod?: Readonly<{ from: string; to: string }> | null;
  nexoRoutingContext?: NexoFamilyAdvisorRoutingContext | null;
}>): AdvisorDataInquiryAnswer | null {
  const context = input.context ?? projectAdvisorDataContext(input.workspaceId);
  const listed = input.dialogue?.listedSourceContextIds ?? emptyAdvisorDataDialogue.listedSourceContextIds;
  const dialogue: AdvisorDataDialogue = Object.freeze({
    sourceContextId: input.dialogue?.sourceContextId ?? null,
    fieldColumn: input.dialogue?.fieldColumn ?? null,
    listedSourceContextIds: listed,
  });
  const query = prepared(input.utterance);
  if (!query) return null;
  const payable = answerAccountsPayableInquiry({
    workspaceId: input.workspaceId,
    utterance: input.utterance,
    selectedPeriod: input.selectedPeriod ?? null,
    focusedObjectLabel: input.focusedObjectLabel ?? null,
  });
  if (payable) return answer(payable, dialogue, "analytical-capability", context);
  if (nexoCauseShowQuestion(input.utterance)) {
    const shown = resolveNexoCauseTurn({
      workspaceId: input.workspaceId,
      utterance: input.utterance,
      query,
      selectedPeriod: input.selectedPeriod ?? null,
      focusedObjectLabel: input.focusedObjectLabel ?? null,
      mode: "show",
    });
    if (shown.text) return answer(shown.text, dialogue, "evidence-relevance", context);
  }
  const causalEvidence = nexoCauseEvidenceAnswer({
    workspaceId: input.workspaceId,
    utterance: input.utterance,
    query,
    selectedPeriod: input.selectedPeriod ?? null,
    focusedObjectLabel: input.focusedObjectLabel ?? null,
  });
  if (causalEvidence) return answer(causalEvidence, dialogue, "evidence-relevance", context);
  const kind = classifyAdvisorDataConversation(input.utterance);
  if (kind === "production-performance" || kind === "production-unavailable") {
    const objectAttainment = kind === "production-performance"
      ? objectPlanAttainmentAnswer({
          workspaceId: input.workspaceId,
          utterance: input.utterance,
          query,
          selectedPeriod: input.selectedPeriod ?? null,
          focusedObjectLabel: input.focusedObjectLabel ?? null,
        })
      : null;
    const productionText = objectAttainment ?? productionInquiryAnswer({
      workspaceId: input.workspaceId,
      utterance: query,
      kind,
      authorizedSourceIds: input.authorizedSourceIds,
      focusedSourceContextId: dialogue.sourceContextId,
    });
    const productionFactsUnavailable = kind === "production-performance" && (
      productionText.includes("no confirmed production dataset") ||
      productionText.includes("do not have a confirmed production dataset") ||
      productionText.includes("Whether production met the plan is unavailable")
    );
    if (productionFactsUnavailable) {
      const nexoFamily = routeNexoFamilyAdvisorInquiry({
        workspaceId: input.workspaceId,
        utterance: input.utterance,
        dialogue,
        routingContext: input.nexoRoutingContext ?? null,
        bypassAuthoritativeRoute: true,
      });
      if (nexoFamily) return nexoFamily;
    }
    return answer(
      productionText,
      dialogue,
      kind,
      context,
    );
  }
  const nexoFamily = routeNexoFamilyAdvisorInquiry({
    workspaceId: input.workspaceId,
    utterance: input.utterance,
    dialogue,
    routingContext: input.nexoRoutingContext ?? null,
  });
  if (nexoFamily) return nexoFamily;
  const listedCsv = csvSources(context);
  const activeCsv = resolveActiveCsv(context, query, dialogue);
  const bind = (source: AdvisorDataSource, fieldColumn: string | null = dialogue.fieldColumn): AdvisorDataDialogue => Object.freeze({
    sourceContextId: source.sourceContextId,
    fieldColumn,
    listedSourceContextIds: dialogue.listedSourceContextIds,
  });

  if (kind === "object-provenance") {
    const named = query.match(/\b(?:what|which) csv is (.+?) using\b/)?.[1]?.trim()
      ?? query.match(/\bcurrently selected (.+?) subject\b/)?.[1]?.trim();
    const objectLabel = named || input.focusedObjectLabel || "this";
    return answer(objectDataAnswer(context, objectLabel), dialogue, kind, context, csvSources(context).filter((source) =>
      source.relatedObjectLabels.some((label) => compactDataToken(label) === compactDataToken(objectLabel)),
    ));
  }
  if (kind === "existing-data-bridge") {
    const topic = input.focusedObjectLabel ?? "this";
    return answer(investigateAnswer(context, topic), dialogue, kind, context, sourcesForTopic(context, topic));
  }
  if (kind === "capability-csv") {
    return answer(csvCapability(), dialogue, kind, context);
  }
  if (kind === "concept-data-source") {
    return answer(dataSourceConcept(), dialogue, kind, context);
  }
  if (kind === "concept-data") {
    return answer(dataConcept(context), dialogue, kind, context, listedCsv);
  }
  if (kind === "csv-availability") {
    return answer(csvAvailability(context), listingDialogue(dialogue, listedCsv), kind, context, listedCsv);
  }
  if (kind === "explain-all-csv") {
    return answer(explainAllCsv(context), listingDialogue(dialogue, listedCsv), kind, context, listedCsv);
  }
  if (kind === "pending-inventory") {
    const pending = listedCsv.filter((entry) => entry.lifecycle === "pending");
    return answer(pendingInventory(context), listingDialogue(dialogue, pending), kind, context, pending);
  }
  if (kind === "source-semantics" || kind === "source-contents") {
    if (!activeCsv) {
      return listedCsv.length > 1
        ? answer("Which CSV source should I inspect?", dialogue, kind, context, listedCsv)
        : null;
    }
    return answer(describeSourceContents(activeCsv), bind(activeCsv), kind, context, [activeCsv]);
  }
  if (kind === "field-coverage" || kind === "analytical-capability" || kind === "evidence-relevance" || kind === "bounded-interpretation" || kind === "field-values") {
    if (!activeCsv) {
      return listedCsv.length > 1
        ? answer("Which CSV source should I inspect?", dialogue, kind, context, listedCsv)
        : null;
    }
    if (kind === "field-coverage") {
      return answer(fieldCoverageAnswer(activeCsv), bind(activeCsv), kind, context, [activeCsv]);
    }
    if (kind === "analytical-capability") {
      return answer(kpiAnswer(activeCsv), bind(activeCsv), kind, context, [activeCsv]);
    }
    if (kind === "evidence-relevance") {
      return answer(evidenceAnswer(activeCsv, evidenceObjectLabel(query, input.focusedObjectLabel ?? null)), bind(activeCsv), kind, context, [activeCsv]);
    }
    if (kind === "bounded-interpretation") {
      return answer(conclusionAnswer(activeCsv), bind(activeCsv), kind, context, [activeCsv]);
    }
    const namedField = findFields(context, query, bind(activeCsv))[0] ?? null;
    const wantsRows = /\brows?\b/.test(query) && !namedField;
    return answer(valuesAnswer(activeCsv, namedField, wantsRows), bind(activeCsv, namedField?.column ?? null), kind, context, [activeCsv]);
  }
  if (kind === "inventory" || kind === "source-inventory") {
    const text = kind === "inventory" && isDataLibraryInventoryRequest(query)
      ? inventoryCensus(context, query)
      : listLibrary(context, kind === "inventory");
    return answer(text, listingDialogue(dialogue, listedCsv), kind, context, listedCsv);
  }

  if (/\bexplain\b/.test(query) && /\bpending (?:one|file|source)\b/.test(query)) {
    const pending = listedCsv.filter((entry) => entry.lifecycle === "pending");
    if (pending.length === 1 && pending[0]) {
      return answer(describeSourceContents(pending[0]), Object.freeze({
        sourceContextId: pending[0].sourceContextId,
        fieldColumn: dialogue.fieldColumn,
        listedSourceContextIds: dialogue.listedSourceContextIds,
      }), "specific-source", context, pending);
    }
  }

  const ordinal = ordinalIndex(query);
  const listedIds = dialogue.listedSourceContextIds ?? [];
  if (ordinal != null && /\bexplain\b/.test(query) && listedIds.length > 0) {
    const id = ordinal < 0 ? listedIds[listedIds.length - 1] : listedIds[ordinal];
    const source = id ? sourceById(context, id) : null;
    if (source) {
      return answer(describeSourceContents(source), Object.freeze({
        sourceContextId: source.sourceContextId,
        fieldColumn: dialogue.fieldColumn,
        listedSourceContextIds: dialogue.listedSourceContextIds,
      }), "specific-source", context, [source]);
    }
  }

  const listAsk = /\b(?:what (?:data |files |sources )?(?:do (?:you|we) have|have (?:you|we) got)|which files|what sources)\b/.test(query)
    || /^what data do we have$/.test(query);
  if (listAsk && !/\bfor\b/.test(query) && !/\busing\b/.test(query)) {
    return answer(listLibrary(context), listingDialogue(dialogue, listedCsv), "inventory", context, listedCsv);
  }

  if (/\b(?:what (?:data )?are we missing|what(?:'s| is) missing|do we have (\w+) data)\b/.test(query) || /\bdo we have\b/.test(query) && /\bdata\b/.test(query)) {
    if (/\bsupplier|vendor|weather\b/.test(query) || /\bmissing\b/.test(query)) {
      return Object.freeze({
        text: missingDataAnswer(context, query),
        dialogue,
        clarification: null,
        mutatesStage: false,
        mutatesDataReality: false,
      });
    }
  }

  const namedFile = query.match(/([^\s\\/]+\.csv)/i)?.[1]
    ?? (/\b(?:that file|this (?:csv|file|source)|the file we were discussing|this source)\b/.test(query) ? sourceById(context, dialogue.sourceContextId)?.label ?? activeCsv?.label ?? null : null);
  const fileSources = namedFile ? findSourcesByLabel(context, namedFile.replace(/ file$/, "")) : [];
  const exactNamed = namedFile
    ? fileSources.filter((source) => source.label.toLowerCase() === namedFile.toLowerCase())
    : [];
  const explicitSource = dialogue.sourceContextId ? sourceById(context, dialogue.sourceContextId) : null;
  const explicitNamed = explicitSource && exactNamed.some((source) => source.sourceContextId === explicitSource.sourceContextId)
    ? explicitSource
    : null;
  const uniqueFile = exactNamed.length === 1
    ? exactNamed[0]
    : explicitNamed
      ? explicitNamed
      : fileSources.length === 1
        ? fileSources[0]
        : dialogue.sourceContextId && /\b(?:that file|this (?:csv|file|source)|the file)\b/.test(query)
          ? sourceById(context, dialogue.sourceContextId)
          : activeCsv && /\bi mean\b/.test(query)
            ? activeCsv
            : null;

  if (namedFile && fileSources.length === 0) {
    return answer(`I don't currently have a source named ${namedFile}.`, dialogue, "specific-source", context);
  }
  if (namedFile && !uniqueFile && fileSources.length > 1) {
    return answer(`${namedFile} matches more than one source. Which source do you mean?`, dialogue, "specific-source", context, fileSources);
  }
  if (uniqueFile && (kind === "specific-source" || /\bi mean\b/.test(query)) && !/\b(?:what does|which columns|kpi|evidence|conclude|contain|explain|values?|range|rows?|objects?|related|use)\b/.test(query)) {
    return answer(`I'll use ${uniqueFile.label}.${pendingSourceClause(uniqueFile)}`, bind(uniqueFile), "specific-source", context, [uniqueFile]);
  }
  if (uniqueFile && (kind === "historical-status" || /\bdo you still (?:have|use)\b/.test(query) || /\bdo you have\b/.test(query) && /\.csv\b/.test(query))) {
    if (uniqueFile.lifecycle === "historical") {
      return answer(`${uniqueFile.label} is no longer active. It was removed and is not currently used as accepted evidence.`, {
        sourceContextId: uniqueFile.sourceContextId,
        fieldColumn: dialogue.fieldColumn,
        listedSourceContextIds: dialogue.listedSourceContextIds,
      }, "historical-status", context, [uniqueFile]);
    }
    if (uniqueFile.lifecycle === "pending") {
      return answer(`Yes. ${uniqueFile.label} is in the Data Library, but it is still pending review and is not being used as accepted evidence yet.`, {
        sourceContextId: uniqueFile.sourceContextId,
        fieldColumn: dialogue.fieldColumn,
        listedSourceContextIds: dialogue.listedSourceContextIds,
      }, "source-status", context, [uniqueFile]);
    }
    return answer(`Yes. ${uniqueFile.label} is currently in use.`, {
      sourceContextId: uniqueFile.sourceContextId,
      fieldColumn: dialogue.fieldColumn,
      listedSourceContextIds: dialogue.listedSourceContextIds,
    }, "source-status", context, [uniqueFile]);
  }

  if (uniqueFile && /\b(?:contain|what's in|what is in|what else|describe|explain|what is |ready|clarif|objects? (?:use|related)|remove)\b/.test(query)) {
    if (/\bready\b/.test(query)) {
      const text = uniqueFile.lifecycle === "committed"
        ? `${uniqueFile.label} is ready.`
        : `${uniqueFile.label} is still under review.`;
      return Object.freeze({ text, dialogue: { sourceContextId: uniqueFile.sourceContextId, fieldColumn: dialogue.fieldColumn }, clarification: null, mutatesStage: false, mutatesDataReality: false });
    }
    if (/\bclarif\b/.test(query)) {
      const unresolved = uniqueFile.fields.filter((field) => field.confidence === "likely" || field.confidence === "ambiguous" || field.confidence === "unresolved");
      const text = unresolved.length
        ? `${uniqueFile.label} still needs clarification for ${unresolved.map((field) => field.column).join(", ")}.`
        : `${uniqueFile.label} has no unresolved field meanings.`;
      return Object.freeze({ text, dialogue: { sourceContextId: uniqueFile.sourceContextId, fieldColumn: dialogue.fieldColumn }, clarification: null, mutatesStage: false, mutatesDataReality: false });
    }
    if (/\bobjects? (?:use|related)|related to\b/.test(query) || /\bwhich objects\b/.test(query)) {
      const text = uniqueFile.lifecycle === "committed"
        ? (uniqueFile.relatedObjectLabels.length
          ? `${uniqueFile.label} currently supports ${uniqueFile.relatedObjectLabels.join(", ")}. That is a data relationship, not a claim that the file caused those conditions.`
          : `${uniqueFile.label} has no established object relationship yet.`)
        : uniqueFile.relatedObjectLabels.length
          ? `${uniqueFile.label} may later relate to ${uniqueFile.relatedObjectLabels.join(", ")}, but that is not confirmed. The source is still pending.`
          : `Related objects for ${uniqueFile.label} are available after validation.`;
      return Object.freeze({ text, dialogue: { sourceContextId: uniqueFile.sourceContextId, fieldColumn: dialogue.fieldColumn }, clarification: null, mutatesStage: false, mutatesDataReality: false });
    }
    if (/\bremove\b/.test(query)) {
      const text = uniqueFile.lifecycle === "committed"
        ? `Removing ${uniqueFile.label} would follow the existing Data source-removal review. I will not remove it from conversation.`
        : `${uniqueFile.label} is still pending. Cancel import in Data if you do not want to keep it.`;
      return Object.freeze({ text, dialogue: { sourceContextId: uniqueFile.sourceContextId, fieldColumn: dialogue.fieldColumn }, clarification: null, mutatesStage: false, mutatesDataReality: false });
    }
    return Object.freeze({
      text: describeSourceContents(uniqueFile),
      dialogue: { sourceContextId: uniqueFile.sourceContextId, fieldColumn: dialogue.fieldColumn },
      clarification: null,
      mutatesStage: false,
      mutatesDataReality: false,
    });
  }

  if (/\bwhat data (?:do we have )?for\b/.test(query) || (/\bwhat data do we have for this\b/.test(query) && input.focusedObjectLabel)) {
    const objectLabel = query.match(/for ([a-z0-9][a-z0-9 _-]*)/)?.[1]?.trim()
      ?? input.focusedObjectLabel
      ?? "this";
    return Object.freeze({
      text: objectDataAnswer(context, objectLabel),
      dialogue,
      clarification: null,
      mutatesStage: false,
      mutatesDataReality: false,
    });
  }

  if (/\bwhat data can help\b/.test(query) || /\bwhich (?:source|data) should\b/.test(query) || (/\binvestigate\b/.test(query) && /\b(?:csv|data source|data library|what data)\b/.test(query))) {
    const topic = query.match(/for ([a-z0-9][a-z0-9 _-]*)/)?.[1]?.replace(/\b(?:our|the|a|an)\b/g, "").trim()
      ?? query.match(/investigate(?: our| the)? ([a-z0-9]+)/)?.[1]
      ?? query.match(/understand (?:the )?([a-z0-9][a-z0-9 _-]*)/)?.[1]?.trim()
      ?? query.match(/([a-z0-9]+) (?:problem|delay|issue)/)?.[1]
      ?? "this situation";
    return Object.freeze({
      text: investigateAnswer(context, topic),
      dialogue,
      clarification: null,
      mutatesStage: false,
      mutatesDataReality: false,
    });
  }

  if (/\bwhich (?:file|source|csv) contains\b/.test(query) || /\bwhich file is it from\b/.test(query) || /\bshow me (?:the )?(?:source|file)\b/.test(query)) {
    const fields = findFields(context, query, dialogue);
    if (fields.length === 0 && dialogue.fieldColumn) {
      const source = sourceById(context, dialogue.sourceContextId);
      if (source) {
        return Object.freeze({
          text: `${dialogue.fieldColumn} is in ${source.label}.`,
          dialogue,
          clarification: null,
          mutatesStage: false,
          mutatesDataReality: false,
        });
      }
    }
    const uniqueSources = [...new Set(fields.map((field) => field.sourceLabel))];
    if (uniqueSources.length === 1) {
      const field = fields[0]!;
      return Object.freeze({
        text: `${field.column} is in ${uniqueSources[0]}.`,
        dialogue: { sourceContextId: field.sourceContextId, fieldColumn: field.column },
        clarification: null,
        mutatesStage: false,
        mutatesDataReality: false,
      });
    }
    if (uniqueSources.length > 1) {
      return Object.freeze({
        text: `${fields[0]!.column} appears in ${uniqueSources.join(" and ")}. Which source do you mean?`,
        dialogue,
        clarification: null,
        mutatesStage: false,
        mutatesDataReality: false,
      });
    }
  }

  const fields = findFields(context, query, dialogue);
  const asksField = fields.length > 0 && (
    /\b(?:what is|what's|mean|explain|why|confirmed|confirmation|related to|this field)\b/.test(query)
    || /^(?:explain it|what is this field|what else is in that file)$/.test(query)
  );
  if (/\bwhat else is in that file\b/.test(query) && dialogue.sourceContextId) {
    const source = sourceById(context, dialogue.sourceContextId);
    if (source) {
      return Object.freeze({
        text: describeSourceContents(source),
        dialogue,
        clarification: null,
        mutatesStage: false,
        mutatesDataReality: false,
      });
    }
  }
  if (asksField || (fields.length > 0 && /\bwhat is\b/.test(query))) {
    const uniqueSources = [...new Map(fields.map((field) => [field.sourceContextId, field])).values()];
    if (uniqueSources.length > 1 && new Set(fields.map((field) => field.column.toLowerCase())).size === 1) {
      const meanings = [...new Set(fields.map((field) => `${field.sourceLabel}: ${field.confirmedMeaning ?? field.proposedMeaning ?? "unconfirmed"}`))];
      return Object.freeze({
        text: `${fields[0]!.column} appears in ${[...new Set(fields.map((field) => field.sourceLabel))].join(" and ")} with different source-scoped meanings (${meanings.join("; ")}). Which source do you mean?`,
        dialogue,
        clarification: null,
        mutatesStage: false,
        mutatesDataReality: false,
      });
    }
    const field = (
      dialogue.sourceContextId
        ? fields.find((entry) => entry.sourceContextId === dialogue.sourceContextId)
        : null
    ) ?? fields[0]!;
    const source = sourceById(context, field.sourceContextId);
    if (!source) return null;
    const text = /\bwhy\b/.test(query) && field.semanticResolution.requiresConfirmation
      ? `${field.semanticResolution.explanation}`
      : describeField(field, source);
    const clarification = !/\bwhy\b/.test(query) && (field.confidence === "likely" || field.confidence === "ambiguous" || field.confidence === "unresolved")
      ? clarificationFor(field, source, input.workspaceId)
      : null;
    return Object.freeze({
      text,
      dialogue: { sourceContextId: source.sourceContextId, fieldColumn: field.column },
      clarification,
      mutatesStage: false,
      mutatesDataReality: false,
    });
  }

  if (isCurrentReferentDeictic(query) && !dialogue.fieldColumn) {
    if (input.conversationContinuity?.parkedThread) return null;
    const listedIds = dialogue.listedSourceContextIds ?? [];
    const introducedId = dialogue.sourceContextId;
    if (listedIds.length > 1 && !dialogue.sourceContextId) {
      const listed = listedCsv.filter((entry) => listedIds.includes(entry.sourceContextId));
      return answer("Which CSV source should I inspect?", dialogue, "source-contents", context, listed);
    }
    const source = sourceById(context, introducedId ?? null);
    if (source) {
      return answer(describeSourceContents(source), Object.freeze({
        sourceContextId: source.sourceContextId,
        fieldColumn: null,
        listedSourceContextIds: dialogue.listedSourceContextIds,
      }), "source-contents", context, [source]);
    }
  }

  return null;
}

export function applyAdvisorDataSemanticClarification(
  workspaceId: WorkspaceId,
  sourceContextId: string,
  fieldId: string,
  utterance: string,
): CsvSemanticClarificationResult {
  const candidate = getCsvImportCandidate(workspaceId, sourceContextId);
  if (!candidate?.mapping) {
    return Object.freeze({
      review: { mappingId: "", mappings: [], readyForValidation: false, recognizedCount: 0, suggestedCount: 0, ignoredCount: 0, unresolvedCount: 0 },
      resolved: false,
      deferred: false,
      acknowledgement: "That clarification is no longer open.",
    });
  }
  const result = applyCsvSemanticClarification(candidate.mapping, fieldId, utterance);
  saveCsvImportCandidate(Object.freeze({ ...candidate, mapping: result.review }));
  return result;
}
