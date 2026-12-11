import type {
  AgentChoices,
  AgentSettingCategory,
  ListedAgent,
} from "../../../../../protocol";
import {
  type AgentSetting,
  pickedOption,
} from "../../../../../voice/analysis-wire";
import { AlertIcon } from "../../../../shell/icons";
import type { Voice } from "../../../voice";
import { SelectField } from "../choice";
import { ModelField } from "./model/model-field";
import { useAgentSettings } from "./use-agent-settings";

type OnPick = (category: AgentSettingCategory, value: string) => void;

function SettingSelect({
  choices,
  isSettled,
  onPick,
  setting,
}: {
  choices: AgentChoices;
  isSettled: boolean;
  onPick: OnPick;
  setting: AgentSetting;
}) {
  const picked = pickedOption(setting, choices);
  return (
    <SelectField
      about={picked?.description ?? null}
      isDisabled={!isSettled}
      name={setting.name}
      onPick={(value) => {
        onPick(setting.category, value);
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

function SettingFields({
  agentId,
  choices,
  fields,
  isSettled,
  onPick,
}: {
  agentId: string;
  choices: AgentChoices;
  fields: AgentSetting[];
  isSettled: boolean;
  onPick: OnPick;
}) {
  const model = fields.find(({ category }) => category === "model");
  const thinking = fields.find(({ category }) => category === "thought_level");
  // Without a model, the thinking level keeps a select of its own.
  const rest = fields.filter(
    (setting) =>
      setting !== model && (model === undefined || setting !== thinking)
  );
  return (
    <>
      {model !== undefined && (
        <ModelField
          agentId={agentId}
          choices={choices}
          isSettled={isSettled}
          model={model}
          onPick={onPick}
          thinking={thinking}
        />
      )}
      {rest.map((setting) => (
        <SettingSelect
          choices={choices}
          isSettled={isSettled}
          key={setting.id}
          onPick={onPick}
          setting={setting}
        />
      ))}
    </>
  );
}

export function AgentSettingFields({
  agent,
  voice,
}: {
  agent: ListedAgent;
  voice: Voice;
}) {
  const all = voice.preferences.agentSettings;
  const choices: AgentChoices = all[agent.id] ?? {};
  const { fields, isSettled, problem } = useAgentSettings(
    agent.id,
    choices.model
  );
  if (fields === null && problem === null) {
    return (
      <p className="dt-voice-note dt-voice-agent-pending">
        Asking {agent.name} for its models…
      </p>
    );
  }
  return (
    <>
      {fields !== null && (
        <SettingFields
          agentId={agent.id}
          choices={choices}
          fields={fields}
          isSettled={isSettled}
          onPick={(category, value) => {
            voice.actions.setPreferences({
              agentSettings: {
                ...all,
                [agent.id]: { ...choices, [category]: value },
              },
            });
          }}
        />
      )}
      {problem !== null && <Reason text={problem} />}
    </>
  );
}
