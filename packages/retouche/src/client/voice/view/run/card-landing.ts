import { presence } from "../../../motion/presence";
import { REDUCED_MOTION } from "../../../styles/tokens";

const HANDOFF_MS = 1500;
const HIDDEN_REGION = "[inert]";
const TRAVEL_MS = 460;
const TRAVEL_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

interface LeftDraft {
  at: number;
  box: DOMRect;
}

const shown = new Set<HTMLElement>();
const left = new Map<string, LeftDraft>();

function forgetStale(now: number): void {
  for (const [title, { at }] of left) {
    if (now - at >= HANDOFF_MS) {
      left.delete(title);
    }
  }
}

export function draftPresence(
  node: HTMLElement | null
): (() => void) | undefined {
  if (!node) {
    return;
  }
  const leave = presence(node);
  shown.add(node);
  return () => {
    const now = Date.now();
    shown.delete(node);
    forgetStale(now);
    left.set(node.textContent, { at: now, box: node.getBoundingClientRect() });
    leave?.();
  };
}

function liveDraftOf(title: string): HTMLElement | null {
  return [...shown].find((node) => node.textContent === title) ?? null;
}

function takeLeftBox(title: string): DOMRect | null {
  const gone = left.get(title);
  left.delete(title);
  return gone && Date.now() - gone.at < HANDOFF_MS ? gone.box : null;
}

function travel(heading: HTMLElement, from: DOMRect): void {
  if (!("animate" in heading) || matchMedia(REDUCED_MOTION).matches) {
    return;
  }
  const to = heading.getBoundingClientRect();
  heading.animate(
    [
      { translate: `${from.left - to.left}px ${from.top - to.top}px` },
      { translate: "0 0" },
    ],
    { duration: TRAVEL_MS, easing: TRAVEL_EASE }
  );
}

export function landFromDraft(heading: HTMLElement | null): void {
  const card = heading?.closest("article");
  if (!(heading && card) || card.closest(HIDDEN_REGION)) {
    return;
  }
  const title = heading.textContent;
  const live = liveDraftOf(title);
  const gone = live ? null : takeLeftBox(title);
  if (!(live || gone)) {
    return;
  }
  card.dataset.landing = "";
  requestAnimationFrame(() => {
    const from =
      gone ??
      (live?.isConnected === true
        ? live.getBoundingClientRect()
        : takeLeftBox(title));
    if (from !== null) {
      travel(heading, from);
    }
  });
}

export function isLanding(node: Element): boolean {
  return node.closest("article")?.dataset.landing !== undefined;
}
