import { useId } from "react";

import {
  BUILT_IN_AGENTS,
  type CatalogAgent,
  type ListedAgent,
} from "../../../../../protocol";
import { AlertIcon } from "../../../../shell/icons";
import {
  type ReviewCopy,
  useReviewCopy,
} from "../../../feedback/use-review-copy";
import type { Voice } from "../../../voice";
import { OptionRows } from "../choice";
import { AdapterHint, CatalogFold } from "./agent-catalog";
import { AgentSettingFields } from "./agent-settings";

export const AGENT_NAME = "Written by";

const KIND_HINTS: Record<ListedAgent["kind"], string> = {
  command: "On this computer, read-only, with your account",
  endpoint: "Sends what you say and the screenshots to its API",
};

const BUILT_IN_LIST = new Intl.ListFormat("en", {
  type: "disjunction",
}).format(BUILT_IN_AGENTS.map(({ name }) => name));

interface AgentChoiceProps {
  agents: ListedAgent[];
  voice: Voice;
}

function NoAgentHelp({ hasCatalog }: { hasCatalog: boolean }) {
  return (
    <p className="dt-voice-hint">
      Install {BUILT_IN_LIST}
      {hasCatalog ? " or an agent from the list below" : ""}, or add one to{" "}
      <code>voice.agents</code>.
    </p>
  );
}

function NoAgent({ voice }: { voice: Voice }) {
  const id = useId();
  const copier = useReviewCopy(voice);
  const hasCatalog = voice.catalog.length > 0;
  return (
    <div aria-labelledby={id} className="dt-voice-choice" role="group">
      <span className="dt-voice-field">
        <span className="dt-voice-choice-label" id={id}>
          {AGENT_NAME}
        </span>
        <span>None found</span>
      </span>
      <NoAgentHelp hasCatalog={hasCatalog} />
      {hasCatalog && <CatalogFold copier={copier} entries={voice.catalog} />}
    </div>
  );
}

function agentHint(agent: ListedAgent, isChosen: boolean): string | null {
  if (agent.state === "signed-out") {
    return "Not signed in";
  }
  return isChosen || agent.kind === "endpoint" ? KIND_HINTS[agent.kind] : null;
}

function AgentExtras({
  adapter,
  chosen,
  copier,
  voice,
}: {
  adapter: CatalogAgent | null;
  chosen: ListedAgent;
  copier: ReviewCopy;
  voice: Voice;
}) {
  if (chosen.state === "signed-out") {
    return (
      <p className="dt-voice-reason">
        <AlertIcon />
        <span>
          Run <code>{chosen.id}</code> in a terminal and sign in.
        </span>
      </p>
    );
  }
  if (chosen.hasSettings) {
    return <AgentSettingFields agent={chosen} voice={voice} />;
  }
  return adapter ? (
    <AdapterHint agent={chosen} copier={copier} entry={adapter} />
  ) : null;
}

function adapterHinted(
  catalog: CatalogAgent[],
  chosen: ListedAgent | undefined
): CatalogAgent | null {
  if (!chosen || chosen.hasSettings) {
    return null;
  }
  if (chosen.state === "signed-out") {
    return null;
  }
  return catalog.find(({ adapterFor }) => adapterFor === chosen.id) ?? null;
}

export function AgentChoice({ agents, voice }: AgentChoiceProps) {
  const copier = useReviewCopy(voice);
  if (agents.length === 0) {
    return <NoAgent voice={voice} />;
  }
  const { catalog } = voice;
  const chosen = agents.find(({ id }) => id === voice.preferences.agent);
  const adapter = adapterHinted(catalog, chosen);
  const others = catalog.filter((entry) => entry !== adapter);
  return (
    <div className="dt-voice-choice">
      <OptionRows
        name={AGENT_NAME}
        onPick={(agent) => {
          voice.actions.setPreferences({ agent });
        }}
        options={agents.map((agent) => ({
          hint: agentHint(agent, agent === chosen),
          label: agent.name,
          value: agent.id,
        }))}
        value={chosen?.id ?? null}
      />
      {chosen && (
        <AgentExtras
          adapter={adapter}
          chosen={chosen}
          copier={copier}
          voice={voice}
        />
      )}
      {others.length > 0 && <CatalogFold copier={copier} entries={others} />}
    </div>
  );
}
