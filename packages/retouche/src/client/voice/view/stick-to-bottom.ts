const PINNED_SLACK = 24;

function isAtBottom(scroller: HTMLElement): boolean {
  const { clientHeight, scrollHeight, scrollTop } = scroller;
  return scrollHeight - scrollTop - clientHeight <= PINNED_SLACK;
}

export function stickToBottom(
  view: HTMLElement | null
): (() => void) | undefined {
  const scroller = view?.closest<HTMLElement>(".dt-body");
  if (!view || !scroller) {
    return;
  }
  let isPinned = true;
  const follow = () => {
    if (isPinned) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  };
  const remember = () => {
    isPinned = isAtBottom(scroller);
  };
  const changes = new MutationObserver(follow);
  changes.observe(view, {
    characterData: true,
    childList: true,
    subtree: true,
  });
  const sizes =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
  sizes?.observe(view);
  scroller.addEventListener("scroll", remember, { passive: true });
  follow();
  return () => {
    changes.disconnect();
    sizes?.disconnect();
    scroller.removeEventListener("scroll", remember);
  };
}
