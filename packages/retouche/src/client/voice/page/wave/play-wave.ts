import { cssPixels } from "../../../css-pixels";
import type { Point, Viewport } from "../../../surface/dock-geometry";
import {
  createWaveRenderer,
  type WaveRenderer,
  type WaveScene,
} from "./gl/wave-gl";
import type { WaveTones } from "./gl/wave-palette";
import type { Movers } from "./movers/wave-movers";
import {
  type FrameBox,
  frameCorners,
  waveCourse,
  waveFrame,
  waveMs,
} from "./wave-motion";
import { type PageShot, pageTake, pageView } from "./wave-page";
import type { WaveTuning } from "./wave-tuning";

interface WaveOptions {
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

interface PageState {
  isOver: boolean;
  shot: PageShot | null;
}

const MAX_PIXELS = 1_600_000;
const READY_WAIT_MS = 500;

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
    cssPixels(root.getPropertyValue(`margin-${side}`));
  return {
    bottom: screen.height - margin("bottom"),
    left: margin("left"),
    right: screen.width - margin("right"),
    top: margin("top"),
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
  isWarm: boolean;
  movers: Movers;
  page: PageState;
  renderer: WaveRenderer;
  scale: number;
  screen: Viewport;
}

async function shown(
  renderer: WaveRenderer,
  shot: Promise<PageShot>,
  page: PageState
) {
  const taken = await shot;
  if (page.isOver) {
    return;
  }
  if (taken.page) {
    renderer.showPage(taken.page);
  }
  page.shot = taken;
}

function staged(canvas: HTMLCanvasElement, tuning: WaveTuning): Stage | null {
  const tones = tonesOf(canvas);
  const renderer = tones ? createWaveRenderer(canvas, { tones, tuning }) : null;
  if (!renderer) {
    return null;
  }
  const screen = { height: canvas.clientHeight, width: canvas.clientWidth };
  const take = pageTake(screen);
  const page: PageState = { isOver: false, shot: null };
  void shown(renderer, take.shot, page);
  return {
    isWarm: false,
    movers: take.movers,
    page,
    renderer,
    scale: fitCanvas(canvas, screen),
    screen,
  };
}

function scenes(stage: Stage, options: WaveOptions) {
  const { movers, page, scale, screen } = stage;
  const course = waveCourse(options.origin(), screen);
  const frameBox = pageFrame(screen);
  const corners = frameCorners(frameBox, screen, options.tuning.cornerRadius);
  return (elapsed: number): WaveScene => ({
    corners,
    course,
    frame: waveFrame(elapsed, course, options.tuning),
    frameBox,
    holes: (into) => keptHoles(options.kept(), movers, into),
    page: pageView(page.shot),
    scale,
    screen,
  });
}

function warmed(stage: Stage, options: WaveOptions): boolean {
  if (stage.isWarm) {
    return true;
  }
  if (stage.renderer.readiness() !== "ready" || stage.page.shot === null) {
    return false;
  }
  stage.renderer.draw(scenes(stage, options)(0));
  stage.isWarm = true;
  return true;
}

function loop(stage: Stage, options: WaveOptions) {
  const sceneAt = scenes(stage, options);
  const launchedAt = performance.now();
  const total = waveMs(options.tuning);
  let startedAt: number | null = null;
  let request = 0;
  const end = () => {
    cancelAnimationFrame(request);
    options.onEnd();
  };
  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    if (stage.renderer.readiness() === "failed") {
      end();
      return;
    }
    if (startedAt === null) {
      const wasWarm = stage.isWarm;
      if (!warmed(stage, options)) {
        if (now - launchedAt > READY_WAIT_MS) {
          end();
        }
        return;
      }
      if (!wasWarm) {
        return;
      }
      startedAt = now;
    }
    const elapsed = (now - startedAt) * options.speed;
    if (elapsed >= total) {
      end();
      return;
    }
    stage.renderer.draw(sceneAt(elapsed));
  };
  request = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(request);
  };
}

function warmUp(stage: Stage, options: WaveOptions) {
  let request = 0;
  const poll = () => {
    const isDone =
      stage.renderer.readiness() === "failed" || warmed(stage, options);
    request = isDone ? 0 : requestAnimationFrame(poll);
  };
  poll();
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
  let stopWarm: (() => void) | undefined;
  let isStopped = false;
  const prepare = () => {
    if (stage === undefined) {
      stage = staged(canvas, options.tuning);
      stopWarm = stage ? warmUp(stage, options) : undefined;
    }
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
      stopWarm?.();
      stopLoop?.();
      if (stage) {
        stage.page.isOver = true;
        stage.movers.stop();
        stage.renderer.dispose();
      }
    },
  };
}
