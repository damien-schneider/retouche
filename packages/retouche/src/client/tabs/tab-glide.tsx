import { useLayoutEffect, useRef } from "react";

function glideTo(glide: HTMLElement): void {
  const well = glide.parentElement;
  const tab = well?.querySelector<HTMLElement>(".dt-tab[aria-pressed='true']");
  glide.dataset.shown = String(Boolean(tab));
  if (!(well && tab)) {
    return;
  }
  const right = well.clientWidth - tab.offsetLeft - tab.offsetWidth;
  glide.style.setProperty("--from", `${tab.offsetLeft}px`);
  glide.style.setProperty("--to", `${right}px`);
}

function useGlide() {
  const glideRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const glide = glideRef.current;
    const well = glide?.parentElement;
    if (!(glide && well)) {
      return;
    }
    const follow = () => {
      glideTo(glide);
    };
    follow();
    const pressed = new MutationObserver(follow);
    pressed.observe(well, { attributeFilter: ["aria-pressed"], subtree: true });
    const sized =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
    for (const child of well.children) {
      sized?.observe(child);
    }
    const frame = requestAnimationFrame(() => {
      glide.dataset.ready = "true";
    });
    return () => {
      cancelAnimationFrame(frame);
      pressed.disconnect();
      sized?.disconnect();
    };
  }, []);

  return glideRef;
}

export function TabGlide() {
  const glideRef = useGlide();
  return (
    <span aria-hidden="true" className="dt-tab-glide" ref={glideRef}>
      <span />
    </span>
  );
}
