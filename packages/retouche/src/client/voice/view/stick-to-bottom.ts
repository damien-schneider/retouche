import { REDUCED_MOTION } from "../../styles/tokens";

const PINNED_SLACK = 24;
const GLIDE_MOST = 240;
const GLIDE = {
  composite: "add",
  duration: 240,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

function bottomOf(scroller: HTMLElement): number {
  return scroller.scrollHeight - scroller.clientHeight;
}

function isAtBottom(scroller: HTMLElement): boolean {
  return bottomOf(scroller) - scroller.scrollTop <= PINNED_SLACK;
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

// Growth scrolls smoothly: a new scroll retargets the one under way, so lines arriving fast still read as one motion.
function followBehavior(shift: number): ScrollBehavior {
  return shift > 0 && isGlidable(shift) ? "smooth" : "instant";
}

// A shrink clamps the scroll at once, so only a glide of the content can soften it.
function isLowering(shift: number): boolean {
  return shift < 0 && isGlidable(shift);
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
  let lastTop = scroller.scrollTop;
  const settle = () => {
    const shift = contentHeight(view) - height;
    height += shift;
    if (shift === 0 || !isPinned) {
      return;
    }
    scroller.scrollTo({
      behavior: followBehavior(shift),
      top: bottomOf(scroller),
    });
    if (isLowering(shift)) {
      glide(view, shift);
    }
  };
  // The follow only ever scrolls down, so only a move up is the reader leaving the bottom.
  const remember = () => {
    const top = scroller.scrollTop;
    isPinned =
      top < lastTop ? isAtBottom(scroller) : isPinned || isAtBottom(scroller);
    lastTop = top;
  };
  const changes = new MutationObserver(settle);
  changes.observe(view, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  const sizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(settle);
  sizes?.observe(view);
  scroller.addEventListener("scroll", remember, { passive: true });
  scroller.scrollTop = bottomOf(scroller);
  lastTop = scroller.scrollTop;
  return () => {
    changes.disconnect();
    sizes?.disconnect();
    scroller.removeEventListener("scroll", remember);
  };
}
