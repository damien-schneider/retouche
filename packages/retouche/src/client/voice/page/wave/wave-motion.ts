import type { Point, Viewport } from "../../../surface/dock-geometry";
import type { WaveTuning } from "./wave-tuning";

type Ease = (progress: number) => number;

export interface WaveCourse {
  base: number;
  origin: Point;
  reach: number;
  spine: number;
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
  flying: number;
  glow: number;
  gravity: number;
  hairClearRadius: number;
  launched: boolean;
  radius: number;
  rim: number;
  sparkle: number;
  spine: number;
  swell: number;
  time: number;
}

const EDGE_MARGIN = 60;
const OVERSHOOT = 100;
const GATHER_SHARE = 0.5;
const GRAVITY_RELEASE = 0.22;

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
  (tuning.anticipation +
    Math.max(
      tuning.travel * 0.6,
      tuning.linger + tuning.rimFade,
      tuning.linger + tuning.hairlineLinger + tuning.hairlineFade,
      tuning.particleLife
    ));

export function waveCourse(
  source: Pick<DOMRect, "height" | "left" | "top" | "width">,
  screen: Viewport
): WaveCourse {
  const origin = {
    x: source.left + source.width / 2,
    y: source.top + source.height / 2,
  };
  const base = Math.min(source.width, source.height) / 2;
  const farX = Math.max(origin.x, screen.width - origin.x);
  const farY = Math.max(origin.y, screen.height - origin.y);
  return {
    base,
    origin,
    reach: Math.hypot(farX, farY),
    spine: Math.max(0, source.width / 2 - base),
  };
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
  const from = course.base - tuning.rimSoftness;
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
  const sinceLaunch = time - tuning.anticipation;
  const drawnIn = smoothstep(0, tuning.anticipation, time);
  const travel = clamped(sinceLaunch / tuning.travel);
  const swept = TRAVEL_EASE(travel);
  const fading = 1 - smoothstep(0.2, 0.55, travel);
  const gathered = Math.min(GATHER_SHARE * tuning.gatherGlow, 1);
  const far = course.reach + tuning.swell + EDGE_MARGIN + OVERSHOOT;
  const launched = sinceLaunch > 0;
  const clearAt = clearing(course, tuning);
  const lingered = sinceLaunch - tuning.linger;
  return {
    clearRadius: clearAt(lingered / tuning.rimFade),
    energy: smoothstep(0, 0.05, travel) * fading,
    flying: Math.max(sinceLaunch, 0),
    glow: launched
      ? (gathered + (1 - gathered) * smoothstep(0, 0.07, travel)) * fading
      : gathered * drawnIn,
    gravity:
      tuning.pull * drawnIn * (1 - smoothstep(0, GRAVITY_RELEASE, sinceLaunch)),
    hairClearRadius: clearAt(
      (lingered - tuning.hairlineLinger) / tuning.hairlineFade
    ),
    launched,
    radius: launched
      ? course.base + (far - course.base) * swept
      : course.base + tuning.inhale * (1 - drawnIn),
    rim:
      tuning.rimStrength *
      smoothstep(0, 0.1, swept) *
      (1 - smoothstep(0.9, 1, time / total)),
    sparkle: smoothstep(0, tuning.anticipation * 0.35, time),
    spine: course.spine * (1 - smoothstep(0, 0.45, swept)),
    swell: tuning.swell * smoothstep(0, 0.3, swept),
    time,
  };
}
