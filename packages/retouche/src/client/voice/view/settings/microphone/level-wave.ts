import { REDUCED_MOTION } from "../../../../styles/tokens";
import { SPEECH_LEVEL } from "../../../record/speech/speech-source";

const SAMPLE_MS = 70;
const BAR_PX = 3;
const STEP_PX = 6;
const LEAST_PX = 3;
const TRAIL = 0.45;
const QUIET_ALPHA = 0.28;

interface Frame {
  context: CanvasRenderingContext2D;
  height: number;
  width: number;
}

function fitted(canvas: HTMLCanvasElement): Frame | null {
  const context = canvas.getContext("2d");
  if (!context) {
    return null;
  }
  const scale = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * scale)) {
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = getComputedStyle(canvas).color;
  return { context, height, width };
}

function drawBar(frame: Frame, x: number, level: number): void {
  const { context, height, width } = frame;
  const loud = Math.min(1, level / SPEECH_LEVEL);
  const trail = Math.min(1, x / (width * TRAIL));
  const size = Math.max(LEAST_PX, level * (height - 2));
  context.globalAlpha = (QUIET_ALPHA + (1 - QUIET_ALPHA) * loud) * trail;
  context.beginPath();
  context.roundRect(x, (height - size) / 2, BAR_PX, size, BAR_PX / 2);
  context.fill();
}

function bell(index: number, count: number): number {
  const from = (index / Math.max(1, count - 1)) * 2 - 1;
  return Math.exp(-from * from * 2.5);
}

export function playLevelWave(
  canvas: HTMLCanvasElement,
  read: () => number
): () => void {
  const isStill = window.matchMedia(REDUCED_MOTION).matches;
  const levels: number[] = [];
  let sampledAt = performance.now();
  let request = 0;
  const tick = (now: number) => {
    request = requestAnimationFrame(tick);
    const level = read();
    if (now - sampledAt >= SAMPLE_MS) {
      levels.unshift(level);
      sampledAt = now;
    }
    const frame = fitted(canvas);
    if (!frame) {
      return;
    }
    const count = Math.ceil(frame.width / STEP_PX) + 1;
    levels.length = Math.min(levels.length, count);
    const slide = isStill ? 0 : ((now - sampledAt) / SAMPLE_MS) * STEP_PX;
    for (let index = 0; index < count; index++) {
      const x = frame.width - BAR_PX - index * STEP_PX - slide;
      const shown = isStill ? level * bell(index, count) : levels[index];
      drawBar(frame, x, shown ?? 0);
    }
  };
  request = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(request);
  };
}
