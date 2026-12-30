/**
 * NEM-MGT-02 — explicit Investigation-to-Problem association.
 * Names, descriptions, and timestamps are never used to infer the link.
 */

import { getCausalInvestigation, setCausalInvestigationProblemId } from "./canonicalCausalInvestigationDomain.ts";
import { getCanonicalProblem, linkProblemInvestigation } from "./problemManagement.ts";

export type InvestigationProblemLinkResult =
  | Readonly<{ ok: true; investigationId: string; problemId: string; replayed: boolean }>
  | Readonly<{ ok: false; reason: string }>;

export function associateInvestigationWithProblem(input: {
  readonly workspaceId: string;
  readonly deckId: string;
  readonly investigationId: string;
  readonly problemId: string;
  readonly now?: string;
}): InvestigationProblemLinkResult {
  const investigation = getCausalInvestigation(input.workspaceId, input.investigationId);
  if (!investigation) return Object.freeze({ ok: false, reason: "missing-investigation" });
  if (investigation.deckId !== input.deckId) return Object.freeze({ ok: false, reason: "wrong-deck" });
  const problem = getCanonicalProblem(input.workspaceId, input.deckId, input.problemId);
  if (!problem.ok) return Object.freeze({ ok: false, reason: "missing-problem" });
  if (problem.value.status !== "CONFIRMED" && problem.value.status !== "REOPENED") {
    return Object.freeze({ ok: false, reason: "problem-not-approved" });
  }
  if (investigation.problemId != null && investigation.problemId !== input.problemId) {
    return Object.freeze({ ok: false, reason: "investigation-already-linked" });
  }
  const investigationWrite = setCausalInvestigationProblemId({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    investigationId: input.investigationId,
    problemId: input.problemId,
    now: input.now,
  });
  if (!investigationWrite.ok) return Object.freeze({ ok: false, reason: investigationWrite.reason });
  const problemWrite = linkProblemInvestigation({
    workspaceId: input.workspaceId,
    deckId: input.deckId,
    problemId: input.problemId,
    investigationId: input.investigationId,
    now: input.now,
  });
  if (!problemWrite.ok) return Object.freeze({ ok: false, reason: problemWrite.reason });
  return Object.freeze({
    ok: true,
    investigationId: input.investigationId,
    problemId: input.problemId,
    replayed: investigation.problemId === input.problemId && problemWrite.replayed === true,
  });
}

export function listInvestigationsForProblem(workspaceId: string, deckId: string, problemId: string): readonly string[] {
  const problem = getCanonicalProblem(workspaceId, deckId, problemId);
  const fromProblem = problem.ok ? problem.value.links.investigations : [];
  return Object.freeze([...new Set(fromProblem)]);
}
