import { Tooltip } from "@base-ui/react/tooltip";
import { type ReactNode, type RefCallback, use, useId, useState } from "react";

import { InfoIcon } from "./icons";
import { PopupContainer } from "./portal/overlay-root";

const TIP_GAP = 4;
const TIP_OUTDENT = -6;
const TIP_EDGE_MARGIN = 8;

interface InfoTipProps {
  about: string;
  children: ReactNode;
  id: string;
  // Text that opens the tip in place of the info icon, and names it.
  label?: ReactNode;
}

export function dismissOnEscape(dismiss: () => void): RefCallback<HTMLElement> {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      dismiss();
    }
  };
  return (button) => {
    button?.addEventListener("keydown", onKeyDown);
    return () => {
      button?.removeEventListener("keydown", onKeyDown);
    };
  };
}

export function InfoTip({ about, children, id, label }: InfoTipProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerId = useId();
  const container = use(PopupContainer);
  return (
    <Tooltip.Root onOpenChange={setIsOpen} open={isOpen} triggerId={triggerId}>
      <Tooltip.Trigger
        aria-describedby={id}
        aria-label={label === undefined ? `About ${about}` : undefined}
        className={label === undefined ? "dt-info-button" : "dt-info-text"}
        closeOnClick={false}
        delay={0}
        id={triggerId}
        onClick={() => {
          setIsOpen(true);
        }}
        ref={
          isOpen
            ? dismissOnEscape(() => {
                setIsOpen(false);
              })
            : undefined
        }
        type="button"
      >
        {label ?? <InfoIcon />}
      </Tooltip.Trigger>
      <Tooltip.Portal container={container} keepMounted>
        <Tooltip.Positioner
          align="start"
          alignOffset={TIP_OUTDENT}
          collisionPadding={TIP_EDGE_MARGIN}
          side="bottom"
          sideOffset={TIP_GAP}
        >
          <Tooltip.Popup className="dt-tip dt-info-tip" id={id} role="tooltip">
            {children}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
