import type { ReactNode } from "react";

import type { Dock } from "../../surface/use-dock";

/** Where a tray stands at the bottom of the screen, clear of the bar and the panel. */
export function TrayDock({
  children,
  dock,
  isPanelOpen,
}: {
  children: ReactNode;
  dock: Dock;
  isPanelOpen: boolean;
}) {
  return (
    <div
      className="dt-tray-dock"
      data-bar-centered={dock.isCentered}
      data-bar-edge={dock.edge}
      data-panel={isPanelOpen ? dock.side : "none"}
      data-pinned={dock.isPinned}
    >
      {children}
    </div>
  );
}

/** How to pick an element. `children` are the keys only one of the pickers has. */
export function AimHint({ children }: { children?: ReactNode }) {
  return (
    <span className="dt-tray-hint">
      <span className="dt-tray-touch">Tap an element to add a note</span>
      <span className="dt-tray-keys">
        <kbd>Tab</kbd>
        <kbd>↑↓</kbd> aim <kbd>↵</kbd> note {children}
        <kbd>Esc</kbd> done
      </span>
    </span>
  );
}

export function NoteCount({ count }: { count: number }) {
  return (
    <span className="dt-tray-count">
      <span className="dt-tray-num" key={count}>
        {count}
      </span>
      {count === 1 ? "note" : "notes"}
    </span>
  );
}
