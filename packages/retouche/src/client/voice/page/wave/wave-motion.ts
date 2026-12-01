import type { Point, Viewport } from "../../../surface/dock-geometry";
import type { WaveTuning } from "./wave-tuning";

type Ease = (progress: number) => number;

export interface WaveCourse {
  origin: Point;
  reach: number;
}

export interface FrameBox {
  bottom: number;
  left: number;
  right: number;
  top: number;
}

export interface FrameCorners {
  bottomLeft: number;
  bottomRight: number;
  topLeft: number;
  topRight: number;
}

export interface WaveFrame {
  clearRadius: number;
  energy: number;
  glow: number;
  hairClearRadius: number;
  radius: number;
  rim: number;
  swell: number;
  time: number;
}

const EDGE_MARGIN = 60;
const OVERSHOOT = 100;

const clamped = (value: number) => Math.min(Math.max(value, 0), 1);

const bezierAt = (t: number, a: number, b: number) =>
  3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;

function cubicBezier(x1: number, y1: number, x2: number): Ease {
  return (progress) => {
    if (progress <= 0 || progress >= 1) {
      return clamped(progress);
    }
    let low = 0;
    let high = 1;
    for (let step = 0; step < 24; step++) {
      const middle = (low + high) / 2;
      if (bezierAt(middle, x1, x2) < progress) {
        low = middle;
      } else {
        high = middle;
      }
    }
    return bezierAt((low + high) / 2, y1, 1);
  };
}

const TRAVEL_EASE = cubicBezier(0.22, 1, 0.36);
const CLEAR_EASE = cubicBezier(0.42, 0, 0.58);

export function smoothstep(from: number, to: number, value: number): number {
  const t = clamped((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export const waveMs = (tuning: WaveTuning): number =>
  1000 *
  Math.max(
    tuning.travel * 0.6,
    tuning.linger + tuning.rimFade,
    tuning.linger + tuning.hairlineLinger + tuning.hairlineFade
  );

export function waveCourse(origin: Point, screen: Viewport): WaveCourse {
  const farX = Math.max(origin.x, screen.width - origin.x);
  const farY = Math.max(origin.y, screen.height - origin.y);
  return { origin, reach: Math.hypot(farX, farY) };
}

export function frameCorners(
  frame: FrameBox,
  screen: Viewport,
  radius: number
): FrameCorners {
  const left = frame.left > 0.5;
  const top = frame.top > 0.5;
  const right = frame.right < screen.width - 0.5;
  const bottom = frame.bottom < screen.height - 0.5;
  const rounded = (isBeside: boolean) => (isBeside ? radius : 0);
  return {
    bottomLeft: rounded(bottom || left),
    bottomRight: rounded(bottom || right),
    topLeft: rounded(top || left),
    topRight: rounded(top || right),
  };
}

function clearing(course: WaveCourse, tuning: WaveTuning) {
  const from = -tuning.rimSoftness;
  const to = course.reach + tuning.rimSoftness + tuning.swell;
  return (progress: number) => from + (to - from) * CLEAR_EASE(progress);
}

export function waveFrame(
  elapsedMs: number,
  course: WaveCourse,
  tuning: WaveTuning
): WaveFrame {
  const total = waveMs(tuning) / 1000;
  const time = Math.min(Math.max(elapsedMs / 1000, 0), total);
  const travel = clamped(time / tuning.travel);
  const swept = TRAVEL_EASE(travel);
  const fading = 1 - smoothstep(0.2, 0.55, travel);
  const far = course.reach + tuning.swell + EDGE_MARGIN + OVERSHOOT;
  const clearAt = clearing(course, tuning);
  const lingered = time - tuning.linger;
  return {
    clearRadius: clearAt(lingered / tuning.rimFade),
    energy: smoothstep(0, 0.05, travel) * fading,
    glow: smoothstep(0, 0.07, travel) * fading,
    hairClearRadius: clearAt(
      (lingered - tuning.hairlineLinger) / tuning.hairlineFade
    ),
    radius: far * swept,
    rim:
      tuning.rimStrength *
      smoothstep(0, 0.1, swept) *
      (1 - smoothstep(0.9, 1, time / total)),
    swell: tuning.swell * smoothstep(0, 0.3, swept),
    time,
  };
}
