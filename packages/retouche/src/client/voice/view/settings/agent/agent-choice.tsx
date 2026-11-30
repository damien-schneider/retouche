import { useId } from "react";

import {
  type AgentState,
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
import { SelectField } from "../choice";
import { AdapterHint, CatalogFold } from "./agent-catalog";
import { AgentSettingFields } from "./agent-settings";

export const AGENT_NAME = "Written by";

const STATE_NAMES: Partial<Record<AgentState, string>> = {
  "signed-out": "not signed in",
};

const KIND_HINTS: Record<ListedAgent["kind"], string> = {
  command:
    "Runs on this computer with your account. It reads what you say and the screenshots, and can’t change your files.",
  endpoint: "Sends what you say and the screenshots to its API.",
};

const ACP_HINT =
  "Runs on this computer with your account, in its read-only mode when it has one. It reads what you say and the screenshots, and Retouche refuses its requests to change files.";

const BUILT_IN_LIST = new Intl.ListFormat("en", {
  type: "disjunction",
}).format(BUILT_IN_AGENTS.map(({ name }) => name));

interface AgentChoiceProps {
  agents: ListedAgent[];
  isExplained: boolean;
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

function NoAgent({
  isExplained,
  voice,
}: {
  isExplained: boolean;
  voice: Voice;
}) {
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
      {isExplained && <NoAgentHelp hasCatalog={hasCatalog} />}
      {isExplained && hasCatalog && (
        <CatalogFold copier={copier} entries={voice.catalog} />
      )}
    </div>
  );
}

function agentLabel(agent: ListedAgent): string {
  const stateName = STATE_NAMES[agent.state];
  return stateName === undefined ? agent.name : `${agent.name} — ${stateName}`;
}

function AgentExtras({
  adapter,
  chosen,
  copier,
  reasonId,
  voice,
}: {
  adapter: CatalogAgent | null;
  chosen: ListedAgent;
  copier: ReviewCopy;
  reasonId: string;
  voice: Voice;
}) {
  if (chosen.state === "signed-out") {
    return (
      <p className="dt-voice-reason" id={reasonId}>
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

function adapterHinted(options: {
  catalog: CatalogAgent[];
  chosen: ListedAgent | undefined;
  isExplained: boolean;
}): CatalogAgent | null {
  const { catalog, chosen, isExplained } = options;
  if (!isExplained || !chosen || chosen.hasSettings) {
    return null;
  }
  if (chosen.state === "signed-out") {
    return null;
  }
  return catalog.find(({ adapterFor }) => adapterFor === chosen.id) ?? null;
}

export function AgentChoice({ agents, isExplained, voice }: AgentChoiceProps) {
  const reasonId = useId();
  const copier = useReviewCopy(voice);
  if (agents.length === 0) {
    return <NoAgent isExplained={isExplained} voice={voice} />;
  }
  const { catalog } = voice;
  const chosen = agents.find(({ id }) => id === voice.preferences.agent);
  const adapter = adapterHinted({ catalog, chosen, isExplained });
  const others = catalog.filter((entry) => entry !== adapter);
  const about =
    chosen?.hasSettings === true ? ACP_HINT : chosen && KIND_HINTS[chosen.kind];
  return (
    <div className="dt-voice-choice">
      <SelectField
        about={isExplained ? (about ?? null) : null}
        describedBy={chosen?.state === "signed-out" ? reasonId : undefined}
        name={AGENT_NAME}
        onPick={(agent) => {
          voice.actions.setPreferences({ agent });
        }}
        options={agents.map((agent) => ({
          label: agentLabel(agent),
          value: agent.id,
        }))}
        value={chosen?.id ?? ""}
      />
      {chosen && (
        <AgentExtras
          adapter={adapter}
          chosen={chosen}
          copier={copier}
          reasonId={reasonId}
          voice={voice}
        />
      )}
      {isExplained && others.length > 0 && (
        <CatalogFold copier={copier} entries={others} />
      )}
    </div>
  );
}
