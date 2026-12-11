import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import {
  type KeyboardEvent,
  type ReactNode,
  type RefCallback,
  type SyntheticEvent,
  use,
  useId,
  useState,
} from "react";

import { CheckIcon, ChevronDownIcon } from "../../../shell/icons";
import { InfoTip } from "../../../shell/info-tip";
import { PopupContainer } from "../../../shell/portal/overlay-root";
import { TabGlide } from "../../../tabs/tab-glide";

const SELECT_GAP = 4;
const SELECT_EDGE_MARGIN = 8;

export interface ChoiceOption<T> {
  label: string;
  value: T;
}

// An option of a select: its hint shows under its label in the list, never on the trigger.
export interface SelectOption extends ChoiceOption<string> {
  // A control on the option itself, like deleting it, that never picks it.
  action?: ReactNode;
  hint?: ReactNode;
  // A mark before the label, in the list and on the trigger.
  icon?: ReactNode;
  isDisabled?: boolean;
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
  aside?: ReactNode;
  footer?: ReactNode;
  isDisabled?: boolean;
  name: string;
  onPick: (value: string) => void;
  options: SelectOption[];
  trail?: ReactNode;
  triggerRef?: RefCallback<HTMLElement>;
  value: string | null;
}

export function ChoiceName({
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

// The option around an action takes a press on it as picking the option; Escape and arrows still reach the list.
function keepFromOption(event: SyntheticEvent): void {
  event.stopPropagation();
}

function keepPressFromOption(event: KeyboardEvent): void {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
}

function OptionAction({ children }: { children: ReactNode }) {
  return (
    <span
      className="dt-voice-select-action"
      // A wrapper only: the button inside is what assistive tech meets.
      role="presentation"
      onClick={keepFromOption}
      onKeyDown={keepPressFromOption}
      onMouseUp={keepFromOption}
      onPointerDown={keepFromOption}
    >
      {children}
    </span>
  );
}

function SelectItem({ option }: { option: SelectOption }) {
  const labelId = useId();
  const hintId = useId();
  const hasHint = option.hint !== undefined;
  return (
    <Select.Item
      aria-describedby={hasHint ? hintId : undefined}
      aria-labelledby={labelId}
      className="dt-voice-select-item"
      disabled={option.isDisabled === true}
      value={option.value}
    >
      {option.icon}
      <span className="dt-voice-select-text">
        <Select.ItemText id={labelId}>{option.label}</Select.ItemText>
        {hasHint && (
          <span className="dt-voice-select-hint" id={hintId}>
            {option.hint}
          </span>
        )}
      </span>
      {option.action !== undefined && (
        <OptionAction>{option.action}</OptionAction>
      )}
      <Select.ItemIndicator className="dt-voice-select-check">
        <CheckIcon />
      </Select.ItemIndicator>
    </Select.Item>
  );
}

function SelectOptions({
  footer,
  options,
}: {
  footer: ReactNode;
  options: SelectOption[];
}) {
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
              <SelectItem key={option.value} option={option} />
            ))}
          </Select.List>
          {footer !== undefined && (
            <div className="dt-voice-select-footer">{footer}</div>
          )}
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  );
}

function PickedValue({ option }: { option: SelectOption | undefined }) {
  return option === undefined ? null : (
    <>
      {option.icon}
      <span className="dt-voice-select-label">{option.label}</span>
    </>
  );
}

function SelectTrigger({
  aside,
  describedBy,
  options,
  trail,
  triggerRef,
}: {
  aside: ReactNode;
  describedBy: string | undefined;
  options: SelectOption[];
  trail: ReactNode;
  triggerRef: RefCallback<HTMLElement> | undefined;
}) {
  const trigger = (
    <Select.Trigger
      aria-describedby={describedBy}
      className="dt-voice-select"
      ref={triggerRef}
    >
      <Select.Value className="dt-voice-select-value">
        {(picked: string | null) => (
          <PickedValue
            option={options.find((option) => option.value === picked)}
          />
        )}
      </Select.Value>
      {trail}
      <Select.Icon className="dt-voice-select-icon">
        <ChevronDownIcon />
      </Select.Icon>
    </Select.Trigger>
  );
  return aside === undefined ? (
    trigger
  ) : (
    <span className="dt-voice-field-end">
      {aside}
      {trigger}
    </span>
  );
}

export function SelectField({
  about,
  aside,
  footer,
  isDisabled = false,
  name,
  onPick,
  options,
  trail,
  triggerRef,
  value,
}: SelectFieldProps) {
  const tipId = useId();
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
        <SelectTrigger
          aside={aside}
          describedBy={about === null ? undefined : tipId}
          options={options}
          trail={trail}
          triggerRef={triggerRef}
        />
      </span>
      <SelectOptions footer={footer} options={options} />
    </Select.Root>
  );
}

export function SwitchField({
  about,
  isOn,
  name,
  onToggle,
}: {
  about: ReactNode;
  isOn: boolean;
  name: string;
  onToggle: (isOn: boolean) => void;
}) {
  const labelId = useId();
  const tipId = useId();
  return (
    <span className="dt-voice-field dt-voice-switch-field">
      <ChoiceName about={about} labelId={labelId} name={name} tipId={tipId} />
      <Switch.Root
        aria-describedby={about === null ? undefined : tipId}
        aria-labelledby={labelId}
        checked={isOn}
        className="dt-voice-switch"
        onCheckedChange={onToggle}
      >
        <Switch.Thumb className="dt-voice-switch-thumb" />
      </Switch.Root>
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

export function ArmedButton({
  children,
  className,
  confirmName,
  label,
  onConfirm,
}: {
  children: ReactNode;
  className: string;
  confirmName: string;
  // Names the button while its children are an icon; armed, the confirm text names it.
  label?: string;
  onConfirm: () => void;
}) {
  const [isArmed, setIsArmed] = useState(false);
  const name = isArmed ? undefined : label;
  return (
    <button
      aria-label={name}
      className={className}
      data-armed={isArmed}
      onBlur={() => {
        setIsArmed(false);
      }}
      onClick={() => {
        if (isArmed) {
          onConfirm();
        }
        setIsArmed(!isArmed);
      }}
      title={name}
      type="button"
    >
      {isArmed ? confirmName : children}
    </button>
  );
}
