import { type ReactNode, type RefObject, useState } from "react";

import { ChevronDownIcon } from "../../../shell/icons";

/** A section that opens in place. `note` is what it says about itself while closed. */
export function Fold({
  children,
  isOpenAtFirst,
  name,
  note,
  summaryRef,
}: {
  children: ReactNode;
  isOpenAtFirst: boolean;
  name: string;
  note: string | null;
  summaryRef?: RefObject<HTMLElement | null>;
}) {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  return (
    <details
      className="dt-live-fold"
      onToggle={(event) => {
        setIsOpen(event.currentTarget.open);
      }}
      open={isOpen}
    >
      <summary ref={summaryRef}>
        <span>{name}</span>
        {!isOpen && note !== null && (
          <span className="dt-live-fold-note">{note}</span>
        )}
        <ChevronDownIcon />
      </summary>
      <div className="dt-live-fold-body">{children}</div>
    </details>
  );
}
