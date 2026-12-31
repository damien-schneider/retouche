/** As near the end as this, the person reads what comes in. Further up, they read what came before. */
const NEAR_PX = 60;

/** Keeps what is being recorded in view, unless the person scrolled up. */
export function stayAtTheEnd(
  scrolled: HTMLElement | null
): (() => void) | undefined {
  if (scrolled === null) {
    return undefined;
  }
  let isAtEnd = true;
  function look(): void {
    if (scrolled) {
      const { clientHeight, scrollHeight, scrollTop } = scrolled;
      isAtEnd = scrollHeight - scrollTop - clientHeight < NEAR_PX;
    }
  }
  const observer = new ResizeObserver(() => {
    if (isAtEnd) {
      scrolled.scrollTo({ top: scrolled.scrollHeight });
    }
  });
  for (const content of scrolled.children) {
    observer.observe(content);
  }
  scrolled.addEventListener("scroll", look, { passive: true });
  return () => {
    observer.disconnect();
    scrolled.removeEventListener("scroll", look);
  };
}
