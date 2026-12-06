import type { RefCallback, RefObject } from "react";

export interface Dismissable {
  close: () => void;
  isOpen: boolean;
}

export function closesOnEscape(tray: Dismissable): RefCallback<HTMLElement> {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !tray.isOpen) {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    tray.close();
  };
  return (node) => {
    if (!node) {
      return;
    }
    node.addEventListener("keydown", onKeyDown);
    return () => {
      node.removeEventListener("keydown", onKeyDown);
    };
  };
}

export function movesFocusIn(openType: string): boolean {
  return openType !== "mouse";
}

interface PressAway {
  anchor: RefObject<HTMLElement | null>;
  layer: HTMLElement | null | undefined;
  tray: Dismissable;
}

export function closesOnPressAway({
  anchor,
  layer,
  tray,
}: PressAway): RefCallback<HTMLElement> {
  return (popup) => {
    if (!popup) {
      return;
    }
    const onPointerDown = (event: Event) => {
      const [target] = event.composedPath();
      const isInside =
        target instanceof Node &&
        [popup, layer, anchor.current].some(
          (area) => area?.contains(target) === true
        );
      if (!isInside) {
        tray.close();
      }
    };
    const root = popup.getRootNode();
    root.addEventListener("pointerdown", onPointerDown);
    return () => {
      root.removeEventListener("pointerdown", onPointerDown);
    };
  };
}
