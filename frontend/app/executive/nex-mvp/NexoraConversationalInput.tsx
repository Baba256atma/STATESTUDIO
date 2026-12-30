"use client";

import { useCallback, useEffect, useId, useState, type KeyboardEvent } from "react";
import { cockpit } from "../exs1/shell/executiveCockpitTheme";

type Props = {
  readonly disabled?: boolean;
  readonly placeholder?: string;
  readonly autoFocusPending?: boolean;
  readonly onSubmit: (utterance: string) => void;
};

/**
 * CC:5 — restrained executive conversational input.
 * No Stage / Runtime mutation logic.
 */
export function NexoraConversationalInput({
  disabled = false,
  placeholder = "Ask Nexora...",
  autoFocusPending = false,
  onSubmit,
}: Props) {
  const [value, setValue] = useState("");
  const labelId = useId();

  useEffect(() => {
    if (!autoFocusPending || disabled) return;
    const node = document.querySelector<HTMLTextAreaElement>('[data-testid="nexora-conversational-input-field"]');
    node?.focus();
  }, [autoFocusPending, disabled]);

  const submit = useCallback(() => {
    if (disabled) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setValue("");
  }, [disabled, onSubmit, value]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submit();
      }
    },
    [submit],
  );

  return (
    <div
      data-testid="nexora-conversational-input"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "0.35rem",
        paddingTop: "0.45rem",
        borderTop: `1px solid ${cockpit.border}`,
      }}
    >
      <label
        id={labelId}
        htmlFor={`${labelId}-field`}
        style={{
          fontSize: "0.58rem",
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          color: cockpit.muted,
        }}
      >
        Ask Nexora
      </label>
      <div
        className="nexora-command-console"
        style={{ display: "flex", gap: "0.35rem", alignItems: "flex-end" }}
      >
        <textarea
          id={`${labelId}-field`}
          data-testid="nexora-conversational-input-field"
          aria-labelledby={labelId}
          aria-busy={disabled}
          disabled={disabled}
          rows={2}
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={onKeyDown}
          className="nexora-ask-field"
        />
        <button
          type="button"
          data-testid="nexora-conversational-submit"
          aria-label="Submit to Nexora"
          disabled={disabled || value.trim().length === 0}
          onClick={submit}
          className="nexora-ask-send"
        >
          Send
        </button>
      </div>
    </div>
  );
}
