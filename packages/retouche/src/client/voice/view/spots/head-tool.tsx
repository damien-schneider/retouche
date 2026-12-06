import { Popover } from "@base-ui/react/popover";
import { type ReactNode, type RefObject, use, useRef, useState } from "react";

import { PopupContainer } from "../../../shell/portal/overlay-root";
import {
  closesOnEscape,
  closesOnPressAway,
  type Dismissable,
  movesFocusIn,
} from "../tray-dismiss";

const TOOL_GAP = 6;
const TOOL_EDGE_MARGIN = 8;

export function HeadTool({
  children,
  icon,
  name,
  status,
}: {
  children: ReactNode;
  icon: ReactNode;
  name: string;
  status: string | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const tray = {
    close: () => {
      setIsOpen(false);
    },
    isOpen,
  };
  return (
    <Popover.Root onOpenChange={setIsOpen} open={isOpen}>
      <span className="dt-head-tool" ref={closesOnEscape(tray)}>
        <Popover.Trigger
          aria-label={status === null ? name : `${name}: ${status}`}
          className="icon-btn"
          data-marked={status !== null}
          ref={anchor}
          title={name}
          type="button"
        >
          {icon}
        </Popover.Trigger>
      </span>
      <HeadTray anchor={anchor} name={name} tray={tray}>
        {children}
      </HeadTray>
    </Popover.Root>
  );
}

function HeadTray({
  anchor,
  children,
  name,
  tray,
}: {
  anchor: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
  name: string;
  tray: Dismissable;
}) {
  const container = use(PopupContainer);
  return (
    <Popover.Portal container={container}>
      <Popover.Positioner
        align="end"
        collisionPadding={TOOL_EDGE_MARGIN}
        side="bottom"
        sideOffset={TOOL_GAP}
      >
        <Popover.Popup
          className="dt-popover dt-voice-tray dt-head-tray"
          initialFocus={movesFocusIn}
          ref={closesOnPressAway({ anchor, layer: container, tray })}
        >
          <div ref={closesOnEscape(tray)}>
            <Popover.Title className="dt-head-tray-title">{name}</Popover.Title>
            {children}
          </div>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}
