import { Select } from "@base-ui/react/select";
import { type ReactNode, type RefCallback, use, useId } from "react";

import { CheckIcon, ChevronDownIcon } from "../../../shell/icons";
import { PopupContainer } from "../../../shell/portal/overlay-root";
import { TabGlide } from "../../../tabs/tab-glide";
import { InfoTip } from "./info-tip";

const SELECT_GAP = 4;
const SELECT_EDGE_MARGIN = 8;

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

function SelectOptions({ options }: { options: ChoiceOption<string>[] }) {
  const container = use(PopupContainer);
  return (
    <Select.Portal container={container}>
      <Select.Positioner
        align="end"
        alignItemWithTrigger={false}
        collisionPadding={SELECT_EDGE_MARGIN}
        sideOffset={SELECT_GAP}
      >
        <Select.Popup className="dt-popover dt-voice-select-popup">
          <Select.List className="dt-voice-select-list">
            {options.map((option) => (
              <Select.Item
                className="dt-voice-select-item"
                key={option.value}
                value={option.value}
              >
                <Select.ItemText>{option.label}</Select.ItemText>
                <Select.ItemIndicator className="dt-voice-select-check">
                  <CheckIcon />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.List>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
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
  const tipId = useId();
  const description = [about === null ? null : tipId, describedBy]
    .filter((each) => each !== null && each !== undefined)
    .join(" ");
  return (
    <Select.Root
      disabled={isDisabled}
      items={options}
      modal={false}
      onValueChange={(picked) => {
        if (picked !== null) {
          onPick(picked);
        }
      }}
      value={value}
    >
      <span className="dt-voice-field">
        <span className="dt-voice-choice-head">
          <Select.Label className="dt-voice-choice-label">{name}</Select.Label>
          {about !== null && (
            <InfoTip about={name} id={tipId}>
              {about}
            </InfoTip>
          )}
        </span>
        <Select.Trigger
          aria-describedby={description === "" ? undefined : description}
          className="dt-voice-select"
        >
          <Select.Value className="dt-voice-select-value" />
          <Select.Icon className="dt-voice-select-icon">
            <ChevronDownIcon />
          </Select.Icon>
        </Select.Trigger>
      </span>
      <SelectOptions options={options} />
    </Select.Root>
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

export function ChoiceLink({
  name,
  onPress,
}: {
  name: string;
  onPress: () => void;
}) {
  return (
    <button
      className="dt-voice-link dt-voice-add-key"
      onClick={onPress}
      type="button"
    >
      {name}
    </button>
  );
}

export interface OptionRow {
  action?: ReactNode;
  hint: ReactNode;
  isDisabled?: boolean;
  label: string;
  value: string;
}

function RowButton({
  chosenRef,
  isChosen,
  onPick,
  option,
}: {
  chosenRef: RefCallback<HTMLElement> | undefined;
  isChosen: boolean;
  onPick: (value: string) => void;
  option: OptionRow;
}) {
  return (
    <button
      aria-pressed={isChosen}
      className="dt-voice-row"
      disabled={option.isDisabled === true}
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
}

export function OptionRows({
  chosenRef,
  labelId,
  name,
  onPick,
  options,
  value,
}: {
  chosenRef?: RefCallback<HTMLElement>;
  labelId?: string;
  name: string;
  onPick: (value: string) => void;
  options: OptionRow[];
  value: string | null;
}) {
  return (
    <div
      aria-label={labelId === undefined ? name : undefined}
      aria-labelledby={labelId}
      className="dt-voice-rows"
      role="group"
    >
      {options.map((option) => {
        const button = (
          <RowButton
            chosenRef={chosenRef}
            isChosen={option.value === value}
            key={option.value}
            onPick={onPick}
            option={option}
          />
        );
        return option.action === undefined ? (
          button
        ) : (
          <div
            aria-label={option.label}
            className="dt-voice-row-line"
            key={option.value}
            role="group"
          >
            {button}
            {option.action}
          </div>
        );
      })}
    </div>
  );
}
