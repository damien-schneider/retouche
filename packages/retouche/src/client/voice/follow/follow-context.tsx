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
  return (
    <textarea
      aria-label={CONTEXT_NAME}
      className="dt-voice-follow-context"
      onChange={(event) => {
        setContext(event.target.value);
      }}
      placeholder="Optional: what your agent should also do with each card"
      rows={2}
      value={context}
    />
  );
}
