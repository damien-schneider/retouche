import { type ReactNode, type RefCallback, useId } from "react";

import { CheckIcon, ChevronDownIcon } from "../../../shell/icons";
import { TabGlide } from "../../../tabs/tab-glide";
import { InfoTip } from "./info-tip";

export interface ChoiceOption<T> {
  label: string;
  value: T;
}

interface ChoiceProps<T> {
  about: ReactNode;
  chosenRef?: RefCallback<HTMLElement>;
  name: string;
  onPick: (value: T) => void;
  options: ChoiceOption<T>[];
  value: T | null;
}

interface SelectFieldProps {
  about: ReactNode;
  describedBy?: string | undefined;
  isDisabled?: boolean;
  name: string;
  onPick: (value: string) => void;
  options: ChoiceOption<string>[];
  value: string;
}

function ChoiceName({
  about,
  labelId,
  name,
  tipId,
}: {
  about: ReactNode;
  labelId: string;
  name: string;
  tipId: string;
}) {
  return (
    <span className="dt-voice-choice-head">
      <span className="dt-voice-choice-label" id={labelId}>
        {name}
      </span>
      {about !== null && (
        <InfoTip about={name} id={tipId}>
          {about}
        </InfoTip>
      )}
    </span>
  );
}

export function SelectField({
  about,
  describedBy,
  isDisabled = false,
  name,
  onPick,
  options,
  value,
}: SelectFieldProps) {
  const id = useId();
  const tipId = useId();
  const description = [about === null ? null : tipId, describedBy]
    .filter((each) => each !== null && each !== undefined)
    .join(" ");
  return (
    <span className="dt-voice-field">
      <span className="dt-voice-choice-head">
        <label htmlFor={id}>{name}</label>
        {about !== null && (
          <InfoTip about={name} id={tipId}>
            {about}
          </InfoTip>
        )}
      </span>
      <span className="dt-voice-select">
        <select
          aria-describedby={description === "" ? undefined : description}
          disabled={isDisabled}
          id={id}
          onChange={(event) => {
            onPick(event.target.value);
          }}
          value={value}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDownIcon />
      </span>
    </span>
  );
}

function OnlyChoice({
  about,
  chosenRef,
  label,
  name,
}: {
  about: ReactNode;
  chosenRef: RefCallback<HTMLElement> | undefined;
  label: string;
  name: string;
}) {
  const id = useId();
  const tipId = useId();
  return (
    <div
      aria-describedby={about === null ? undefined : tipId}
      aria-labelledby={id}
      className="dt-voice-field"
      ref={chosenRef}
      role="group"
      tabIndex={chosenRef === undefined ? undefined : -1}
    >
      <ChoiceName about={about} labelId={id} name={name} tipId={tipId} />
      <span>{label}</span>
    </div>
  );
}

export function Choice<T extends boolean | string>({
  about,
  chosenRef,
  name,
  onPick,
  options,
  value,
}: ChoiceProps<T>) {
  const id = useId();
  const tipId = useId();
  const [only, ...others] = options;
  if (only !== undefined && others.length === 0) {
    return (
      <OnlyChoice
        about={about}
        chosenRef={chosenRef}
        label={only.label}
        name={name}
      />
    );
  }
  return (
    <div className="dt-voice-choice">
      <ChoiceName about={about} labelId={id} name={name} tipId={tipId} />
      <div
        aria-describedby={about === null ? undefined : tipId}
        aria-labelledby={id}
        className="dt-voice-segments dt-well"
        role="group"
      >
        <TabGlide />
        {options.map((option) => (
          <button
            aria-pressed={option.value === value}
            className="dt-tab"
            key={String(option.value)}
            onClick={() => {
              onPick(option.value);
            }}
            ref={option.value === value ? chosenRef : undefined}
            title={option.label}
            type="button"
          >
            <span>{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export interface OptionRow {
  hint: ReactNode;
  label: string;
  value: string;
}

export function OptionRows({
  chosenRef,
  name,
  onPick,
  options,
  value,
}: {
  chosenRef?: RefCallback<HTMLElement>;
  name: string;
  onPick: (value: string) => void;
  options: OptionRow[];
  value: string | null;
}) {
  return (
    <div aria-label={name} className="dt-voice-rows" role="group">
      {options.map((option) => {
        const isChosen = option.value === value;
        return (
          <button
            aria-pressed={isChosen}
            className="dt-voice-row"
            key={option.value}
            onClick={() => {
              onPick(option.value);
            }}
            ref={isChosen ? chosenRef : undefined}
            type="button"
          >
            <span className="dt-voice-row-text">
              <span className="dt-voice-row-label">{option.label}</span>
              {option.hint !== null && (
                <span className="dt-voice-row-hint">{option.hint}</span>
              )}
            </span>
            <CheckIcon />
          </button>
        );
      })}
    </div>
  );
}
