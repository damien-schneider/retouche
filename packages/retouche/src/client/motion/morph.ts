import { allFinish, animationsOf } from "./followers";

function aimAt(element: HTMLElement, box: DOMRect): void {
  const width = element.offsetWidth;
  if (width === 0) {
    return;
  }
  const parent = element.offsetParent?.getBoundingClientRect();
  const left = (parent?.left ?? 0) + element.offsetLeft;
  const top = (parent?.top ?? 0) + element.offsetTop;
  element.style.setProperty("--morph-x", `${box.left - left}px`);
  element.style.setProperty("--morph-y", `${box.top - top}px`);
  element.style.setProperty("--morph-scale", `${box.width / width}`);
}

export function morphFrom(element: HTMLElement, box: DOMRect): void {
  aimAt(element, box);
  element.dataset.morph = "from";
  element.getBoundingClientRect();
  element.dataset.morph = "in";
}

export async function morphTo(
  element: HTMLElement,
  box: DOMRect
): Promise<void> {
  aimAt(element, box);
  element.dataset.morph = "out";
  await allFinish(animationsOf(element));
}
