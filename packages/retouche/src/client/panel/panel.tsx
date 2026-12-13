import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

import { presence } from "../motion/presence";
import type { SheetHandleProps } from "../surface/gestures/use-sheet-drag";
import type { GripProps } from "../surface/gestures/use-snap-drag";
import type { PanelMove } from "../use-layer-navigation";
import { type PanelView, usePanelFocus } from "./use-panel-focus";

export interface PanelHandles {
  grip: GripProps;
  sheet: SheetHandleProps;
}

interface PanelProps {
  children: ReactNode;
  chrome: ReactNode;
  foot: ReactNode;
  handles: PanelHandles;
  head: ReactNode;
  move: PanelMove | null;
  view: PanelView;
}

// The voice view runs its conversation under the head, and CSS cannot read the head's height to pad the body by it.
function useHeadHeight(
  panelRef: RefObject<HTMLElement | null>
): RefObject<HTMLDivElement | null> {
  const headRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const head = headRef.current;
    const panel = panelRef.current;
    if (!(head && panel) || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      panel.style.setProperty("--head-height", `${head.offsetHeight}px`);
    });
    observer.observe(head);
    return () => {
      observer.disconnect();
    };
  }, [panelRef]);

  return headRef;
}

export function Panel({
  children,
  chrome,
  foot,
  handles,
  head,
  move,
  view,
}: PanelProps) {
  const panelRef = useRef<HTMLElement>(null);
  usePanelFocus(panelRef, view);
  const headRef = useHeadHeight(panelRef);

  return (
    <aside
      aria-label="Retouche panel"
      className="dt-panel"
      data-nav={move ?? undefined}
      inert={!view.isOpen}
      ref={panelRef}
    >
      <button className="dt-sheet-handle" type="button" {...handles.sheet} />
      <div className="dt-head" ref={headRef}>
        <button
          aria-label="Move panel"
          className="dt-head-drag"
          title="Drag to the other side"
          type="button"
          {...handles.grip}
        />
        {head}
      </div>
      {chrome}
      <div
        className="dt-body"
        key={view.placeId ?? `overview:${view.propertyFilter ?? "all"}`}
        ref={presence}
      >
        {children}
      </div>
      {foot}
    </aside>
  );
}
