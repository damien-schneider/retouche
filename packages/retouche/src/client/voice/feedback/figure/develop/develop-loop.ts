import { REDUCED_MOTION } from "../../../../styles/tokens";
import { tonesOf } from "../../../page/wave/play-wave";
import type { FigureFocus } from "../figure-geometry";
import { createDevelopRenderer, type DevelopRenderer } from "./develop-gl";

// "drawn": the canvas already shows the finished screenshot, so it swaps in without a fade.
export type DevelopEnd = "drawn" | "fade" | "plain";

export interface DevelopShot {
  focus: FigureFocus;
  url: string;
}

interface DevelopRun {
  frame: number;
  isOver: boolean;
  onEnd: (end: DevelopEnd) => void;
  renderer: DevelopRenderer | null;
}

const DEVELOP_MS = 900;

const canDevelop = () =>
  "WebGL2RenderingContext" in window &&
  typeof IntersectionObserver !== "undefined" &&
  !matchMedia(REDUCED_MOTION).matches;

function halt(run: DevelopRun): void {
  run.isOver = true;
  cancelAnimationFrame(run.frame);
  run.renderer?.dispose();
  run.renderer = null;
}

function end(run: DevelopRun, how: DevelopEnd): void {
  if (!run.isOver) {
    halt(run);
    run.onEnd(how);
  }
}

function play(run: DevelopRun, drawing: DevelopRenderer): void {
  let begun: number | null = null;
  const tick = (now: number) => {
    const elapsed = begun === null ? 0 : now - begun;
    const share = Math.min(1, elapsed / DEVELOP_MS);
    const status = drawing.draw({
      progress: 1 - (1 - share) ** 3,
      time: elapsed / 1000,
    });
    begun ??= status === "ready" ? now : null;
    if (status === "failed" || share === 1) {
      end(run, status === "failed" ? "fade" : "drawn");
      return;
    }
    run.frame = requestAnimationFrame(tick);
  };
  run.frame = requestAnimationFrame(tick);
}

async function shotBitmap(
  url: string,
  canvas: HTMLCanvasElement
): Promise<ImageBitmap | null> {
  const { height, width } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * devicePixelRatio);
  canvas.height = Math.round(height * devicePixelRatio);
  try {
    const response = await fetch(url);
    return await createImageBitmap(await response.blob(), {
      imageOrientation: "flipY",
      resizeHeight: canvas.height,
      resizeQuality: "high",
      resizeWidth: canvas.width,
    });
  } catch {
    return null;
  }
}

async function develop(
  run: DevelopRun,
  canvas: HTMLCanvasElement,
  { focus, url }: DevelopShot
): Promise<void> {
  const tones = tonesOf(canvas);
  const image = await shotBitmap(url, canvas);
  if (!run.isOver && image && tones) {
    run.renderer = createDevelopRenderer(canvas, { focus, image, tones });
  }
  image?.close();
  if (run.renderer) {
    play(run, run.renderer);
  } else {
    end(run, "fade");
  }
}

export function developInto(
  canvas: HTMLCanvasElement,
  shot: DevelopShot,
  onEnd: (end: DevelopEnd) => void
): () => void {
  const run: DevelopRun = { frame: 0, isOver: false, onEnd, renderer: null };
  if (!canDevelop()) {
    end(run, "fade");
    return () => {};
  }
  const watcher = new IntersectionObserver(([entry]) => {
    watcher.disconnect();
    if (entry?.isIntersecting === true) {
      void develop(run, canvas, shot);
    } else {
      end(run, "plain");
    }
  });
  watcher.observe(canvas);
  return () => {
    watcher.disconnect();
    halt(run);
  };
}
