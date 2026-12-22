import { describe, expect, it } from "vitest";

import type { VoiceRect } from "../../../../protocol";
import { planFigure, thumbCrop } from "./figure-geometry";

const SHOT = { height: 800, width: 1280 };

function plan(rect: VoiceRect) {
  return planFigure({ moment: { rect }, seed: "f1", shot: SHOT });
}

// A link wrapping from the end of one 20px line to the start of the next, 24px lower.
const LINK_END = { height: 20, width: 40, x: 1000, y: 400 };
const LINK_START = { height: 20, width: 160, x: 500, y: 424 };
const WRAPPED_LINK = {
  rect: { height: 44, width: 540, x: 500, y: 400 },
  rects: [LINK_END, LINK_START],
};

function loopCount(path: string): number {
  return path.split("M").length - 1;
}

describe("marking an element on its screenshot", () => {
  it("draws no arrow when the element fills the screen", () => {
    expect(plan({ height: 800, width: 1280, x: 0, y: 0 }).arrow).toBeNull();
  });

  it("keeps the arrow on the screenshot", () => {
    const { arrow } = plan({ height: 20, width: 20, x: 10, y: 10 });

    expect(arrow).not.toBeNull();
    expect(arrow?.x).toBeGreaterThanOrEqual(0);
    expect((arrow?.y ?? 0) + (arrow?.size ?? 0)).toBeLessThanOrEqual(
      SHOT.height
    );
  });

  it("draws the arrow from the roomiest side, outside the element", () => {
    const { arrow, outline } = plan({
      height: 40,
      width: 120,
      x: 1100,
      y: 700,
    });

    expect(arrow).not.toBeNull();
    expect(arrow?.aimX).toBe(1);
    expect(arrow?.aimY).toBe(1);
    expect((arrow?.x ?? 0) + (arrow?.size ?? 0)).toBeLessThanOrEqual(outline.x);
  });

  it("draws the same arrow for the same feedback", () => {
    const rect = { height: 40, width: 120, x: 460, y: 290 };
    expect(plan(rect)).toStrictEqual(plan(rect));
  });

  it("keeps a word's outline within its line", () => {
    const { outline } = plan({ height: 20, width: 40, x: 600, y: 400 });

    expect(outline.y).toBeGreaterThanOrEqual(400 - 10);
    expect(outline.y + outline.height).toBeLessThanOrEqual(420 + 10);
  });
});

describe("marking an element that wraps over lines", () => {
  it("outlines each line of a wrapped link, not the box spanning both", () => {
    const { path } = planFigure({
      moment: WRAPPED_LINK,
      seed: "f1",
      shot: SHOT,
    });

    expect(loopCount(path)).toBe(2);
    expect(loopCount(thumbCrop(WRAPPED_LINK, SHOT).mark)).toBe(2);
  });

  it("outlines lines that overlap as one loop", () => {
    const { path } = planFigure({
      moment: {
        rect: { height: 44, width: 600, x: 100, y: 400 },
        rects: [
          { height: 20, width: 300, x: 400, y: 400 },
          { height: 20, width: 600, x: 100, y: 424 },
        ],
      },
      seed: "f1",
      shot: SHOT,
    });

    expect(loopCount(path)).toBe(1);
  });
});

describe("pointing at an element that wraps over lines", () => {
  it("points the arrow at the link's first line, not the empty box corner", () => {
    const { arrow } = planFigure({
      moment: WRAPPED_LINK,
      seed: "f1",
      shot: SHOT,
    });

    const tip = {
      x: (arrow?.x ?? 0) + (arrow?.size ?? 0),
      y: (arrow?.y ?? 0) + (arrow?.size ?? 0),
    };

    expect(arrow?.aimX).toBe(1);
    expect(arrow?.aimY).toBe(1);
    expect(tip.x).toBeGreaterThan(LINK_START.x + LINK_START.width);
    expect(tip.x).toBeLessThan(LINK_END.x);
    expect(tip.y).toBeLessThan(LINK_END.y);
  });

  it("outlines only the recorded boxes that show on the picture", () => {
    const { outline, path } = planFigure({
      moment: {
        rect: { height: 524, width: 540, x: 500, y: -100 },
        rects: [
          { height: 20, width: 160, x: 500, y: -100 },
          { height: 20, width: 0, x: 1040, y: 400 },
          LINK_END,
        ],
      },
      seed: "f1",
      shot: SHOT,
    });

    expect(loopCount(path)).toBe(1);
    expect(outline.x).toBeGreaterThan(LINK_START.x + LINK_START.width);
    expect(outline.y).toBeGreaterThan(0);
  });
});

describe("marking an element the screenshot does not show", () => {
  it.each([
    ["gone from the page", { height: 0, width: 0, x: 0, y: 0 }],
    ["scrolled below it", { height: 40, width: 120, x: 460, y: 2000 }],
  ])("draws no arrow and no thumbnail mark when it is %s", (_, rect) => {
    expect(plan(rect).arrow).toBeNull();
    expect(thumbCrop({ rect }, SHOT).mark).toBe("");
  });

  it("crops a thumbnail to what shows of an element taller than the screen", () => {
    const { image } = thumbCrop(
      { rect: { height: 6000, width: 300, x: 100, y: -200 } },
      SHOT
    );

    expect(Number.parseFloat(image.width)).toBeGreaterThan(100);
  });
});
