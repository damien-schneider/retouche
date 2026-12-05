import { type RefObject, useId, useState } from "react";
import { z } from "zod";

import { glideIn } from "../../motion/height-glide";
import { PlusIcon } from "../../shell/icons";
import { useStoredPreference } from "../../shell/stored-preference";

export const ADD_CONTEXT_NAME = "Add context";
export const CONTEXT_NAME = "Context for your agent";

const FOLLOW_CONTEXT = {
  fallback: "",
  key: "retouche-follow-context",
  kind: "local",
  schema: z.string(),
} as const;

export interface FollowContextState {
  context: string;
  hide: () => void;
  isShown: boolean;
  setContext: (context: string) => void;
  show: () => void;
}

export function useFollowContext(): FollowContextState {
  const [context, setContext] = useStoredPreference<string>(FOLLOW_CONTEXT);
  const [isAdding, setIsAdding] = useState(false);
  return {
    context,
    hide: () => {
      setContext("");
      setIsAdding(false);
    },
    isShown: isAdding || context !== "",
    setContext,
    show: () => {
      setIsAdding(true);
    },
  };
}

interface ContextProps {
  group: RefObject<HTMLElement | null>;
  state: FollowContextState;
}

export function AddContext({ group, state }: ContextProps) {
  if (state.isShown) {
    return null;
  }
  return (
    <button
      className="dt-voice-link dt-voice-follow-add"
      onClick={() => {
        glideIn(group, state.show);
        group.current
          ?.querySelector<HTMLTextAreaElement>(".dt-voice-follow-context")
          ?.focus();
      }}
      type="button"
    >
      <PlusIcon />
      {ADD_CONTEXT_NAME}
    </button>
  );
}

export function FollowContext({ group, state }: ContextProps) {
  const hintId = useId();
  if (!state.isShown) {
    return null;
  }
  return (
    <div className="dt-voice-follow-field">
      <textarea
        aria-describedby={hintId}
        aria-label={CONTEXT_NAME}
        className="dt-voice-follow-context"
        onBlur={() => {
          if (state.context.trim() === "") {
            glideIn(group, state.hide);
          }
        }}
        onChange={(event) => {
          state.setContext(event.target.value);
        }}
        placeholder="What your agent should also do with each card"
        rows={1}
        value={state.context}
      />
      <span className="dt-voice-note" id={hintId}>
        Goes with Copy prompt, not the MCP command.
      </span>
    </div>
  );
}
