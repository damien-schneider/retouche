import type { RefObject } from "react";
import { flushSync } from "react-dom";

import { allFinish, animationsOf } from "./followers";

export async function glideHeight(
  element: HTMLElement,
  before: number
): Promise<void> {
  element.style.height = "";
  const after = element.getBoundingClientRect().height;
  if (after === before) {
    return;
  }
  element.style.height = `${before}px`;
  element.style.clipPath = "inset(-16px -16px 0 -16px)";
  element.getBoundingClientRect();
  element.style.height = `${after}px`;
  if (await allFinish(animationsOf(element))) {
    element.style.height = "";
    element.style.clipPath = "";
  }
}

export function glideIn(
  ref: RefObject<HTMLElement | null>,
  change: () => void
): void {
  const box = ref.current;
  const before = box?.getBoundingClientRect().height ?? 0;
  flushSync(change);
  if (box) {
    void glideHeight(box, before);
  }
}
