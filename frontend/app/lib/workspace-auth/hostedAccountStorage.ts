/**
 * NEM-HOST-02 — account boundary for browser-owned management records.
 *
 * Local mode keeps the existing unscoped keys.
 * Hosted mode reads and writes only the signed-in account namespace.
 * Unscoped legacy keys are left intact and are not assigned to an account.
 */

export const NEXORA_ACCOUNT_STORAGE_PREFIX = "nexora.account.v1:" as const;

export const NEXORA_LEGACY_BUSINESS_STORAGE_KEYS = Object.freeze([
  "nexora.workspace.registry.v1",
  "nexora.workspace.registry.v1.revocation-ledger",
  "nexora.deck.registry.v1",
  "nexora.deck.dataset-references.v1",
  "nexora.canonical-objects.v1",
  "nexora.canonical-relationships.v1",
  "nexora.canonical-operation-journal.v1",
  "nexora.canonicalObjectKpiSelection.v1",
  "nexora.decision-domain.v1",
  "nexora.decisionGoalKeyResult.v1",
  "nexora.deckGoalKpiRelationship.v1",
  "nexora.problem.v1",
  "nexora.causal-investigation.v1",
  "nexora.management-action.v1",
  "nexora.management-result.v1",
  "nexora.management-analysis.v1",
  "nexora.saved-scenes.v1",
  "nexora.stage-data-sources.v1",
  "nexora.executive-memory.v1",
  "nexora.workspace-management-subjects.v1",
  "nexora.workspaceObjectives.v1",
  "nexora.workspaceKeyResults.v1",
  "nexora.workspaceCsvUploadStatuses.v1",
  "nexora.deck.legacy-review.v1",
] as const);

type AccountStorageMode = "local" | "hosted-anonymous" | "hosted-account";

let mode: AccountStorageMode = "local";
let accountUserId: string | null = null;
let generation = 0;

const LEGACY_KEYS = new Set<string>(NEXORA_LEGACY_BUSINESS_STORAGE_KEYS);

export function nexoraAccountStorageGeneration(): number {
  return generation;
}

export function bindNexoraAccountStorage(input: {
  readonly deploymentMode: "local" | "hosted";
  readonly userId: string | null;
}): void {
  const nextMode: AccountStorageMode = input.deploymentMode !== "hosted"
    ? "local"
    : input.userId
      ? "hosted-account"
      : "hosted-anonymous";
  const nextUser = nextMode === "hosted-account" ? input.userId : null;
  if (nextMode === mode && nextUser === accountUserId) return;
  mode = nextMode;
  accountUserId = nextUser;
  generation += 1;
}

export function hostedAccountStorageUserId(): string | null {
  return mode === "hosted-account" ? accountUserId : null;
}

export function nexoraHostedBrowserPersistenceActive(): boolean {
  return mode !== "local";
}

/** Hosted session caches must not be readable by the next account in the same tab. */
export function hostedAccountSessionKey(baseKey: string): string {
  const userId = hostedAccountStorageUserId();
  if (mode === "local") return baseKey;
  if (!userId) return `${baseKey}:signed-out`;
  return `${baseKey}:${encodeURIComponent(userId)}`;
}

function scopedKey(key: string): string | null {
  if (mode === "local" || !LEGACY_KEYS.has(key)) return key;
  if (mode !== "hosted-account" || !accountUserId) return null;
  return `${NEXORA_ACCOUNT_STORAGE_PREFIX}${encodeURIComponent(accountUserId)}:${key}`;
}

class AccountScopedStorage implements Storage {
  constructor(private readonly inner: Storage) {}

  get length(): number {
    return this.inner.length;
  }

  clear(): void {
    throw new Error("account_storage_clear_refused");
  }

  key(index: number): string | null {
    return this.inner.key(index);
  }

  getItem(key: string): string | null {
    const resolved = scopedKey(key);
    if (resolved == null) return null;
    return this.inner.getItem(resolved);
  }

  setItem(key: string, value: string): void {
    const resolved = scopedKey(key);
    if (resolved == null) return;
    this.inner.setItem(resolved, value);
  }

  removeItem(key: string): void {
    const resolved = scopedKey(key);
    if (resolved == null) return;
    this.inner.removeItem(resolved);
  }
}

function browserLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    const candidate = (globalThis as { localStorage?: Storage }).localStorage;
    return candidate ?? null;
  } catch {
    return null;
  }
}

export function readNexoraBusinessStorage(): Storage | null {
  const storage = browserLocalStorage();
  if (!storage) return null;
  try {
    if (mode === "local") return storage;
    return new AccountScopedStorage(storage);
  } catch {
    return null;
  }
}

export function legacyBusinessRecordsPresent(storage: Storage | null = typeof window === "undefined" ? null : window.localStorage): boolean {
  if (!storage) return false;
  return NEXORA_LEGACY_BUSINESS_STORAGE_KEYS.some((key) => {
    const raw = storage.getItem(key);
    return typeof raw === "string" && raw.length > 0;
  });
}

export function resetNexoraAccountStorageForTests(): void {
  mode = "local";
  accountUserId = null;
  generation = 0;
}
