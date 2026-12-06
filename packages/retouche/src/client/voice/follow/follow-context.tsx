import { useId } from "react";
import { z } from "zod";

import { useStoredPreference } from "../../shell/stored-preference";

export const CONTEXT_NAME = "Context for your agent";

const FOLLOW_CONTEXT = {
  fallback: "",
  key: "retouche-follow-context",
  kind: "local",
  schema: z.string(),
} as const;

export function useFollowContext() {
  return useStoredPreference<string>(FOLLOW_CONTEXT);
}

export function FollowContext({
  context,
  setContext,
}: {
  context: string;
  setContext: (context: string) => void;
}) {
  const hintId = useId();
  return (
    <div className="dt-voice-follow-field">
      <textarea
        aria-describedby={hintId}
        aria-label={CONTEXT_NAME}
        className="dt-voice-follow-context"
        onChange={(event) => {
          setContext(event.target.value);
        }}
        placeholder="What your agent should also do with each card"
        rows={2}
        value={context}
      />
      <span className="dt-voice-note" id={hintId}>
        Goes with Copy prompt, not the MCP command.
      </span>
    </div>
  );
}
