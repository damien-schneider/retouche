import { useEffect, useRef } from "react";

import { claimLostFocus } from "../shell/focused-element";
import { PickIcon } from "../shell/icons";

export function PickToggle({
  isDisabled = false,
  isPicking,
  onToggle,
}: {
  isDisabled?: boolean;
  isPicking: boolean;
  onToggle: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasPicking = useRef(isPicking);

  useEffect(() => {
    if (wasPicking.current && !isPicking) {
      claimLostFocus(buttonRef.current);
    }
    wasPicking.current = isPicking;
  }, [isPicking]);

  return (
    <button
      aria-label="Pick an element"
      aria-pressed={isPicking}
      className="icon-btn dt-pick-toggle"
      disabled={isDisabled}
      onClick={onToggle}
      ref={buttonRef}
      title={isPicking ? "Stop picking (Esc)" : "Pick an element on the page"}
      type="button"
    >
      <PickIcon />
    </button>
  );
}
