import type { Point, Viewport } from "../../../../surface/dock-geometry";
import { HOLE_COUNT } from "../movers/wave-movers";
import type {
  FrameBox,
  FrameCorners,
  WaveCourse,
  WaveFrame,
} from "../wave-motion";
import { LUMP_COUNT, lumpsAt, SPARK_COUNT, sparksAt } from "../wave-sparks";
import type { WaveTuning } from "../wave-tuning";
import { type Blur, createBlur } from "./wave-blur";
import { paletteOf, type WaveTones } from "./wave-palette";
import {
  type Level,
  linking,
  type Readiness,
  settled,
  sharpLevel,
} from "./wave-program";
import { BLUR_FRAGMENT, WAVE_FRAGMENT } from "./wave-shader";

export interface PageView {
  mix: number;
  shift: Point;
}

export interface WaveScene {
  corners: FrameCorners;
  course: WaveCourse;
  frame: WaveFrame;
  frameBox: FrameBox;
  holes: (into: Float32Array) => number;
  page: PageView;
  scale: number;
  screen: Viewport;
}

export interface WaveRenderer {
  dispose: () => void;
  draw: (scene: WaveScene) => void;
  readiness: () => Readiness;
  showPage: (source: HTMLCanvasElement) => void;
}

interface Setup {
  tones: WaveTones;
  tuning: WaveTuning;
}

type Locate = (name: string) => WebGLUniformLocation | null;

const CONTEXT: WebGLContextAttributes = {
  antialias: false,
  depth: false,
  powerPreference: "low-power",
  premultipliedAlpha: true,
  stencil: false,
};
const QUAD = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
const SPARKS = new Float32Array(SPARK_COUNT * 4);
const LUMPS = new Float32Array(LUMP_COUNT * 3);
const HOLES = new Float32Array(HOLE_COUNT * 4);
const SAMPLERS = ["uSharp", "uNear", "uFar"] as const;

function bound(gl: WebGL2RenderingContext) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return buffer;
}

function tune(
  gl: WebGL2RenderingContext,
  at: Locate,
  { tones, tuning }: Setup
) {
  const palette = paletteOf(tones);
  gl.uniform3fv(at("uPalette"), palette.stops);
  gl.uniform3fv(at("uAhead"), palette.ahead);
  gl.uniform3fv(at("uBehind"), palette.behind);
  gl.uniform3fv(at("uCore"), palette.core);
  gl.uniform3fv(at("uCoreRgb"), palette.coreRgb);
  const values = {
    uAberration: tuning.aberration,
    uAmplitude: tuning.amplitude,
    uBlur: tuning.blur,
    uBlurAhead: tuning.blurAhead,
    uBlurBehind: tuning.blurBehind,
    uHairO: tuning.hairlineOpacity,
    uHairW: tuning.hairlineWidth,
    uHairWhite: tuning.hairlineWhite,
    uLead: tuning.lead,
    uLensWidth: tuning.lensWidth,
    uNearBlur: tuning.nearBlur,
    uPulse: tuning.rimPulse,
    uRimSoftness: tuning.rimSoftness,
    uRimWidth: tuning.rimWidth,
    uStrength: tuning.strength,
    uTail: tuning.tail,
    uUneven: tuning.rimUnevenness,
  } satisfies Record<string, number>;
  for (const [name, value] of Object.entries(values)) {
    gl.uniform1f(at(name), value);
  }
  for (const [unit, name] of SAMPLERS.entries()) {
    gl.uniform1i(at(name), unit);
  }
}

function setFrame(gl: WebGL2RenderingContext, at: Locate, scene: WaveScene) {
  const { corners, course, frame, frameBox, page, scale, screen } = scene;
  gl.uniform2f(at("uSize"), screen.width, screen.height);
  gl.uniform4f(
    at("uCorners"),
    corners.topRight,
    corners.bottomRight,
    corners.bottomLeft,
    corners.topLeft
  );
  gl.uniform1f(at("uScale"), scale);
  gl.uniform4f(
    at("uFrame"),
    frameBox.left,
    frameBox.top,
    frameBox.right,
    frameBox.bottom
  );
  gl.uniform2f(at("uOrigin"), course.origin.x, course.origin.y);
  gl.uniform2f(at("uShift"), page.shift.x, page.shift.y);
  const values = {
    uClear: frame.clearRadius,
    uEnergy: frame.energy,
    uGlow: frame.glow,
    uGravity: frame.gravity,
    uHairClear: frame.hairClearRadius,
    uPageMix: page.mix,
    uRadius: frame.radius,
    uRim: frame.rim,
    uSpine: frame.spine,
    uSwell: frame.swell,
    uTime: frame.time,
  } satisfies Record<string, number>;
  for (const [name, value] of Object.entries(values)) {
    gl.uniform1f(at(name), value);
  }
}

function setPoints(
  gl: WebGL2RenderingContext,
  at: Locate,
  { scene, tuning }: { scene: WaveScene; tuning: WaveTuning }
) {
  const { course, frame, frameBox } = scene;
  const size = {
    height: frameBox.bottom - frameBox.top,
    width: frameBox.right - frameBox.left,
  };
  const time = frame.time;
  gl.uniform3fv(at("uLumps"), lumpsAt({ size, time }, tuning.rimPulse, LUMPS));
  gl.uniform4fv(at("uSparks"), sparksAt({ course, frame, tuning }, SPARKS));
  gl.uniform1i(at("uHoleCount"), scene.holes(HOLES));
  gl.uniform4fv(at("uHoles"), HOLES);
}

function pageLevels(blur: Blur, sharp: Level, tuning: WaveTuning): Level[] {
  const near = blur.level(sharp, 2, tuning.nearBlur / 2);
  const rest = Math.max(tuning.blur ** 2 - tuning.nearBlur ** 2, 0);
  return [sharp, near, blur.level(near, 2, Math.sqrt(rest) / 4)];
}

function bindLevels(gl: WebGL2RenderingContext, levels: Level[]) {
  for (const [unit, level] of levels.entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, level.texture);
  }
}

function contextOf(canvas: HTMLCanvasElement) {
  return "WebGL2RenderingContext" in window
    ? canvas.getContext("webgl2", CONTEXT)
    : null;
}

interface Programs {
  blur: WebGLProgram;
  wave: WebGLProgram;
}

interface Ready {
  at: Locate;
  blur: Blur;
}

function readied(
  gl: WebGL2RenderingContext,
  programs: Programs,
  setup: Setup
): Ready {
  const blur = createBlur(gl, programs.blur);
  const at: Locate = (name) => gl.getUniformLocation(programs.wave, name);
  gl.useProgram(programs.wave);
  tune(gl, at, setup);
  return { at, blur };
}

function programsOf(gl: WebGL2RenderingContext): Programs | null {
  const wave = linking(gl, WAVE_FRAGMENT);
  const blur = linking(gl, BLUR_FRAGMENT);
  return wave && blur ? { blur, wave } : null;
}

interface Compile {
  gl: WebGL2RenderingContext;
  parallel: KHR_parallel_shader_compile | null;
  programs: Programs;
  setup: Setup;
}

function readinessOf(compile: Compile, onReady: (ready: Ready) => void) {
  let ready: Ready | null = null;
  let isBroken = false;
  return {
    current: () => ready,
    readiness: (): Readiness => {
      if (ready || isBroken) {
        return ready ? "ready" : "failed";
      }
      const { gl, parallel, programs, setup } = compile;
      const status = settled(gl, parallel, [programs.wave, programs.blur]);
      isBroken = status === "failed";
      if (status === "ready") {
        ready = readied(gl, programs, setup);
        onReady(ready);
      }
      return status;
    },
  };
}

interface Owned {
  buffer: WebGLBuffer;
  canvas: HTMLCanvasElement;
  levels: Level[];
  programs: Programs;
}

function release(
  gl: WebGL2RenderingContext,
  owned: Owned,
  ready: Ready | null
) {
  for (const level of owned.levels) {
    gl.deleteTexture(level.texture);
  }
  ready?.blur.dispose();
  gl.deleteProgram(owned.programs.blur);
  gl.deleteProgram(owned.programs.wave);
  gl.deleteBuffer(owned.buffer);
  owned.canvas.width = 0;
  owned.canvas.height = 0;
}

export function createWaveRenderer(
  canvas: HTMLCanvasElement,
  setup: Setup
): WaveRenderer | null {
  const gl = contextOf(canvas);
  const parallel = gl?.getExtension("KHR_parallel_shader_compile") ?? null;
  const programs = gl && programsOf(gl);
  if (!gl || !programs) {
    return null;
  }
  const owned: Owned = { buffer: bound(gl), canvas, levels: [], programs };
  let waiting: HTMLCanvasElement | null = null;
  const show = (source: HTMLCanvasElement, { blur }: Ready) => {
    const page = pageLevels(blur, sharpLevel(gl, source), setup.tuning);
    owned.levels.push(...page);
    gl.useProgram(programs.wave);
    bindLevels(gl, page);
  };
  const { current, readiness } = readinessOf(
    { gl, parallel, programs, setup },
    (ready) => {
      if (waiting) {
        show(waiting, ready);
      }
    }
  );
  return {
    dispose: () => {
      release(gl, owned, current());
    },
    draw: (scene) => {
      const ready = current();
      if (ready) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        setFrame(gl, ready.at, scene);
        setPoints(gl, ready.at, { scene, tuning: setup.tuning });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    readiness,
    showPage: (source) => {
      const ready = readiness() === "ready" ? current() : null;
      if (ready) {
        show(source, ready);
      } else {
        waiting = source;
      }
    },
  };
}
