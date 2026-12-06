import { describe, expect, it } from "vitest";

import { focusOf, planFigure } from "./figure-geometry";

const SHOT = { height: 800, width: 1280 };

describe("marking an element on its screenshot", () => {
  it("draws no arrow when the element fills the screen", () => {
    const plan = planFigure({
      rect: { height: 800, width: 1280, x: 0, y: 0 },
      seed: "f1",
      shot: SHOT,
    });

    expect(plan.arrow).toBeNull();
  });

  it("keeps the arrow on the screenshot", () => {
    const rect = { height: 20, width: 20, x: 10, y: 10 };
    const { arrow } = planFigure({ rect, seed: "f1", shot: SHOT });

    expect(arrow).not.toBeNull();
    expect(arrow?.x).toBeGreaterThanOrEqual(0);
    expect((arrow?.y ?? 0) + (arrow?.size ?? 0)).toBeLessThanOrEqual(
      SHOT.height
    );
  });

  it("draws the arrow from the roomiest side, outside the element", () => {
    const rect = { height: 40, width: 120, x: 1100, y: 700 };
    const { arrow, outline } = planFigure({ rect, seed: "f1", shot: SHOT });

    expect(arrow).not.toBeNull();
    expect(arrow?.aimX).toBe(1);
    expect(arrow?.aimY).toBe(1);
    expect((arrow?.x ?? 0) + (arrow?.size ?? 0)).toBeLessThanOrEqual(outline.x);
  });

  it("draws the same arrow for the same feedback", () => {
    const rect = { height: 40, width: 120, x: 460, y: 290 };
    expect(planFigure({ rect, seed: "f1", shot: SHOT })).toStrictEqual(
      planFigure({ rect, seed: "f1", shot: SHOT })
    );
  });
});

describe("revealing a screenshot", () => {
  it("starts close on the element that was pointed at", () => {
    const plan = planFigure({
      rect: { height: 40, width: 160, x: 240, y: 360 },
      seed: "f1",
      shot: SHOT,
    });

    expect(focusOf(plan, SHOT)).toStrictEqual({
      scale: 2.2,
      x: "25%",
      y: "47.5%",
    });
  });

  it("barely zooms when the element fills most of the screen", () => {
    const plan = planFigure({
      rect: { height: 700, width: 1200, x: 40, y: 50 },
      seed: "f1",
      shot: SHOT,
    });

    expect(focusOf(plan, SHOT).scale).toBe(1.15);
  });
});
