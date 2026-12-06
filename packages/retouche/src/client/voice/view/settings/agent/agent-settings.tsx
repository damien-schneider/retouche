import type { AgentChoices, ListedAgent } from "../../../../../protocol";
import {
  type AgentSetting,
  pickedOption,
} from "../../../../../voice/analysis-wire";
import { AlertIcon } from "../../../../shell/icons";
import type { Voice } from "../../../voice";
import { SelectField } from "../choice";
import { useAgentSettings } from "./use-agent-settings";

function SettingSelect({
  agent,
  isSettled,
  setting,
  voice,
}: {
  agent: string;
  isSettled: boolean;
  setting: AgentSetting;
  voice: Voice;
}) {
  const all = voice.preferences.agentSettings;
  const choices: AgentChoices = all[agent] ?? {};
  const picked = pickedOption(setting, choices);
  const waitsForModel = !isSettled && setting.category !== "model";
  return (
    <SelectField
      about={picked?.description ?? null}
      isDisabled={waitsForModel}
      name={setting.name}
      onPick={(value) => {
        voice.actions.setPreferences({
          agentSettings: {
            ...all,
            [agent]: { ...choices, [setting.category]: value },
          },
        });
      }}
      options={setting.options.map(({ name, value }) => ({
        label: name,
        value,
      }))}
      value={picked?.value ?? ""}
    />
  );
}

function Reason({ text }: { text: string }) {
  return (
    <p className="dt-voice-reason">
      <AlertIcon />
      <span>{text}</span>
    </p>
  );
}

export function AgentSettingFields({
  agent,
  voice,
}: {
  agent: ListedAgent;
  voice: Voice;
}) {
  const model = voice.preferences.agentSettings[agent.id]?.model;
  const { fields, isSettled, problem } = useAgentSettings(agent.id, model);
  if (fields === null && problem === null) {
    return (
      <p className="dt-voice-note dt-voice-agent-pending">
        Asking {agent.name} for its models…
      </p>
    );
  }
  return (
    <>
      {fields?.map((setting) => (
        <SettingSelect
          agent={agent.id}
          isSettled={isSettled}
          key={setting.id}
          setting={setting}
          voice={voice}
        />
      ))}
      {problem !== null && <Reason text={problem} />}
    </>
  );
}
