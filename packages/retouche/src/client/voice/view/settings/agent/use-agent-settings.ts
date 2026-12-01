import { useEffect, useState } from "react";

import { ENDPOINTS } from "../../../../../protocol";
import {
  type AgentSettings,
  agentSettingsSchema,
} from "../../../../../voice/analysis-wire";
import { callDevRoute, DevRouteError } from "../../../../route/dev-route";

export type AgentSettingsState = AgentSettings | { kind: "loading" };

const UNREACHABLE = "The dev server didn’t answer with this agent’s settings.";

async function fetchSettings(
  agent: string,
  signal: AbortSignal
): Promise<AgentSettings> {
  try {
    return await callDevRoute({
      endpoint: ENDPOINTS.voiceAgent,
      schema: agentSettingsSchema,
      search: new URLSearchParams({ agent }),
      signal,
    });
  } catch (error) {
    const told = error instanceof DevRouteError ? error.message : "";
    return { error: told || UNREACHABLE, kind: "failed" };
  }
}

export function useAgentSettings(agent: string): AgentSettingsState {
  const [answer, setAnswer] = useState<{
    agent: string;
    settings: AgentSettings;
  } | null>(null);
  useEffect(() => {
    const aborter = new AbortController();
    const load = async () => {
      const settings = await fetchSettings(agent, aborter.signal);
      if (!aborter.signal.aborted) {
        setAnswer({ agent, settings });
      }
    };
    void load();
    return () => {
      aborter.abort();
    };
  }, [agent]);
  return answer?.agent === agent ? answer.settings : { kind: "loading" };
}
