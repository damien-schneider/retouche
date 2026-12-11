import { z } from "zod";

import {
  type AgentChoices,
  agentChoicesSchema,
  type ListedAgent,
} from "../../../protocol";
import {
  type StoredPreference,
  useStoredPreference,
} from "../../shell/stored-preference";

// Kept apart from the writer's choice: a cheap model can write cards while a strong one edits.
interface EditPreferences {
  agent: string | null;
  settings: Record<string, AgentChoices>;
}

const EDIT_PREFERENCES: StoredPreference<EditPreferences> = {
  fallback: { agent: null, settings: {} },
  key: "retouche-edit-preferences",
  kind: "local",
  schema: z.object({
    agent: z.string().nullable(),
    settings: z.record(z.string(), agentChoicesSchema),
  }),
};

export interface EditAgent {
  agents: ListedAgent[];
  choices: AgentChoices;
  chosen: ListedAgent | null;
  choose: (agent: string) => void;
  setChoices: (agent: string, choices: AgentChoices) => void;
}

export function canEdit(agent: ListedAgent): boolean {
  return agent.kind === "acp" && agent.state !== "signed-out";
}

// An endpoint agent only answers; any agent on this computer could edit, given ACP.
function onComputer(agent: ListedAgent): boolean {
  return agent.kind !== "endpoint";
}

export function useEditAgent(listed: ListedAgent[]): EditAgent {
  const [stored, setStored] = useStoredPreference(EDIT_PREFERENCES);
  const agents = listed.filter(onComputer);
  const chosen =
    agents.find(({ id }) => id === stored.agent) ??
    agents.find(canEdit) ??
    agents[0] ??
    null;
  const choices = chosen === null ? {} : (stored.settings[chosen.id] ?? {});
  return {
    agents,
    choices,
    choose: (agent) => {
      setStored((current) => ({ ...current, agent }));
    },
    chosen,
    setChoices: (agent, next) => {
      setStored((current) => ({
        ...current,
        settings: { ...current.settings, [agent]: next },
      }));
    },
  };
}
