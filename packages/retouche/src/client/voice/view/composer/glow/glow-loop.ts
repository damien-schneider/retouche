import { tonesOf } from "../../../page/wave/play-wave";
import type { VoiceFeed, VoiceLive } from "../../../voice";
import { createGlowRenderer } from "./glow-gl";
import { type GlowPlace, placeOf } from "./glow-place";

/** All the glow needs of a voice, so that the desktop app can light it with its own. */
export interface LevelFeed {
  read: () => Pick<VoiceLive, "level">;
  subscribe: VoiceFeed["subscribe"];
}

export interface GlowLoop {
  stop: () => void;
  turn: (isOn: boolean) => void;
}

const FADE_IN_MS = 300;
const FADE_OUT_MS = 200;
const LEVEL_MS = 90;
const SWELL_MS = 420;
const LONGEST_STEP_MS = 64;

interface GlowParts {
  anchor: HTMLElement;
  feed: LevelFeed;
  surface: HTMLElement;
}

function laid(canvas: HTMLCanvasElement, surface: HTMLElement): GlowPlace {
  const place = placeOf(surface);
  const { style } = canvas;
  style.left = `${place.left}px`;
  style.top = `${place.top}px`;
  style.width = `${place.width}px`;
  style.height = `${place.height}px`;
  const width = Math.round(place.width * devicePixelRatio);
  const height = Math.round(place.height * devicePixelRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  return place;
}

const toward = (from: number, to: number, step: number) =>
  to > from ? Math.min(to, from + step) : Math.max(to, from - step);

const eased = (from: number, to: number, step: number) =>
  from + (to - from) * (1 - Math.exp(-step / LEVEL_MS));

export function startGlow(
  canvas: HTMLCanvasElement,
  { anchor, feed, surface }: GlowParts
): GlowLoop | null {
  const tones = tonesOf(canvas);
  const renderer = tones ? createGlowRenderer(canvas, tones) : null;
  if (!renderer) {
    return null;
  }
  const born = performance.now();
  let isOn = false;
  let on = 0;
  let level = 0;
  let swellFrom = Number.NEGATIVE_INFINITY;
  let last = born;
  let frame = 0;
  const tick = (now: number) => {
    const step = Math.min(now - last, LONGEST_STEP_MS);
    last = now;
    on = toward(on, isOn ? 1 : 0, step / (isOn ? FADE_IN_MS : FADE_OUT_MS));
    level = eased(level, isOn ? feed.read().level : 0, step);
    const place = laid(canvas, surface);
    const status = renderer.draw({
      level: Math.max(level, Math.exp(-(now - swellFrom) / SWELL_MS)),
      on,
      place,
      time: (now - born) / 1000,
    });
    anchor.dataset.drawn = String(status === "ready");
    const isLive = (isOn || on > 0) && status !== "failed";
    frame = isLive ? requestAnimationFrame(tick) : 0;
  };
  return {
    stop: () => {
      cancelAnimationFrame(frame);
      renderer.dispose();
    },
    turn: (next) => {
      if (next && on === 0) {
        swellFrom = performance.now();
      }
      isOn = next;
      if (frame === 0) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
  };
}
