import { bound, CONTEXT } from "../../../page/wave/gl/wave-gl";
import {
  glowPaletteOf,
  type WaveTones,
} from "../../../page/wave/gl/wave-palette";
import {
  linking,
  type Readiness,
  settled,
} from "../../../page/wave/gl/wave-program";
import type { GlowPlace } from "./glow-place";
import { GLOW_FRAGMENT } from "./glow-shader";

export interface GlowFrame {
  level: number;
  on: number;
  place: GlowPlace;
  time: number;
}

export interface GlowRenderer {
  dispose: () => void;
  draw: (frame: GlowFrame) => Readiness;
}

type Uniform =
  | "uCore"
  | "uLevel"
  | "uOn"
  | "uPalette"
  | "uPanel"
  | "uRadius"
  | "uScale"
  | "uSize"
  | "uTime"
  | "uWedge";

type Locate = Record<Uniform, WebGLUniformLocation | null>;

function located(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  tones: WaveTones
): Locate {
  const at = (name: Uniform) => gl.getUniformLocation(program, name);
  const locate: Locate = {
    uCore: at("uCore"),
    uLevel: at("uLevel"),
    uOn: at("uOn"),
    uPalette: at("uPalette"),
    uPanel: at("uPanel"),
    uRadius: at("uRadius"),
    uScale: at("uScale"),
    uSize: at("uSize"),
    uTime: at("uTime"),
    uWedge: at("uWedge"),
  };
  const palette = glowPaletteOf(tones.red);
  gl.useProgram(program);
  gl.uniform3fv(locate.uPalette, palette.stops);
  gl.uniform3fv(locate.uCore, palette.core);
  return locate;
}

function drawn(gl: WebGL2RenderingContext, at: Locate, frame: GlowFrame) {
  const { height, width } = gl.canvas;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(at.uSize, width, height);
  gl.uniform1f(at.uScale, devicePixelRatio);
  gl.uniform1f(at.uTime, frame.time);
  gl.uniform1f(at.uLevel, frame.level);
  gl.uniform1f(at.uOn, frame.on);
  gl.uniform1f(at.uRadius, frame.place.radius);
  gl.uniform2f(at.uPanel, ...frame.place.panel);
  gl.uniform2f(at.uWedge, ...frame.place.wedge);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function createGlowRenderer(
  canvas: HTMLCanvasElement,
  tones: WaveTones
): GlowRenderer | null {
  const gl = canvas.getContext("webgl2", CONTEXT);
  const program = gl ? linking(gl, GLOW_FRAGMENT) : null;
  if (!gl || !program) {
    return null;
  }
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const buffer = bound(gl);
  let status: Readiness = "compiling";
  let at: Locate | null = null;
  return {
    dispose: () => {
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      canvas.width = 0;
      canvas.height = 0;
    },
    draw: (frame) => {
      if (status === "compiling") {
        status = settled(gl, parallel, [program]);
        at = status === "ready" ? located(gl, program, tones) : null;
      }
      if (at) {
        drawn(gl, at, frame);
      }
      return status;
    },
  };
}
