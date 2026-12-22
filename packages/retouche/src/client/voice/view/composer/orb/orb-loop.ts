import { REDUCED_MOTION } from "../../../../styles/tokens";
import { tonesOf } from "../../../page/wave/play-wave";
import { createOrbRenderer, type OrbPose } from "./orb-gl";

// The ball turns on a spring with a little give, so it carries weight: it settles in about a third of a second.
const STIFFNESS = 260;
const DAMPING = 24;
const LONGEST_STEP_MS = 64;
// Its front turns at most this far, as the sine of the angle: about 30°, before the glyph on it nears the edge.
const WIDEST_TURN = 0.5;
// The further the cursor, the further the ball turns: this many pixels from its center take it about two thirds of
// the way, and the turn keeps growing toward the widest as the cursor moves away.
const TURN_REACH_PX = 120;
// The cursor counts as half near this many pixels from the ball's edge.
const HALF_NEAR_PX = 120;
const SETTLED = 0.0005;

const AXES = ["near", "x", "y"] as const;
const RESTING: OrbPose = { near: 0, x: 0, y: 0 };

interface Motion {
  pose: OrbPose;
  speed: OrbPose;
}

function aimedAt(orb: Element, { clientX, clientY }: PointerEvent): OrbPose {
  const box = orb.getBoundingClientRect();
  const radius = box.width / 2;
  const dx = (clientX - box.left - radius) / radius;
  const dy = (box.top + radius - clientY) / radius;
  const away = Math.hypot(dx, dy);
  if (away === 0) {
    return { near: 1, x: 0, y: 0 };
  }
  const gap = Math.max(away - 1, 0) * radius;
  const near = 1 / (1 + (gap / HALF_NEAR_PX) ** 2);
  const turn =
    (WIDEST_TURN * (1 - Math.exp((-away * radius) / TURN_REACH_PX))) / away;
  return { near, x: dx * turn, y: dy * turn };
}

function sized(canvas: HTMLCanvasElement) {
  const side = Math.round(canvas.clientWidth * devicePixelRatio);
  if (side > 0 && canvas.width !== side) {
    canvas.width = side;
    canvas.height = side;
  }
}

function sprung({ pose, speed }: Motion, aim: OrbPose, seconds: number) {
  const next: Motion = { pose: { ...pose }, speed: { ...speed } };
  for (const axis of AXES) {
    const pull = (aim[axis] - pose[axis]) * STIFFNESS - speed[axis] * DAMPING;
    next.speed[axis] = speed[axis] + pull * seconds;
    next.pose[axis] = pose[axis] + next.speed[axis] * seconds;
  }
  return next;
}

function hasSettled({ pose, speed }: Motion, aim: OrbPose) {
  return AXES.every(
    (axis) =>
      Math.abs(aim[axis] - pose[axis]) <= SETTLED &&
      Math.abs(speed[axis]) <= SETTLED * 10
  );
}

// Reports where the ball should face as the cursor moves; under reduced motion it never moves.
function followPointer(orb: Element, aimAt: (aim: OrbPose) => void) {
  if (matchMedia(REDUCED_MOTION).matches) {
    return null;
  }
  const follow = (event: PointerEvent) => {
    aimAt(aimedAt(orb, event));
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

// The host carries the pose, so the glyph printed on the ball's front can turn with it.
function posed(host: HTMLElement, { near, x, y }: OrbPose) {
  host.style.setProperty("--orb-face-x", x.toFixed(4));
  host.style.setProperty("--orb-face-y", y.toFixed(4));
  host.style.setProperty(
    "--orb-face-z",
    Math.sqrt(Math.max(1 - x * x - y * y, 0)).toFixed(4)
  );
  host.style.setProperty("--orb-near", near.toFixed(4));
}

// Draws the orb, turning it toward the cursor.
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
  let motion: Motion = { pose: RESTING, speed: RESTING };
  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    const step = Math.min(now - last, LONGEST_STEP_MS);
    last = now;
    motion = sprung(motion, aim, step / 1000);
    sized(canvas);
    const status = renderer.draw(motion.pose);
    host.dataset.drawn = String(status === "ready");
    posed(host, motion.pose);
    const isMoving = status === "ready" && !hasSettled(motion, aim);
    frame =
      status === "compiling" || isMoving ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame === 0) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const unfollow = followPointer(host, (next) => {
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
