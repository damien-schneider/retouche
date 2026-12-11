import { REDUCED_MOTION } from "../../../../styles/tokens";
import { tonesOf } from "../../../page/wave/play-wave";
import { createOrbRenderer, type OrbLight } from "./orb-gl";

const FOLLOW_MS = 110;
const LONGEST_STEP_MS = 64;
// How far the cursor has to be for the light to swing halfway toward it.
const HALF_PULL_PX = 110;
// The ball brightens as the cursor comes within this many pixels of its edge.
const NEAR_PX = 140;
const SETTLED = 0.0005;

const RESTING: OrbLight = { near: 0, x: 0, y: 0 };

function aimedAt(ball: Element, { clientX, clientY }: PointerEvent): OrbLight {
  const box = ball.getBoundingClientRect();
  const dx = clientX - (box.left + box.width / 2);
  const dy = box.top + box.height / 2 - clientY;
  const distance = Math.hypot(dx, dy) || 1;
  const pull = distance / (distance + HALF_PULL_PX);
  const gap = Math.max(distance - box.width / 2, 0);
  return {
    near: Math.max(1 - gap / NEAR_PX, 0),
    x: (dx / distance) * pull,
    y: (dy / distance) * pull,
  };
}

function sized(canvas: HTMLCanvasElement) {
  const side = Math.round(canvas.clientWidth * devicePixelRatio);
  if (side > 0 && canvas.width !== side) {
    canvas.width = side;
    canvas.height = side;
  }
}

function eased(light: OrbLight, aim: OrbLight, ease: number): OrbLight {
  return {
    near: light.near + (aim.near - light.near) * ease,
    x: light.x + (aim.x - light.x) * ease,
    y: light.y + (aim.y - light.y) * ease,
  };
}

function hasArrived(light: OrbLight, aim: OrbLight) {
  const gap =
    Math.abs(aim.x - light.x) +
    Math.abs(aim.y - light.y) +
    Math.abs(aim.near - light.near);
  return gap <= SETTLED;
}

// Reports where the light should aim as the cursor moves; under reduced motion it never moves.
function followPointer(ball: Element, aimAt: (aim: OrbLight) => void) {
  if (matchMedia(REDUCED_MOTION).matches) {
    return null;
  }
  const follow = (event: PointerEvent) => {
    aimAt(aimedAt(ball, event));
  };
  const rest = () => {
    aimAt(RESTING);
  };
  window.addEventListener("pointermove", follow, { passive: true });
  document.documentElement.addEventListener("pointerleave", rest);
  return () => {
    window.removeEventListener("pointermove", follow);
    document.documentElement.removeEventListener("pointerleave", rest);
  };
}

// Draws the orb, easing its light toward the cursor; the host carries the tilt so the glyph can lean with it.
export function startOrb(
  canvas: HTMLCanvasElement,
  host: HTMLElement
): (() => void) | null {
  const tones = tonesOf(canvas);
  const renderer = tones ? createOrbRenderer(canvas, tones.red) : null;
  if (!renderer) {
    return null;
  }
  let aim = RESTING;
  let light = RESTING;
  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const step = Math.min(now - last, LONGEST_STEP_MS);
    last = now;
    light = eased(light, aim, 1 - Math.exp(-step / FOLLOW_MS));
    sized(canvas);
    const status = renderer.draw(light);
    host.dataset.drawn = String(status === "ready");
    host.style.setProperty("--orb-tilt-x", light.x.toFixed(4));
    host.style.setProperty("--orb-tilt-y", light.y.toFixed(4));
    const isMoving = status === "ready" && !hasArrived(light, aim);
    frame =
      status === "compiling" || isMoving ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame === 0) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const unfollow = followPointer(canvas, (next) => {
    aim = next;
    wake();
  });
  wake();
  return () => {
    cancelAnimationFrame(frame);
    unfollow?.();
    renderer.dispose();
  };
}
