import { NumberField as BaseNumberField } from "@base-ui/react/number-field";
import { type ReactNode, useId } from "react";

import { MinusIcon, PlusIcon } from "../../../shell/icons";
import { ChoiceName } from "./choice";

export function NumberField({
  about,
  max,
  min,
  name,
  onChange,
  value,
}: {
  about: ReactNode;
  max: number;
  min: number;
  name: string;
  onChange: (value: number) => void;
  value: number;
}) {
  const labelId = useId();
  const tipId = useId();
  return (
    <BaseNumberField.Root
      className="dt-voice-field dt-number-field"
      max={max}
      min={min}
      onValueChange={(next) => {
        // Cleared input reports null; keep the saved count until a number is committed.
        if (next !== null) {
          onChange(Math.round(next));
        }
      }}
      step={1}
      value={value}
    >
      <BaseNumberField.ScrubArea className="dt-number-field-scrub">
        <ChoiceName about={about} labelId={labelId} name={name} tipId={tipId} />
        <BaseNumberField.ScrubAreaCursor className="dt-number-field-cursor">
          <CursorGrowIcon />
        </BaseNumberField.ScrubAreaCursor>
      </BaseNumberField.ScrubArea>
      <Stepper labelId={labelId} />
    </BaseNumberField.Root>
  );
}

function Stepper({ labelId }: { labelId: string }) {
  return (
    <BaseNumberField.Group className="dt-number-field-group">
      <BaseNumberField.Decrement className="dt-number-field-step">
        <MinusIcon />
      </BaseNumberField.Decrement>
      <BaseNumberField.Input
        aria-labelledby={labelId}
        className="dt-number-field-input"
      />
      <BaseNumberField.Increment className="dt-number-field-step">
        <PlusIcon />
      </BaseNumberField.Increment>
    </BaseNumberField.Group>
  );
}

function CursorGrowIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="black"
      height="14"
      stroke="white"
      strokeWidth="1"
      viewBox="0 0 24 14"
      width="26"
    >
      <path d="M19.5 5.5L6.49737 5.51844V2L1 6.9999L6.5 12L6.49737 8.5L19.5 8.5V12L25 6.9999L19.5 2V5.5Z" />
    </svg>
  );
}
