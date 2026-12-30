"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { NexoraAuthProviderId } from "@/app/lib/auth/nexoraAuthProviders";
import { beginNexoraSignIn, endNexoraSession } from "@/app/lib/auth/nexoraAuthBrowser";
import type { NexoraDeploymentMode } from "@/app/lib/auth/nexoraDeploymentMode";
import { ANONYMOUS_NEXORA_SESSION, type NexoraClientSessionProjection } from "@/app/lib/auth/nexoraPrincipal";
import { assessHostedMyWorkspaceAccess } from "@/app/lib/auth/hostedWorkspaceGate";
import { hostedWorkspaceSelectionForHydration, readStoredHostedWorkspaceSelection, rememberHostedWorkspaceSelection, selectAuthorizedHostedWorkspace } from "@/app/lib/workspace-auth/hostedActiveWorkspace";
import { HOSTED_ACCOUNT_EPOCH_KEY, readHostedSessionWatch } from "@/app/lib/workspace-auth/hostedSessionWatch";
import { releaseWorkspaceCsvAuthority } from "@/app/lib/data-reality/csvRealDataImportStore";
import { persistCsvRealDataImportDurabilityBrowser } from "@/app/lib/data-reality/csvRealDataImportDurability";
import { persistDurableMonitoringRuntimeBrowser } from "@/app/lib/data-reality/durableMonitoringRuntime";
import { releaseAuthorizedHostedWorkspace } from "@/app/lib/workspace/workspaceRegistryStore";
import {
  confirmWorkspaceDeletion,
  localWorkspaceDeletionPermitted,
  previewWorkspaceDeletion,
  readWorkspaceDeletionIntent,
  requestWorkspaceDeletion,
  retryWorkspaceDeletion,
} from "@/app/lib/workspace/workspaceDeletionLifecycle";
import { coordinateCanonicalStoreMutation, coordinateWorkspaceDeletion, WORKSPACE_UNAVAILABLE_MESSAGE } from "@/app/lib/workspace/workspaceAuthorityFence";
import type { HostedWorkspaceProjection } from "@/app/lib/workspace-auth/hostedWorkspaceRecord";
import { createPortal } from "react-dom";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";
import { NEXORA_EXECUTIVE_OVERLAY_Z, announceExecutiveOverlay, placeExecutiveOverlay } from "./overlay/nexoraExecutiveOverlay";
import {
  openDemoLibraryItem,
  projectDemoLibrary,
  readDemoLibraryFocus,
  subscribeDemoLibraryFocus,
} from "@/app/lib/demo-profile/demoLibrary";
import type { DemoProfileId } from "@/app/lib/demo-profile/demoProfileContract";
import {
  MANUFACTURING_DEMO_PROFILE_ID,
  PROJECT_DEMO_PROFILE_ID,
  readActiveDemoProfile,
  subscribeDemoProfile,
} from "@/app/lib/demo-profile/demoProfileStore";
import { resetActiveDemo } from "@/app/lib/demo-profile/demoProfileReset";
import { openBusinessDemo, readBusinessDemoActivationStatus, subscribeBusinessDemoActivation } from "@/app/lib/demo-profile/businessDemoActivation";
import { saveActiveManagerWorkspace } from "@/app/lib/workspace/managerWorkspaceSave";
import { listCsvRealDataImports, subscribeCsvRealDataImports, getCsvRealDataImportVersion } from "@/app/lib/data-reality/csvRealDataImportStore";
import { getCsvDurabilityHealth, subscribeCsvDurabilityHealth } from "@/app/lib/data-reality/csvRealDataImportDurability";
import { BUSINESS_DEMO_WORKSPACE_ID, DEMO_WORKSPACE_ID } from "@/app/lib/workspace/workspaceRegistryContract";
import {
  createManagerWorkspaceFromEntry,
  projectManagerWorkspaceEntries,
  selectManagerWorkspaceEntry,
  type ManagerWorkspaceEntry,
  type ManagerWorkspaceEntryProjection,
} from "@/app/lib/workspace/managerWorkspaceEntry";
import type { ManagerWorkspaceKind } from "@/app/lib/workspace/workspaceRegistryContract";
import {
  getActiveWorkspaceId,
  getWorkspaceRegistrySnapshot,
  recoverWorkspaceRegistryFromStorage,
  subscribeWorkspaceRegistry,
} from "@/app/lib/workspace/workspaceRegistryStore";

const quietButton = {
  font: "inherit",
  fontSize: "0.72rem",
  color: cockpit.text,
  background: "transparent",
  border: `1px solid ${cockpit.border}`,
  borderRadius: "0.3rem",
  padding: "0.3rem 0.55rem",
  cursor: "pointer",
} as const;

const sectionLabel = {
  margin: 0,
  fontSize: "0.62rem",
  letterSpacing: "0.1em",
  textTransform: "uppercase" as const,
  color: cockpit.lowMuted,
};

function MenuRow({
  entry,
  selected,
  onSelect,
}: {
  readonly entry: ManagerWorkspaceEntry;
  readonly selected: boolean;
  readonly onSelect: (workspaceId: string) => void;
}) {
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      data-manager-workspace-option={entry.workspaceId}
      data-manager-workspace-role={entry.role}
      onClick={() => onSelect(entry.workspaceId)}
      style={{
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: "0.75rem",
        width: "100%",
        textAlign: "left",
        border: "none",
        background: selected ? cockpit.accentSoft : "transparent",
        color: cockpit.text,
        font: "inherit",
        fontSize: "0.78rem",
        padding: "0.45rem 0.7rem",
        cursor: "pointer",
      }}
    >
      <span>{entry.name}</span>
      <span
        style={{
          fontSize: "0.62rem",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: cockpit.lowMuted,
          flexShrink: 0,
        }}
      >
        {selected ? "Active" : entry.typeLabel}
      </span>
    </button>
  );
}

export function DemoLibrarySection({
  activeProfile,
  confirmingReset,
  notice,
  failure,
  onOpen,
  businessDemoActive = false,
  onOpenBusinessDemo,
  onRequestReset,
  onConfirmReset,
  onCancelReset,
}: {
  readonly activeProfile: DemoProfileId | null;
  readonly confirmingReset: boolean;
  readonly notice: string | null;
  readonly failure: string | null;
  readonly onOpen: (id: DemoProfileId) => void;
  readonly businessDemoActive?: boolean;
  readonly onOpenBusinessDemo?: () => void;
  readonly onRequestReset: () => void;
  readonly onConfirmReset: () => void;
  readonly onCancelReset: () => void;
}) {
  const library = projectDemoLibrary(activeProfile);
  return (
    <section aria-labelledby="try-nexora-heading" data-testid="demo-library" style={{ display: "flex", flexDirection: "column", gap: "0.45rem", padding: "0.35rem 0.7rem 0.55rem" }}>
      <h2 id="try-nexora-heading" style={sectionLabel}>Try Nexora</h2>
      <p style={{ margin: 0, color: cockpit.textSoft, fontSize: "0.72rem", lineHeight: 1.4 }}>
        Explore a realistic management situation
      </p>
      <p data-testid="demo-library-explanation" style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.45 }}>
        {library.explanation}
      </p>
      {library.items.map((item) => (
        <article
          key={item.id}
          data-testid={item.id === MANUFACTURING_DEMO_PROFILE_ID ? "demo-library-manufacturing" : "demo-library-project"}
          data-demo-library-item={item.id}
          data-demo-library-active={item.active ? "true" : "false"}
          aria-current={item.active ? "true" : undefined}
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.28rem",
            border: `1px solid ${item.active ? cockpit.borderStrong : cockpit.border}`,
            borderRadius: "0.35rem",
            background: item.active ? cockpit.accentSoft : cockpit.panelSoft,
            padding: "0.5rem 0.55rem",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "baseline" }}>
            <strong style={{ fontSize: "0.78rem", fontWeight: 560 }}>{item.title}</strong>
            <span style={{ fontSize: "0.6rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.lowMuted }}>
              {item.active ? "Active" : "Example"}
            </span>
          </div>
          <p style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.4 }}>{item.description}</p>
          <p style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.6rem" }}>
            {item.sourceCount} data sources · {item.category}
          </p>
          <button
            type="button"
            data-testid={item.id === MANUFACTURING_DEMO_PROFILE_ID ? "open-manufacturing-demo" : "open-project-demo"}
            aria-pressed={item.active}
            aria-label={`${item.title}. ${item.description} Try Demo.`}
            onClick={() => onOpen(item.id)}
            style={{ ...quietButton, alignSelf: "flex-start", marginTop: "0.15rem" }}
          >
            Try Demo
          </button>
        </article>
      ))}
      <article
        data-testid="demo-library-business"
        data-demo-library-item="business-demo"
        data-demo-library-active={businessDemoActive ? "true" : "false"}
        aria-current={businessDemoActive ? "true" : undefined}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.28rem",
          border: `1px solid ${businessDemoActive ? cockpit.borderStrong : cockpit.border}`,
          borderRadius: "0.35rem",
          background: businessDemoActive ? cockpit.accentSoft : cockpit.panelSoft,
          padding: "0.5rem 0.55rem",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "baseline" }}>
          <strong style={{ fontSize: "0.78rem", fontWeight: 560 }}>Business Demo</strong>
          <span style={{ fontSize: "0.6rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.lowMuted }}>
            {businessDemoActive ? "Active" : "Example"}
          </span>
        </div>
        <p style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.4 }}>
          Explore revenue, inventory, and operating cost.
        </p>
        <p style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.6rem" }}>3 data sources · Business</p>
        <button
          type="button"
          data-testid="open-business-demo"
          aria-pressed={businessDemoActive}
          aria-label="Business Demo. Explore revenue, inventory, and operating cost. Try Demo."
          onClick={() => onOpenBusinessDemo?.()}
          style={{ ...quietButton, alignSelf: "flex-start", marginTop: "0.15rem" }}
        >
          Try Demo
        </button>
      </article>
      {library.resetOffered ? (
        <div data-testid="current-demo" style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
          <p style={{ ...sectionLabel, marginTop: "0.15rem" }}>Current Demo</p>
          {confirmingReset ? (
            <div role="group" aria-label="Confirm demo reset" style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <p style={{ margin: 0, fontSize: "0.72rem", color: cockpit.text, lineHeight: 1.4 }}>
                Reset this demo to its original starting point? Your real workspaces will not be affected.
              </p>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button type="button" data-testid="reset-demo-confirm" onClick={onConfirmReset} style={{ ...quietButton, background: cockpit.accentSoft }}>
                  Reset Demo
                </button>
                <button type="button" onClick={onCancelReset} style={{ ...quietButton, color: cockpit.muted }}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" data-testid="reset-demo" aria-label="Reset Demo" onClick={onRequestReset} style={{ ...quietButton, alignSelf: "flex-start", color: cockpit.muted }}>
              Reset Demo
            </button>
          )}
        </div>
      ) : null}
      {failure ? (
        <div role="alert" style={{ fontSize: "0.68rem", color: cockpit.warning }}>
          {failure}
        </div>
      ) : null}
      {notice ? (
        <div data-testid="reset-demo-notice" style={{ fontSize: "0.68rem", color: cockpit.muted }}>
          {notice}
        </div>
      ) : null}
    </section>
  );
}

function HostedMyWorkspaceGate({
  access,
  authProvider,
  authPhase,
  authError,
  displayLabel,
  accountName,
  accountEmail,
  accountImage,
  workspaces,
  unavailable,
  selectedId,
  onSignIn,
  onSignOut,
  onSelect,
  onCreate,
  onWorkspaceUpdated,
  onWorkspaceDeleted,
  onAccountDeleted,
}: {
  readonly access: "authentication-required" | "authenticated-account" | "local-certification";
  readonly authProvider: NexoraAuthProviderId;
  readonly authPhase: "idle" | "loading" | "failed";
  readonly authError: string | null;
  readonly displayLabel: string | null;
  readonly accountName: string | null;
  readonly accountEmail: string | null;
  readonly accountImage: string | null;
  readonly workspaces: readonly HostedWorkspaceProjection[];
  readonly unavailable: boolean;
  readonly selectedId: string | null;
  readonly onSignIn: (userId?: string) => Promise<void>;
  readonly onSignOut: () => Promise<void>;
  readonly onSelect: (workspaceId: string) => void;
  readonly onCreate: (kind: "BUSINESS" | "PROJECT") => void;
  readonly onWorkspaceUpdated: (workspace: HostedWorkspaceProjection) => void;
  readonly onWorkspaceDeleted: (workspaceId: string) => void;
  readonly onAccountDeleted: () => void;
}) {
  const [confirmWorkspaceId, setConfirmWorkspaceId] = useState<string | null>(null);
  const [confirmAccount, setConfirmAccount] = useState(false);
  const [deletePhase, setDeletePhase] = useState<"idle" | "failed">("idle");
  const selectedWorkspace = workspaces.find((workspace) => workspace.workspaceId === selectedId) ?? null;
  const [descriptionDraft, setDescriptionDraft] = useState(selectedWorkspace?.description ?? "");
  const [descriptionFailure, setDescriptionFailure] = useState<string | null>(null);
  const [descriptionBusy, setDescriptionBusy] = useState(false);
  const [descriptionWorkspaceKey, setDescriptionWorkspaceKey] = useState("");
  const selectedDescriptionKey = `${selectedWorkspace?.workspaceId ?? ""}:${selectedWorkspace?.metadataRevision ?? 0}`;
  if (selectedDescriptionKey !== descriptionWorkspaceKey) {
    setDescriptionWorkspaceKey(selectedDescriptionKey);
    setDescriptionDraft(selectedWorkspace?.description ?? "");
    setDescriptionFailure(null);
  }
  const confirmWorkspace = workspaces.find((workspace) => workspace.workspaceId === confirmWorkspaceId) ?? null;
  if (access === "authenticated-account") {
    return (
      <div data-testid="hosted-my-workspace" style={{ display: "flex", flexDirection: "column", gap: "0.4rem", padding: "0.15rem 0.7rem 0.35rem" }}>
        <div data-testid="nexora-signed-in" style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          {accountImage ? (
            <img data-testid="nexora-signed-in-avatar" src={accountImage} alt="" width={22} height={22} style={{ borderRadius: "999px" }} />
          ) : null}
          <span style={{ color: cockpit.text, fontSize: "0.72rem" }}>{accountName ?? displayLabel ?? "Signed in"}</span>
          {accountEmail ? (
            <span data-testid="nexora-signed-in-email" style={{ color: cockpit.muted, fontSize: "0.66rem" }}>{accountEmail}</span>
          ) : null}
        </div>
        {unavailable ? (
          <p role="alert" data-testid="hosted-workspace-unavailable" style={{ margin: 0, color: cockpit.warning, fontSize: "0.68rem", lineHeight: 1.4 }}>
            Your workspace is temporarily unavailable. Please try again.
          </p>
        ) : workspaces.length === 0 ? (
          <p data-testid="hosted-workspace-empty" style={{ margin: 0, color: cockpit.muted, fontSize: "0.72rem" }}>
            Create your first company or project to get started.
          </p>
        ) : (
          <div data-testid="hosted-workspace-list" style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
            {workspaces.map((workspace) => (
              <div key={workspace.workspaceId} style={{ display: "flex", gap: "0.25rem" }}>
                <button
                  type="button"
                  data-testid="hosted-workspace-row"
                  data-workspace-id={workspace.workspaceId}
                  data-workspace-kind={workspace.kind}
                  aria-pressed={workspace.workspaceId === selectedId}
                  onClick={() => onSelect(workspace.workspaceId)}
                  style={{ ...quietButton, flex: "1 1 auto" }}
                >
                  {workspace.name}
                  {workspace.description ? (
                    <span data-testid="hosted-workspace-description" style={{ display: "block", color: cockpit.muted, fontSize: "0.64rem", whiteSpace: "pre-wrap" }}>
                      {workspace.description}
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  data-testid="hosted-workspace-delete"
                  data-workspace-id={workspace.workspaceId}
                  onClick={() => {
                    setConfirmAccount(false);
                    setDeletePhase("idle");
                    setConfirmWorkspaceId(workspace.workspaceId);
                  }}
                  style={quietButton}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
        {selectedWorkspace ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (descriptionBusy) return;
              setDescriptionBusy(true);
              void fetch(`/api/nexora/workspaces/${encodeURIComponent(selectedWorkspace.workspaceId)}`, {
                method: "PATCH",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                  description: descriptionDraft,
                  expectedRevision: selectedWorkspace.metadataRevision ?? 0,
                }),
              }).then(async (response) => {
                const body = await response.json().catch(() => null) as { workspace?: HostedWorkspaceProjection; error?: string } | null;
                if (!response.ok || !body?.workspace) {
                  setDescriptionFailure(body?.error === "revision_conflict"
                    ? "This description changed in another session. Reload and review before saving."
                    : "The description was not saved.");
                  return;
                }
                setDescriptionFailure(null);
                onWorkspaceUpdated(body.workspace);
              }).catch(() => setDescriptionFailure("The description was not saved.")).finally(() => setDescriptionBusy(false));
            }}
            style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}
          >
            <label htmlFor="hosted-workspace-description-edit" style={{ color: cockpit.lowMuted, fontSize: "0.62rem" }}>
              {selectedWorkspace.kind === "BUSINESS" ? "Company description" : "Project description"}
            </label>
            <textarea
              id="hosted-workspace-description-edit"
              data-testid="hosted-workspace-description-edit"
              value={descriptionDraft}
              onChange={(event) => setDescriptionDraft(event.target.value)}
              rows={3}
              style={{ font: "inherit", fontSize: "0.72rem", resize: "vertical" }}
            />
            <button type="submit" data-testid="hosted-workspace-description-save" disabled={descriptionBusy} style={quietButton}>
              Save description
            </button>
            {descriptionFailure ? <p role="alert" style={{ margin: 0, color: cockpit.warning, fontSize: "0.66rem" }}>{descriptionFailure}</p> : null}
          </form>
        ) : null}
        {unavailable ? null : (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
            <button type="button" data-testid="manager-workspace-new-company" onClick={() => onCreate("BUSINESS")} style={quietButton}>
              + New Company
            </button>
            <button type="button" data-testid="manager-workspace-new-project" onClick={() => onCreate("PROJECT")} style={quietButton}>
              + New Project
            </button>
          </div>
        )}
        <p data-testid="hosted-lifecycle-disclosure" style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.45 }}>
          Accepted Company and Project data is stored for that workspace. A pending CSV file is temporary and expires within 24 hours. After a file is accepted, Nexora does not keep the original CSV text. Deleting a workspace removes its active Nexora data. Deleting Nexora hosted data removes the Companies and Projects stored for this sign-in. It does not delete a GitHub account. Demo data is separate.
        </p>
        <p data-testid="hosted-llm-disclosure" style={{ margin: 0, color: cockpit.muted, fontSize: "0.66rem", lineHeight: 1.45 }}>
          Advisor requests may use a third-party model provider. Nexora sends bounded workspace context, not the original accepted CSV. Requests can be limited for security and cost. Operational usage metadata may be kept for 30 days and does not include the manager message or the model answer. Demo does not use paid provider capacity. Account deletion removes hosted workspace data; operational usage records follow that retention period.
        </p>
        {confirmWorkspace ? (
          <div data-testid="hosted-workspace-delete-confirm">
            <p style={{ margin: 0, color: cockpit.text, fontSize: "0.72rem", lineHeight: 1.4 }}>
              Delete “{confirmWorkspace.name}”? Hosted workspace data for this {confirmWorkspace.kind === "BUSINESS" ? "Company" : "Project"} will be removed.
            </p>
            <div style={{ display: "flex", gap: "0.35rem" }}>
              <button
                type="button"
                data-testid="hosted-workspace-delete-commit"
                onClick={() => {
                  const workspaceId = confirmWorkspace.workspaceId;
                  void fetch(`/api/nexora/workspaces/${encodeURIComponent(workspaceId)}`, { method: "DELETE" }).then(async (response) => {
                    if (!response.ok) {
                      setDeletePhase("failed");
                      return;
                    }
                    setDeletePhase("idle");
                    setConfirmWorkspaceId(null);
                    onWorkspaceDeleted(workspaceId);
                  }).catch(() => setDeletePhase("failed"));
                }}
                style={quietButton}
              >
                Delete “{confirmWorkspace.name}”
              </button>
              <button type="button" data-testid="hosted-workspace-delete-cancel" onClick={() => setConfirmWorkspaceId(null)} style={quietButton}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
        {confirmAccount ? (
          <div data-testid="hosted-account-delete-confirm">
            <p style={{ margin: 0, color: cockpit.text, fontSize: "0.72rem", lineHeight: 1.4 }}>
              Delete Nexora hosted data for this sign-in? Every Company and Project stored by Nexora for this account will be removed. Your GitHub account is not deleted.
            </p>
            <div style={{ display: "flex", gap: "0.35rem" }}>
              <button
                type="button"
                data-testid="hosted-account-delete-commit"
                onClick={() => {
                  void fetch("/api/nexora/account/data", { method: "DELETE" }).then(async (response) => {
                    if (!response.ok) {
                      setDeletePhase("failed");
                      return;
                    }
                    setDeletePhase("idle");
                    setConfirmAccount(false);
                    onAccountDeleted();
                  }).catch(() => setDeletePhase("failed"));
                }}
                style={quietButton}
              >
                Delete Nexora hosted data
              </button>
              <button type="button" data-testid="hosted-account-delete-cancel" onClick={() => setConfirmAccount(false)} style={quietButton}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" data-testid="hosted-account-delete" onClick={() => { setConfirmWorkspaceId(null); setDeletePhase("idle"); setConfirmAccount(true); }} style={quietButton}>
            Delete Nexora hosted data
          </button>
        )}
        {deletePhase === "failed" ? (
          <p role="alert" data-testid="hosted-delete-failure" style={{ margin: 0, color: cockpit.warning, fontSize: "0.68rem" }}>
            Hosted data was not deleted.
          </p>
        ) : null}
        <button
          type="button"
          data-testid="nexora-sign-out"
          disabled={authPhase === "loading"}
          onClick={() => void onSignOut()}
          style={quietButton}
        >
          {authPhase === "loading" ? "Signing out" : "Sign out"}
        </button>
        {authPhase === "loading" ? (
          <p data-testid="nexora-auth-loading" style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.66rem" }}>
            Authentication loading
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div data-testid="hosted-my-workspace" style={{ display: "flex", flexDirection: "column", gap: "0.4rem", padding: "0.15rem 0.7rem 0.35rem" }}>
      <p style={{ margin: 0, color: cockpit.text, fontSize: "0.72rem", lineHeight: 1.4 }}>
        Sign in to create and keep your own Company or Project workspace.
      </p>
      {authProvider === "nexora-dev" ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
          <button type="button" data-testid="nexora-sign-in-user-a" disabled={authPhase === "loading"} onClick={() => void onSignIn("user_a")} style={quietButton}>
            Sign in
          </button>
          <button type="button" data-testid="nexora-sign-in-user-b" disabled={authPhase === "loading"} onClick={() => void onSignIn("user_b")} style={quietButton}>
            Sign in as second user
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="nexora-sign-in"
          disabled={authPhase === "loading" || authProvider !== "github"}
          onClick={() => void onSignIn()}
          style={quietButton}
        >
          Sign in with GitHub
        </button>
      )}
      {authPhase === "loading" ? (
        <p data-testid="nexora-auth-loading" style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.66rem" }}>
          Authentication loading
        </p>
      ) : null}
      {authError ? (
        <div role="alert" data-testid="nexora-auth-failure" style={{ fontSize: "0.68rem", color: cockpit.warning }}>
          {authError}
        </div>
      ) : null}
    </div>
  );
}

function LocalWorkspaceDeletionPreview({
  workspaceId,
  operationId,
  acknowledged,
  error,
  onAcknowledge,
  onCancel,
  onResult,
  onDeleted,
}: {
  readonly workspaceId: string;
  readonly operationId: string;
  readonly acknowledged: boolean;
  readonly error: string | null;
  readonly onAcknowledge: (value: boolean) => void;
  readonly onCancel: () => void;
  readonly onResult: (message: string) => void;
  readonly onDeleted: () => void;
}) {
  const preview = previewWorkspaceDeletion(workspaceId);
  const intent = readWorkspaceDeletionIntent(workspaceId);
  const blocked = intent?.phase === "DELETE_BLOCKED";
  const flushDeletedDurableStores = async () => {
    await persistDurableMonitoringRuntimeBrowser(globalThis.localStorage, new Date().toISOString());
    await persistCsvRealDataImportDurabilityBrowser();
  };
  const confirmDeletion = () => {
    if (!acknowledged || preview.fingerprint.length === 0) return;
    void coordinateWorkspaceDeletion(workspaceId, async () => {
      const requested = requestWorkspaceDeletion({ workspaceId, operationId });
      if (!requested.ok && requested.reason !== "requested") {
        onResult(requested.reason);
        return;
      }
      const confirmed = confirmWorkspaceDeletion({
        workspaceId,
        operationId,
        fingerprint: preview.fingerprint,
      });
      if (!confirmed.ok) {
        onResult(confirmed.failedStep ? `${confirmed.reason} at ${confirmed.failedStep}` : confirmed.reason);
        return;
      }
      try {
        await flushDeletedDurableStores();
      } catch {
        onResult("durable-cleanup-failed");
        return;
      }
      onDeleted();
    });
  };
  const retry = () => {
    void coordinateWorkspaceDeletion(workspaceId, async () => {
      const resumed = retryWorkspaceDeletion({ workspaceId, operationId: intent?.operationId ?? operationId });
      if (!resumed.ok) {
        onResult(resumed.failedStep ? `${resumed.reason} at ${resumed.failedStep}` : resumed.reason);
        return;
      }
      try {
        await flushDeletedDurableStores();
      } catch {
        onResult("durable-cleanup-failed");
        return;
      }
      onDeleted();
    });
  };
  return (
    <div data-testid="workspace-delete-preview" style={{ margin: "0.35rem 0.7rem", padding: "0.45rem", border: `1px solid ${cockpit.border}`, borderRadius: 6 }}>
      <p style={{ margin: "0 0 0.25rem", fontSize: "0.72rem", color: cockpit.text }}>
        Delete {preview.workspaceName ?? "workspace"}
      </p>
      <p data-testid="workspace-delete-identity" style={{ margin: "0 0 0.25rem", fontSize: "0.64rem", color: cockpit.lowMuted }}>
        {workspaceId}
      </p>
      <p style={{ margin: "0 0 0.25rem", fontSize: "0.64rem", color: cockpit.muted }}>
        {preview.decks} decks, {preview.objects} objects, {preview.relationships} relationships, {preview.datasets} datasets, {preview.datasetReferences} dataset references, {preview.investigations} investigations, {preview.observations} observations, {preview.hypotheses} hypotheses, {preview.reviews} reviews, {preview.decisions} decisions, {preview.scenes} scenes, {preview.monitoring} monitoring records.
      </p>
      <p style={{ margin: "0 0 0.35rem", fontSize: "0.64rem", color: cockpit.warning }}>
        This browser-local deletion cannot be restored. It is not hosted production deletion, and it is not one atomic transaction across browser stores.
      </p>
      {blocked ? (
        <p data-testid="workspace-delete-blocked" style={{ margin: "0 0 0.35rem", fontSize: "0.64rem", color: cockpit.warning }}>
          Cleanup is incomplete{intent?.failedStep ? ` at ${intent.failedStep}` : ""}. The Workspace stays visible until retry finishes.
        </p>
      ) : null}
      {error ? (
        <p role="alert" data-testid="workspace-delete-error" style={{ margin: "0 0 0.35rem", fontSize: "0.64rem", color: cockpit.warning }}>
          {error}
        </p>
      ) : null}
      <label style={{ display: "flex", gap: "0.35rem", alignItems: "center", fontSize: "0.64rem", color: cockpit.text }}>
        <input
          type="checkbox"
          data-testid="workspace-delete-acknowledge"
          checked={acknowledged}
          onChange={(event) => onAcknowledge(event.target.checked)}
        />
        I understand this Workspace and its owned records will be removed.
      </label>
      <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.35rem" }}>
        {blocked ? (
          <button type="button" data-testid="workspace-delete-retry" onClick={retry} style={quietButton}>
            Retry cleanup
          </button>
        ) : (
          <button type="button" data-testid="workspace-delete-confirm" disabled={!acknowledged || !preview.permitted} onClick={confirmDeletion} style={quietButton}>
            Confirm deletion
          </button>
        )}
        <button type="button" data-testid="workspace-delete-cancel" onClick={onCancel} style={quietButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function WorkspaceKindIcon({ role }: { readonly role: string }) {
  const project = role === "project";
  return (
    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" strokeWidth="1.2">
      {project ? <path d="M1.5 4.2h4l1.2 1.4h6.8v7.2H1.5z" /> : <path d="M2 6.2 7.5 2.2 13 6.2V13H2zM6 13V9h3v4" />}
    </svg>
  );
}

export function NexoraManagerWorkspaceControl({
  deploymentMode = "local",
  session = ANONYMOUS_NEXORA_SESSION,
  authProvider = "none",
  authError = null,
  hostedWorkspaces = [],
  hostedWorkspaceStatus = "ready",
  beforeWorkspaceChange,
}: {
  readonly deploymentMode?: NexoraDeploymentMode;
  readonly session?: NexoraClientSessionProjection;
  readonly authProvider?: NexoraAuthProviderId;
  readonly authError?: string | null;
  readonly hostedWorkspaces?: readonly HostedWorkspaceProjection[];
  readonly hostedWorkspaceStatus?: "ready" | "unavailable";
  readonly beforeWorkspaceChange?: (workspaceId: string, commit: () => void) => void;
} = {}) {
  const snapshot = useSyncExternalStore(
    subscribeWorkspaceRegistry,
    getWorkspaceRegistrySnapshot,
    getWorkspaceRegistrySnapshot,
  );
  const demoProfile = useSyncExternalStore(
    subscribeDemoProfile,
    readActiveDemoProfile,
    () => null,
  );
  const csvVersion = useSyncExternalStore(
    subscribeCsvRealDataImports,
    getCsvRealDataImportVersion,
    () => 0,
  );
  const libraryFocus = useSyncExternalStore(
    subscribeDemoLibraryFocus,
    readDemoLibraryFocus,
    () => 0,
  );
  const view: ManagerWorkspaceEntryProjection = projectManagerWorkspaceEntries(snapshot);
  const onDemo = view.active.workspaceId === DEMO_WORKSPACE_ID;
  const demoImports = onDemo ? listCsvRealDataImports(DEMO_WORKSPACE_ID) : [];
  const manufacturingActive = demoProfile === MANUFACTURING_DEMO_PROFILE_ID;
  const projectActive = demoProfile === PROJECT_DEMO_PROFILE_ID;
  const businessDemoActive = view.active.workspaceId === BUSINESS_DEMO_WORKSPACE_ID;
  const businessDemoStatus = useSyncExternalStore(
    subscribeBusinessDemoActivation,
    readBusinessDemoActivationStatus,
    () => null,
  );
  const manufacturingImportCount = demoImports.filter((entry) =>
    entry.importId.startsWith("demo-profile:manufacturing:"),
  ).length;
  const projectImportCount = demoImports.filter((entry) =>
    entry.importId.startsWith("demo-profile:project:"),
  ).length;
  const [open, setOpen] = useState(() => readDemoLibraryFocus() > 0);
  useEffect(() => {
    if (deploymentMode !== "hosted" || !session.authenticated || !session.userId) return;
    let stopped = false;
    const check = async () => {
      const watch = await readHostedSessionWatch(session.userId);
      if (!stopped && watch.state === "expired") setOpen(false);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === HOSTED_ACCOUNT_EPOCH_KEY) void check();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      stopped = true;
      window.removeEventListener("storage", onStorage);
    };
  }, [deploymentMode, session.authenticated, session.userId]);
  const [draftKind, setDraftKind] = useState<ManagerWorkspaceKind | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const createOperationIdRef = useRef<string | null>(null);
  const createInFlightRef = useRef(false);
  const [deletionWorkspaceId, setDeletionWorkspaceId] = useState<string | null>(null);
  const [deletionOperationId, setDeletionOperationId] = useState<string | null>(null);
  const [deletionAcknowledged, setDeletionAcknowledged] = useState(false);
  const [deletionError, setDeletionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [authorityNotice, setAuthorityNotice] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [authPhase, setAuthPhase] = useState<"idle" | "loading" | "failed">("idle");
  const [accountWorkspaces, setAccountWorkspaces] = useState(hostedWorkspaces);
  const releasedHostedWorkspaceIds = useRef(new Set<string>());
  const [menuBox, setMenuBox] = useState<{ top: number; left: number; maxHeight: number } | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const nameId = useId();
  const modernDemoActive = false && (manufacturingActive || projectActive);

  useLayoutEffect(() => {
    if (deploymentMode === "hosted") return;
    recoverWorkspaceRegistryFromStorage();
  }, [deploymentMode]);

  useEffect(() => {
    const onUnavailable = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setAuthorityNotice(typeof detail === "string" && detail.length > 0 ? detail : WORKSPACE_UNAVAILABLE_MESSAGE);
    };
    window.addEventListener("nexora-workspace-unavailable", onUnavailable);
    return () => window.removeEventListener("nexora-workspace-unavailable", onUnavailable);
  }, []);

  useEffect(() => {
    setAccountWorkspaces(hostedWorkspaces.filter((workspace) => !releasedHostedWorkspaceIds.current.has(workspace.workspaceId)));
  }, [hostedWorkspaces]);

  useLayoutEffect(() => {
    if (deploymentMode !== "hosted") return;
    const stored = hostedWorkspaceSelectionForHydration(readStoredHostedWorkspaceSelection());
    const known = hostedWorkspaces.find((workspace) => workspace.workspaceId === stored);
    if (!known) return;
    selectAuthorizedHostedWorkspace(known, hostedWorkspaces);
  }, [deploymentMode, hostedWorkspaces]);

  useEffect(() => subscribeDemoLibraryFocus(() => {
    if (readDemoLibraryFocus() > 0) setOpen(false);
  }), []);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const box = placeExecutiveOverlay(rect, { width: window.innerWidth, height: window.innerHeight }, { width: 352, maxHeight: 420 });
      setMenuBox({ top: box.top, left: box.left, maxHeight: box.maxHeight });
    };
    place();
    announceExecutiveOverlay(menuId);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, draftKind]);

  const close = () => {
    setOpen(false);
    setDraftKind(null);
    setDraftName("");
    setDraftDescription("");
    setFailure(null);
    createOperationIdRef.current = null;
    createInFlightRef.current = false;
    setConfirmingReset(false);
  };

  useEffect(() => {
    if (!open) return;
    const onOther = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      if (detail?.id && detail.id !== menuId) close();
    };
    window.addEventListener("nexora-executive-overlay-open", onOther);
    return () => window.removeEventListener("nexora-executive-overlay-open", onOther);
  }, [open, menuId]);

  useEffect(() => {
    if (!open || draftKind) return;
    const frame = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLButtonElement>("[data-testid='manager-workspace-new-company']")?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [open, draftKind, libraryFocus]);

  const workspaceAccess = assessHostedMyWorkspaceAccess({
    deploymentMode,
    principal: session.authenticated && session.userId ? { userId: session.userId } : null,
  });
  const hosted = deploymentMode === "hosted";
  const visibleReal = hosted ? [] : view.real;

  const beginCreate = (kind: ManagerWorkspaceKind) => {
    if (hosted && (workspaceAccess.access !== "authenticated-account" || hostedWorkspaceStatus === "unavailable")) return;
    setDraftKind(kind);
    setDraftName("");
    setFailure(null);
  };

  const selectEntry = (workspaceId: string) => {
    if (hosted) return;
    const commit = () => {
      void coordinateCanonicalStoreMutation(() => {
        const accepted = selectManagerWorkspaceEntry(workspaceId);
        if (!accepted) {
          setFailure("That workspace could not be opened.");
          return;
        }
        close();
      });
    };
    if (beforeWorkspaceChange) beforeWorkspaceChange(workspaceId, commit);
    else commit();
  };

  const openLibraryItem = (id: DemoProfileId) => {
    void coordinateCanonicalStoreMutation(() => {
      const opened = openDemoLibraryItem(id);
      if (!opened?.opened) {
        setFailure("That demo could not be opened.");
        return;
      }
      rememberHostedWorkspaceSelection(null);
      close();
    });
  };

  const openBusinessDemoItem = () => {
    void coordinateCanonicalStoreMutation(() => openBusinessDemo()).then((result) => {
      if (getActiveWorkspaceId() !== BUSINESS_DEMO_WORKSPACE_ID) return;
      if (!result.opened) {
        setFailure(result.status === "failed_persistence"
          ? "Business Demo data could not be saved on this device."
          : "Business Demo could not be opened.");
        return;
      }
      rememberHostedWorkspaceSelection(null);
      close();
    });
  };

  const submitCreate = () => {
    if (!draftKind) return;
    if (hosted) {
      if (workspaceAccess.access !== "authenticated-account") {
        setFailure("Sign in to create and keep your own Company or Project workspace.");
        return;
      }
      const kind = draftKind;
      const name = draftName;
      const description = draftDescription;
      if (createInFlightRef.current) return;
      createInFlightRef.current = true;
      if (!createOperationIdRef.current) {
        createOperationIdRef.current = `wscreate_${crypto.randomUUID().replace(/-/g, "")}`;
      }
      const operationId = createOperationIdRef.current;
      const startedUserId = session.userId;
      setFailure("Saving...");
      const submit = async (attempt: number): Promise<void> => {
        try {
          const response = await fetch("/api/nexora/workspaces", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ name, kind, description, operationId }),
          });
          if (session.userId !== startedUserId) {
            setFailure("Please review the latest version.");
            return;
          }
          const body = await response.json().catch(() => null) as { workspace?: HostedWorkspaceProjection; error?: string } | null;
          if (response.status === 401) {
            setFailure("Please sign in again.");
            return;
          }
          if (response.status === 409) {
            setFailure("This Workspace was updated in another session. Please review the latest version.");
            return;
          }
          if (!response.ok || !body?.workspace) {
            setFailure(body?.error === "workspace_unavailable" || body?.error === "management_schema_unavailable"
              ? "Your workspace is temporarily unavailable. Please try again."
              : "That workspace could not be created.");
            return;
          }
          const created = body.workspace as HostedWorkspaceProjection;
          setAccountWorkspaces((current) => current.some((entry) => entry.workspaceId === created.workspaceId) ? current : [...current, created]);
          selectAuthorizedHostedWorkspace(created, [...accountWorkspaces, created]);
          close();
        } catch {
          if (attempt < 1) {
            setFailure("Connection interrupted. Checking whether your Workspace was created.");
            await submit(attempt + 1);
            return;
          }
          setFailure("We could not confirm whether your changes were saved. Retry safely.");
        }
      };
      void submit(0).finally(() => {
        createInFlightRef.current = false;
      });
      return;
    }
    void coordinateCanonicalStoreMutation(() => {
      const created = createManagerWorkspaceFromEntry({ name: draftName, kind: draftKind });
      if (!created) {
        setFailure("Enter a name to create this workspace.");
        return;
      }
      close();
    });
  };

  const nameReady = draftName.trim().length > 0;
  const managerOwned = !hosted && (view.active.role === "business" || view.active.role === "project");
  const csvHealth = useSyncExternalStore(subscribeCsvDurabilityHealth, getCsvDurabilityHealth, () => "idle" as const);
  const saveStatus = managerOwned ? saveActiveManagerWorkspace() : null;
  const csvStoreFailed = csvHealth === "session-only";
  const selectedHostedId = accountWorkspaces.some((workspace) => workspace.workspaceId === snapshot.activeWorkspaceId)
    ? snapshot.activeWorkspaceId
    : null;
  const selectedHosted = accountWorkspaces.find((workspace) => workspace.workspaceId === selectedHostedId) ?? null;
  const headerLabel = hosted && selectedHosted
    ? selectedHosted.name
    : !hosted && view.active.role !== "demo"
      ? view.active.identityLabel
      : hosted && hostedWorkspaceStatus === "unavailable"
        ? "Workspace unavailable"
        : "Welcome to Nexora";

  const showFirstUse = (!hosted && view.real.length === 0) || (hosted && session.authenticated && hostedWorkspaceStatus === "ready" && accountWorkspaces.length === 0);

  return (
    <div style={{ position: "relative", flexShrink: 0, minWidth: 0 }}>
      {showFirstUse ? (
        <div data-testid="customer-first-use-actions" style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginRight: "0.35rem" }}>
          <span style={{ color: cockpit.text, fontSize: "0.78rem", whiteSpace: "nowrap" }}>Welcome to Nexora</span>
          <button type="button" data-testid="first-use-create-company" onClick={() => { setOpen(true); beginCreate("BUSINESS"); }} style={quietButton}>Create Company</button>
          <button type="button" data-testid="first-use-create-project" onClick={() => { setOpen(true); beginCreate("PROJECT"); }} style={quietButton}>Create Project</button>
        </div>
      ) : null}
      {hosted && hostedWorkspaceStatus === "unavailable" ? (
        <button type="button" data-testid="hosted-workspace-retry" onClick={() => window.location.reload()} style={{ ...quietButton, marginBottom: "0.25rem" }}>
          Please try again
        </button>
      ) : null}
      {authorityNotice ? (
        <p role="alert" data-testid="workspace-unavailable" style={{ margin: "0 0 0.25rem", color: cockpit.warning, fontSize: "0.68rem", maxWidth: "18rem" }}>
          {authorityNotice}
        </p>
      ) : null}
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={modernDemoActive ? `${headerLabel}. Demo` : headerLabel}
        ref={anchorRef}
        data-testid="manager-workspace-identity"
        data-deployment-mode={deploymentMode}
        data-auth-state={hosted ? (session.authenticated ? "authenticated" : "anonymous") : "local"}
        data-my-workspace-access={workspaceAccess.access}
        data-hosted-workspace-id={hosted && selectedHosted ? selectedHosted.workspaceId : ""}
        data-try-nexora="unavailable"
        data-manager-workspace-id={view.active.workspaceId}
        data-manager-workspace-role={view.active.role}
        data-demo-profile={demoProfile ?? "none"}
        data-manufacturing-import-count={String(manufacturingImportCount)}
        data-project-import-count={String(projectImportCount)}
        data-reset-demo={manufacturingActive || projectActive ? "available" : "unavailable"}
        data-manager-save={saveStatus?.status === "saved" && !csvStoreFailed ? "saved" : csvStoreFailed && managerOwned ? "not-stored" : "unavailable"}
        data-csv-store-version={String(csvVersion)}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
        }}
        title={headerLabel}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.45rem",
          minWidth: "11.5rem",
          maxWidth: "16rem",
          height: "2.4rem",
          whiteSpace: "nowrap",
          border: `1px solid ${cockpit.border}`,
          background: "transparent",
          color: cockpit.text,
          font: "inherit",
          fontSize: "0.95rem",
          fontWeight: 560,
          padding: "0 0.7rem",
          borderRadius: "0.55rem",
          cursor: "pointer",
        }}
      >
        <WorkspaceKindIcon role={view.active.role} />
        <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0, lineHeight: 1.1 }}>
          <span style={{ fontSize: "0.62rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.lowMuted }}>
            {view.active.role === "project" ? "Project" : "Company"}
          </span>
          <span
            dir="auto"
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {headerLabel.endsWith(" · Business") || headerLabel.endsWith(" · Project") ? view.active.name : headerLabel}
          </span>
        </span>
        {businessDemoActive && (businessDemoStatus === "failed_validation" || businessDemoStatus === "failed_persistence") ? (
          <span role="alert" data-testid="business-demo-load-failure" style={{ fontSize: "0.58rem", letterSpacing: "0.04em", textTransform: "uppercase", color: cockpit.warning, flexShrink: 0 }}>
            {businessDemoStatus === "failed_persistence" ? "Not saved" : "Data failed"}
          </span>
        ) : null}
        {saveStatus?.status === "saved" && !csvStoreFailed ? (
          <span data-testid="manager-workspace-saved" aria-label="Workspace saved on this device." style={{ fontSize: "0.58rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.lowMuted, flexShrink: 0 }}>
            Saved
          </span>
        ) : null}
        {csvStoreFailed && managerOwned ? (
          <span data-testid="manager-workspace-not-stored" style={{ fontSize: "0.58rem", letterSpacing: "0.08em", textTransform: "uppercase", color: cockpit.warning, flexShrink: 0 }}>
            Not stored
          </span>
        ) : null}
        {modernDemoActive ? (
          <span
            data-testid="demo-status-badge"
            style={{
              fontSize: "0.58rem",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: cockpit.lowMuted,
              border: `1px solid ${cockpit.border}`,
              borderRadius: "0.25rem",
              padding: "0.05rem 0.28rem",
              flexShrink: 0,
            }}
          >
            Demo
          </span>
        ) : null}
        <span aria-hidden style={{ color: cockpit.lowMuted, fontSize: "0.62rem" }}>
          ▾
        </span>
      </button>
      {open && menuBox && typeof document !== "undefined"
        ? createPortal(
        <div
          id={menuId}
          ref={menuRef}
          role="dialog"
          aria-label="Workspaces"
          data-testid="manager-workspace-menu"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
              anchorRef.current?.focus();
            }
          }}
          style={{
            position: "fixed",
            top: menuBox.top,
            left: menuBox.left,
            zIndex: NEXORA_EXECUTIVE_OVERLAY_Z.dropdown,
            width: "min(22rem, calc(100vw - 1rem))",
            maxHeight: menuBox.maxHeight,
            overflowY: "auto",
            background: "var(--nx-bg-elevated)",
            border: `1px solid ${cockpit.border}`,
            borderRadius: "0.4rem",
            boxShadow: `0 12px 32px ${cockpit.accentGlow}`,
            padding: "0.35rem 0 0.45rem",
          }}
        >
          {draftKind ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                submitCreate();
              }}
              style={{ display: "flex", flexDirection: "column", gap: "0.45rem", padding: "0.45rem 0.7rem" }}
            >
              <div style={{ fontSize: "0.72rem", color: cockpit.muted }}>
                {draftKind === "BUSINESS" ? "Company" : "Project"}
              </div>
              <p style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.66rem" }}>Start with your own data.</p>
              <label htmlFor={nameId} style={{ fontSize: "0.62rem", letterSpacing: "0.08em", color: cockpit.lowMuted }}>
                NAME
              </label>
              <input
                id={nameId}
                data-testid="manager-workspace-name"
                value={draftName}
                autoFocus
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    setDraftKind(null);
                    setDraftName("");
                    setDraftDescription("");
                    setFailure(null);
                  }
                }}
                style={{
                  font: "inherit",
                  fontSize: "0.82rem",
                  color: cockpit.text,
                  background: cockpit.graphite,
                  border: `1px solid ${cockpit.border}`,
                  borderRadius: "0.3rem",
                  padding: "0.35rem 0.45rem",
                }}
              />
              <label htmlFor={`${nameId}-description`} style={{ fontSize: "0.62rem", letterSpacing: "0.08em", color: cockpit.lowMuted }}>
                {draftKind === "BUSINESS" ? "Company description" : "Project description"}
              </label>
              <p style={{ margin: 0, color: cockpit.lowMuted, fontSize: "0.66rem" }}>
                {draftKind === "BUSINESS" ? "What does this company do?" : "What is this project about?"}
              </p>
              <textarea
                id={`${nameId}-description`}
                data-testid="manager-workspace-description"
                value={draftDescription}
                onChange={(event) => setDraftDescription(event.target.value)}
                rows={3}
                style={{
                  font: "inherit",
                  fontSize: "0.78rem",
                  color: cockpit.text,
                  background: cockpit.graphite,
                  border: `1px solid ${cockpit.border}`,
                  borderRadius: "0.3rem",
                  padding: "0.35rem 0.45rem",
                  resize: "vertical",
                }}
              />
              {failure ? (
                <div role="alert" style={{ fontSize: "0.68rem", color: cockpit.warning }}>
                  {failure}
                </div>
              ) : null}
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  type="submit"
                  data-testid="manager-workspace-create"
                  disabled={!nameReady}
                  style={{
                    ...quietButton,
                    color: nameReady ? cockpit.text : cockpit.lowMuted,
                    background: nameReady ? cockpit.accentSoft : "transparent",
                    cursor: nameReady ? "pointer" : "default",
                  }}
                >
                  Create
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraftKind(null);
                    setDraftName("");
                    setDraftDescription("");
                    setFailure(null);
                  }}
                  style={{ ...quietButton, color: cockpit.muted }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <section aria-labelledby="my-workspaces-heading" data-testid="my-workspaces" style={{ paddingTop: "0.15rem" }}>
                <div style={{ padding: "0.15rem 0.7rem 0.35rem" }}>
                  <h2 id="my-workspaces-heading" style={sectionLabel}>My Workspaces</h2>
                  <p style={{ margin: "0.28rem 0 0", color: cockpit.textSoft, fontSize: "0.72rem", lineHeight: 1.4 }}>
                    Work with your own company or project
                  </p>
                </div>
                {hosted ? (
                  <HostedMyWorkspaceGate
                    access={workspaceAccess.access}
                    authProvider={authProvider}
                    authPhase={authError ? "failed" : authPhase}
                    authError={authError ?? (authPhase === "failed" ? "Sign-in failed. No session was created." : null)}
                    displayLabel={session.displayLabel}
                    accountName={session.name}
                    accountEmail={session.email}
                    accountImage={session.image}
                    workspaces={accountWorkspaces}
                    unavailable={hostedWorkspaceStatus === "unavailable"}
                    selectedId={selectedHostedId}
                    onSelect={(workspaceId) => {
                      const workspace = accountWorkspaces.find((entry) => entry.workspaceId === workspaceId);
                      if (!workspace || !selectAuthorizedHostedWorkspace(workspace, accountWorkspaces)) {
                        setFailure("That workspace could not be opened.");
                        return;
                      }
                      close();
                    }}
                    onCreate={beginCreate}
                    onWorkspaceUpdated={(workspace) => {
                      setAccountWorkspaces((current) => current.map((entry) => entry.workspaceId === workspace.workspaceId ? workspace : entry));
                    }}
                    onWorkspaceDeleted={(workspaceId) => {
                      releasedHostedWorkspaceIds.current.add(workspaceId);
                      const remaining = accountWorkspaces.filter((workspace) => workspace.workspaceId !== workspaceId);
                      setAccountWorkspaces(remaining);
                      releaseWorkspaceCsvAuthority(workspaceId);
                      releaseAuthorizedHostedWorkspace(workspaceId);
                      const next = remaining[0] ?? null;
                      if (selectedHostedId === workspaceId) {
                        if (!next || !selectAuthorizedHostedWorkspace(next, remaining)) {
                          rememberHostedWorkspaceSelection(null);
                        }
                      }
                    }}
                    onAccountDeleted={() => {
                      for (const workspace of accountWorkspaces) {
                        releasedHostedWorkspaceIds.current.add(workspace.workspaceId);
                        releaseWorkspaceCsvAuthority(workspace.workspaceId);
                        releaseAuthorizedHostedWorkspace(workspace.workspaceId);
                      }
                      rememberHostedWorkspaceSelection(null);
                      setAccountWorkspaces([]);
                    }}
                    onSignIn={async (userId) => {
                      setAuthPhase("loading");
                      const provider = authProvider === "github" || authProvider === "nexora-dev" ? authProvider : null;
                      if (!provider) {
                        setAuthPhase("failed");
                        return;
                      }
                      const result = await beginNexoraSignIn({ provider, userId });
                      if (!result.ok) setAuthPhase("failed");
                    }}
                    onSignOut={async () => {
                      setAuthPhase("loading");
                      await endNexoraSession();
                    }}
                  />
                ) : (
                  <>
                    {visibleReal.length === 0 ? (
                      <div style={{ padding: "0.15rem 0.7rem 0.35rem", color: cockpit.muted, fontSize: "0.72rem" }}>
                        Create your first company or project to get started.
                      </div>
                    ) : (
                      visibleReal.map((entry) => (
                        <div key={entry.workspaceId}>
                          <MenuRow
                            entry={entry}
                            selected={entry.workspaceId === view.active.workspaceId && !modernDemoActive}
                            onSelect={selectEntry}
                          />
                          {localWorkspaceDeletionPermitted(entry.workspaceId) ? (
                            <button
                              type="button"
                              data-testid={`workspace-delete-request-${entry.workspaceId}`}
                              onClick={() => {
                                const existing = readWorkspaceDeletionIntent(entry.workspaceId);
                                setDeletionWorkspaceId(entry.workspaceId);
                                setDeletionOperationId(existing?.operationId ?? `delete-${entry.workspaceId}-${Date.now().toString(36)}`);
                                setDeletionAcknowledged(false);
                                setDeletionError(null);
                              }}
                              style={{ ...quietButton, margin: "0 0.7rem 0.35rem" }}
                            >
                              Delete workspace
                            </button>
                          ) : null}
                        </div>
                      ))
                    )}
                    {deletionWorkspaceId && deletionOperationId ? (
                      <LocalWorkspaceDeletionPreview
                        workspaceId={deletionWorkspaceId}
                        operationId={deletionOperationId}
                        acknowledged={deletionAcknowledged}
                        error={deletionError}
                        onAcknowledge={setDeletionAcknowledged}
                        onCancel={() => {
                          setDeletionWorkspaceId(null);
                          setDeletionError(null);
                        }}
                        onResult={(message) => setDeletionError(message)}
                        onDeleted={() => {
                          setDeletionWorkspaceId(null);
                          setDeletionAcknowledged(false);
                          setNotice("Workspace deleted from this browser.");
                        }}
                      />
                    ) : null}
                    <p style={{ margin: "0.35rem 0.7rem 0.15rem", color: cockpit.lowMuted, fontSize: "0.62rem" }}>
                      Start with your own data.
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", padding: "0.35rem 0.7rem 0.15rem" }}>
                      <button type="button" data-testid="manager-workspace-new-company" onClick={() => beginCreate("BUSINESS")} style={quietButton}>
                        + New Company
                      </button>
                      <button type="button" data-testid="manager-workspace-new-project" onClick={() => beginCreate("PROJECT")} style={quietButton}>
                        + New Project
                      </button>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
        </div>,
        document.body,
      )
        : null}
    </div>
  );
}
