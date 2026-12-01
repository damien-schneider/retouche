import type { Point, Viewport } from "../../../surface/dock-geometry";
import { renderViewport } from "../../record/screens/snapdom-capture";
import {
  createWaveRenderer,
  type PageView,
  type WaveRenderer,
} from "./gl/wave-gl";
import type { WaveTones } from "./gl/wave-palette";
import { type Movers, trackMovers } from "./movers/wave-movers";
import {
  type FrameBox,
  frameCorners,
  waveCourse,
  waveFrame,
  waveMs,
} from "./wave-motion";
import type { WaveTuning } from "./wave-tuning";

export interface WaveOptions {
  onEnd: () => void;
  kept: () => Element[];
  origin: () => Point;
  speed: number;
  tuning: WaveTuning;
}

export interface ArmedWave {
  launch: () => void;
  stop: () => void;
}

interface PageCapture {
  arrivedAt: number;
  scroll: Point;
}

interface PageState {
  capture: PageCapture | null;
  isOver: boolean;
}

const MAX_PIXELS = 1_600_000;
const PAGE_WAIT_MS = 400;
const PAGE_FADE_MS = 150;

export function tonesOf(canvas: HTMLCanvasElement): WaveTones | null {
  const style = getComputedStyle(canvas);
  const [red, green, blue] = (style.color.match(/[\d.]+/g) ?? []).map(Number);
  if (red === undefined || green === undefined || blue === undefined) {
    return null;
  }
  return {
    isDark: style.colorScheme.includes("dark"),
    red: [red / 255, green / 255, blue / 255],
  };
}

function fitCanvas(canvas: HTMLCanvasElement, screen: Viewport) {
  const fit = Math.sqrt(MAX_PIXELS / (screen.width * screen.height));
  canvas.width = Math.round(screen.width * Math.min(devicePixelRatio, fit));
  canvas.height = Math.round((screen.height * canvas.width) / screen.width);
  return canvas.width / screen.width;
}

function pageFrame(screen: Viewport): FrameBox {
  const root = getComputedStyle(document.documentElement);
  const margin = (side: string) =>
    Number.parseFloat(root.getPropertyValue(`margin-${side}`)) || 0;
  return {
    bottom: screen.height - margin("bottom"),
    left: margin("left"),
    right: screen.width - margin("right"),
    top: margin("top"),
  };
}

async function capturePage(
  renderer: WaveRenderer,
  movers: Movers,
  state: PageState
) {
  const scroll = { x: scrollX, y: scrollY };
  const page = await renderViewport({
    dpr: 1,
    isYielding: true,
    skip: movers.isMoving,
  });
  if (page && !state.isOver) {
    renderer.showPage(page);
    state.capture = { arrivedAt: performance.now(), scroll };
  }
}

function pageView(state: PageState, now: number): PageView {
  const { capture } = state;
  if (!capture) {
    return { mix: 0, shift: { x: 0, y: 0 } };
  }
  return {
    mix: Math.min((now - capture.arrivedAt) / PAGE_FADE_MS, 1),
    shift: {
      x: scrollX - capture.scroll.x,
      y: scrollY - capture.scroll.y,
    },
  };
}

function keptHoles(kept: Element[], movers: Movers, into: Float32Array) {
  let count = 0;
  for (const element of kept) {
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.height > 0) {
      into.set([box.left, box.top, box.right, box.bottom], count * 4);
      count += 1;
    }
  }
  return count + movers.holes(into.subarray(count * 4));
}

interface Stage {
  canvas: HTMLCanvasElement;
  movers: Movers;
  page: PageState;
  renderer: WaveRenderer;
  scale: number;
  screen: Viewport;
}

function staged(canvas: HTMLCanvasElement, tuning: WaveTuning): Stage | null {
  const tones = tonesOf(canvas);
  const renderer = tones ? createWaveRenderer(canvas, { tones, tuning }) : null;
  if (!renderer) {
    return null;
  }
  const screen = { height: canvas.clientHeight, width: canvas.clientWidth };
  const stage = {
    canvas,
    movers: trackMovers(screen),
    page: { capture: null, isOver: false },
    renderer,
    scale: fitCanvas(canvas, screen),
    screen,
  };
  void capturePage(renderer, stage.movers, stage.page);
  return stage;
}

function loop(stage: Stage, options: WaveOptions) {
  const { movers, page, renderer, scale, screen } = stage;
  const course = waveCourse(options.origin(), screen);
  const frameBox = pageFrame(screen);
  const corners = frameCorners(frameBox, screen, options.tuning.cornerRadius);
  const launchedAt = performance.now();
  const total = waveMs(options.tuning);
  let startedAt: number | null = null;
  let request = 0;
  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const readiness = renderer.readiness();
    if (readiness === "failed") {
      cancelAnimationFrame(request);
      options.onEnd();
      return;
    }
    const isEarly = !page.capture && now - launchedAt < PAGE_WAIT_MS;
    if (startedAt === null && (readiness === "compiling" || isEarly)) {
      return;
    }
    startedAt ??= now;
    const elapsed = (now - startedAt) * options.speed;
    if (elapsed >= total) {
      cancelAnimationFrame(request);
      options.onEnd();
      return;
    }
    renderer.draw({
      corners,
      course,
      frame: waveFrame(elapsed, course, options.tuning),
      frameBox,
      holes: (into) => keptHoles(options.kept(), movers, into),
      page: pageView(page, now),
      scale,
      screen,
    });
  };
  request = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(request);
  };
}

export function armWave(
  canvas: HTMLCanvasElement,
  options: WaveOptions
): ArmedWave {
  let stage: Stage | null | undefined;
  let stopLoop: (() => void) | undefined;
  let isStopped = false;
  const prepare = () => {
    stage ??= staged(canvas, options.tuning);
    return stage;
  };
  const timer = setTimeout(() => {
    prepare();
  }, 0);
  return {
    launch: () => {
      clearTimeout(timer);
      if (isStopped || stopLoop) {
        return;
      }
      const ready = prepare();
      if (ready) {
        stopLoop = loop(ready, options);
      } else {
        options.onEnd();
      }
    },
    stop: () => {
      clearTimeout(timer);
      isStopped = true;
      stopLoop?.();
      if (stage) {
        stage.page.isOver = true;
        stage.movers.stop();
        stage.renderer.dispose();
      }
    },
  };
}
