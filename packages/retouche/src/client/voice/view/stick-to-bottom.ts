import { REDUCED_MOTION } from "../../styles/tokens";

const PINNED_SLACK = 24;
const GLIDE_MOST = 240;
const GLIDE = {
  composite: "add",
  duration: 240,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

function liftLeft(view: HTMLElement): number {
  const last = view.lastElementChild;
  if (!last) {
    return 0;
  }
  const [, y = "0"] = getComputedStyle(last).translate.split(" ");
  return Math.max(0, Number.parseFloat(y) || 0);
}

function bottomOf(scroller: HTMLElement, view: HTMLElement): number {
  return scroller.scrollHeight - scroller.clientHeight - liftLeft(view);
}

function isAtBottom(scroller: HTMLElement, view: HTMLElement): boolean {
  return bottomOf(scroller, view) - scroller.scrollTop <= PINNED_SLACK;
}

function contentHeight(view: HTMLElement): number {
  const first = view.firstElementChild;
  const top = first instanceof HTMLElement ? first.offsetTop : view.offsetTop;
  return view.offsetTop + view.offsetHeight - top;
}

function isGlidable(shift: number): boolean {
  return (
    shift !== 0 &&
    Math.abs(shift) <= GLIDE_MOST &&
    !matchMedia(REDUCED_MOTION).matches
  );
}

function glide(view: HTMLElement, shift: number): void {
  for (const child of view.children) {
    if (child instanceof HTMLElement && "animate" in child) {
      child.animate(
        [{ translate: `0 ${shift}px` }, { translate: "0 0" }],
        GLIDE
      );
    }
  }
}

export function stickToBottom(
  view: HTMLElement | null
): (() => void) | undefined {
  const scroller = view?.closest<HTMLElement>(".dt-body");
  if (!view || !scroller) {
    return;
  }
  let isPinned = true;
  let height = contentHeight(view);
  const follow = () => {
    if (isPinned) {
      scroller.scrollTop = bottomOf(scroller, view);
    }
  };
  const settle = () => {
    const shift = contentHeight(view) - height;
    height += shift;
    follow();
    if (isPinned && isGlidable(shift)) {
      glide(view, shift);
    }
  };
  const resize = () => {
    height = contentHeight(view);
    follow();
  };
  const remember = () => {
    isPinned = isAtBottom(scroller, view);
  };
  const changes = new MutationObserver(settle);
  changes.observe(view, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  const sizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  sizes?.observe(view);
  scroller.addEventListener("scroll", remember, { passive: true });
  follow();
  return () => {
    changes.disconnect();
    sizes?.disconnect();
    scroller.removeEventListener("scroll", remember);
  };
}
