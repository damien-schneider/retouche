import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

import { GripIcon, PanelIcon } from "../shell/icons";
import type { GripProps } from "./gestures/use-snap-drag";

// The surface morphs between explicit sizes; CSS cannot transition from the bar's intrinsic width.
function useBarSize(): RefObject<HTMLDivElement | null> {
  const toolbarRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    const surface = toolbar?.parentElement;
    if (!(toolbar && surface) || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      const { height, width } = toolbar.getBoundingClientRect();
      surface.style.setProperty("--rt-bar-w", `${width}px`);
      surface.style.setProperty("--rt-bar-h", `${height}px`);
    });
    observer.observe(toolbar);
    return () => {
      observer.disconnect();
    };
  }, []);

  return toolbarRef;
}

/** What the button that opens the panel shows before its icon. */
export interface OpenFace {
  face: ReactNode;
  /** Left out when `face` reads well alone. */
  name?: string;
}

export function Toolbar({
  children,
  grip,
  isOpen,
  onOpen,
  open: { face, name },
}: {
  children: ReactNode;
  grip: GripProps;
  isOpen: boolean;
  onOpen: () => void;
  open: OpenFace;
}) {
  const toolbarRef = useBarSize();

  return (
    <div
      aria-label="Retouche"
      className="dt-toolbar"
      inert={isOpen}
      ref={toolbarRef}
      role="toolbar"
    >
      <button
        aria-label="Move Retouche"
        className="dt-grip"
        title="Drag to a corner or the middle of an edge"
        type="button"
        {...grip}
      >
        <GripIcon />
      </button>
      {children}
      <button
        aria-expanded={isOpen}
        aria-label={name}
        className="dt-open"
        onClick={onOpen}
        title={name}
        type="button"
      >
        {face}
        <PanelIcon />
      </button>
    </div>
  );
}
