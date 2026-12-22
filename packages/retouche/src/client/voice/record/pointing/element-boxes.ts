import type { VoiceMoment, VoiceRect } from "../../../../protocol";

function rectOf({ height, width, x, y }: DOMRectReadOnly): VoiceRect {
  return { height, width, x, y };
}

export function isOnScreen({ height, width, x, y }: VoiceRect): boolean {
  return (
    width > 0 &&
    height > 0 &&
    x < innerWidth &&
    y < innerHeight &&
    x + width > 0 &&
    y + height > 0
  );
}

// What the browser measures, untouched: whatever a view shows of the element is derived from it.
export function elementBoxes(
  element: Element
): Pick<VoiceMoment, "rect" | "rects"> {
  return {
    rect: rectOf(element.getBoundingClientRect()),
    rects: [...element.getClientRects()].map(rectOf),
  };
}
