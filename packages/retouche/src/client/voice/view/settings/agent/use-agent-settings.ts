import { useEffect, useState } from "react";

import { ENDPOINTS } from "../../../../../protocol";
import {
  type AgentSetting,
  type AgentSettings,
  agentSettingsSchema,
} from "../../../../../voice/analysis-wire";
import { callDevRoute, DevRouteError } from "../../../../route/dev-route";

export interface AgentSettingsState {
  fields: AgentSetting[] | null;
  isSettled: boolean;
  problem: string | null;
}

interface SettingsKey {
  agent: string;
  model: string | undefined;
}

interface Answers {
  latest: SettingsKey & { settings: AgentSettings };
  ready: { agent: string; settings: AgentSetting[] } | null;
}

const UNREACHABLE = "The dev server didn’t answer with this agent’s settings.";

async function fetchSettings(
  { agent, model }: SettingsKey,
  signal: AbortSignal
): Promise<AgentSettings> {
  try {
    return await callDevRoute({
      endpoint: ENDPOINTS.voiceAgent,
      schema: agentSettingsSchema,
      search: new URLSearchParams(
        model === undefined ? { agent } : { agent, model }
      ),
      signal,
    });
  } catch (error) {
    const told = error instanceof DevRouteError ? error.message : "";
    return { error: told || UNREACHABLE, kind: "failed" };
  }
}

function problemOf(settings: AgentSettings): string | null {
  if (settings.kind === "signed-out") {
    return settings.message;
  }
  return settings.kind === "failed" ? settings.error : null;
}

export function useAgentSettings(
  agent: string,
  model: string | undefined
): AgentSettingsState {
  const [answers, setAnswers] = useState<Answers | null>(null);
  useEffect(() => {
    const aborter = new AbortController();
    const load = async () => {
      const settings = await fetchSettings({ agent, model }, aborter.signal);
      if (aborter.signal.aborted) {
        return;
      }
      setAnswers((previous) => ({
        latest: { agent, model, settings },
        ready:
          settings.kind === "ready"
            ? { agent, settings: settings.settings }
            : (previous?.ready ?? null),
      }));
    };
    void load();
    return () => {
      aborter.abort();
    };
  }, [agent, model]);
  const latest = answers?.latest;
  const ready = answers?.ready;
  const current =
    latest?.agent === agent && latest.model === model ? latest.settings : null;
  return {
    fields: ready?.agent === agent ? ready.settings : null,
    isSettled: current?.kind === "ready",
    problem: current === null ? null : problemOf(current),
  };
}
