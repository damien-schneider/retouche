import { WIDGET_MARKER } from "../../../../shell/widget-events";
import type { Viewport } from "../../../../surface/dock-geometry";

export const HOLE_COUNT = 24;

const LARGEST_SHARE = 0.4;
const POLL_EVERY = 6;
const MEDIA = "video, canvas, iframe";

export interface Movers {
  holes: (into: Float32Array) => number;
  isMoving: (element: Element) => boolean;
  stop: () => void;
}

const elementOf = (node: Node) =>
  node instanceof Element ? node : node.parentElement;

function animatedTargets(): Element[] {
  const targets: Element[] = [];
  for (const animation of document.getAnimations()) {
    const { effect } = animation;
    if (
      animation.playState === "running" &&
      effect instanceof KeyframeEffect &&
      effect.target
    ) {
      targets.push(effect.target);
    }
  }
  return targets;
}

function holesOf(movers: Map<Element, DOMRect>, into: Float32Array) {
  let count = 0;
  for (const [element, from] of movers) {
    const now = element.isConnected ? element.getBoundingClientRect() : from;
    const left = Math.min(from.left, now.left);
    const top = Math.min(from.top, now.top);
    const right = Math.max(from.right, now.right);
    const bottom = Math.max(from.bottom, now.bottom);
    if ((count + 1) * 4 <= into.length && right > left && bottom > top) {
      into.set([left, top, right, bottom], count * 4);
      count += 1;
    }
  }
  return count;
}

function watchChanges(add: (element: Element | null) => void) {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      add(elementOf(record.target));
      for (const node of record.addedNodes) {
        add(node instanceof Element ? node : null);
      }
    }
  });
  observer.observe(document.body, {
    attributes: true,
    characterData: true,
    childList: true,
    subtree: true,
  });
  return observer;
}

export function trackMovers(screen: Viewport): Movers {
  const movers = new Map<Element, DOMRect>();
  const seen = new Set<Element>();
  const largest = LARGEST_SHARE * screen.width * screen.height;
  const add = (element: Element | null) => {
    if (!element || seen.has(element)) {
      return;
    }
    seen.add(element);
    const box = element.getBoundingClientRect();
    if (
      box.width * box.height <= largest &&
      !element.closest(`[${WIDGET_MARKER}]`)
    ) {
      movers.set(element, box);
    }
  };
  const collect = () => {
    for (const element of [
      ...animatedTargets(),
      ...document.querySelectorAll(MEDIA),
    ]) {
      add(element);
    }
  };
  const observer = watchChanges(add);
  const onScroll = (event: Event) => {
    add(event.target instanceof Element ? event.target : null);
  };
  collect();
  document.addEventListener("scroll", onScroll, {
    capture: true,
    passive: true,
  });
  let polls = 0;
  return {
    holes: (into) => {
      polls += 1;
      if (polls % POLL_EVERY === 0) {
        collect();
      }
      return holesOf(movers, into);
    },
    isMoving: (element) => movers.has(element),
    stop: () => {
      observer.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
    },
  };
}
