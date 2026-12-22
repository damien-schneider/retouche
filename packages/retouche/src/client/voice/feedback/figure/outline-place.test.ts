import { describe, expect, it } from "vitest";

import type { VoiceRect } from "../../../../protocol";
import { planFigure } from "./figure-geometry";
import { focusOf, outlinePlace } from "./outline-place";

const SHOT = { height: 800, width: 1280 };
const GONE = { height: 0, width: 0, x: 0, y: 0 };

function plan(rect: VoiceRect) {
  return planFigure({ moment: { rect }, seed: "f1", shot: SHOT });
}

describe("placing the outline's link over the picture", () => {
  it("keeps it on the picture for an element that runs past the screen", () => {
    const place = outlinePlace(
      plan({ height: 3000, width: 300, x: 900, y: 200 }),
      SHOT
    );

    const top = Number.parseFloat(place?.box.top ?? "");
    const height = Number.parseFloat(place?.box.height ?? "");
    expect(top).toBeGreaterThan(0);
    expect(top + height).toBeCloseTo(100);
    expect(place?.align).toBe("end");
  });

  it.each([
    ["fills the picture", { height: 800, width: 1280, x: 0, y: 0 }],
    ["left the page", GONE],
    ["is scrolled off it", { height: 40, width: 120, x: 460, y: -900 }],
  ])("leaves the whole picture to the zoom when the element %s", (_, rect) => {
    expect(outlinePlace(plan(rect), SHOT)).toBeNull();
  });
});

describe("developing a screenshot", () => {
  it("starts from the middle of the element that was pointed at", () => {
    const figure = plan({ height: 40, width: 160, x: 240, y: 360 });

    expect(focusOf(figure, SHOT)).toStrictEqual({ x: 0.25, y: 0.475 });
  });

  it("starts from the middle of the picture when the element is not on it", () => {
    expect(focusOf(plan(GONE), SHOT)).toStrictEqual({ x: 0.5, y: 0.5 });
  });
});
