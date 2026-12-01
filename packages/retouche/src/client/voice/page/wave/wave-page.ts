import { REDUCED_MOTION } from "../../../styles/tokens";
import type { Point, Viewport } from "../../../surface/dock-geometry";
import { renderViewport } from "../../record/screens/snapdom-capture";
import type { PageView } from "./gl/wave-gl";
import { type Movers, trackMovers } from "./movers/wave-movers";

export interface PageShot {
  page: HTMLCanvasElement | null;
  scroll: Point;
}

export interface PageTake {
  movers: Movers;
  shot: Promise<PageShot>;
}

const PRIMED_MS = 3000;

let primed: { expiry: number; take: PageTake } | null = null;

async function shotOf(movers: Movers): Promise<PageShot> {
  const scroll = { x: scrollX, y: scrollY };
  const page = await renderViewport({
    dpr: 1,
    isYielding: true,
    skip: movers.isMoving,
  });
  return { page, scroll };
}

function takeOf(screen: Viewport): PageTake {
  const movers = trackMovers(screen);
  return { movers, shot: shotOf(movers) };
}

function dropPrimed() {
  if (primed) {
    window.clearTimeout(primed.expiry);
    primed.take.movers.stop();
    primed = null;
  }
}

export function primeWave(): void {
  if (
    primed ||
    !("WebGL2RenderingContext" in window) ||
    matchMedia(REDUCED_MOTION).matches
  ) {
    return;
  }
  primed = {
    expiry: window.setTimeout(dropPrimed, PRIMED_MS),
    take: takeOf({ height: innerHeight, width: innerWidth }),
  };
}

export function pageTake(screen: Viewport): PageTake {
  if (!primed) {
    return takeOf(screen);
  }
  const { expiry, take } = primed;
  window.clearTimeout(expiry);
  primed = null;
  return take;
}

export function pageView(shot: PageShot | null): PageView {
  return {
    mix: shot?.page ? 1 : 0,
    shift: shot
      ? { x: scrollX - shot.scroll.x, y: scrollY - shot.scroll.y }
      : { x: 0, y: 0 },
  };
}
