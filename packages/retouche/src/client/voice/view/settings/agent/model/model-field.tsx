import type {
  AgentChoices,
  AgentSettingCategory,
} from "../../../../../../protocol";
import {
  type AgentSetting,
  type AgentSettingOption,
  pickedOption,
} from "../../../../../../voice/analysis-wire";
import { SelectField, type SelectOption } from "../../choice";
import { modelIdentity } from "./model-name";
import { ProviderLogo } from "./provider-logo";
import { levelDepth, ThinkingBrain, ThinkingRamp } from "./thinking-level";

interface ModelFieldProps {
  agentId: string;
  choices: AgentChoices;
  isSettled: boolean;
  model: AgentSetting;
  onPick: (category: AgentSettingCategory, value: string) => void;
  thinking: AgentSetting | undefined;
}

// Ids differing only by a date read as the same name: those show their id to tell them apart.
function sharedNames(names: string[]): Set<string> {
  return new Set(names.filter((name, index) => names.indexOf(name) !== index));
}

function modelOptions(
  options: AgentSettingOption[],
  agentId: string
): SelectOption[] {
  const named = options.map((option) => ({
    ...modelIdentity(option.value, option.name, agentId),
    option,
  }));
  const shared = sharedNames(named.map(({ name }) => name));
  return named.map(({ lab, name, option: { description, value } }) => {
    const hint = shared.has(name) ? value : description;
    const option = { icon: <ProviderLogo lab={lab} />, label: name, value };
    return hint === null ? option : { ...option, hint };
  });
}

function levelsOf(thinking: AgentSetting) {
  return thinking.options.map(({ name, value }) => ({ label: name, value }));
}

function PickedLevel({
  choices,
  thinking,
}: {
  choices: AgentChoices;
  thinking: AgentSetting;
}) {
  const picked = pickedOption(thinking, choices);
  return picked === undefined ? null : (
    <span className="dt-model-level">
      <ThinkingBrain depth={levelDepth(levelsOf(thinking), picked.value)} />
      {picked.name}
    </span>
  );
}

export function ModelField({
  agentId,
  choices,
  isSettled,
  model,
  onPick,
  thinking,
}: ModelFieldProps) {
  const picked = pickedOption(model, choices);
  return (
    <SelectField
      about={picked?.description ?? null}
      footer={
        thinking && (
          <ThinkingRamp
            isDisabled={!isSettled}
            label={thinking.name}
            levels={levelsOf(thinking)}
            onPick={(value) => {
              onPick("thought_level", value);
            }}
            value={pickedOption(thinking, choices)?.value}
          />
        )
      }
      name={model.name}
      onPick={(value) => {
        onPick("model", value);
      }}
      options={modelOptions(model.options, agentId)}
      trail={thinking && <PickedLevel choices={choices} thinking={thinking} />}
      value={picked?.value ?? null}
    />
  );
}
