"use client";

import {
  stageProdOperationMaxHeight,
  type StageProdOverlayStyle,
} from "@/app/lib/stage-prod/stageProdOverlayPlacement.ts";
import type {
  NexoraMVPPresentationAvailableAction,
  NexoraMVPPresentationViewModel,
} from "@/app/lib/nex-mvp/nexoraMVPPresentationState";
import { cockpit } from "../../exs1/shell/executiveCockpitTheme";

type Props = {
  readonly viewModel: NexoraMVPPresentationViewModel;
  readonly overlayPlacement?: StageProdOverlayStyle | null;
  readonly onAction: (action: NexoraMVPPresentationAvailableAction) => void;
};

/** Same gate the Actions button uses. An unavailable action does not call the handler. */
export function activateSubjectOperation(
  action: NexoraMVPPresentationAvailableAction,
  onAction: (action: NexoraMVPPresentationAvailableAction) => void,
): void {
  if (action.available) onAction(action);
}

/**
 * Operation action surface — only real or explicitly disabled actions.
 */
export function NexoraSubjectOperation({
  viewModel,
  overlayPlacement,
  onAction,
}: Props) {
  if (!viewModel.showOperationSurface) return null;
  if (overlayPlacement === null) return null;

  return (
    <div
      data-testid="nexora-subject-operation"
      data-presentation-state="operation"
      data-subject-id={viewModel.subjectId ?? "none"}
      data-stage-overlay-slot="transient-actions"
      data-stage-overlay-layer="transient"
      aria-label="Subject operations"
      style={{
        position: "absolute",
        right: "0.85rem",
        top: "6.4rem",
        zIndex: 8,
        width: "min(17.5rem, calc(100% - 1.7rem))",
        maxHeight: stageProdOperationMaxHeight(false),
        display: "flex",
        flexDirection: "column",
        gap: "0.45rem",
        padding: "0.7rem 0.75rem",
        borderRadius: cockpit.radius.md,
        border: `1px solid ${cockpit.borderStrong}`,
        background: "var(--nx-overlay-card-bg)",
        boxShadow: "var(--nx-overlay-card-shadow)",
        backdropFilter: "blur(10px)",
        pointerEvents: "auto",
        ...(overlayPlacement ?? {}),
        overflowX: "hidden",
        overflowY: "auto",
      }}
    >
      <p
        style={{
          margin: 0,
          fontSize: "0.56rem",
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: cockpit.muted,
        }}
      >
        Actions
      </p>
      <p
        data-testid="nexora-subject-operation-title"
        style={{
          margin: 0,
          fontSize: "0.78rem",
          color: cockpit.text,
          fontWeight: 600,
        }}
      >
        {viewModel.subjectLabel ?? viewModel.subjectId}
      </p>

      {viewModel.availableActions.length === 0 ? (
        <p
          data-testid="nexora-subject-operation-empty"
          style={{
            margin: "0.2rem 0 0",
            fontSize: "0.68rem",
            color: cockpit.muted,
          }}
        >
          No actions available for this subject.
        </p>
      ) : (
        viewModel.availableActions.map((action) => {
          const reasonId = `nexora-subject-action-reason-${action.id}`;
          return (
          <button
            key={action.id}
            type="button"
            data-testid={`nexora-subject-action-${action.id}`}
            data-action-available={action.available ? "true" : "false"}
            data-action-state={action.available ? "available" : "unavailable"}
            data-domain-action={action.domainAction?.identity}
            data-domain-target={action.domainAction?.targetId}
            disabled={!action.available}
            aria-disabled={!action.available}
            aria-describedby={
              !action.available && action.disabledReason ? reasonId : undefined
            }
            title={
              action.available
                ? action.label
                : (action.disabledReason ?? "Unavailable")
            }
            onClick={() => {
              activateSubjectOperation(action, onAction);
            }}
            style={{
              flexShrink: 0,
              textAlign: "left",
              border: `1px solid ${
                action.available ? cockpit.borderStrong : cockpit.muted
              }`,
              background: action.available
                ? cockpit.accentSoft
                : "var(--nx-bg-control)",
              color: cockpit.text,
              fontSize: "0.82rem",
              lineHeight: 1.35,
              letterSpacing: "0.01em",
              borderRadius: cockpit.radius.sm,
              padding: "0.55rem 0.6rem",
              cursor: action.available ? "pointer" : "not-allowed",
              fontFamily: "inherit",
              fontWeight: 650,
              opacity: 1,
            }}
          >
            <span style={{ display: "block", overflowWrap: "anywhere" }}>
              {action.label}
            </span>
            <span
              style={{
                display: "block",
                marginTop: "0.2rem",
                fontSize: "0.68rem",
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: cockpit.textSoft,
              }}
            >
              {action.available ? "Available" : "Unavailable"}
            </span>
            {!action.available && action.disabledReason ? (
              <span
                id={reasonId}
                style={{
                  display: "block",
                  marginTop: "0.28rem",
                  fontSize: "0.75rem",
                  fontWeight: 450,
                  lineHeight: 1.4,
                  letterSpacing: "0",
                  textTransform: "none",
                  color: cockpit.textSoft,
                  overflowWrap: "anywhere",
                  whiteSpace: "normal",
                }}
              >
                {action.disabledReason}
              </span>
            ) : null}
          </button>
          );
        })
      )}
    </div>
  );
}
