import { describe, expect, it } from "vitest";

import type { Point } from "../../../surface/dock-geometry";
import {
  type FrameBox,
  frameCorners,
  waveCourse,
  waveFrame,
  waveMs,
} from "./wave-motion";
import { WAVE_TUNING } from "./wave-tuning";

const SCREEN = { height: 800, width: 1200 };
const BUTTON = { height: 40, left: 40, top: 100, width: 120 };
const CORNERS: Point[] = [
  { x: 0, y: 0 },
  { x: SCREEN.width, y: 0 },
  { x: 0, y: SCREEN.height },
  { x: SCREEN.width, y: SCREEN.height },
];
const END = waveMs(WAVE_TUNING);

const frameAt = (elapsedMs: number, from = waveCourse(BUTTON, SCREEN)) =>
  waveFrame(elapsedMs, from, WAVE_TUNING);

const farthest = (from: Point) =>
  Math.max(
    ...CORNERS.map((corner) => Math.hypot(corner.x - from.x, corner.y - from.y))
  );

const course = waveCourse(BUTTON, SCREEN);

describe("the wave announcing a recording", () => {
  it("starts around the outline of the stop button", () => {
    const start = frameAt(0);

    expect(start.radius).toBeGreaterThan(BUTTON.height / 2);
    expect(start.spine).toBe(BUTTON.width / 2 - BUTTON.height / 2);
    expect(course.origin).toStrictEqual({ x: 100, y: 120 });
  });

  it("draws in onto the button, pulling the page toward it, before it launches", () => {
    const gathering = frameAt(100);

    expect(gathering.launched).toBeFalsy();
    expect(gathering.radius).toBeLessThan(frameAt(0).radius);
    expect(gathering.sparkle).toBeGreaterThan(0);
    expect(gathering.gravity).toBeGreaterThan(0);
  });

  it("lets go of the page soon after it launches", () => {
    expect(frameAt(500).gravity).toBe(0);
  });

  it("is lit and bends the page while it crosses the screen", () => {
    const crossing = frameAt(300);

    expect(crossing.launched).toBeTruthy();
    expect(crossing.glow).toBeGreaterThan(0.5);
    expect(crossing.energy).toBeGreaterThan(0.5);
  });

  it("becomes round as it leaves the button", () => {
    expect(frameAt(700).spine).toBe(0);
  });
});

describe("the frame's edge as the wave passes", () => {
  it("lights the frame's edge behind its front, then clears it from the button outward", () => {
    const crossing = frameAt(400);
    const clearing = frameAt(800);

    expect(crossing.rim).toBeGreaterThan(0);
    expect(crossing.clearRadius).toBeLessThan(crossing.radius);
    expect(clearing.clearRadius).toBeGreaterThan(crossing.clearRadius);
  });

  it("clears the edge's hairline before its glow", () => {
    const clearing = frameAt(800);

    expect(clearing.hairClearRadius).toBeGreaterThan(clearing.clearRadius);
  });

  it.each([
    { height: 40, left: 1100, top: 20, width: 80 },
    { height: 40, left: 560, top: 740, width: 80 },
  ])("has swept past every corner of the screen, from %o", (button) => {
    const from = waveCourse(button, SCREEN);
    const end = frameAt(END, from);

    expect(end.radius).toBeGreaterThan(farthest(from.origin));
    expect(end.clearRadius).toBeGreaterThan(farthest(from.origin));
  });

  it("has gone dark once it ends", () => {
    const end = frameAt(END);

    expect(end.glow).toBe(0);
    expect(end.energy).toBe(0);
    expect(end.rim).toBe(0);
  });
});

describe("the corners of the page the edge lights", () => {
  const RADIUS = 28;
  const corners = (frame: FrameBox) => frameCorners(frame, SCREEN, RADIUS);
  const whole = { bottom: SCREEN.height, left: 0, right: SCREEN.width, top: 0 };

  it("keeps the screen's own corners square when nothing is pinned", () => {
    expect(corners(whole)).toStrictEqual({
      bottomLeft: 0,
      bottomRight: 0,
      topLeft: 0,
      topRight: 0,
    });
  });

  it("rounds only the corners beside a panel pinned on the right", () => {
    expect(corners({ ...whole, right: SCREEN.width - 420 })).toStrictEqual({
      bottomLeft: 0,
      bottomRight: RADIUS,
      topLeft: 0,
      topRight: RADIUS,
    });
  });

  it("rounds only the corners beside a panel pinned on the left", () => {
    expect(corners({ ...whole, left: 420 })).toStrictEqual({
      bottomLeft: RADIUS,
      bottomRight: 0,
      topLeft: RADIUS,
      topRight: 0,
    });
  });

  it("rounds only the corners above the sheet on a narrow screen", () => {
    expect(corners({ ...whole, bottom: SCREEN.height - 300 })).toStrictEqual({
      bottomLeft: RADIUS,
      bottomRight: RADIUS,
      topLeft: 0,
      topRight: 0,
    });
  });
});
