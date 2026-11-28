/**
 * CC:1 — Deterministic Conversational Intent Resolver.
 *
 * Utterance → Normalization → Typed Executive Intent.
 * Does NOT execute, mutate Runtime/Stage/Director, or resolve canonical object IDs.
 */

import {
  CONVERSATIONAL_INTENT_REASON,
  EXECUTION_CLASS_BY_INTENT_KIND,
  type NexoraConversationalIntent,
  type NexoraConversationalIntentInput,
  type NexoraConversationalIntentKind,
  type NexoraConversationalIntentResolution,
  type NexoraConversationalIntentTrace,
  type NexoraConversationalScenarioIntentPayload,
  type NexoraConversationalDecisionCommitmentPayload,
  type NexoraConversationalWorkspaceActionPayload,
  type NexoraConversationalTargetHint,
} from "./conversationalIntent.ts";
import { parseManagerKpiTargetUtterance } from "./approvedKpiNumericTarget.ts";
import {
  isAmbiguousConversationalReference,
  isCurrentSubjectReassessmentUtterance,
  isInvestigateNowUtterance,
  isInvestigationOptionsUtterance,
  isTargetedDeicticInvestigationUtterance,
  isNoActionConsequenceUtterance,
  classifyExecutiveInvestigationAsk,
  normalizeNexoraConversationalUtterance,
  normalizeNexoraConversationalUtteranceWithDiagnostics,
  stripConversationalArticles,
  stripConversationalCompositionModifiers,
  stripConversationalSignificanceQualifier,
  utteranceHasEvidenceConstraint,
  isConversationalVisualizationLanguage,
} from "./conversationalIntentNormalization.ts";
import { parseNexoraWhatIfUtterance } from "./conversationalWhatIfStateGrammar.ts";
import { getNexoraRegisteredExecutiveExperiences } from "./conversationalExperienceRegistry.ts";
import {
  extractSavedSceneOpenRequest,
  resolveSceneOrgSavedSceneAccess,
  shouldClaimSavedSceneOpenIntent,
} from "@/app/lib/scene-org/sceneOrgSavedSceneCollectionAccess.ts";

type MatchResult = {
  readonly kind: NexoraConversationalIntentKind;
  readonly confidence: number;
  readonly reasons: readonly string[];
  readonly targetHints: readonly NexoraConversationalTargetHint[];
  readonly requiresContext: boolean;
  readonly requiresTarget: boolean;
  readonly candidateKinds: readonly NexoraConversationalIntentKind[];
  readonly scenarioPayload?: NexoraConversationalScenarioIntentPayload | null;
  readonly decisionCommitmentPayload?: NexoraConversationalDecisionCommitmentPayload | null;
  readonly workspaceActionPayload?: NexoraConversationalWorkspaceActionPayload | null;
};

function isExactRegisteredExperienceHint(raw: string): boolean {
  const key = normalizeNexoraConversationalUtterance(raw);
  if (!key) return false;
  for (const experience of getNexoraRegisteredExecutiveExperiences()) {
    const names = [
      experience.id,
      experience.label,
      experience.workspaceId,
      ...experience.aliases,
    ].map((value) => normalizeNexoraConversationalUtterance(String(value)));
    if (names.includes(key)) return true;
  }
  return false;
}

function matchWorkspaceAction(
  normalized: string,
  input: NexoraConversationalIntentInput,
): MatchResult | null {
  let payload: NexoraConversationalWorkspaceActionPayload | null = null;
  const save = normalized.match(/^save this scene as (.+)$/);
  const extraction = extractSavedSceneOpenRequest(normalized);
  const directory = input.savedScenes ?? Object.freeze([]);
  const resolution = resolveSceneOrgSavedSceneAccess(directory, {
    phrase: extraction.phrase,
    defaultRequested: extraction.defaultRequested,
    hydrationStatus:
      input.savedSceneHydrationStatus === "unspecified"
        ? undefined
        : input.savedSceneHydrationStatus,
  });
  const legacyReview = normalized.match(/^open (?:scene )?(.+ review)$/);
  if (save?.[1]) {
    payload = { action: "SAVE_SCENE", sceneName: save[1], useCurrentReferent: true };
  } else if (extraction.kind === "list") {
    payload = { action: "SHOW_SAVED_SCENES", sceneName: null, useCurrentReferent: false };
  } else if (
    extraction.kind === "open" &&
    shouldClaimSavedSceneOpenIntent({
      extraction,
      resolution,
      catalogSubjectNames: input.catalogSubjectNames,
    })
  ) {
    payload = {
      action: "OPEN_SCENE",
      sceneName: resolution.scene?.name ?? extraction.phrase,
      useCurrentReferent: false,
    };
  } else if (!input.savedScenes && legacyReview?.[1]) {
    payload = { action: "OPEN_SCENE", sceneName: legacyReview[1], useCurrentReferent: false };
  } else if (/^make this (?:my )?default scene$/.test(normalized)) {
    payload = { action: "MAKE_DEFAULT_SCENE", sceneName: null, useCurrentReferent: false };
  } else if (/^(?:show recent activity|show activity|show history)$/.test(normalized)) {
    payload = { action: "SHOW_ACTIVITY", sceneName: null, useCurrentReferent: false };
  } else if (/^(?:open the details|open details|open data for this)$/.test(normalized)) {
    payload = { action: "OPEN_DETAIL", sceneName: null, useCurrentReferent: true };
  } else if (/^close (?:the )?detail(?: workspace)?$/.test(normalized)) {
    payload = { action: "CLOSE_DETAIL", sceneName: null, useCurrentReferent: false };
  } else if (/^show details$/.test(normalized)) {
    payload = { action: "SHOW_RIGHT_DETAILS", sceneName: null, useCurrentReferent: false };
  } else if (/^open (?:the )?advisor$/.test(normalized)) {
    payload = { action: "OPEN_ADVISOR", sceneName: null, useCurrentReferent: false };
  } else if (/^collapse (?:the )?right panel$/.test(normalized)) {
    payload = { action: "COLLAPSE_RIGHT", sceneName: null, useCurrentReferent: false };
  }
  if (!payload) return null;
  return {
    kind: "workspace-action",
    confidence: 0.98,
    reasons: Object.freeze([
      CONVERSATIONAL_INTENT_REASON.MATCHED_WORKSPACE_ACTION,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ]),
    targetHints: Object.freeze([]),
    requiresContext: payload.useCurrentReferent,
    requiresTarget: false,
    candidateKinds: Object.freeze(["workspace-action"] as const),
    workspaceActionPayload: Object.freeze(payload),
  };
}

function clampConfidence(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return Math.round(value * 1000) / 1000;
}

function hint(
  raw: string,
  role: NexoraConversationalTargetHint["role"] = "primary",
): NexoraConversationalTargetHint | null {
  const cleaned = stripConversationalCompositionModifiers(raw);
  if (!cleaned) return null;
  return Object.freeze({ raw: cleaned, role });
}

function exploreScenarioMatch(input: {
  readonly subjectRaw: string;
  readonly actionKind: "increase-by" | "decrease-by" | "hold" | "delay";
  readonly operation?: "intervention" | "add-assumption";
  readonly value?: number;
  readonly unit?: string;
  readonly changeKind?: "directional" | "state";
  readonly state?: string | null;
  readonly direction?:
    | "increase"
    | "decrease"
    | "delay"
    | "worsen"
    | "improve"
    | "hold";
  readonly intensity?: "too" | "very" | "extremely" | "more" | "less" | null;
  readonly confidence?: number;
}): MatchResult {
  const subjectRaw = stripConversationalArticles(input.subjectRaw.trim());
  const deictic =
    !subjectRaw || isAmbiguousConversationalReference(subjectRaw);
  const primary = deictic ? null : hint(subjectRaw, "primary");
  const operation = input.operation ?? "intervention";
  return {
    kind: "explore-scenario",
    confidence: input.confidence ?? (deictic ? 0.9 : 0.93),
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
      ...(deictic
        ? [
            CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
            CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          ]
        : [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]),
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: deictic || !primary,
    requiresTarget: true,
    candidateKinds: Object.freeze(["explore-scenario"] as const),
    scenarioPayload: Object.freeze({
      operation,
      actionKind: input.actionKind,
      ...(input.changeKind ? { changeKind: input.changeKind } : {}),
      ...(input.state ? { state: input.state } : {}),
      ...(input.direction ? { direction: input.direction } : {}),
      ...(input.intensity ? { intensity: input.intensity } : {}),
      ...(input.value != null ? { value: input.value } : {}),
      ...(input.unit ? { unit: input.unit } : {}),
      ...(operation === "add-assumption" && subjectRaw
        ? { assumptionSubjectRaw: subjectRaw }
        : {}),
    }),
  };
}

function matchDirectionalWhatIf(normalized: string): MatchResult | null {
  if (/cost matters more|what if cost\b|if cost (?:matters|is more)/.test(normalized)) {
    return null;
  }
  const parsed = parseNexoraWhatIfUtterance(normalized);
  if (!parsed) return null;
  return exploreScenarioMatch({
    subjectRaw: parsed.subjectRaw,
    actionKind: parsed.actionKind,
    changeKind: parsed.changeKind,
    state: parsed.state,
    direction: parsed.direction,
    intensity: parsed.intensity,
    value: parsed.magnitude ?? undefined,
    unit: parsed.unit ?? undefined,
  });
}

export function isNexoraCanonicalDefinitionInquiry(
  normalizedUtterance: string,
): boolean {
  const n = normalizedUtterance.trim();
  if (!n) return false;
  if (/^(?:why|explain\s+why)\b/.test(n)) return false;
  return /^(?:explain|describe|what\s+is|what(?:'| i)?s|tell\s+me\s+about)\b/.test(
    n,
  );
}

function matchNamedSubjectInquiry(normalized: string): MatchResult | null {
  const named = normalized.match(
    /^(?:what\s+is|what(?:'| i)?s|tell\s+me\s+about|describe)\s+(?:the\s+)?(.+)$/,
  );
  if (!named) return null;
  const raw = stripConversationalCompositionModifiers((named[1] ?? "").trim());
  if (!raw || isAmbiguousConversationalReference(raw)) return null;
  if (
    /^(?:(?:the|this|that)\s+)?(?:problem|issue|situation)(?:\s+(?:here|there|now))?$/.test(
      raw,
    )
  ) {
    return {
      kind: "explain",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explain"] as const),
    };
  }
  if (
    /^(?:going\s+on|happening|different|predicted|unknown|the\s+evidence|the\s+risk|the\s+constraint|the\s+priority|the\s+downside|(?:the\s+)?decision\s+status|(?:the\s+)?execution\s+status|being\s+executed|still\s+uncertain|connected(?:\s+to\s+(?:this|it|that))?|related(?:\s+to\s+(?:it|this|that|this one|that one))?)$/.test(
      raw,
    )
  ) {
    return null;
  }
  const isScenarioPhrase = /\bscenario\b/.test(raw);
  const subjectRaw = raw
    .replace(/\s+(?:scenario|problem|decision|execution)$/u, "")
    .trim();
  const primary = hint(subjectRaw || raw, "primary");
  if (isScenarioPhrase) {
    return {
      kind: "explain-scenario",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "describe" as const }),
    };
  }
  return {
    kind: "explain",
    confidence: 0.9,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: !primary,
    requiresTarget: true,
    candidateKinds: Object.freeze(["explain"] as const),
  };
}

function matchAmbiguous(normalized: string): MatchResult | null {
  // Deictic / underspecified references — never invent a target.
  const ambiguousPatterns: readonly RegExp[] = [
    /^(?:show|open|focus(?:\s+on)?|look\s+at|what\s+about)\s+(this|that|it|them|these|those)$/,
    /^(?:lets|let\s+s|let\s+us)\s+(?:work\s+on|investigate|look\s+at|focus\s+on)\s+(this|that|it)$/,
    /^what\s+about\s+(this|that|it)$/,
    /^open\s+it$/,
    /^show\s+me\s+(this|that|it)$/,
    /^(this|that|it)$/,
  ];

  for (const pattern of ambiguousPatterns) {
    if (!pattern.test(normalized)) continue;
    return {
      kind: "focus",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["focus", "explore"] as const),
    };
  }

  if (
    /^(?:show|open|focus(?:\s+on)?)\s+(?:me\s+)?(?:the\s+)?(?:current|selected)(?:\s+(?:one|object|item))?$/.test(
      normalized,
    )
  ) {
    return {
      kind: "focus",
      confidence: 0.5,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["focus"] as const),
    };
  }

  return null;
}

function advisoryQuery(
  kind: NexoraConversationalIntentKind,
  reason: string,
  requiresContext: boolean,
): MatchResult {
  return {
    kind,
    confidence: 0.94,
    reasons: [
      reason,
      ...(requiresContext
        ? [CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE]
        : []),
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze([]),
    requiresContext,
    requiresTarget: requiresContext,
    candidateKinds: Object.freeze([kind]),
  };
}

function isExplicitDecisionStatusInquiry(normalized: string): boolean {
  return /^(?:(?:this|that|the)\s+decision\s+is\s+it\s+(?:still\s+)?(?:the\s+)?(?:active|current|approved|committed)(?:\s+one)?|is\s+(?:this|that|the)\s+decision\s+(?:still\s+)?(?:the\s+)?(?:active|current|approved|committed)(?:\s+one)?|does\s+(?:this|that|the)\s+decision\s+remain\s+(?:active|current|approved|committed)|which\s+decision\s+is\s+(?:still\s+)?(?:the\s+)?(?:active|current|approved|committed)(?:\s+one)?)$/.test(
    normalized,
  );
}

/**
 * Advisory purpose for explicit executive questions that reuse the existing
 * intent vocabulary. This is part of CC:1 classification, not a second
 * resolver or a new business-object authority.
 */
export type NexoraExecutiveAdvisoryPurpose =
  | "execution-readiness"
  | "execution-monitoring"
  | "outcome-assessment"
  | "causal-assessment"
  | "historical-query"
  | "historical-follow-up"
  | "historical-review"
  | "executive-summary";

export function executiveAdvisoryPurposeOf(
  normalized: string,
): NexoraExecutiveAdvisoryPurpose | null {
  if (
    /\b(?:are|is)\s+(?:we|the\s+(?:decision|execution)|it)\s+ready\s+(?:to\s+)?(?:execute|start|implement)\b|\bwhat\s+(?:is|remains)\s+(?:needed|required)\s+before\s+(?:we\s+)?(?:execute|start|implement)\b/.test(
      normalized,
    )
  ) return "execution-readiness";
  if (
    /\b(?:what|which)\s+(?:data|evidence|signals|kpis?|metrics|observations)\b.*\b(?:monitor|watch|track|see|need|want)\b.*\bexecution\b|\bwhat\s+should\s+we\s+(?:monitor|watch|track)\b.*\bexecution\b|\bwhile\s+execution\s+is\s+(?:running|active)\b.*\b(?:monitor|watch|track|data|evidence)\b/.test(
      normalized,
    )
  ) return "execution-monitoring";
  if (
    /\bhow\s+(?:would|do|can|will)\s+(?:we|you)\s+know\b.*\b(?:decision|it)\b.*\b(?:working|worked|successful)\b|\bwhat\s+(?:would|will)\s+(?:show|demonstrate|indicate)\b.*\b(?:decision|it)\b.*\b(?:working|worked|successful)\b/.test(
      normalized,
    )
  ) return "outcome-assessment";
  if (
    /\b(?:does|would|can)\b.*\b(?:improvement|improves?|change|result)\b.*\b(?:prove|show|mean|establish)\b.*\b(?:decision|execution)\b.*\bcaus|\b(?:did|does)\b.*\b(?:decision|execution)\b.*\bcaus/.test(
      normalized,
    )
  ) return "causal-assessment";
  if (
    /\bwhat\s+(?:has\s+)?happened\b|\beverything\s+that\s+happened\b|\bshow\s+me\b.*\bhistor(?:y|ical)\b|\bhistor(?:y|ical)(?:\s+please)?[?.!]*$|\bhistor(?:y|ical)\b.*\b(?:show|review|return|replay)\b|\bwhat\s+(?:was|is)\b.*\b(?:first|latest)\b.*\bobservation\b|\bwhat\s+was\b.*\b(?:in|during)\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\bwhen\s+was\b.*\bobserved\b|\bwhat\s+happened\s+(?:before|after)\b|\bwhat\s+decisions?\s+were\s+committed\b|\bwhat\s+decision\s+was\s+made\b|\bwhen\s+(?:was|did)\b.*\b(?:decision\s+committed|execution\s+(?:start|complete))\b|\bwhen\s+(?:was|did)\b.*\b(?:problem|scenario|outcome|learn)\b|\bwhy\s+did\b.*\b(?:fall|drop|decline|rise|increase)\b|\bdid\b.*\b(?:decision|execution|action)\b.*\b(?:cause|fix)\b|\bcaused\s+by\b|^(?:what\s+about\s+(?:last|this)\s+(?:week|month|year)|and\s+(?:before|after)\s+that)[?.!]*$/.test(
      normalized,
    )
  ) return "historical-query";
  if (
    /\b(?:go|return)\s+back\s+to\b.*\b(?:issue|problem)\b.*\b(?:discussed|reviewed|looked\s+at)\b.*\b(?:earlier|beginning|start)\b/.test(
      normalized,
    )
  ) return "historical-review";
  if (/^(?:what\s+about\s+.+|(?:back|return)\s+to\s+.+)[?.!]*$/.test(normalized)) {
    return "historical-follow-up";
  }
  if (
    /\b(?:three|3|top|key|most\s+important)\s+(?:things|points|items)\b.*\b(?:know|remember|take\s+away)\b|\b(?:executive|management)\s+(?:summary|brief)\b|\bwhat\s+should\s+i\s+know\s+before\s+i\s+(?:leave|go)\b/.test(
      normalized,
    )
  ) return "executive-summary";
  return null;
}

function matchConversationalEntry(normalized: string): MatchResult | null {
  if (
    /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|hi\s+nexora|hello\s+nexora)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "greet",
      CONVERSATIONAL_INTENT_REASON.MATCHED_GREETING,
      false,
    );
  }
  if (
    /^(?:can\s+you\s+help(?:\s+me)?|help(?:\s+me)?|what\s+can\s+you\s+do)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "help",
      CONVERSATIONAL_INTENT_REASON.MATCHED_HELP,
      false,
    );
  }
  if (
    /^(?:what\s+is|what's|what\s+does|explain)\s+(?:nca|mo|ei|exi|cc)(?:\s*[:=-]?\s*\d+)?(?:\s+mean)?$/.test(
      normalized,
    ) ||
    /^(?:what\s+does|what\s+is)\s+canonical(?:\s+mean)?$/.test(normalized)
  ) {
    return advisoryQuery(
      "help",
      CONVERSATIONAL_INTENT_REASON.MATCHED_HELP,
      false,
    );
  }
  return null;
}

function matchExecutiveQuestion(normalized: string): MatchResult | null {
  const advisoryPurpose = executiveAdvisoryPurposeOf(normalized);
  if (advisoryPurpose === "execution-readiness") {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (advisoryPurpose === "execution-monitoring") {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      false,
    );
  }
  if (advisoryPurpose === "outcome-assessment") {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (advisoryPurpose === "causal-assessment") {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      false,
    );
  }
  if (
    advisoryPurpose === "historical-query" &&
    !/^what\s+(?:has\s+)?happened\s+(?:with|to)\b/.test(normalized)
  ) {
    return advisoryQuery(
      "change",
      CONVERSATIONAL_INTENT_REASON.MATCHED_CHANGE,
      true,
    );
  }
  if (advisoryPurpose === "historical-review") {
    return advisoryQuery(
      "change",
      CONVERSATIONAL_INTENT_REASON.MATCHED_CHANGE,
      true,
    );
  }
  if (advisoryPurpose === "executive-summary") {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      false,
    );
  }
  if (isExplicitDecisionStatusInquiry(normalized)) {
    return advisoryQuery(
      "decision-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_DECISION_STATUS,
      false,
    );
  }
  if (isCurrentSubjectReassessmentUtterance(normalized)) {
    const kind = /\b(?:changed|change|stand)\b/.test(normalized)
      ? ("change" as const)
      : ("explain" as const);
    return advisoryQuery(
      kind,
      kind === "change"
        ? CONVERSATIONAL_INTENT_REASON.MATCHED_CHANGE
        : CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      true,
    );
  }
  if (
    /^(?:what does (?:the )?(?:.+? )?(?:data|numbers) show|what do (?:the )?(?:.+? )?(?:data|numbers) show|show(?: me)? (?:the )?(?:.+? )?data)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      true,
    );
  }
  if (
    /^(?:forget\s+(?:the\s+)?scenario\s+for\s+(?:a\s+)?moment\s+)?what\s+is\s+(?:(?:my|our|the)\s+)?(?:main\s+|current\s+)?goal$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      false,
    );
  }
  if (
    /^(?:has\s+(?:the\s+)?execution\s+started(?:\s+yet)?|what\s+is\s+currently\s+being\s+executed|is\s+(?:the\s+)?execution\s+going\s+according\s+to\s+plan)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (
    /^what\s+changed\s+(?:since|after)\s+we\s+(?:made|approved|committed)\s+(?:a|the)\s+decision$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "change",
      CONVERSATIONAL_INTENT_REASON.MATCHED_CHANGE,
      false,
    );
  }
  if (/^what\s+should\s+i\s+do\s+next$/.test(normalized)) {
    return advisoryQuery(
      "recommend",
      CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
      false,
    );
  }
  if (
    /^(?:what\s+needs\s+my\s+attention|what\s+should\s+i\s+pay\s+attention\s+to|what\s+is\s+most\s+important\s+right\s+now|do\s+i\s+need\s+to\s+intervene|should\s+i\s+intervene|what\s+can\s+continue\s+without\s+me|can\s+this\s+continue\s+without\s+me|can\s+i\s+leave\s+this\s+alone\s+for\s+now|is\s+anything\s+getting\s+(?:worse|better)|do\s+we\s+have\s+any\s+urgent\s+opportunities|is\s+the\s+evidence\s+current|should\s+i\s+review\s+this|is\s+execution\s+okay|does\s+this\s+need\s+my\s+decision|why\s+does\s+it\s+matter|what\s+should\s+i\s+do\s+next|how\s+does\s+this\s+affect\s+my\s+goal)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      true,
    );
  }
  if (
    /^(?:what\s+should\s+i\s+look\s+at\s+next|where\s+should\s+i\s+look\s+next|what\s+should\s+i\s+explore\s+next|where\s+should\s+i\s+go\s+next|what\s+should\s+i\s+look\s+at\s+first|which\s+path\s+moves(?:\s+us)?\s+closer(?:\s+to\s+the\s+goal)?)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      true,
    );
  }
  if (
    /^(?:what\s+is\s+my\s+current\s+goal|(?:my|our)\s+goal\s+is\s+.+|the\s+goal\s+is\s+.+|(?:actually[, ]+)?(?:our\s+)?priority\s+is\s+.+|(?:actually[, ]+)?.+\s+is\s+now\s+the\s+priority)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      false,
    );
  }
  if (
    /^(?:how\s+is\s+this\s+related\s+to\s+my\s+goal|what\s+is\s+blocking\s+the\s+goal|are\s+we\s+moving\s+toward\s+the\s+goal)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      true,
    );
  }
  if (
    /^(?:where\s+are\s+we(?:\s+now)?|what\s+have\s+we\s+done\s+so\s+far|what\s+have\s+we\s+resolved|what\s+is\s+still\s+(?:unresolved|open)|what\s+is\s+blocking\s+us|why\s+is\s+it\s+blocking\s+us|what\s+should\s+happen\s+next|how\s+does\s+this\s+help\s+my\s+goal|where\s+does\s+.+\s+fit(?:\s+in\s+the\s+journey)?|have\s+we\s+made\s+a\s+decision|has\s+execution\s+started|do\s+we\s+have\s+an\s+outcome|did\s+it\s+move\s+us\s+toward\s+the\s+goal|what\s+did\s+we\s+learn|are\s+we\s+finished)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      true,
    );
  }
  if (/^what\s+about\s+.+/.test(normalized)) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      true,
    );
  }
  if (
    /^(?:show\s+me\s+(?:that|the|this)(?:\s+problem|\s+scenario|\s+decision|\s+execution)?|show\s+that(?:\s+problem)?)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "focus",
      CONVERSATIONAL_INTENT_REASON.MATCHED_FOCUS,
      true,
    );
  }
  if (
    /^(?:explain|tell\s+me\s+more|help\s+me\s+understand(?:\s+(?:this|it))?|what\s+does\s+(?:this|it)\s+mean|what(?:\s+is|\s+s|s)\s+going\s+on|what(?:\s+is|s)\s+happening|what\s+happened|how\s+serious\s+is\s+it|show\s+me\s+more|what\s+do\s+you\s+think|give\s+me\s+(?:a\s+)?summary|summarize(?:\s+(?:this|it))?)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "situation",
      CONVERSATIONAL_INTENT_REASON.MATCHED_SITUATION,
      false,
    );
  }
  if (
    /^(?:what\s+evidence\s+do\s+we\s+have|what(?:\s+is|s)\s+the\s+evidence|show\s+(?:me\s+)?(?:its|this|that|the\s+current|the)?\s*evidence|what\s+don'?t\s+we\s+know|what\s+do\s+we\s+not\s+know|what\s+is\s+unknown|what\s+remains\s+unknown)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      true,
    );
  }
  const selectedSubjectEvidence = normalized.match(
    /^for\s+the\s+currently\s+selected\s+(.+?)\s+subject[, ]+(?:list|show|explain)\b/,
  );
  if (
    selectedSubjectEvidence &&
    /\b(?:observations?|evidence|data)\b/.test(normalized)
  ) {
    const primary = hint(selectedSubjectEvidence[1] ?? "", "primary");
    return {
      kind: "evidence",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
        ...(primary
          ? [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]
          : [CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE]),
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["evidence"] as const),
    };
  }
  if (
    /\blist\b/.test(normalized) &&
    /\b(?:supported\s+)?observations?\b/.test(normalized)
  ) {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      true,
    );
  }
  if (
    /^(?:what\s+changed|what(?:\s+has|s)\s+changed|what\s+is\s+different|has\s+.+\s+changed|is\s+it\s+getting\s+worse|compare\s+(?:it|this)\s+with\s+before)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "change",
      CONVERSATIONAL_INTENT_REASON.MATCHED_CHANGE,
      false,
    );
  }
  if (
    /^(?:what(?:\s+is|s)\s+the\s+risk|how\s+risky\s+is\s+it|is\s+there\s+(?:a\s+)?(?:problem|risk)(?:\s+or\s+(?:a\s+)?(?:problem|risk))?)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "risk",
      CONVERSATIONAL_INTENT_REASON.MATCHED_RISK,
      false,
    );
  }
  if (
    /^(?:do\s+i\s+need\s+to\s+make\s+a\s+decision|what\s+decision\s+do\s+i\s+need\s+to\s+make|what\s+decision\s+is\s+required|is\s+a\s+decision\s+required|did\s+we\s+approve\s+(?:it|this|that|the\s+decision)|is\s+(?:it|this|that|the\s+decision)\s+approved|what(?:\s+is|'s)\s+the\s+decision\s+status)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "decision-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_DECISION_STATUS,
      false,
    );
  }
  if (
    /^(?:what\s+is\s+being\s+executed|what(?:\s+is|s)\s+blocked|what\s+should\s+happen\s+next|how\s+is\s+(?:it|this)\s+going|did\s+(?:it|this|that|execution)\s+start|is\s+(?:it|this|that|execution)\s+running|what(?:\s+is|'s)\s+the\s+execution\s+status)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (
    /^(?:what\s+is\s+connected(?:\s+to\s+(?:this|it|that|this one|that one))?|what(?:\s+is|s)\s+related(?:\s+to\s+(?:it|this|that|this one|that one))?|what\s+does\s+(?:it|this)\s+affect|what\s+is\s+affected)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "show-related",
      CONVERSATIONAL_INTENT_REASON.MATCHED_RELATED,
      true,
    );
  }
  const connectedTo = normalized.match(
    /^what\s+is\s+connected\s+to\s+(.+)$/,
  );
  if (connectedTo) {
    const raw = (connectedTo[1] ?? "").trim();
    if (raw && !isAmbiguousConversationalReference(raw)) {
      const primary = hint(raw, "primary");
      return {
        kind: "show-related",
        confidence: 0.91,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_RELATED,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: true,
        candidateKinds: Object.freeze(["show-related"] as const),
      };
    }
  }
  if (
    /^(?:what\s+can\s+i\s+do(?:\s+about\s+(?:this|it|that))?)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "recommend",
      CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
      true,
    );
  }
  if (
    /^(?:why\s+is\s+this\s+happening|what\s+is\s+causing\s+this|what\s+may\s+be\s+causing\s+this|what\s+may\s+be\s+contributing\s+to\s+this|what\s+is\s+driving\s+this)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "explain",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      false,
    );
  }
  if (
    /^(?:what\s+are\s+my\s+options|what\s+options\s+do\s+i\s+have)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "compare-scenarios",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMPARE_SCENARIOS,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["compare-scenarios"] as const),
      scenarioPayload: Object.freeze({ operation: "compare" as const }),
    };
  }
  if (/^what\s+are\s+the\s+trade[- ]?offs$/.test(normalized)) {
    return advisoryQuery(
      "explain",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      false,
    );
  }
  const tradeoffsOf = normalized.match(
    /^what\s+are\s+the\s+trade[- ]?offs\s+(?:of|for)\s+(.+)$/,
  );
  if (tradeoffsOf) {
    const raw = (tradeoffsOf[1] ?? "").trim();
    const primary = hint(raw, "primary");
    return {
      kind: "explain",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["explain"] as const),
    };
  }

  const happenedWith = normalized.match(
    /^what\s+happened\s+(?:with|to|for)\s+(.+)$/,
  );
  if (happenedWith) {
    const raw = (happenedWith[1] ?? "").trim();
    const primary = hint(raw, "primary");
    return {
      kind: "execution-status",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["execution-status"] as const),
    };
  }

  if (
    /^(?:what\s+was\s+the\s+outcome|what\s+was\s+the\s+result)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (
    /^(?:what\s+did\s+we\s+learn|what\s+have\s+we\s+learned)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      false,
    );
  }
  if (
    /^(?:what\s+is\s+blocking\s+(?:us|success|this)|whats\s+blocking\s+us|what\s+is\s+the\s+constraint|what\s+is\s+preventing\s+success|what\s+is\s+limiting\s+\w+)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "execution-status",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION_STATUS,
      false,
    );
  }
  if (
    /^(?:how\s+sure\s+are\s+you|how\s+confident\s+are\s+you|why\s+do\s+you\s+say\s+that|why\s+do\s+you\s+think\s+that|what\s+evidence\s+supports\s+that)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "evidence",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
      false,
    );
  }
  if (
    /^(?:compare\s+the\s+options|what\s+is\s+the\s+downside|what\s+are\s+we\s+sacrificing|what\s+do\s+we\s+gain\s+and\s+lose|what\s+do\s+i\s+gain(?:\s+with\s+each\s+option)?|what\s+do\s+we\s+gain|what\s+do\s+i\s+lose|what\s+do\s+i\s+sacrifice|what\s+do\s+we\s+sacrifice|which\s+one\s+is\s+safer|which\s+is\s+safer|which\s+one\s+has\s+more\s+risk|which\s+is\s+cheaper|which\s+one\s+is\s+cheaper|which\s+is\s+faster|which\s+one\s+is\s+faster|which\s+option\s+is\s+constrained\s+by\s+budget|what\s+assumptions\s+(?:does\s+this\s+option\s+depend\s+on|are\s+we\s+making)|what\s+is\s+still\s+uncertain|which\s+better\s+supports\s+(?:the\s+|my\s+|our\s+)?goal)$/.test(
      normalized,
    )
  ) {
    return advisoryQuery(
      "explain",
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      false,
    );
  }
  if (/^what\s+should\s+i\s+do\s+next$/.test(normalized)) {
    return advisoryQuery(
      "recommend",
      CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
      false,
    );
  }
  return null;
}

function matchOverview(normalized: string): MatchResult | null {
  if (
    /^(?:return\s+to|go\s+back\s+to|back\s+to|show|open)?\s*overview$/.test(
      normalized,
    ) ||
    /^(?:go\s+to|take\s+me\s+to)\s+overview$/.test(normalized) ||
    /^return\s+to\s+overview$/.test(normalized) ||
    /^go\s+back\s+to\s+overview$/.test(normalized) ||
    /^(?:show|open|list|see)(?:\s+me)?(?:\s+the)?\s+all\s+objects$/.test(
      normalized,
    )
  ) {
    return {
      kind: "overview",
      confidence: 0.96,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_OVERVIEW,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["overview"] as const),
    };
  }
  return null;
}

function matchNavigation(normalized: string): MatchResult | null {
  if (
    /^(?:go\s+)?back$/.test(normalized) ||
    /^navigate\s+back$/.test(normalized) ||
    /^step\s+back$/.test(normalized)
  ) {
    return {
      kind: "navigate-back",
      confidence: 0.95,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_NAVIGATE_BACK,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["navigate-back"] as const),
    };
  }

  if (
    /^(?:go\s+)?forward$/.test(normalized) ||
    /^navigate\s+forward$/.test(normalized) ||
    /^step\s+forward$/.test(normalized)
  ) {
    return {
      kind: "navigate-forward",
      confidence: 0.95,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_NAVIGATE_FORWARD,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["navigate-forward"] as const),
    };
  }

  return null;
}

function matchCollectionShows(normalized: string): MatchResult | null {
  // Relation-scoped / possessive forms — lexical anchor only (CC:2 resolves IDs).
  const possessive = normalized.match(
    /^(?:show|open|list|see)(?:\s+me)?\s+(?:its|their|his|her)\s+(problems?|goals?|scenarios?|decisions?|executions?|related(?:\s+objects?)?)$/,
  );
  if (possessive) {
    const kind = collectionKindFromToken(possessive[1] ?? "");
    if (kind) {
      return {
        kind,
        confidence: 0.88,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_RELATION_SCOPED,
          CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze([]),
        requiresContext: true,
        requiresTarget: true,
        candidateKinds: Object.freeze([kind]),
      };
    }
  }

  const relatedTo = normalized.match(
    /^(?:show|open|list|see)(?:\s+me)?(?:\s+the)?\s+(problems?|goals?|scenarios?|decisions?|executions?)\s+(?:related\s+to|for|of|about)\s+(.+)$/,
  );
  if (relatedTo) {
    const kind = collectionKindFromToken(relatedTo[1] ?? "");
    const raw = (relatedTo[2] ?? "").trim();
    if (kind && raw) {
      if (isAmbiguousConversationalReference(raw) || raw === "this" || raw === "that" || raw === "it") {
        return {
          kind,
          confidence: 0.82,
          reasons: [
            CONVERSATIONAL_INTENT_REASON.MATCHED_RELATION_SCOPED,
            CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
            CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
            CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
            CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
          ],
          targetHints: Object.freeze([]),
          requiresContext: true,
          requiresTarget: true,
          candidateKinds: Object.freeze([kind]),
        };
      }
      const primary = hint(raw, "primary");
      return {
        kind,
        confidence: 0.9,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_RELATION_SCOPED,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: true,
        candidateKinds: Object.freeze([kind]),
      };
    }
  }

  // "Show Capacity problems" / "Show Revenue scenarios"
  const anchorThenKind = normalized.match(
    /^(?:show|open|list|see)(?:\s+me)?\s+(.+?)\s+(problems?|goals?|scenarios?|decisions?|executions?)$/,
  );
  if (anchorThenKind) {
    const raw = (anchorThenKind[1] ?? "").trim();
    const kind = collectionKindFromToken(anchorThenKind[2] ?? "");
    if (
      kind &&
      raw &&
      !/^(?:the|all|my|our)$/.test(raw) &&
      !isAmbiguousConversationalReference(raw) &&
      !isCompoundCategoryFocus(`${raw} ${anchorThenKind[2] ?? ""}`) &&
      !/^(?:risks?|problems?|opportunities?|goals?|scenarios?|decisions?|executions?)$/.test(
        raw,
      )
    ) {
      const primary = hint(raw, "primary");
      return {
        kind,
        confidence: 0.9,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_RELATION_SCOPED,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: true,
        candidateKinds: Object.freeze([kind]),
      };
    }
  }

  const specs: readonly {
    readonly pattern: RegExp;
    readonly kind: NexoraConversationalIntentKind;
    readonly reason: string;
  }[] = [
    {
      pattern:
        /^(?:show|open|list|see)(?:\s+me)?(?:\s+the)?\s+related(?:\s+objects?)?$/,
      kind: "show-related",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_RELATED,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+problems?(?:\s+(?:do we have|are there|collection))?|how many problems?(?: do we have| are there)?)$/,
      kind: "show-problems",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_PROBLEMS,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+risks?(?:\s+(?:do we have|are there|collection))?|how many risks?(?: do we have| are there)?)$/,
      kind: "show-problems",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_PROBLEMS,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+goals?(?:\s+(?:do we have|are there|collection))?|how many goals?(?: do we have| are there)?)$/,
      kind: "show-goals",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_GOALS,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+scenarios?(?:\s+(?:do we have|are there|collection))?|how many scenarios?(?: do we have| are there)?)$/,
      kind: "show-scenarios",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_SCENARIOS,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+decisions?(?:\s+(?:do we have|are there|collection))?|how many decisions?(?: do we have| are there)?)$/,
      kind: "show-decisions",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_DECISIONS,
    },
    {
      pattern:
        /^(?:(?:show|open|list|see|what|how many)(?:\s+me)?(?:\s+(?:the|all|active|open|current|our))?\s+executions?(?:\s+(?:do we have|are there|collection))?|how many executions?(?: do we have| are there)?)$/,
      kind: "show-execution",
      reason: CONVERSATIONAL_INTENT_REASON.MATCHED_EXECUTION,
    },
  ];

  for (const spec of specs) {
    if (!spec.pattern.test(normalized)) continue;
    if (isSingularCollectionNounShow(normalized)) continue;
    return {
      kind: spec.kind,
      confidence: 0.94,
      reasons: [spec.reason, CONVERSATIONAL_INTENT_REASON.DETERMINISTIC],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze([spec.kind]),
    };
  }
  return null;
}

function isSingularCollectionNounShow(normalized: string): boolean {
  const stripped = normalized.replace(/^(?:now|then|please|also)\s+/, "");
  return /^(?:show|open|see|list|bring(?:\s+up)?)(?:\s+me)?(?:\s+the)?\s+(risk)(?:\s+object)?$/.test(
    stripped,
  );
}

function collectionKindFromToken(
  token: string,
): NexoraConversationalIntentKind | null {
  const t = token.trim().toLowerCase();
  if (t.startsWith("problem")) return "show-problems";
  if (t.startsWith("goal")) return "show-goals";
  if (t.startsWith("scenario")) return "show-scenarios";
  if (t.startsWith("decision")) return "show-decisions";
  if (t.startsWith("execution")) return "show-execution";
  if (t.startsWith("related")) return "show-related";
  return null;
}

function matchCorrectionCollection(normalized: string): MatchResult | null {
  const match = normalized.match(
    /^(?:i (?:am |was )?ask(?:ing)? (?:of|about)|no,? i meant|i meant)\s+(?:the\s+)?(problems?|goals?|scenarios?|decisions?|executions?)$/,
  );
  if (!match?.[1]) return null;
  const kind = collectionKindFromToken(match[1]);
  if (!kind) return null;
  return {
    kind,
    confidence: 0.93,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze([]),
    requiresContext: false,
    requiresTarget: false,
    candidateKinds: Object.freeze([kind]),
  };
}

function matchCompare(normalized: string): MatchResult | null {
  const pairForm = normalized.match(
    /^(?:compare|contrast)\s+(.+?)\s+(?:and|with|vs|versus)\s+(.+)$/,
  );
  if (pairForm) {
    const leftRaw = (pairForm[1] ?? "").trim();
    const rightRaw = (pairForm[2] ?? "").trim();
    const leftDeictic = isAmbiguousConversationalReference(leftRaw);
    const rightDeictic = isAmbiguousConversationalReference(rightRaw);
    const left = leftDeictic ? null : hint(leftRaw, "compare-left");
    const right = rightDeictic ? null : hint(rightRaw, "compare-right");
    const hints = Object.freeze(
      [left, right].filter((h): h is NexoraConversationalTargetHint => h != null),
    );
    const needsContext = leftDeictic || rightDeictic || hints.length < 2;
    return {
      kind: "compare",
      confidence: needsContext ? 0.62 : 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMPARE,
        ...(hints.length > 0
          ? [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]
          : []),
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ...(needsContext
          ? [CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE]
          : []),
      ],
      targetHints: hints,
      requiresContext: needsContext,
      requiresTarget: true,
      candidateKinds: Object.freeze(["compare"] as const),
    };
  }

  if (/^compare(?:\s+them|\s+these|\s+those)?$/.test(normalized)) {
    return {
      kind: "compare",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMPARE,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["compare"] as const),
    };
  }

  return null;
}

function matchAnalyze(normalized: string): MatchResult | null {
  const m = normalized.match(/^(?:analyze|analyse|analysis\s+of)\s+(.+)$/);
  if (!m) {
    if (/^(?:analyze|analyse)(?:\s+this|\s+that|\s+it)?$/.test(normalized)) {
      return {
        kind: "analyze",
        confidence: 0.55,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_ANALYZE,
          CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze([]),
        requiresContext: true,
        requiresTarget: true,
        candidateKinds: Object.freeze(["analyze"] as const),
      };
    }
    return null;
  }

  const raw = (m[1] ?? "").trim();
  if (isAmbiguousConversationalReference(raw)) {
    return {
      kind: "analyze",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_ANALYZE,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["analyze"] as const),
    };
  }

  const primary = hint(raw, "primary");
  return {
    kind: "analyze",
    confidence: 0.92,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_ANALYZE,
      CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
      CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: false,
    requiresTarget: true,
    candidateKinds: Object.freeze(["analyze"] as const),
  };
}

function matchSimulate(normalized: string): MatchResult | null {
  if (
    /^simulate(?:\s+(?:this|the))?\s+scenario$/.test(normalized) ||
    /^run(?:\s+(?:this|the))?\s+simulation$/.test(normalized) ||
    /^simulate\s+(.+)$/.test(normalized)
  ) {
    const named = normalized.match(/^simulate\s+(.+)$/);
    const scenarioPhrase = named?.[1]?.trim() ?? "";
    const isDeictic =
      !scenarioPhrase ||
      isAmbiguousConversationalReference(scenarioPhrase) ||
      /^(?:this|the)\s+scenario$/.test(scenarioPhrase) ||
      scenarioPhrase === "scenario";

    const targetHints =
      !isDeictic && scenarioPhrase
        ? Object.freeze(
            [hint(scenarioPhrase, "primary")].filter(
              (h): h is NexoraConversationalTargetHint => h != null,
            ),
          )
        : Object.freeze([] as NexoraConversationalTargetHint[]);

    return {
      kind: "simulate",
      confidence: isDeictic ? 0.72 : 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_SIMULATE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ...(isDeictic
          ? [CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE]
          : [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]),
      ],
      targetHints,
      requiresContext: isDeictic,
      requiresTarget: !isDeictic,
      candidateKinds: Object.freeze(["simulate"] as const),
    };
  }
  return null;
}

function matchFocusOrOpen(normalized: string): MatchResult | null {
  // This is a knowledge follow-up on the established conversational subject,
  // not permission to navigate to a ranked attention target.
  if (isTargetedDeicticInvestigationUtterance(normalized)) return null;
  // A terse manager may name the subject and request detail without a verb:
  // "Delivery. Details." The noun phrase is still an explicit current-turn
  // target; a bare "Details" remains context-dependent and is not guessed.
  const terseDetails = normalized.match(/^(?:the\s+)?(.+?)\s+details?$/);
  if (terseDetails) {
    const raw = stripConversationalArticles((terseDetails[1] ?? "").trim());
    const generic = /^(?:more|some|any|current|selected|this|that|it|these|those)$/;
    if (
      raw &&
      !generic.test(raw) &&
      !isAmbiguousConversationalReference(raw) &&
      raw.split(/\s+/).length <= 4
    ) {
      const primary = hint(raw, "primary");
      return {
        kind: "focus",
        confidence: 0.9,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_FOCUS,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: true,
        candidateKinds: Object.freeze(["focus"] as const),
      };
    }
  }
  // Apostrophes become spaces: "let's work on" → "let s work on".
  const focus = normalized.match(
    /^(?:switch\s+to|(?:(?:lets|let\s+s|let\s+us)\s+)?(?:work\s+on|focus(?:\s+on)?|look\s+at|go\s+to|take\s+me\s+to|review|investigate)|how\s+about|i\s+want\s+to\s+look\s+at)\s+(.+)$/,
  );
  const showOpen = normalized.match(
    /^(?:show|open)(?:\s+me)?\s+(.+)$/,
  );

  const matched = focus ?? showOpen;
  if (!matched) return null;

  const raw = (matched[1] ?? "").trim();
  if (!raw) return null;
  if (isConversationalVisualizationLanguage(normalized) || isConversationalVisualizationLanguage(raw)) {
    return null;
  }

  // Collection phrases already handled; guard if they slipped through.
  if (
    /^(?:(?:all|active|open|current)\s+(?:the\s+)?(?:related(?:\s+objects?)?|problems?|risks?|goals?|scenarios?|decisions?|executions?)|(?:the\s+)?(?:related(?:\s+objects?)?|problems|risks|goals|scenarios|decisions|executions))$/.test(
      raw,
    )
  ) {
    return null;
  }

  if (isCompoundCategoryFocus(raw)) {
    const categoryHint = hint(raw, "primary");
    return {
      kind: "focus",
      confidence: 0.45,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_OPEN_SHOW_TARGET,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(categoryHint ? [categoryHint] : []),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["focus"] as const),
    };
  }

  if (isAmbiguousConversationalReference(raw)) {
    return {
      kind: "focus",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_FOCUS,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["focus"] as const),
    };
  }

  const composedShowTarget = stripConversationalCompositionModifiers(raw);
  if (!composedShowTarget) {
    if (utteranceHasEvidenceConstraint(normalized) || /\bevidence\b/.test(raw)) {
      return advisoryQuery(
        "evidence",
        CONVERSATIONAL_INTENT_REASON.MATCHED_EVIDENCE,
        true,
      );
    }
    return null;
  }

  const primary = hint(composedShowTarget, "primary");
  const fromFocus = focus != null;
  return {
    kind: "focus",
    confidence: fromFocus ? 0.95 : 0.9,
    reasons: [
      fromFocus
        ? CONVERSATIONAL_INTENT_REASON.MATCHED_FOCUS
        : CONVERSATIONAL_INTENT_REASON.MATCHED_OPEN_SHOW_TARGET,
      CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
      CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: false,
    requiresTarget: true,
    candidateKinds: Object.freeze(["focus", "explore"] as const),
  };
}

function matchExplore(normalized: string): MatchResult | null {
  const m = normalized.match(/^(?:explore|inspect)\s+(.+)$/);
  if (!m) {
    if (/^(?:explore|inspect)$/.test(normalized)) {
      return {
        kind: "explore",
        confidence: 0.5,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
          CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze([]),
        requiresContext: true,
        requiresTarget: true,
        candidateKinds: Object.freeze(["explore"] as const),
      };
    }
    return null;
  }

  const raw = (m[1] ?? "").trim();
  if (isAmbiguousConversationalReference(raw)) {
    return {
      kind: "explore",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explore"] as const),
    };
  }

  const primary = hint(raw, "primary");
  return {
    kind: "explore",
    confidence: 0.88,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
      CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: false,
    requiresTarget: true,
    candidateKinds: Object.freeze(["explore"] as const),
  };
}

function splitExperienceAndSubject(phrase: string): {
  readonly experienceRaw: string;
  readonly subjectRaw: string | null;
} {
  const compound = phrase.match(
    /^(.+?)\s+and\s+(?:focus(?:\s+on)?|look\s+at)\s+(.+)$/,
  );
  if (compound) {
    return {
      experienceRaw: (compound[1] ?? "").trim(),
      subjectRaw: (compound[2] ?? "").trim() || null,
    };
  }
  return { experienceRaw: phrase.trim(), subjectRaw: null };
}

function matchSwitchWorkspace(normalized: string): MatchResult | null {
  const openWorkspace = normalized.match(
    /^(?:open|switch\s+to)\s+(?:the\s+)?(.+?)\s+workspace$/,
  );
  const switchTo = normalized.match(/^switch\s+to\s+(?:the\s+)?(.+)$/);
  if (!openWorkspace && !switchTo) return null;

  const raw = ((openWorkspace ?? switchTo)?.[1] ?? "").trim();
  // Bare "switch to X" is a workspace intent only when X names a registered
  // experience/workspace. Object switches such as "Switch to inventory" remain focus.
  if (!openWorkspace && switchTo) {
    if (!raw || isAmbiguousConversationalReference(raw)) return null;
    if (!isExactRegisteredExperienceHint(raw)) return null;
  }

  const matched = openWorkspace ?? switchTo;
  if (!matched) return null;
  if (!raw || isAmbiguousConversationalReference(raw)) {
    return {
      kind: "switch-workspace",
      confidence: 0.5,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_SWITCH_WORKSPACE,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["switch-workspace"] as const),
    };
  }

  const { experienceRaw, subjectRaw } = splitExperienceAndSubject(raw);
  const experience = hint(experienceRaw, "experience");
  const subject = subjectRaw ? hint(subjectRaw, "primary") : null;
  const hints = Object.freeze(
    [experience, subject].filter(
      (h): h is NexoraConversationalTargetHint => h != null,
    ),
  );

  return {
    kind: "switch-workspace",
    confidence: 0.94,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_SWITCH_WORKSPACE,
      CONVERSATIONAL_INTENT_REASON.EXPERIENCE_HINT_EXTRACTED,
      ...(subject
        ? [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]
        : []),
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: hints,
    requiresContext: false,
    requiresTarget: subject != null,
    candidateKinds: Object.freeze(["switch-workspace"] as const),
  };
}

function matchPrepareContext(normalized: string): MatchResult | null {
  // "Prepare Nexora." alone / next meeting without context → underspecified.
  if (
    /^(?:prepare(?:\s+me)?|prepare\s+nexora|get\s+ready|set\s+nexora\s+up)$/.test(
      normalized,
    ) ||
    /^(?:prepare(?:\s+me)?(?:\s+for)?|get\s+ready\s+for|set\s+(?:nexora\s+)?up\s+for)\s+(?:my\s+)?next\s+meeting$/.test(
      normalized,
    )
  ) {
    return {
      kind: "prepare-context",
      confidence: 0.55,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_PREPARE_CONTEXT,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["prepare-context"] as const),
    };
  }

  const patterns: readonly RegExp[] = [
    /^(?:prepare(?:\s+me)?(?:\s+for)?|get\s+ready\s+for|set\s+(?:nexora\s+)?up\s+for)\s+(.+)$/,
    /^(?:im|i\s*m|i am)\s+entering\s+(.+?)(?:\s+prepare(?:\s+nexora)?)?$/,
    /^(?:im|i\s*m|i am)\s+meeting\s+(.+)$/,
    /^(?:lets|let us)\s+review\s+(.+)$/,
    /^prepare\s+nexora\s+for\s+(.+)$/,
  ];

  for (const pattern of patterns) {
    const m = normalized.match(pattern);
    if (!m) continue;
    let raw = (m[1] ?? "").trim();
    raw = raw.replace(/\s+prepare(?:\s+nexora)?$/, "").trim();
    if (!raw) continue;

    const { experienceRaw, subjectRaw } = splitExperienceAndSubject(raw);
    const experience = hint(experienceRaw, "experience");
    const subject = subjectRaw ? hint(subjectRaw, "primary") : null;
    const hints = Object.freeze(
      [experience, subject].filter(
        (h): h is NexoraConversationalTargetHint => h != null,
      ),
    );

    return {
      kind: "prepare-context",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_PREPARE_CONTEXT,
        CONVERSATIONAL_INTENT_REASON.EXPERIENCE_HINT_EXTRACTED,
        ...(subject
          ? [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]
          : []),
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: hints,
      requiresContext: false,
      requiresTarget: subject != null,
      candidateKinds: Object.freeze(["prepare-context"] as const),
    };
  }

  return null;
}

function unknownMatch(normalized: string): MatchResult {
  return {
    kind: "unknown",
    confidence: normalized.length === 0 ? 1 : 0.2,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.UNKNOWN_UTTERANCE,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze([]),
    requiresContext: false,
    requiresTarget: false,
    candidateKinds: Object.freeze(["unknown"] as const),
  };
}

function matchOrdinalReference(normalized: string): MatchResult | null {
  const contrastive = normalized.match(
    /^(?:and\s+)?(?:what about\s+)?(?:explain\s+|investigate\s+|show\s+)?(?:the\s+)?other(?:\s+(one|item|problem|scenario|decision))?$/,
  );
  if (contrastive) {
    const noun = (contrastive[1] ?? "one").trim();
    const ordinalHint = hint(noun !== "one" && noun !== "item" ? `other ${noun}` : "other", "ordinal");
    return {
      kind: "explain",
      confidence: 0.86,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_ORDINAL_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(ordinalHint ? [ordinalHint] : []),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explain"] as const),
    };
  }
  const m = normalized.match(
    /^(?:(?:and|what about)\s+)?(?:(explain|investigate|open|show|focus(?:\s+on)?|select)\s+)?(?:the\s+)?(first|second|third|previous)\s+(?:one|item|problem|scenario|decision)?$/,
  );
  if (!m) return null;
  const verb = (m[1] ?? "").trim();
  const ordinal = (m[2] ?? "").trim();
  const noun = normalized.match(
    /(?:first|second|third|previous)\s+(one|item|problem|scenario|decision)\b/,
  )?.[1] ?? "";
  const ordinalHint = hint(noun && noun !== "one" && noun !== "item" ? `${ordinal} ${noun}` : ordinal, "ordinal");
  const knowledge = /^(?:explain|investigate)$/.test(verb);
  return {
    kind: knowledge ? "explain" : "focus",
    confidence: 0.88,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_ORDINAL_REFERENCE,
      CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
      CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(ordinalHint ? [ordinalHint] : []),
    requiresContext: true,
    requiresTarget: true,
    candidateKinds: Object.freeze([knowledge ? "explain" : "focus"] as const),
  };
}

function matchRecommendExplainPrioritize(
  normalized: string,
): MatchResult | null {
  // Explain / why
  if (
    /^(?:why(?:\s+(?:does\s+this\s+matter|is\s+(?:this|it)\s+(?:important|critical)))?|explain(?:\s+(?:that|this|it|why)(?:\s+(?:object|item|node|card|thing))?)?|what\s+is\s+this(?:\s+(?:object|item|node|card|thing))?)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explain"] as const),
    };
  }

  const explainAbout = normalized.match(
    /^(?:why(?:\s+is)?|explain)\s+(.+)$/,
  );
  if (explainAbout) {
    const raw = stripConversationalCompositionModifiers(
      (explainAbout[1] ?? "").trim(),
    );
    if (raw && !isAmbiguousConversationalReference(raw)) {
      const primary = hint(raw, "primary");
      return {
        kind: "explain",
        confidence: 0.9,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: !primary,
        requiresTarget: Boolean(primary),
        candidateKinds: Object.freeze(["explain"] as const),
      };
    }
    if (!raw || isAmbiguousConversationalReference(raw)) {
      return {
        kind: "explain",
        confidence: 0.9,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
          CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze([]),
        requiresContext: true,
        requiresTarget: true,
        candidateKinds: Object.freeze(["explain"] as const),
      };
    }
  }

  const prioritizeAbout = normalized.match(
    /^(?:should\s+we\s+prioritize|how\s+important\s+is)\s+(.+)$/,
  );
  if (prioritizeAbout) {
    const raw = (prioritizeAbout[1] ?? "").trim();
    const primary = hint(raw, "primary");
    return {
      kind: "prioritize",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_PRIORITIZE,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["prioritize"] as const),
    };
  }

  // Prioritize / what matters
  if (
    /^(?:what\s+matters\s+most|what\s+should\s+i\s+look\s+at\s+first|what\s+needs\s+my\s+attention|what\s+should\s+i\s+pay\s+attention\s+to)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "prioritize",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_PRIORITIZE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["prioritize"] as const),
    };
  }

  // Recommend
  if (
    /^(?:what\s+do\s+you\s+recommend|what\s+should\s+i\s+do(?:\s+about\s+(?:this|it|that))?|recommend)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "recommend",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["recommend"] as const),
    };
  }

  const recommendAbout = normalized.match(
    /^(?:what\s+do\s+you\s+recommend\s+(?:about|for|on)|recommend(?:\s+(?:about|for|on))?)\s+(.+)$/,
  );
  if (recommendAbout) {
    const raw = (recommendAbout[1] ?? "").trim();
    if (raw && !isAmbiguousConversationalReference(raw)) {
      const primary = hint(raw, "primary");
      return {
        kind: "recommend",
        confidence: 0.94,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: true,
        candidateKinds: Object.freeze(["recommend"] as const),
      };
    }
  }

  // "Should we increase Capacity?" → recommend about Capacity + scenario hint via unknown-impact in evidence later
  const shouldWe = normalized.match(
    /^should\s+we\s+(?:increase|expand|change|address)\s+(.+)$/,
  );
  if (shouldWe) {
    const raw = (shouldWe[1] ?? "").trim();
    const primary = hint(raw, "primary");
    return {
      kind: "recommend",
      confidence: 0.88,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_RECOMMEND,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: false,
      requiresTarget: true,
      candidateKinds: Object.freeze(["recommend"] as const),
    };
  }

  return null;
}

function matchDecisionCommitment(normalized: string): MatchResult | null {
  const kpiTarget = parseManagerKpiTargetUtterance(normalized);
  if (kpiTarget?.kind === "incompatible-unit") {
    const primary = hint(kpiTarget.scenarioHint, "primary");
    return {
      kind: "commit-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "approve" as const,
        strength: "soft" as const,
        proposedKpiTargetRejection: "incompatible-unit" as const,
      }),
    };
  }
  if (kpiTarget?.kind === "proposal") {
    const primary = hint(kpiTarget.scenarioHint, "primary");
    return {
      kind: "commit-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "approve" as const,
        strength: "soft" as const,
        proposedKpiTarget: kpiTarget.proposal,
      }),
    };
  }

  const compound =
    /\band\s+(?:start\s+)?(?:execution|implementation|implement(?:ation)?)\b/.test(
      normalized,
    );

  // CC:10 confirmation is explicit here. Generic yes/no is interpreted by
  // CC:5 against a structured pending-turn expectation before reaching CC:10.
  if (
    /^(?:confirm(?:\s+the)?\s+(?:decision|commitment)|confirm\s+decision\s+commitment|confirm\s+this\s+target|commit\s+it)$/.test(
      normalized,
    ) ||
    /^(?:yes[,\s]+)?(?:make\s+that\s+the\s+decision|that(?:\s+is|\s+s)\s+the\s+decision)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "confirm-decision-commitment",
      confidence: 0.85,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_CONFIRM_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["confirm-decision-commitment"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "confirm" as const,
        strength: "explicit" as const,
      }),
    };
  }

  if (
    /^(?:cancel(?:\s+the)?\s+(?:decision|commitment)|cancel\s+decision\s+commitment|never\s+mind|don'?t\s+commit(?:\s+it)?|do\s+not\s+commit)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "cancel-decision-commitment",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_CANCEL_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["cancel-decision-commitment"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "cancel" as const,
        strength: "explicit" as const,
      }),
    };
  }

  // Preference only — never commitment
  if (
    /^(?:i\s+)?(?:prefer|like)\s+/.test(normalized) ||
    /\b(?:looks?\s+good|seems?\s+better|probably\s+the\s+best|has\s+less\s+risk)\b/.test(
      normalized,
    ) ||
    /^this\s+is\s+probably\s+the\s+best\s+option$/.test(normalized) ||
    /^(?:lets|let\s+s)\s+do\s+that$/.test(normalized)
  ) {
    const named = normalized.match(
      /(?:prefer|like)\s+(?:scenario\s+)?(.+)$/,
    );
    const raw =
      named?.[1]?.trim() ??
      normalized.match(/(?:scenario\s+)?([a-c])\b/)?.[1]?.trim() ??
      "";
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "prefer-option",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_PREFER_OPTION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["prefer-option"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "preference" as const,
        strength: "preference" as const,
      }),
    };
  }

  if (/^reject\s+(?:scenario\s+)?(.+)$/.test(normalized)) {
    const raw =
      normalized.match(/^reject\s+(?:scenario\s+)?(.+)$/)?.[1]?.trim() ?? "";
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "reject-decision",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_REJECT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["reject-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "reject" as const,
        strength: "explicit" as const,
        ...(compound ? { hasCompoundExecutionRequest: true } : {}),
      }),
    };
  }

  if (
    /^defer\s+(?:this\s+)?decision$/.test(normalized) ||
    /^defer\s+(?:scenario\s+)?(.+)$/.test(normalized)
  ) {
    const raw =
      normalized.match(/^defer\s+(?:this\s+)?decision$/) != null
        ? ""
        : (normalized.match(/^defer\s+(?:scenario\s+)?(.+)$/)?.[1]?.trim() ??
          "");
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "defer-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_DEFER_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["defer-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "defer" as const,
        strength: "explicit" as const,
      }),
    };
  }

  if (
    /^reconsider\s+(?:the\s+)?(?:current\s+)?decision$/.test(normalized) ||
    /^reconsider\s+(?:scenario\s+)?(.+)$/.test(normalized)
  ) {
    const raw =
      normalized.match(/^reconsider\s+(?:the\s+)?(?:current\s+)?decision$/) !=
      null
        ? ""
        : (normalized
            .match(/^reconsider\s+(?:scenario\s+)?(.+)$/)?.[1]
            ?.trim() ?? "");
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "reconsider-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_RECONSIDER_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["reconsider-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "reconsider" as const,
        strength: "explicit" as const,
      }),
    };
  }

  // Soft commitment → confirmation-required
  if (
    /^(?:i\s+think\s+)?we\s+should\s+probably\s+(?:choose|go\s+with|commit\s+to)\s+(?:scenario\s+)?(.+)$/.test(
      normalized,
    ) ||
    /^maybe\s+(?:choose|go\s+with)\s+(?:scenario\s+)?(.+)$/.test(normalized)
  ) {
    const raw =
      normalized.match(
        /(?:choose|go\s+with|commit\s+to)\s+(?:scenario\s+)?(.+)$/,
      )?.[1]?.trim() ?? "";
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "commit-decision",
      confidence: 0.86,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "approve" as const,
        strength: "soft" as const,
        ...(compound ? { hasCompoundExecutionRequest: true } : {}),
      }),
    };
  }

  // Create draft decision
  if (
    /^make\s+(?:scenario\s+)?(.+)\s+(?:a\s+|the\s+)?decision$/.test(
      normalized,
    ) ||
    /^make\s+(.+)\s+the\s+decision$/.test(normalized)
  ) {
    const raw =
      normalized.match(
        /^make\s+(?:scenario\s+)?(.+?)\s+(?:a\s+|the\s+)?decision$/,
      )?.[1]?.trim() ?? "";
    const primary = raw ? hint(raw, "primary") : null;
    return {
      kind: "commit-decision",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "create" as const,
        strength: "explicit" as const,
      }),
    };
  }

  // Recommendation / preferred handoff
  if (
    /^(?:go\s+with|choose|approve|commit\s+to)\s+(?:your\s+)?recommendation$/.test(
      normalized,
    ) ||
    /^go\s+with\s+your\s+recommendation$/.test(normalized)
  ) {
    return {
      kind: "commit-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([hint("your recommendation", "primary")!]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "approve" as const,
        strength: "explicit" as const,
        ...(compound ? { hasCompoundExecutionRequest: true } : {}),
      }),
    };
  }

  if (
    /^(?:choose|approve|commit\s+to)\s+(?:the\s+)?preferred\s+scenario$/.test(
      normalized,
    )
  ) {
    return {
      kind: "commit-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([hint("preferred scenario", "primary")!]),
      requiresContext: false,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: "approve" as const,
        strength: "explicit" as const,
      }),
    };
  }

  // Explicit commitment / approve / choose / let's go with / we'll proceed
  // Note: normalization turns apostrophes into spaces ("let's" → "let s").
  if (
    /^(?:(?:choose|approve|commit(?:\s+to)?|use|lets|let\s+s)\s+)?go\s+with\s+(?:scenario\s+)?(.+)$/.test(
      normalized,
    ) ||
    /^(?:well|we\s+ll)\s+proceed\s+with\s+(?:scenario\s+)?(.+)$/.test(
      normalized,
    ) ||
    /^(?:lets|let\s+s)\s+choose\s+(?:scenario\s+)?(.+)$/.test(normalized) ||
    /^(?:choose|approve|commit(?:\s+to)?|use)\s+(?:the\s+)?(?:first|second|third)\s+option$/.test(
      normalized,
    ) ||
    /^(?:choose|approve|commit(?:\s+to)?|use)\s+option\s+([a-z])$/.test(
      normalized,
    ) ||
    /^(?:choose|approve|commit(?:\s+to)?|use)\s+(?:scenario\s+)?(.+)$/.test(
      normalized,
    ) ||
    /^commit\s+to\s+this$/.test(normalized) ||
    /^approve\s+this$/.test(normalized) ||
    /^(?:lets|let\s+s)\s+do\s+it$/.test(normalized) ||
    /^commit\s+to\s+this\s+option$/.test(normalized)
  ) {
    const named =
      normalized.match(
        /^(?:(?:choose|approve|commit(?:\s+to)?|use|lets|let\s+s)\s+)?go\s+with\s+(?:scenario\s+)?(.+)$/,
      ) ??
      normalized.match(
        /^(?:well|we\s+ll)\s+proceed\s+with\s+(?:scenario\s+)?(.+)$/,
      ) ??
      normalized.match(
        /^(?:lets|let\s+s)\s+choose\s+(?:scenario\s+)?(.+)$/,
      ) ??
      normalized.match(
        /^(?:choose|approve|commit(?:\s+to)?|use)\s+((?:the\s+)?(?:first|second|third)\s+option)$/,
      ) ??
      normalized.match(
        /^(?:choose|approve|commit(?:\s+to)?|use)\s+(option\s+[a-z])$/,
      ) ??
      normalized.match(
        /^(?:choose|approve|commit(?:\s+to)?|use)\s+(?:scenario\s+)?(.+)$/,
      );
    let raw = named?.[1]?.trim() ?? "";
    if (/^(?:lets|let\s+s)\s+do\s+it$/.test(normalized)) raw = "it";
    if (/^(?:commit\s+to\s+this|approve\s+this|commit\s+to\s+this\s+option)$/.test(
      normalized,
    )) {
      raw = "this";
    }
    // Strip trailing "and start execution" from target
    raw = raw
      .replace(
        /\s+and\s+(?:start\s+)?(?:execution|implementation).*$/i,
        "",
      )
      .trim();
    const isCreate = false;
    const primary =
      raw && raw !== "this" && raw !== "it" ? hint(raw, "primary") : null;
    const thisHint =
      raw === "this" || raw === "it" ? hint(raw, "primary") : null;
    return {
      kind: "commit-decision",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMMIT_DECISION,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(
        primary ? [primary] : thisHint ? [thisHint] : [],
      ),
      requiresContext: !primary,
      requiresTarget: false,
      candidateKinds: Object.freeze(["commit-decision"] as const),
      decisionCommitmentPayload: Object.freeze({
        action: isCreate ? ("create" as const) : ("approve" as const),
        strength: "explicit" as const,
        ...(compound ? { hasCompoundExecutionRequest: true as const } : {}),
      }),
    };
  }

  return null;
}

function matchScenarioConversation(normalized: string): MatchResult | null {
  // Decision commitment handled by matchDecisionCommitment (CC:10).
  const horizonMatch = normalized.match(
    /(?:for|over)\s+(?:the\s+)?(?:next\s+)?(\d+)\s+(day|days|week|weeks|month|months|quarter|quarters|year|years)$/u,
  );
  if (isNoActionConsequenceUtterance(normalized) || /^do\s+nothing(?:\s|$)/.test(normalized)) {
    const amount = horizonMatch?.[1] ? Number(horizonMatch[1]) : undefined;
    const unitRaw = horizonMatch?.[2];
    const horizonUnit = unitRaw
      ? unitRaw.startsWith("day")
        ? ("day" as const)
        : unitRaw.startsWith("week")
          ? ("week" as const)
          : unitRaw.startsWith("month")
            ? ("month" as const)
            : unitRaw.startsWith("quarter")
              ? ("quarter" as const)
              : ("year" as const)
      : undefined;
    return {
      kind: "explore-scenario",
      confidence: 0.94,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explore-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "do-nothing" as const,
        ...(amount != null && horizonUnit
          ? { horizonAmount: amount, horizonUnit }
          : {}),
      }),
    };
  }

  if (isInvestigateNowUtterance(normalized)) {
    return {
      kind: "explore-scenario",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explore-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "intervention" as const,
        actionKind: "hold" as const,
      }),
    };
  }

  if (isInvestigationOptionsUtterance(normalized)) {
    return {
      kind: "compare-scenarios",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMPARE_SCENARIOS,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["compare-scenarios"] as const),
      scenarioPayload: Object.freeze({ operation: "compare" as const }),
    };
  }

  if (
    /^(?:which\s+(?:one\s+)?is\s+safer|which\s+better\s+supports\s+(?:the\s+|my\s+|our\s+)?goal)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "explain-preference" as const,
      }),
    };
  }

  if (
    /^(?:compare(?:\s+them|\s+the\s+scenarios)?|compare\s+the\s+first\s+two)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "compare-scenarios",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_COMPARE_SCENARIOS,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["compare-scenarios"] as const),
      scenarioPayload: Object.freeze({ operation: "compare" as const }),
    };
  }

  if (
    /^(?:what(?:'?s|\s+is)\s+the\s+downside(?:\s+of\s+(?:this|that|it|the\s+recommended\s+option)?)?)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "downside" as const }),
    };
  }

  if (
    /^(?:why(?:\s+is)?\s+(?:b|scenario\s+b|that|this)(?:\s+better)?|why\s+b)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "explain-preference" as const,
      }),
    };
  }

  const openOrdinal = normalized.match(
    /^(?:open|show|select)\s+(?:the\s+)?(first|second|third)\s+scenario$/,
  );
  if (openOrdinal) {
    const ord =
      openOrdinal[1] === "first" ? 0 : openOrdinal[1] === "second" ? 1 : 2;
    return {
      kind: "select-scenario-reference",
      confidence: 0.88,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_SELECT_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.MATCHED_ORDINAL_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(
        [hint(openOrdinal[1] ?? "first", "ordinal")].filter(
          (h): h is NexoraConversationalTargetHint => h != null,
        ),
      ),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["select-scenario-reference"] as const),
      scenarioPayload: Object.freeze({
        operation: "open-ordinal" as const,
        ordinal: ord,
      }),
    };
  }

  const makeIt = normalized.match(
    /^(?:make\s+it|change\s+(?:it\s+to|to)|set\s+it\s+to)\s+(\d+(?:\.\d+)?)\s*%?$/,
  );
  if (makeIt) {
    return {
      kind: "modify-scenario",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_MODIFY_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["modify-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "modify" as const,
        actionKind: "increase-by" as const,
        value: Number(makeIt[1]),
        unit: "%",
      }),
    };
  }

  const alsoAssume = normalized.match(
    /^(?:also\s+)?assume\s+(.+?)\s+(increases?|decreases?|drops?|falls?|rises?)\s+(\d+(?:\.\d+)?)\s*%?$/,
  );
  if (alsoAssume) {
    const subjectRaw = (alsoAssume[1] ?? "").trim();
    const verb = alsoAssume[2] ?? "";
    const primary = hint(subjectRaw, "primary");
    return {
      kind: "modify-scenario",
      confidence: 0.92,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_MODIFY_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: true,
      requiresTarget: Boolean(primary),
      candidateKinds: Object.freeze(["modify-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "add-assumption" as const,
        actionKind: /increase|rise/.test(verb)
          ? ("increase-by" as const)
          : ("decrease-by" as const),
        value: Number(alsoAssume[3]),
        unit: "%",
        assumptionSubjectRaw: subjectRaw,
      }),
    };
  }

  const whatIf = normalized.match(
    /^(?:what\s+if|what\s+happens\s+if|what\s+happened\s+if|what\s+would\s+happen\s+if)\s+(?:we\s+|i\s+)?(.+?)\s+(increases?|decreases?|drops?|falls?|rises?|improves?)\s+(\d+(?:\.\d+)?)\s*%?$/,
  );
  if (whatIf) {
    const subjectRaw = (whatIf[1] ?? "").replace(/^(?:the\s+)?/, "").trim();
    const verb = whatIf[2] ?? "";
    const deictic = isAmbiguousConversationalReference(subjectRaw);
    const primary = deictic ? null : hint(subjectRaw, "primary");
    return {
      kind: "explore-scenario",
      confidence: 0.95,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        ...(deictic
          ? [
              CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
              CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
            ]
          : [CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED]),
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: deictic || !primary,
      requiresTarget: !deictic,
      candidateKinds: Object.freeze(["explore-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "intervention" as const,
        actionKind: /increase|rise|improve/.test(verb)
          ? ("increase-by" as const)
          : ("decrease-by" as const),
        value: Number(whatIf[3]),
        unit: "%",
      }),
    };
  }

  // "What if we increase this 10%?" / "What happens if I increase it 10%?"
  const whatIfIncreaseThis = normalized.match(
    /^(?:what\s+if|what\s+happens\s+if|what\s+happened\s+if)\s+(?:we\s+|i\s+)?(increase|decrease|expand|reduce|improve|raise|lower)\s+(this|that|it)(?:\s+(\d+(?:\.\d+)?)\s*%?)?$/,
  );
  if (whatIfIncreaseThis) {
    const verb = whatIfIncreaseThis[1] ?? "";
    return {
      kind: "explore-scenario",
      confidence: 0.93,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explore-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "intervention" as const,
        actionKind: /increase|expand|improve|raise/.test(verb)
          ? ("increase-by" as const)
          : ("decrease-by" as const),
        ...(whatIfIncreaseThis[3]
          ? {
              value: Number(whatIfIncreaseThis[3]),
              unit: "%" as const,
            }
          : {}),
      }),
    };
  }

  const plusPct = normalized.match(/^(.+?)\s*\+\s*(\d+(?:\.\d+)?)\s*%?$/);
  if (plusPct) {
    const primary = hint(plusPct[1] ?? "", "primary");
    return {
      kind: "explore-scenario",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze(primary ? [primary] : []),
      requiresContext: false,
      requiresTarget: true,
      candidateKinds: Object.freeze(["explore-scenario"] as const),
      scenarioPayload: Object.freeze({
        operation: "intervention" as const,
        actionKind: "increase-by" as const,
        value: Number(plusPct[2]),
        unit: "%",
      }),
    };
  }

  const directional = matchDirectionalWhatIf(normalized);
  if (directional) return directional;

  const whatIfWe = normalized.match(/^what\s+if\s+we\s+(.+)$/);
  if (whatIfWe) {
    const rest = (whatIfWe[1] ?? "").trim();
    if (rest && !/^do\s+nothing/.test(rest)) {
      // Prefer a noun phrase after verbs like double/hire.
      const noun = rest
        .replace(/^(?:double|triple|hire|increase|expand)\s+/, "")
        .trim();
      const primary = hint(noun || rest, "primary");
      return {
        kind: "explore-scenario",
        confidence: 0.8,
        reasons: [
          CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
          CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
          CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
          CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
        ],
        targetHints: Object.freeze(primary ? [primary] : []),
        requiresContext: false,
        requiresTarget: false,
        candidateKinds: Object.freeze(["explore-scenario"] as const),
        scenarioPayload: Object.freeze({
          operation: "intervention" as const,
          actionKind: "increase-by" as const,
        }),
      };
    }
  }

  if (
    /^(?:okay[,.]?\s+)?(?:show\s+me\s+the\s+options|show\s+options)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "define-scenario",
      confidence: 0.86,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLORE_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["define-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "do-nothing" as const }),
    };
  }

  if (
    /^(?:what\s+risk\s+does\s+(?:that|this|it)\s+create|what\s+risk\s+does\s+that\s+add|what\s+risks?)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.9,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.AMBIGUOUS_REFERENCE,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "downside" as const }),
    };
  }

  if (
    /^(?:what\s+could\s+be\s+affected|what\s+may\s+be\s+affected|what\s+would\s+be\s+affected|what\s+is\s+affected)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "affected" as const }),
    };
  }

  if (
    /^(?:which\s+kpi|which\s+kpis|which\s+kpi(?:s)?\s+(?:would\s+be\s+|is\s+|are\s+)?affected)$/.test(
      normalized,
    )
  ) {
    return {
      kind: "explain-scenario",
      confidence: 0.91,
      reasons: [
        CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN_SCENARIO,
        CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
        CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
      ],
      targetHints: Object.freeze([]),
      requiresContext: true,
      requiresTarget: false,
      candidateKinds: Object.freeze(["explain-scenario"] as const),
      scenarioPayload: Object.freeze({ operation: "kpi-impact" as const }),
    };
  }

  return null;
}

function matchInvestigationFollowup(normalized: string): MatchResult | null {
  const ask = classifyExecutiveInvestigationAsk(normalized);
  if (!ask) return null;
  const namedWhy = normalized.match(
    /^why is (.+?) (?:below target|underperforming|off target|at risk)$/,
  );
  const primary = namedWhy?.[1]
    ? hint(
        stripConversationalArticles(
          stripConversationalSignificanceQualifier(namedWhy[1].trim()),
        ),
        "primary",
      )
    : null;
  const kind =
    ask === "manager-observation"
      ? ("evidence" as const)
      : ask === "what-can-we-do"
        ? ("compare-scenarios" as const)
        : ask === "address-other"
          ? ("explore-scenario" as const)
          : ("explain" as const);
  return {
    kind,
    confidence: 0.9,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_EXPLAIN,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: !primary,
    requiresTarget: false,
    candidateKinds: Object.freeze([kind] as const),
    scenarioPayload:
      ask === "what-can-we-do"
        ? Object.freeze({ operation: "compare" as const })
        : ask === "address-other"
          ? Object.freeze({
              operation: "intervention" as const,
              actionKind: "hold" as const,
            })
          : null,
  };
}

function matchBareNamedIssueFocus(normalized: string): MatchResult | null {
  if (
    /^(?:go|return|switch|show|open|focus|look|work|take|lets|let\s+s|let\s+us|what|why|how|tell|explain|compare|analyze)\b/.test(
      normalized,
    )
  ) {
    return null;
  }
  if (isCurrentSubjectReassessmentUtterance(normalized)) return null;
  const named = normalized.match(
    /^(?:the\s+)?(?!this\b|that\b|other\b|first\b|second\b|third\b|previous\b)(.+?)\s+(?:problems?|issues?)$/,
  );
  if (!named) return null;
  const raw = stripConversationalArticles((named[1] ?? "").trim());
  if (!raw || isAmbiguousConversationalReference(raw)) return null;
  if (/\b(?:this|that|it)\b/.test(raw)) return null;
  if (/^(?:is|are|was|were|do|does|did|has|have|had|should)\b/.test(raw)) return null;
  if (/^(?:problem|issue|situation|risk)$/.test(raw)) return null;
  if (/\b(?:go|return|back|switch|show|open|focus|look|work|take)\b/.test(raw)) return null;
  if (raw.split(/\s+/).length > 4) return null;
  const primary = hint(raw, "primary");
  return {
    kind: "focus",
    confidence: 0.9,
    reasons: [
      CONVERSATIONAL_INTENT_REASON.MATCHED_FOCUS,
      CONVERSATIONAL_INTENT_REASON.TARGET_HINT_EXTRACTED,
      CONVERSATIONAL_INTENT_REASON.TARGET_REQUIRED,
      CONVERSATIONAL_INTENT_REASON.NO_CANONICAL_OBJECT_ID,
      CONVERSATIONAL_INTENT_REASON.DETERMINISTIC,
    ],
    targetHints: Object.freeze(primary ? [primary] : []),
    requiresContext: false,
    requiresTarget: true,
    candidateKinds: Object.freeze(["focus"] as const),
  };
}

function resolveMatch(
  normalized: string,
  input: NexoraConversationalIntentInput,
): MatchResult {
  // Order matters: decision commitment before scenario; scenario before recommend.
  return (
    matchConversationalEntry(normalized) ??
    matchWorkspaceAction(normalized, input) ??
    matchAmbiguous(normalized) ??
    matchOverview(normalized) ??
    matchNavigation(normalized) ??
    matchPrepareContext(normalized) ??
    matchSwitchWorkspace(normalized) ??
    matchDecisionCommitment(normalized) ??
    matchScenarioConversation(normalized) ??
    matchOrdinalReference(normalized) ??
    matchInvestigationFollowup(normalized) ??
    matchExecutiveQuestion(normalized) ??
    matchNamedSubjectInquiry(normalized) ??
    matchRecommendExplainPrioritize(normalized) ??
    matchOrdinalReference(normalized) ??
    matchCollectionShows(normalized) ??
    matchCorrectionCollection(normalized) ??
    matchCompare(normalized) ??
    matchAnalyze(normalized) ??
    matchSimulate(normalized) ??
    matchFocusOrOpen(normalized) ??
    matchBareNamedIssueFocus(normalized) ??
    matchExplore(normalized) ??
    unknownMatch(normalized)
  );
}

function isCompoundCategoryFocus(raw: string): boolean {
  const tokens = raw
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0 && token !== "and" && token !== "or" && token !== "the");
  const category =
    /^(?:risks?|problems?|opportunities?|goals?|scenarios?|decisions?|executions?)$/;
  return tokens.length >= 2 && tokens.every((token) => category.test(token));
}

function freezeIntent(intent: NexoraConversationalIntent): NexoraConversationalIntent {
  return Object.freeze({
    kind: intent.kind,
    confidence: clampConfidence(intent.confidence),
    normalizedUtterance: intent.normalizedUtterance,
    source: "conversation",
    requiresContext: intent.requiresContext,
    requiresTarget: intent.requiresTarget,
    executionClass: intent.executionClass,
    reasons: Object.freeze([...intent.reasons]),
    targetHints: Object.freeze(
      intent.targetHints.map((h) => Object.freeze({ ...h })),
    ),
    scenarioPayload: intent.scenarioPayload
      ? Object.freeze({ ...intent.scenarioPayload })
      : null,
    decisionCommitmentPayload: intent.decisionCommitmentPayload
      ? Object.freeze({ ...intent.decisionCommitmentPayload })
      : null,
    workspaceActionPayload: intent.workspaceActionPayload
      ? Object.freeze({ ...intent.workspaceActionPayload })
      : null,
  });
}

/**
 * Primary CC:1 API — resolve a conversational utterance to a canonical intent.
 * Pure function. No Runtime/Stage/Director side effects.
 */
export function resolveNexoraConversationalIntent(
  input: NexoraConversationalIntentInput,
): NexoraConversationalIntentResolution {
  const utterance = typeof input?.utterance === "string" ? input.utterance : "";
  const normalization = normalizeNexoraConversationalUtteranceWithDiagnostics(utterance);
  const normalizedUtterance = normalization.normalized;
  const match = resolveMatch(normalizedUtterance, input);

  const intent = freezeIntent({
    kind: match.kind,
    confidence: match.confidence,
    normalizedUtterance,
    source: "conversation",
    requiresContext: match.requiresContext,
    requiresTarget: match.requiresTarget,
    executionClass: EXECUTION_CLASS_BY_INTENT_KIND[match.kind],
    reasons: Object.freeze([
      CONVERSATIONAL_INTENT_REASON.NORMALIZED,
      ...(normalization.corrections.length > 0
        ? [CONVERSATIONAL_INTENT_REASON.RECOVERED_ACTION_TYPO]
        : []),
      ...match.reasons,
    ]),
    targetHints: match.targetHints,
    scenarioPayload: match.scenarioPayload ?? null,
    decisionCommitmentPayload: match.decisionCommitmentPayload ?? null,
    workspaceActionPayload: match.workspaceActionPayload ?? null,
  });

  const trace: NexoraConversationalIntentTrace = Object.freeze({
    utterance,
    normalizedUtterance,
    candidateKinds: Object.freeze([...match.candidateKinds]),
    finalKind: intent.kind,
    confidence: intent.confidence,
    reasons: intent.reasons,
    targetHints: intent.targetHints,
    requiresContext: intent.requiresContext,
    requiresTarget: intent.requiresTarget,
  });

  return Object.freeze({ intent, trace });
}

/**
 * Convenience: intent only (no trace).
 */
export function resolveNexoraConversationalIntentOnly(
  input: NexoraConversationalIntentInput,
): NexoraConversationalIntent {
  return resolveNexoraConversationalIntent(input).intent;
}
