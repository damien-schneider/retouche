import { useEffect, useState } from "react";

import {
  ENDPOINTS,
  type VoiceHistoryRequest,
  voiceHistorySchema,
} from "../../../../protocol";
import { callDevRoute } from "../../../route/dev-route";
import type { HistoryState, SessionShelf } from "./session-history";

async function fetchHistory(): Promise<HistoryState> {
  try {
    const { sessions } = await callDevRoute({
      endpoint: ENDPOINTS.voiceHistory,
      schema: voiceHistorySchema,
    });
    return { kind: "ready", sessions };
  } catch {
    return { kind: "failed" };
  }
}

export function useSessionHistory(): SessionShelf {
  const [state, setState] = useState<HistoryState>({ kind: "loading" });
  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const next = await fetchHistory();
      if (isCurrent) {
        setState(next);
      }
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, []);
  return {
    reload: async () => {
      // A list that failed has nothing to keep on screen, so its retry shows as one.
      setState((current) =>
        current.kind === "failed" ? { kind: "loading" } : current
      );
      setState(await fetchHistory());
    },
    remove: async (id) => {
      try {
        const { sessions } = await callDevRoute({
          body: { delete: id } satisfies VoiceHistoryRequest,
          endpoint: ENDPOINTS.voiceHistory,
          schema: voiceHistorySchema,
        });
        setState({ kind: "ready", sessions });
        return true;
      } catch {
        return false;
      }
    },
    state,
  };
}
