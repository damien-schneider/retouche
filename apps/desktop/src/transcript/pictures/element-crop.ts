import type { CSSProperties } from "react";

import type { Frame } from "../../../../../packages/retouche/src/server/screen/recording/recording-events";

/** Cut as `thumbCrop` in `packages/retouche/src/client/voice/feedback/figure/figure-geometry.ts` does. */
const ROOM = 1.3;
/** A twelfth of the window is as close as a picture stays sharp. */
const LEAST_SHARE = 1 / 12;

/** The square of a window's picture that shows an element with room around it, in points of that window. */
export interface ElementCrop {
  element: Frame;
  square: Frame;
  window: { height: number; width: number };
}

/** Null when the window doesn't show the element. */
export function elementCrop(element: Frame, window: Frame): ElementCrop | null {
  const left = Math.max(element.x, window.x);
  const top = Math.max(element.y, window.y);
  const width =
    Math.min(element.x + element.width, window.x + window.width) - left;
  const height =
    Math.min(element.y + element.height, window.y + window.height) - top;
  if (width <= 0 || height <= 0) {
    return null;
  }
  const shown = { height, width, x: left - window.x, y: top - window.y };
  const side = Math.max(width, height, window.width * LEAST_SHARE) * ROOM;
  return {
    element: shown,
    square: {
      height: side,
      width: side,
      x: shown.x + (width - side) / 2,
      y: shown.y + (height - side) / 2,
    },
    window: { height: window.height, width: window.width },
  };
}

/** Where `inner` is in `outer`, as an absolutely placed box in percent. */
export function boxIn(inner: Frame, outer: Frame): CSSProperties {
  return {
    height: percent(inner.height / outer.height),
    left: percent((inner.x - outer.x) / outer.width),
    top: percent((inner.y - outer.y) / outer.height),
    width: percent(inner.width / outer.width),
  };
}

function percent(share: number): string {
  return `${share * 100}%`;
}
