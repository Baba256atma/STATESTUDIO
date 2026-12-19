/**
 * Deck-scoped presentation preference. It hides CSV bodies on the Stage.
 * It does not detach datasets, meanings, KPIs, or saved coordinates.
 */
import { readNexoraBusinessStorage } from "../workspace-auth/hostedAccountStorage.ts";

export const STAGE_DATA_SOURCE_VISIBILITY_KEY = "nexora.stage-data-sources.v1" as const;

export function stageDataSourcePreferenceId(workspaceId: string, deckId: string | null): string {
  return `${workspaceId}\0${deckId ?? ""}`;
}

function readMap(): Record<string, boolean> {
  const storage = readNexoraBusinessStorage();
  if (storage == null) return {};
  try {
    const raw = storage.getItem(STAGE_DATA_SOURCE_VISIBILITY_KEY);
    if (raw == null) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed == null || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, boolean>;
  } catch {
    return {};
  }
}

/** Manager decks start hidden. Demo and legacy non-deck stages stay visible. */
export function readStageDataSourceVisibility(
  workspaceId: string,
  deckId: string | null,
  managerDeck: boolean,
): boolean {
  if (!managerDeck) return true;
  const stored = readMap()[stageDataSourcePreferenceId(workspaceId, deckId)];
  return stored === true;
}

export function writeStageDataSourceVisibility(
  workspaceId: string,
  deckId: string | null,
  visible: boolean,
): void {
  const storage = readNexoraBusinessStorage();
  if (storage == null) return;
  const next = { ...readMap(), [stageDataSourcePreferenceId(workspaceId, deckId)]: visible };
  storage.setItem(STAGE_DATA_SOURCE_VISIBILITY_KEY, JSON.stringify(next));
}
