export interface GlowPlace {
  height: number;
  left: number;
  panel: readonly [number, number];
  radius: number;
  top: number;
  wedge: readonly [number, number];
  width: number;
}

const pixels = (value: string) => Number.parseFloat(value) || 0;

function wedgeOf(surface: Element): number {
  const stage = surface.closest(".dt-stage");
  const under = stage?.querySelector(".dt-frame-under");
  if (!(stage && under) || getComputedStyle(under).visibility !== "visible") {
    return 0;
  }
  return pixels(getComputedStyle(stage).getPropertyValue("--r"));
}

export function placeOf(surface: HTMLElement): GlowPlace {
  const box = surface.getBoundingClientRect();
  const wedge = wedgeOf(surface);
  const isPageLeft = surface.dataset.side === "right";
  const left = isPageLeft ? wedge : 0;
  return {
    height: box.height / 2,
    left: box.left - left,
    panel: [left, left + box.width],
    radius: pixels(getComputedStyle(surface).borderBottomLeftRadius),
    top: box.top + box.height / 2,
    wedge: isPageLeft ? [wedge, 0] : [0, wedge],
    width: box.width + wedge,
  };
}
