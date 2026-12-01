import type { ListedAgent } from "../../../../../protocol";
import type { AgentSetting } from "../../../../../voice/analysis-wire";
import { AlertIcon } from "../../../../shell/icons";
import type { Voice } from "../../../voice";
import { SelectField } from "../choice";
import { useAgentSettings } from "./use-agent-settings";

function pickedValue(setting: AgentSetting, stored: string | undefined) {
  const known = (value: string | undefined) =>
    setting.options.find((option) => option.value === value);
  return known(stored) ?? known(setting.value) ?? setting.options[0];
}

function SettingSelect({
  agent,
  setting,
  voice,
}: {
  agent: string;
  setting: AgentSetting;
  voice: Voice;
}) {
  const all = voice.preferences.agentSettings;
  const picked = pickedValue(setting, all[agent]?.[setting.id]);
  return (
    <SelectField
      about={picked?.description ?? null}
      name={setting.name}
      onPick={(value) => {
        voice.actions.setPreferences({
          agentSettings: {
            ...all,
            [agent]: { ...all[agent], [setting.id]: value },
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
  const state = useAgentSettings(agent.id);
  if (state.kind === "loading") {
    return (
      <p className="dt-voice-note dt-voice-agent-pending">
        Asking {agent.name} for its models…
      </p>
    );
  }
  if (state.kind === "signed-out") {
    return <Reason text={state.message} />;
  }
  if (state.kind === "failed") {
    return <Reason text={state.error} />;
  }
  return state.settings.map((setting) => (
    <SettingSelect
      agent={agent.id}
      key={setting.id}
      setting={setting}
      voice={voice}
    />
  ));
}
