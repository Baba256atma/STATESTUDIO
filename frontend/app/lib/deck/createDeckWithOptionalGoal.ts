/**
 * New Deck may also record one Decision Goal.
 * The goal stays in the decision domain. This module only sequences the
 * existing deck and goal writes.
 */
import {
  createDecisionGoal,
  listDecisionGoals,
  validDecisionGoalName,
} from "../scene-org/canonicalDecisionDomain.ts";
import { createManagerDeck, listManagerDecks, selectManagerDeck } from "./nexoraDeckRegistryAuthority.ts";

export type CreateDeckWithOptionalGoalResult =
  | {
      readonly ok: true;
      readonly deckId: string;
      readonly goalId: string | null;
    }
  | {
      readonly ok: false;
      readonly phase: "deck";
      readonly deckId: null;
    }
  | {
      readonly ok: false;
      readonly phase: "goal-invalid";
      readonly deckId: string | null;
    }
  | {
      readonly ok: false;
      readonly phase: "goal";
      readonly deckId: string;
    };

export function createDeckWithOptionalGoal(input: {
  readonly workspaceId: string;
  readonly name: string;
  readonly goal: string;
  /** Set when the deck already exists and only the goal write should be retried. */
  readonly deckId?: string | null;
}): CreateDeckWithOptionalGoalResult {
  const goal = input.goal.trim();
  const resumeDeckId = input.deckId?.trim() || null;
  if (goal.length > 0 && !validDecisionGoalName(goal)) {
    return { ok: false, phase: "goal-invalid", deckId: resumeDeckId };
  }

  let deckId = resumeDeckId;
  if (deckId == null) {
    const created = createManagerDeck({
      workspaceId: input.workspaceId,
      name: input.name,
      kind: "DEPARTMENT",
    });
    if (!created.ok) return { ok: false, phase: "deck", deckId: null };
    deckId = created.value.deckId;
  } else if (!listManagerDecks(input.workspaceId).some((deck) => deck.deckId === deckId && deck.status === "ACTIVE")) {
    return { ok: false, phase: "deck", deckId: null };
  }

  if (goal.length === 0) return { ok: true, deckId, goalId: null };

  const existing = listDecisionGoals(input.workspaceId, deckId).find((entry) =>
    entry.lifecycleStatus === "ACTIVE" && entry.name === goal);
  if (existing) {
    selectManagerDeck(input.workspaceId, deckId);
    return { ok: true, deckId, goalId: existing.goalId };
  }

  const recorded = createDecisionGoal({
    workspaceId: input.workspaceId,
    deckId,
    name: goal,
  });
  if (!recorded.ok) return { ok: false, phase: "goal", deckId };
  selectManagerDeck(input.workspaceId, deckId);
  return { ok: true, deckId, goalId: recorded.value.goalId };
}
