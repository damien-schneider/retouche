import { pageElementAt } from "./aim/element-walk";

const LINE_PX = 16;
const SCROLLABLE = new Set(["auto", "overlay", "scroll"]);

interface Offset {
  left: number;
  top: number;
}

interface Point {
  clientX: number;
  clientY: number;
}

function alongMainAxis(left: number, top: number): Offset {
  return Math.abs(left) > Math.abs(top) ? { left, top: 0 } : { left: 0, top };
}

function pixelsOf(event: WheelEvent): Offset {
  const unit = [1, LINE_PX, innerHeight][event.deltaMode] ?? 1;
  return alongMainAxis(event.deltaX * unit, event.deltaY * unit);
}

function hasOverflow(element: Element): boolean {
  return (
    element.scrollHeight > element.clientHeight ||
    element.scrollWidth > element.clientWidth
  );
}

function scrolled(element: Element, by: Offset): boolean {
  if (!hasOverflow(element)) {
    return false;
  }
  const { overflowX, overflowY } = getComputedStyle(element);
  const { scrollLeft, scrollTop } = element;
  element.scrollBy({
    behavior: "instant",
    left: SCROLLABLE.has(overflowX) ? by.left : 0,
    top: SCROLLABLE.has(overflowY) ? by.top : 0,
  });
  return element.scrollLeft !== scrollLeft || element.scrollTop !== scrollTop;
}

function scrollAreaAt(point: Point, by: Offset): Element | null {
  for (
    let element = pageElementAt(point);
    element && element !== document.documentElement;
    element = element.parentElement
  ) {
    if (scrolled(element, by)) {
      return element;
    }
  }
  return null;
}

export function scrollThrough(event: WheelEvent): void {
  if (!event.ctrlKey && scrollAreaAt(event, pixelsOf(event))) {
    event.preventDefault();
  }
}

// A finger on the pick layer only pans the page, so the scroll area under it is moved by hand.
// The first move decides: once the browser has started panning the page, later moves cannot be taken back.
export function panThrough(layer: HTMLElement, signal: AbortSignal): void {
  let last: Point | null = null;
  let area: Element | null = null;
  layer.addEventListener(
    "touchstart",
    ({ touches }) => {
      const [touch] = touches;
      last = touches.length === 1 && touch ? touch : null;
      area = null;
    },
    { passive: true, signal }
  );
  layer.addEventListener(
    "touchmove",
    (event) => {
      const [touch] = event.touches;
      if (!(last && touch && event.cancelable)) {
        last = null;
        return;
      }
      const by = alongMainAxis(
        last.clientX - touch.clientX,
        last.clientY - touch.clientY
      );
      last = touch;
      if (area) {
        scrolled(area, by);
      } else {
        area = scrollAreaAt(touch, by);
      }
      if (area) {
        event.preventDefault();
      } else {
        last = null;
      }
    },
    { passive: false, signal }
  );
}
