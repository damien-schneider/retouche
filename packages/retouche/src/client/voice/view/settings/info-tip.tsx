import {
  type ReactNode,
  type RefCallback,
  type SyntheticEvent,
  useState,
} from "react";

import { InfoIcon } from "../../../shell/icons";

const TIP_MARGIN = 8;

interface InfoTipProps {
  about: string;
  children: ReactNode;
  id: string;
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

function fitInPanel(event: SyntheticEvent<HTMLElement>): void {
  const tip = event.currentTarget.querySelector<HTMLElement>(".dt-info-tip");
  if (tip === null) {
    return;
  }
  tip.style.marginLeft = "";
  const panel = tip.closest(".dt-surface")?.getBoundingClientRect();
  if (panel === undefined) {
    return;
  }
  const box = tip.getBoundingClientRect();
  const overflow = box.right - (panel.right - TIP_MARGIN);
  const shift = Math.max(
    panel.left + TIP_MARGIN - box.left,
    -Math.max(overflow, 0)
  );
  if (shift !== 0) {
    tip.style.marginLeft = `${shift.toString()}px`;
  }
}

export function InfoTip({ about, children, id }: InfoTipProps) {
  const [isDismissed, setIsDismissed] = useState(false);
  return (
    <span
      className="dt-info"
      data-dismissed={isDismissed}
      onFocus={fitInPanel}
      onPointerOver={fitInPanel}
    >
      <button
        aria-describedby={id}
        aria-label={`About ${about}`}
        className="dt-info-button"
        onBlur={() => {
          setIsDismissed(false);
        }}
        ref={dismissOnEscape(() => {
          setIsDismissed(true);
        })}
        type="button"
      >
        <InfoIcon />
      </button>
      <span className="dt-info-tip" id={id} role="tooltip">
        {children}
      </span>
    </span>
  );
}
