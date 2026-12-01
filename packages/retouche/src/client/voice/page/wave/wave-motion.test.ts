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
const PRESS = { x: 100, y: 120 };
const CORNERS: Point[] = [
  { x: 0, y: 0 },
  { x: SCREEN.width, y: 0 },
  { x: 0, y: SCREEN.height },
  { x: SCREEN.width, y: SCREEN.height },
];
const END = waveMs(WAVE_TUNING);

const frameAt = (elapsedMs: number, from = waveCourse(PRESS, SCREEN)) =>
  waveFrame(elapsedMs, from, WAVE_TUNING);

const farthest = (from: Point) =>
  Math.max(
    ...CORNERS.map((corner) => Math.hypot(corner.x - from.x, corner.y - from.y))
  );

describe("the wave announcing a recording", () => {
  it("starts as a point where the developer pressed", () => {
    expect(frameAt(0).radius).toBe(0);
    expect(waveCourse(PRESS, SCREEN).origin).toStrictEqual(PRESS);
  });

  it("grows outward from its first frame", () => {
    expect(frameAt(16).radius).toBeGreaterThan(0);
    expect(frameAt(100).radius).toBeGreaterThan(frameAt(16).radius);
  });

  it("is lit and bends the page while it crosses the screen", () => {
    const crossing = frameAt(160);

    expect(crossing.glow).toBeGreaterThan(0.5);
    expect(crossing.energy).toBeGreaterThan(0.5);
  });
});

describe("the frame's edge as the wave passes", () => {
  it("lights the frame's edge behind its front, then clears it from where it started", () => {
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
    { x: 1140, y: 40 },
    { x: 600, y: 760 },
  ])("has swept past every corner of the screen, from %o", (press) => {
    const from = waveCourse(press, SCREEN);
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
