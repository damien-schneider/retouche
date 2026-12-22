import { WIDGET_MARKER } from "../shell/widget-events";

interface Edges {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

export type ClipCache = Map<Element, Edges>;

const CLIPPING = new Set(["auto", "clip", "hidden", "scroll"]);
const BOXLESS = new Set(["contents", "inline"]);
const OUT_OF_FLOW = new Set(["absolute", "fixed"]);
const UNCLIPPED: Edges = {
  bottom: Number.POSITIVE_INFINITY,
  left: Number.NEGATIVE_INFINITY,
  right: Number.POSITIVE_INFINITY,
  top: Number.NEGATIVE_INFINITY,
};

function overlap(inner: Edges, outer: Edges): Edges {
  return {
    bottom: Math.min(inner.bottom, outer.bottom),
    left: Math.max(inner.left, outer.left),
    right: Math.min(inner.right, outer.right),
    top: Math.max(inner.top, outer.top),
  };
}

function ownClip(element: Element): Edges {
  const { display, overflowX, overflowY } = getComputedStyle(element);
  const clipsX = CLIPPING.has(overflowX);
  const clipsY = CLIPPING.has(overflowY);
  if (BOXLESS.has(display) || !(clipsX || clipsY)) {
    return UNCLIPPED;
  }
  const box = element.getBoundingClientRect();
  return {
    bottom: clipsY ? box.bottom : UNCLIPPED.bottom,
    left: clipsX ? box.left : UNCLIPPED.left,
    right: clipsX ? box.right : UNCLIPPED.right,
    top: clipsY ? box.top : UNCLIPPED.top,
  };
}

// What sits between an out of flow element and the box it is placed against does not clip it.
function clippingParent(element: Element): Element | null {
  return element instanceof HTMLElement &&
    OUT_OF_FLOW.has(getComputedStyle(element).position)
    ? element.offsetParent
    : element.parentElement;
}

function clipOf(element: Element | null, clips: ClipCache): Edges {
  if (!element || element === document.body) {
    return UNCLIPPED;
  }
  const known = clips.get(element);
  if (known) {
    return known;
  }
  const clip = overlap(
    ownClip(element),
    clipOf(clippingParent(element), clips)
  );
  clips.set(element, clip);
  return clip;
}

interface ClippedBox {
  box: DOMRect;
  seen: DOMRect | null;
}

function seenPart(
  box: DOMRect,
  node: Element,
  clips: ClipCache
): DOMRect | null {
  const seen = overlap(box, clipOf(clippingParent(node), clips));
  const width = seen.right - seen.left;
  const height = seen.bottom - seen.top;
  return width > 0 && height > 0
    ? new DOMRect(seen.left, seen.top, width, height)
    : null;
}

export function visibleBox(
  node: Element,
  clips: ClipCache = new Map()
): DOMRect | null {
  return seenPart(node.getBoundingClientRect(), node, clips);
}

export function clippedBox(node: Element, clips: ClipCache): ClippedBox | null {
  const box = node.getBoundingClientRect();
  return box.width > 0 && box.height > 0
    ? { box, seen: seenPart(box, node, clips) }
    : null;
}

// Probe a point inside the node, never on its edge: an edge point can land on
// the element next door. Its own children and ancestors don't cover it.
export function isCovered(node: Element, x: number, y: number): boolean {
  const top = document
    .elementsFromPoint(x, y)
    .find((hit) => !hit.closest(`[${WIDGET_MARKER}]`));
  return top !== undefined && !top.contains(node) && !node.contains(top);
}
