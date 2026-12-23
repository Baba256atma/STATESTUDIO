/**
 * NPA-T SAVED-SCENE-COLLECTION-ACCESS:1
 *
 * Deterministic discovery/resolution over the hydrated Saved Scene collection.
 * Does not persist, restore business truth, or own OPEN_SCENE restoration.
 */

import { demoProfileVisible } from "../demo-profile/demoProfileOwnership";
import {
  savedSceneManagerWorkspaceId,
  type SceneOrgSavedScene,
} from "./sceneOrgWorkspacePlacementContract";

export const sceneOrgSavedSceneCollectionAccessIdentity =
  "NPA-T SAVED-SCENE-COLLECTION-ACCESS:1/HydratedCollectionResolution" as const;

export type SceneOrgSavedSceneHydrationStatus =
  | "pending"
  | "loaded"
  | "empty"
  | "unavailable"
  | "invalid"
  | "incompatible";

export type SceneOrgSavedSceneMatchSource =
  | "scene-id"
  | "exact-name"
  | "normalized-name"
  | "default-role"
  | "ambiguous"
  | "not-found"
  | "pending"
  | "empty";

export type SceneOrgSavedSceneAccessResolution = Readonly<{
  status: "matched" | "ambiguous" | "not-found" | "pending" | "empty";
  source: SceneOrgSavedSceneMatchSource;
  scene: SceneOrgSavedScene | null;
  candidates: readonly SceneOrgSavedScene[];
}>;

export type SceneOrgSavedSceneOpenExtraction = Readonly<{
  kind: "open" | "list" | "none";
  phrase: string | null;
  explicitScene: boolean;
  defaultRequested: boolean;
}>;

const SCENE_OPEN_RESERVED = new Set([
  "details",
  "the details",
  "advisor",
  "the advisor",
  "data",
  "data for this",
  "recent activity",
  "activity",
  "history",
  "overview",
  "all objects",
  "problems",
  "problem",
  "risks",
  "risk",
  "goals",
  "goal",
  "scenarios",
  "scenario",
  "decisions",
  "decision",
  "executions",
  "execution",
  "related",
  "related objects",
]);

function freezeResolution(
  resolution: SceneOrgSavedSceneAccessResolution,
): SceneOrgSavedSceneAccessResolution {
  return Object.freeze({
    ...resolution,
    candidates: Object.freeze([...resolution.candidates]),
  });
}

/** Aligns with CC:1 punctuation/whitespace folding without importing conversation. */
export function normalizeSavedSceneAccessName(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractSavedSceneOpenRequest(
  normalizedUtterance: string,
): SceneOrgSavedSceneOpenExtraction {
  const normalized = normalizeSavedSceneAccessName(normalizedUtterance);
  if (
    /^(?:show|list|what(?: are| is)?(?: my)?|open)?(?: me)?(?: my | the )?saved scenes(?: do i have)?$/.test(
      normalized,
    ) ||
    /^what scenes do i have$/.test(normalized)
  ) {
    return Object.freeze({
      kind: "list",
      phrase: null,
      explicitScene: true,
      defaultRequested: false,
    });
  }
  if (
    /^(?:open|show|go to)(?: the| my)?(?: saved)? default scene$/.test(
      normalized,
    )
  ) {
    return Object.freeze({
      kind: "open",
      phrase: null,
      explicitScene: true,
      defaultRequested: true,
    });
  }
  const matched = normalized.match(
    /^(?:open|show|go to)(?: (?:the|my))* (?:saved )?(?:scene )?(.+?)(?: scene)?$/,
  );
  const phrase = matched?.[1]?.trim() ?? "";
  if (!phrase || SCENE_OPEN_RESERVED.has(phrase)) {
    return Object.freeze({
      kind: "none",
      phrase: null,
      explicitScene: false,
      defaultRequested: false,
    });
  }
  if (/^(?:all|active|current)\s/.test(phrase)) {
    return Object.freeze({
      kind: "none",
      phrase: null,
      explicitScene: false,
      defaultRequested: false,
    });
  }
  return Object.freeze({
    kind: "open",
    phrase,
    explicitScene: /\bscene\b/.test(normalized),
    defaultRequested: false,
  });
}

/** Manager Scenes owned by one active Deck. Legacy records without a Deck stay stored and unlisted. */
export function listSceneOrgSavedScenesForDeck(
  scenes: readonly SceneOrgSavedScene[],
  managerWorkspaceId: string,
  ownerDeckId: string,
  deckStatus: "ACTIVE" | "ARCHIVED" | "missing",
): readonly SceneOrgSavedScene[] {
  const owner = savedSceneManagerWorkspaceId(managerWorkspaceId);
  const deckId = ownerDeckId.trim();
  if (!owner || deckId.length === 0 || deckStatus !== "ACTIVE") return Object.freeze([]);
  return Object.freeze(
    scenes.filter(
      (scene) => scene.managerWorkspaceId === owner && scene.ownerDeckId === deckId,
    ),
  );
}

export type DeckSavedSceneRestorationStatus =
  | "loading"
  | "restored"
  | "partial"
  | "missing"
  | "empty";

export type DeckSavedSceneRestoration = Readonly<{
  status: DeckSavedSceneRestorationStatus;
  authorizedIds: readonly string[];
  unavailableIds: readonly string[];
}>;

/** Authorizes saved references against the current Deck catalog. Does not rewrite the Scene. */
export function resolveDeckSavedSceneRestoration(input: {
  readonly references: readonly { readonly canonicalId: string }[];
  readonly authorizedIds: readonly string[];
  readonly loading: boolean;
}): DeckSavedSceneRestoration {
  const requested = input.references.map((reference) => reference.canonicalId);
  if (requested.length === 0) {
    return Object.freeze({
      status: "empty",
      authorizedIds: Object.freeze([]),
      unavailableIds: Object.freeze([]),
    });
  }
  const authorized = new Set(input.authorizedIds);
  const kept = requested.filter((id) => authorized.has(id));
  const missing = requested.filter((id) => !authorized.has(id));
  if (input.loading && missing.length > 0) {
    return Object.freeze({
      status: "loading",
      authorizedIds: Object.freeze(kept),
      unavailableIds: Object.freeze([]),
    });
  }
  const status = kept.length === requested.length
    ? "restored"
    : kept.length === 0
      ? "missing"
      : "partial";
  return Object.freeze({
    status,
    authorizedIds: Object.freeze(kept),
    unavailableIds: Object.freeze(missing),
  });
}

export type SavedScenePersistenceResult =
  | { readonly persisted: true }
  | { readonly persisted: false; readonly reason: string };

export const SAVED_SCENE_SUCCESS_NOTICE = "Scene saved successfully." as const;

const SAVED_SCENE_UNCONFIRMED_NOTICE =
  "The scene could not be saved. Your name is unchanged. Try again." as const;

/** Success is only an explicit persisted result. A message or a bare boolean is not acceptance. */
export function savedSceneSaveFeedback(result: unknown): Readonly<{
  persisted: boolean;
  notice: string;
  clearName: boolean;
}> {
  if (isSavedScenePersistenceSuccess(result)) {
    return Object.freeze({
      persisted: true,
      notice: SAVED_SCENE_SUCCESS_NOTICE,
      clearName: true,
    });
  }
  const reason = isSavedScenePersistenceFailure(result)
    ? result.reason
    : SAVED_SCENE_UNCONFIRMED_NOTICE;
  return Object.freeze({ persisted: false, notice: reason, clearName: false });
}

function isSavedScenePersistenceSuccess(
  result: unknown,
): result is { readonly persisted: true } {
  return result != null && typeof result === "object" && "persisted" in result && result.persisted === true;
}

function isSavedScenePersistenceFailure(
  result: unknown,
): result is { readonly persisted: false; readonly reason: string } {
  return result != null
    && typeof result === "object"
    && "persisted" in result
    && result.persisted === false
    && "reason" in result
    && typeof result.reason === "string"
    && result.reason.length > 0;
}

function roundPlaneCoordinate(value: number): string {
  return (Math.round(value * 1000) / 1000).toFixed(3);
}

/** Stable comparison of the saved stage plane and view. Hover and captions are not part of it. */
export function savedSceneSpatialLayoutKey(
  positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>,
  stageView: string | null,
): string {
  const rows = Object.keys(positions).sort().map((id) => {
    const position = positions[id]!;
    return `${id}@${roundPlaneCoordinate(position.x)},${roundPlaneCoordinate(position.y)}`;
  });
  return `${stageView ?? "stage"}|${rows.join(";")}`;
}

export function savedSceneRecordLayoutKey(
  scene: Pick<SceneOrgSavedScene, "spatialState" | "stageView">,
): string {
  const positions: Record<string, { readonly x: number; readonly y: number }> = {};
  for (const object of scene.spatialState?.objects ?? []) {
    positions[object.canonicalObjectId] = {
      x: object.position.x,
      y: object.position.y,
    };
  }
  return savedSceneSpatialLayoutKey(positions, scene.stageView ?? null);
}

/** An active Scene is modified only when its saved plane differs. With no Scene, only a manual move counts. */
export function scenePresentationIsModified(input: {
  readonly savedLayoutKey: string | null;
  readonly currentLayoutKey: string;
  readonly unsavedManualArrangement: boolean;
}): boolean {
  if (input.savedLayoutKey == null) return input.unsavedManualArrangement;
  return input.savedLayoutKey !== input.currentLayoutKey;
}

/** Compare only the Objects that belong to the saved Scene. Extra Dataset cards are not layout edits. */
export function savedSceneCurrentLayoutKey(input: {
  readonly savedObjectIds: readonly string[];
  readonly positions: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  readonly stageView: string | null;
}): string {
  const allowed = new Set(input.savedObjectIds);
  const positions: Record<string, { readonly x: number; readonly y: number }> = {};
  for (const [id, position] of Object.entries(input.positions)) {
    if (allowed.size === 0 || allowed.has(id)) positions[id] = position;
  }
  return savedSceneSpatialLayoutKey(positions, input.stageView);
}

export function savedSceneNameTaken(
  scenes: readonly Pick<SceneOrgSavedScene, "sceneId" | "name" | "managerWorkspaceId" | "ownerDeckId">[],
  name: string,
  scope: { readonly managerWorkspaceId: string; readonly ownerDeckId: string | null },
  exceptSceneId?: string | null,
): boolean {
  const normalized = normalizeSavedSceneAccessName(name);
  if (normalized.length === 0) return false;
  return scenes.some((scene) =>
    scene.sceneId !== exceptSceneId
    && (scene.managerWorkspaceId ?? null) === scope.managerWorkspaceId
    && (scene.ownerDeckId ?? null) === scope.ownerDeckId
    && normalizeSavedSceneAccessName(scene.name) === normalized,
  );
}

/** Default restoration yields only when the manager has not asked for a specific Scene. */
export function selectAutomaticDefaultScene<T extends { readonly kind: string }>(
  scenes: readonly T[],
  explicitSceneRequested: boolean,
): T | null {
  if (explicitSceneRequested) return null;
  return scenes.find((scene) => scene.kind === "DEFAULT_MANAGER") ?? null;
}

/** Keeps the Scenes panel inside the viewport, anchored to the control's right edge. */
export function placeSavedScenePanel(input: {
  readonly anchorRight: number;
  readonly anchorBottom: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}): Readonly<{ top: number; left: number; width: number; maxHeight: number }> {
  const width = Math.min(280, Math.max(160, input.viewportWidth - 16));
  const left = Math.max(8, Math.min(input.anchorRight - width, input.viewportWidth - width - 8));
  const top = Math.max(8, input.anchorBottom + 4);
  const maxHeight = Math.max(120, input.viewportHeight - top - 8);
  return Object.freeze({ top, left, width, maxHeight });
}

/** Scenes owned by one canonical Manager Workspace. Unassigned and other owners stay out. */
export function listSceneOrgSavedScenesForManagerWorkspace(
  scenes: readonly SceneOrgSavedScene[],
  managerWorkspaceId: string,
): readonly SceneOrgSavedScene[] {
  const owner = savedSceneManagerWorkspaceId(managerWorkspaceId);
  if (!owner) return Object.freeze([]);
  return Object.freeze(
    scenes.filter(
      (scene) =>
        scene.managerWorkspaceId === owner &&
        demoProfileVisible(scene.managerWorkspaceId, scene.demoProfileId),
    ),
  );
}

export type SceneOrgSavedSceneOpenAssessment = Readonly<{
  status: "allowed" | "mismatch" | "unassigned" | "not-found";
  scene: SceneOrgSavedScene | null;
}>;

/** A Scene opens only for its owning Manager Workspace. */
export function assessSceneOrgSavedSceneOpen(
  scenes: readonly SceneOrgSavedScene[],
  sceneId: string | null | undefined,
  activeManagerWorkspaceId: string,
  ownerDeckId?: string | null,
): SceneOrgSavedSceneOpenAssessment {
  const id = sceneId?.trim() ?? "";
  const scene = id ? scenes.find((candidate) => candidate.sceneId === id) ?? null : null;
  if (!scene) return Object.freeze({ status: "not-found", scene: null });
  const active = savedSceneManagerWorkspaceId(activeManagerWorkspaceId);
  if (!scene.managerWorkspaceId) return Object.freeze({ status: "unassigned", scene });
  if (!active || scene.managerWorkspaceId !== active) {
    return Object.freeze({ status: "mismatch", scene });
  }
  const deckId = typeof ownerDeckId === "string" ? ownerDeckId.trim() : "";
  if (deckId.length > 0 && scene.ownerDeckId !== deckId) {
    return Object.freeze({
      status: scene.ownerDeckId ? "mismatch" : "unassigned",
      scene,
    });
  }
  return Object.freeze({ status: "allowed", scene });
}

export function resolveSceneOrgSavedSceneAccess(
  scenes: readonly SceneOrgSavedScene[],
  request: {
    readonly sceneId?: string | null;
    readonly phrase?: string | null;
    readonly defaultRequested?: boolean;
    readonly hydrationStatus?: SceneOrgSavedSceneHydrationStatus | "unspecified";
  },
): SceneOrgSavedSceneAccessResolution {
  const hydration = request.hydrationStatus ?? "loaded";
  if (hydration === "pending") {
    return freezeResolution({
      status: "pending",
      source: "pending",
      scene: null,
      candidates: [],
    });
  }
  if (scenes.length === 0) {
    return freezeResolution({
      status: "empty",
      source: "empty",
      scene: null,
      candidates: [],
    });
  }

  if (request.sceneId) {
    const match = scenes.find((scene) => scene.sceneId === request.sceneId) ?? null;
    return freezeResolution({
      status: match ? "matched" : "not-found",
      source: match ? "scene-id" : "not-found",
      scene: match,
      candidates: match ? [match] : [],
    });
  }

  if (request.defaultRequested) {
    const defaults = scenes.filter((scene) => scene.kind === "DEFAULT_MANAGER");
    if (defaults.length === 1) {
      return freezeResolution({
        status: "matched",
        source: "default-role",
        scene: defaults[0]!,
        candidates: defaults,
      });
    }
    if (defaults.length > 1) {
      return freezeResolution({
        status: "ambiguous",
        source: "ambiguous",
        scene: null,
        candidates: defaults,
      });
    }
    return freezeResolution({
      status: "not-found",
      source: "not-found",
      scene: null,
      candidates: [],
    });
  }

  const phrase = (request.phrase ?? "").trim();
  if (!phrase) {
    return freezeResolution({
      status: "not-found",
      source: "not-found",
      scene: null,
      candidates: [],
    });
  }

  const exact = scenes.filter(
    (scene) => scene.name.trim().toLowerCase() === phrase.toLowerCase(),
  );
  if (exact.length === 1) {
    return freezeResolution({
      status: "matched",
      source: "exact-name",
      scene: exact[0]!,
      candidates: exact,
    });
  }
  if (exact.length > 1) {
    return freezeResolution({
      status: "ambiguous",
      source: "ambiguous",
      scene: null,
      candidates: exact,
    });
  }

  const normalizedPhrase = normalizeSavedSceneAccessName(phrase);
  const normalized = scenes.filter(
    (scene) => normalizeSavedSceneAccessName(scene.name) === normalizedPhrase,
  );
  if (normalized.length === 1) {
    return freezeResolution({
      status: "matched",
      source: "normalized-name",
      scene: normalized[0]!,
      candidates: normalized,
    });
  }
  if (normalized.length > 1) {
    return freezeResolution({
      status: "ambiguous",
      source: "ambiguous",
      scene: null,
      candidates: normalized,
    });
  }

  return freezeResolution({
    status: "not-found",
    source: "not-found",
    scene: null,
    candidates: [],
  });
}

export function shouldClaimSavedSceneOpenIntent(input: {
  readonly extraction: SceneOrgSavedSceneOpenExtraction;
  readonly resolution: SceneOrgSavedSceneAccessResolution;
  readonly catalogSubjectNames?: readonly string[];
}): boolean {
  const { extraction, resolution } = input;
  if (extraction.kind !== "open") return false;
  if (resolution.status === "pending") return true;
  if (extraction.defaultRequested) return true;
  if (extraction.explicitScene) return true;
  if (resolution.status === "ambiguous") return true;
  if (resolution.status !== "matched" || !resolution.scene) return false;
  const sceneKey = normalizeSavedSceneAccessName(resolution.scene.name);
  const collidesWithObject = (input.catalogSubjectNames ?? []).some(
    (name) => normalizeSavedSceneAccessName(name) === sceneKey,
  );
  return extraction.explicitScene || !collidesWithObject;
}
