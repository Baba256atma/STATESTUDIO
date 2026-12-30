"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { NexoraExecutiveOverlayMenu } from "./overlay/NexoraExecutiveOverlayMenu";

import { createDeckWithOptionalGoal } from "@/app/lib/deck/createDeckWithOptionalGoal";
import {
  archiveManagerDeck,
  ensureManagerExecutiveDeck,
  listManagerDecks,
  managerDeckWorkspaceEligible,
  renameManagerDeck,
  restoreManagerDeck,
  selectManagerDeck,
} from "@/app/lib/deck/nexoraDeckRegistryAuthority";
import {
  getDeckRegistrySnapshot,
  NEXORA_EXECUTIVE_DECK_NAME,
  subscribeDeckRegistry,
} from "@/app/lib/deck/nexoraDeckRegistry";
import { NEXORA_EXECUTIVE_DECK_ID } from "@/app/lib/deck/nexoraDeckIdentityContract";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { listDeckDatasetReferences, subscribeDeckDatasetReferences, getDeckDatasetReferenceSnapshot } from "@/app/lib/deck/nexoraDeckDatasetReferenceRegistry";
import { canonicalObjectRevision, listDeckCanonicalObjects, subscribeCanonicalObjects } from "@/app/lib/scene-org/canonicalObjectRegistry";
import { coordinateWorkspaceMutation } from "@/app/lib/workspace/workspaceAuthorityFence";
import { createHostedDeckFromBrowser, updateHostedDeckFromBrowser } from "@/app/lib/workspace-auth/hostedDeckClient";
import { createDecisionGoal, listDecisionGoals, validDecisionGoalName } from "@/app/lib/scene-org/canonicalDecisionDomain";
import { ensureHostedBusinessHydrated, hostedBusinessSaveMessage, persistHostedBusinessIfRequired } from "@/app/lib/workspace-auth/hostedBusinessClient";

function activeDeckIdForLoad(workspaceId: string): string | null {
  return listManagerDecks(workspaceId).length > 0 ? (getDeckRegistrySnapshot().workspaces[workspaceId]?.activeDeckId ?? "executive") : null;
}

export function NexoraDeckSelector({
  workspaceId,
  beforeDeckChange,
  openRequest = 0,
  hosted = false,
  hostedDeckStatus = "ready",
}: {
  readonly workspaceId: string;
  readonly beforeDeckChange?: (deckId: string, commit: () => void) => void;
  readonly openRequest?: number;
  readonly hosted?: boolean;
  readonly hostedDeckStatus?: "ready" | "unavailable";
}) {
  const registry = useSyncExternalStore(subscribeDeckRegistry, getDeckRegistrySnapshot, getDeckRegistrySnapshot);
  useSyncExternalStore(subscribeCanonicalObjects, canonicalObjectRevision, () => 0);
  useSyncExternalStore(subscribeDeckDatasetReferences, () => getDeckDatasetReferenceSnapshot().references.length, () => 0);
  const eligible = managerDeckWorkspaceEligible(workspaceId);
  const [open, setOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [seenOpenRequest, setSeenOpenRequest] = useState(openRequest);
  if (openRequest !== seenOpenRequest) {
    setSeenOpenRequest(openRequest);
    if (openRequest > 0) {
      setOpen(true);
      setManageOpen(true);
    }
  }
  const [draftName, setDraftName] = useState("");
  const [draftGoal, setDraftGoal] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savedDescription, setSavedDescription] = useState("");
  const [hostedRevision, setHostedRevision] = useState(1);
  const operationId = useRef<string | null>(null);
  const [pendingDeckId, setPendingDeckId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const submitGuard = useRef(false);
  const loadedDeckKey = useRef("");
  const draftDirty = useRef(false);
  const draftDeckKey = useRef("");
  const loadSequence = useRef(0);
  const menuId = useId();
  const nameId = useId();
  const goalId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  useEffect(() => {
    draftDirty.current = editDescription !== savedDescription;
    if (!draftDirty.current) draftDeckKey.current = "";
  }, [editDescription, savedDescription]);
  useEffect(() => {
    if (!hosted || !eligible || !activeDeckIdForLoad(workspaceId)) return;
    const requestedId = activeDeckIdForLoad(workspaceId);
    if (!requestedId) return;
    const key = `${workspaceId}:${requestedId}`;
    const sequence = ++loadSequence.current;
    let cancelled = false;
    void fetch(`/api/nexora/workspaces/${encodeURIComponent(workspaceId)}/decks`, { cache: "no-store" }).then(async (response) => {
      if (!response.ok || cancelled || sequence !== loadSequence.current) return;
      const body = await response.json() as { decks?: { deckId: string; revision: number; description: string | null }[] };
      if (cancelled || sequence !== loadSequence.current) return;
      if (activeDeckIdForLoad(workspaceId) !== requestedId) return;
      const deck = body.decks?.find((entry) => entry.deckId === requestedId);
      if (!deck) return;
      const editingThisDeck = draftDirty.current && draftDeckKey.current === key;
      if (editingThisDeck && loadedDeckKey.current === key) return;
      loadedDeckKey.current = key;
      setHostedRevision(deck.revision);
      setSavedDescription(deck.description ?? "");
      if (!editingThisDeck) setEditDescription(deck.description ?? "");
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [hosted, eligible, workspaceId, registry]);
  if (!eligible) return null;
  const decks = listManagerDecks(workspaceId);
  const active = decks.find((deck) => deck.deckId === registry.workspaces[workspaceId]?.activeDeckId) ?? decks.find((deck) => deck.deckId === NEXORA_EXECUTIVE_DECK_ID) ?? null;
  const archived = decks.filter((deck) => deck.status === "ARCHIVED");
  const activeDecks = decks.filter((deck) => deck.status === "ACTIVE");
  const visibleDecks = activeDecks.filter((deck) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return deck.name.toLowerCase().includes(needle) || deck.deckId.toLowerCase().includes(needle);
  });

  const run = (action: () => { ok: boolean }) => {
    void coordinateWorkspaceMutation({ workspaceId }, () => {
      const result = action();
      setFailure(result.ok ? null : "Deck change was not saved on this device.");
      if (result.ok) setDraftName("");
    }).catch(() => setFailure("Deck change was not saved on this device."));
  };

  return (
    <div style={{ position: "relative", flexShrink: 0, minWidth: 0 }}>
      {hosted && hostedDeckStatus === "unavailable" ? (
        <p role="alert" data-testid="hosted-deck-unavailable" style={{ margin: "0 0 0.25rem", color: cockpit.warning, fontSize: "0.68rem", maxWidth: "16rem" }}>
          Decks cannot be verified right now.
        </p>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        data-testid="nexora-deck-selector"
        data-active-deck-id={active?.deckId ?? ""}
        data-active-deck-name={active?.name ?? ""}
        onClick={() => {
          if (!open) {
            run(() => ensureManagerExecutiveDeck(workspaceId));
            setManageOpen(false);
          }
          setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
        title={active?.name ?? NEXORA_EXECUTIVE_DECK_NAME}
        aria-label={`Deck ${active?.name ?? NEXORA_EXECUTIVE_DECK_NAME}`}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.4rem",
          minWidth: "9.5rem",
          maxWidth: "14rem",
          height: "2.4rem",
          whiteSpace: "nowrap",
          border: `1px solid ${cockpit.border}`,
          background: "transparent",
          color: cockpit.text,
          font: "inherit",
          fontSize: "0.95rem",
          padding: "0 0.7rem",
          borderRadius: "0.55rem",
          cursor: "pointer",
        }}
      >
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.2">
          <path d="M1.5 4.2h4l1.2 1.4h6.8v7.2H1.5z" />
        </svg>
        <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0, lineHeight: 1.1 }}>
          <span style={{ fontSize: "0.62rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.muted }}>Deck</span>
          <span dir="auto" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{active?.name ?? NEXORA_EXECUTIVE_DECK_NAME}</span>
        </span>
        <span aria-hidden="true" style={{ color: cockpit.muted }}>▾</span>
      </button>
      <NexoraExecutiveOverlayMenu
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
        anchorRef={buttonRef}
        id={menuId}
        testId="nexora-deck-menu"
        role="listbox"
        label="Decks"
        width={320}
      >
          {activeDecks.length > 8 ? (
            <input
              data-testid="nexora-deck-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search Decks"
              aria-label="Search Decks"
              style={{
                width: "100%",
                marginBottom: "0.4rem",
                font: "inherit",
                fontSize: "0.84rem",
                padding: "0.4rem 0.5rem",
                border: `1px solid ${cockpit.border}`,
                borderRadius: "0.4rem",
                background: "var(--nx-bg-control)",
                color: cockpit.text,
              }}
            />
          ) : null}
          {visibleDecks.map((deck) => (
            <button
              key={deck.deckId}
              type="button"
              role="option"
              aria-selected={deck.deckId === active?.deckId}
              data-testid={`nexora-deck-option-${deck.deckId}`}
              onClick={() => {
                const commit = () => {
                  run(() => selectManagerDeck(workspaceId, deck.deckId));
                  setOpen(false);
                  setQuery("");
                  buttonRef.current?.focus();
                };
                setOpen(false);
                setQuery("");
                if (beforeDeckChange) beforeDeckChange(deck.deckId, commit);
                else commit();
              }}
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                border: 0,
                borderRadius: "0.4rem",
                background: deck.deckId === active?.deckId ? cockpit.accentSoft : "transparent",
                color: cockpit.text,
                font: "inherit",
                fontSize: "0.9rem",
                padding: "0.5rem 0.6rem",
                cursor: "pointer",
              }}
            >
              {deck.name}
            </button>
          ))}
          <button
            type="button"
            data-testid="nexora-deck-manage-toggle"
            onClick={() => setManageOpen((current) => !current)}
            style={{
              display: "block",
              width: "100%",
              marginTop: "0.35rem",
              textAlign: "left",
              border: 0,
              background: "transparent",
              color: cockpit.accent,
              font: "inherit",
              fontSize: "0.78rem",
              padding: "0.4rem 0.55rem",
              cursor: "pointer",
            }}
          >
            {manageOpen ? "Hide Deck management" : "Manage Decks"}
          </button>
          {manageOpen ? <>
          {hosted && active ? (
            <textarea
              data-testid="nexora-deck-description-edit"
              value={editDescription}
              onChange={(event) => {
                const currentId = activeDeckIdForLoad(workspaceId);
                draftDirty.current = true;
                draftDeckKey.current = currentId ? `${workspaceId}:${currentId}` : "";
                setEditDescription(event.target.value);
              }}
              placeholder="What does this deck monitor or manage?"
              rows={2}
              style={{ font: "inherit", fontSize: "0.72rem", margin: "0.35rem 0.15rem", resize: "vertical" }}
            />
          ) : null}
          {hosted && active?.deckId === NEXORA_EXECUTIVE_DECK_ID ? (
            <div style={{ display: "flex", gap: "0.35rem", padding: "0.35rem 0.45rem" }}>
              <button type="button" data-testid="nexora-deck-description-save" onClick={() => {
                void updateHostedDeckFromBrowser({
                  workspaceId,
                  deckId: active.deckId,
                  description: editDescription,
                  expectedRevision: hostedRevision,
                }).then((result) => {
                  if (!result.ok) {
                    setFailure(result.error === "revision_conflict" ? "This deck changed in another session. Reload and review before saving." : "Deck change was not saved.");
                    return;
                  }
                  setHostedRevision(result.deck.revision);
                  setSavedDescription(result.deck.description ?? "");
                  setFailure(null);
                }).catch(() => setFailure("We could not confirm whether your change was saved. Refresh or retry to check the latest version."));
              }} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Save description
              </button>
              <button type="button" data-testid="nexora-deck-description-cancel" onClick={() => {
                draftDirty.current = false;
                draftDeckKey.current = "";
                setEditDescription(savedDescription);
                setFailure(null);
              }} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Cancel
              </button>
            </div>
          ) : null}
          {active && active.deckId !== NEXORA_EXECUTIVE_DECK_ID ? (
            <div style={{ display: "flex", gap: "0.35rem", padding: "0.35rem 0.45rem" }}>
              <button type="button" data-testid="nexora-deck-rename" onClick={() => {
                if (!hosted) {
                  run(() => renameManagerDeck({ workspaceId, deckId: active.deckId, name: draftName }));
                  return;
                }
                void updateHostedDeckFromBrowser({
                  workspaceId,
                  deckId: active.deckId,
                  name: draftName,
                  expectedRevision: hostedRevision,
                }).then((result) => {
                  if (!result.ok) {
                    setFailure(result.error === "revision_conflict" ? "This deck changed in another session. Reload and review before saving." : "Deck change was not saved.");
                    return;
                  }
                  setHostedRevision(result.deck.revision);
                  setFailure(null);
                  setDraftName("");
                }).catch(() => setFailure("We could not confirm whether your change was saved. Refresh or retry to check the latest version."));
              }} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Rename
              </button>
              <button type="button" data-testid="nexora-deck-description-save" onClick={() => {
                if (!hosted) return;
                void updateHostedDeckFromBrowser({
                  workspaceId,
                  deckId: active.deckId,
                  description: editDescription,
                  expectedRevision: hostedRevision,
                }).then((result) => {
                  if (!result.ok) {
                    setFailure(result.error === "revision_conflict" ? "This deck changed in another session. Reload and review before saving." : "Deck change was not saved.");
                    return;
                  }
                  setHostedRevision(result.deck.revision);
                  setSavedDescription(result.deck.description ?? "");
                  setFailure(null);
                }).catch(() => setFailure("We could not confirm whether your change was saved. Refresh or retry to check the latest version."));
              }} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Save description
              </button>
              <button type="button" data-testid="nexora-deck-description-cancel" onClick={() => {
                draftDirty.current = false;
                draftDeckKey.current = "";
                setEditDescription(savedDescription);
                setDraftName("");
                setFailure(null);
              }} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Cancel
              </button>
              <button type="button" data-testid="nexora-deck-archive" onClick={() => run(() => archiveManagerDeck(workspaceId, active.deckId))} style={{ font: "inherit", fontSize: "0.68rem" }}>
                Archive
              </button>
            </div>
          ) : null}
          {archived.map((deck) => (
            <button
              key={deck.deckId}
              type="button"
              data-testid={`nexora-deck-restore-${deck.deckId}`}
              onClick={() => run(() => restoreManagerDeck(workspaceId, deck.deckId))}
              style={{ display: "block", width: "100%", textAlign: "left", border: 0, background: "transparent", color: cockpit.muted, font: "inherit", fontSize: "0.68rem", padding: "0.3rem 0.45rem", cursor: "pointer" }}
            >
              Restore {deck.name}
            </button>
          ))}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (submitGuard.current) return;
              submitGuard.current = true;
              setBusy(true);
              void coordinateWorkspaceMutation({ workspaceId }, async () => {
                if (hosted) {
                  const goal = draftGoal.trim();
                  if (goal.length > 0 && !validDecisionGoalName(goal)) {
                    setFailure("Enter a goal of 160 characters or fewer.");
                    return;
                  }
                  let deckId = pendingDeckId;
                  if (!deckId) {
                    operationId.current ??= `deck-${Date.now().toString(36)}`;
                    const created = await createHostedDeckFromBrowser({
                      workspaceId,
                      name: draftName,
                      description: draftDescription,
                      operationId: operationId.current,
                    });
                    if (!created.ok) {
                      setFailure(created.error === "revision_conflict" ? "This deck could not be created because the request conflicted." : "Deck change was not saved.");
                      return;
                    }
                    deckId = created.deck.deckId;
                    setHostedRevision(created.deck.revision);
                  }
                  if (goal.length === 0) {
                    setFailure(null);
                    setDraftName("");
                    setDraftDescription("");
                    setDraftGoal("");
                    setPendingDeckId(null);
                    operationId.current = null;
                    return;
                  }
                  const existing = listDecisionGoals(workspaceId, deckId).find((entry) => entry.lifecycleStatus === "ACTIVE" && entry.name === goal);
                  if (existing) {
                    selectManagerDeck(workspaceId, deckId);
                    setFailure(null);
                    setDraftName("");
                    setDraftDescription("");
                    setDraftGoal("");
                    setPendingDeckId(null);
                    operationId.current = null;
                    return;
                  }
                  const hydrated = await ensureHostedBusinessHydrated(workspaceId);
                  if (hydrated !== "local" && hydrated !== "installed" && hydrated !== "conflict") {
                    setPendingDeckId(deckId);
                    setDraftGoal(goal);
                    setFailure(hostedBusinessSaveMessage(hydrated === "legacy-pending" ? "legacy-pending" : hydrated === "schema-unavailable" ? "management_schema_unavailable" : hydrated === "stale" ? "stale" : "unavailable"));
                    return;
                  }
                  const recorded = createDecisionGoal({ workspaceId, deckId, name: goal });
                  if (!recorded.ok) {
                    setPendingDeckId(deckId);
                    setDraftGoal(goal);
                    setFailure("Deck created. The goal was not saved. Submit again to save it on this deck.");
                    return;
                  }
                  const persisted = await persistHostedBusinessIfRequired(workspaceId);
                  if (!persisted.ok) {
                    setPendingDeckId(deckId);
                    setDraftGoal(goal);
                    setFailure(hostedBusinessSaveMessage(persisted.error));
                    return;
                  }
                  selectManagerDeck(workspaceId, deckId);
                  setFailure(null);
                  setDraftName("");
                  setDraftDescription("");
                  setDraftGoal("");
                  setPendingDeckId(null);
                  operationId.current = null;
                  return;
                }
                const result = createDeckWithOptionalGoal({
                  workspaceId,
                  name: draftName,
                  goal: draftGoal,
                  deckId: pendingDeckId,
                });
                if (result.ok) {
                  setFailure(null);
                  setDraftName("");
                  setDraftDescription("");
                  setDraftGoal("");
                  setPendingDeckId(null);
                  setOpen(false);
                  return;
                }
                if (result.phase === "goal-invalid") {
                  setPendingDeckId(result.deckId);
                  setFailure("Enter a goal of 160 characters or fewer.");
                  return;
                }
                if (result.phase === "deck") {
                  setFailure("Deck change was not saved on this device.");
                  return;
                }
                setPendingDeckId(result.deckId);
                setDraftGoal(draftGoal.trim());
                setFailure("Deck created. The goal was not saved. Submit again to save it on this deck.");
              }).catch(() => setFailure("We could not confirm whether your change was saved. Refresh or retry to check the latest version.")).finally(() => {
                submitGuard.current = false;
                setBusy(false);
              });
            }}
            data-pending-deck-id={pendingDeckId ?? ""}
            style={{ display: "grid", gap: "0.35rem", padding: "0.4rem 0.15rem 0.15rem" }}
          >
            <label htmlFor={nameId} style={{ position: "absolute", width: 1, height: 1, overflow: "hidden" }}>Deck name</label>
            <input id={nameId} data-testid="nexora-deck-name" value={draftName} onChange={(event) => setDraftName(event.target.value)} placeholder="New deck" readOnly={pendingDeckId != null} style={{ font: "inherit", fontSize: "0.72rem" }} />
            <label htmlFor={`${nameId}-description`} style={{ color: cockpit.muted, fontSize: "0.66rem" }}>What does this deck monitor or manage?</label>
            <textarea id={`${nameId}-description`} data-testid="nexora-deck-description" value={draftDescription} onChange={(event) => setDraftDescription(event.target.value)} placeholder="Monitor production performance." rows={2} readOnly={pendingDeckId != null} style={{ font: "inherit", fontSize: "0.72rem", resize: "vertical" }} />
            <label htmlFor={goalId} style={{ color: cockpit.muted, fontSize: "0.66rem" }}>What do you want to achieve in this deck?</label>
            <textarea id={goalId} data-testid="nexora-deck-goal" value={draftGoal} onChange={(event) => setDraftGoal(event.target.value)} placeholder="Complete Project 1 deliveries on time." rows={2} style={{ font: "inherit", fontSize: "0.72rem", resize: "vertical" }} />
            <button type="submit" data-testid="nexora-deck-create" disabled={busy} style={{ font: "inherit", fontSize: "0.68rem" }}>
              {pendingDeckId ? "Save goal" : draftGoal.trim().length > 0 ? "Create deck with goal" : "Create"}
            </button>
          </form>
          {failure ? <p role="alert" data-testid="nexora-deck-save-failure" style={{ color: cockpit.warning, fontSize: "0.66rem", margin: "0.35rem 0.15rem" }}>{failure}</p> : null}
          {active && active.deckId !== NEXORA_EXECUTIVE_DECK_ID ? (
            listDeckCanonicalObjects(workspaceId, active.deckId).length === 0 && listDeckDatasetReferences(workspaceId, active.deckId).length === 0 ? (
              <p data-testid="nexora-deck-menu-unassigned" style={{ color: cockpit.muted, fontSize: "0.66rem", margin: "0.4rem 0.15rem 0.15rem" }}>Deck Stage — No objects assigned</p>
            ) : null
          ) : active?.deckId === NEXORA_EXECUTIVE_DECK_ID ? (
            <p data-testid="executive-deck-workspace-view" style={{ color: cockpit.lowMuted, fontSize: "0.66rem", margin: "0.4rem 0.15rem 0.15rem" }}>Workspace view. Cross-deck references are not assigned.</p>
          ) : null}
          </> : null}
      </NexoraExecutiveOverlayMenu>
    </div>
  );
}
