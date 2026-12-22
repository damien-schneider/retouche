import { bound, CONTEXT } from "../../../page/wave/gl/wave-gl";
import { glowPaletteOf } from "../../../page/wave/gl/wave-palette";
import {
  linking,
  type Readiness,
  settled,
} from "../../../page/wave/gl/wave-program";
import { ORB_FRAGMENT } from "./orb-shader";

// Where the ball's front faces: x and y of its unit direction, y up, and how near the cursor is, 0 to 1.
export interface OrbPose {
  near: number;
  x: number;
  y: number;
}

interface OrbRenderer {
  dispose: () => void;
  draw: (pose: OrbPose) => Readiness;
}

type Uniform = "uCore" | "uFace" | "uNear" | "uPalette" | "uSize";

type Locate = Record<Uniform, WebGLUniformLocation | null>;

function located(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  accent: [number, number, number]
): Locate {
  const at = (name: Uniform) => gl.getUniformLocation(program, name);
  const locate: Locate = {
    uCore: at("uCore"),
    uFace: at("uFace"),
    uNear: at("uNear"),
    uPalette: at("uPalette"),
    uSize: at("uSize"),
  };
  const palette = glowPaletteOf(accent);
  gl.useProgram(program);
  gl.uniform3fv(locate.uPalette, palette.stops);
  gl.uniform3fv(locate.uCore, palette.core);
  return locate;
}

function drawn(gl: WebGL2RenderingContext, at: Locate, pose: OrbPose) {
  const { height, width } = gl.canvas;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(at.uSize, width, height);
  gl.uniform2f(at.uFace, pose.x, pose.y);
  gl.uniform1f(at.uNear, pose.near);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function createOrbRenderer(
  canvas: HTMLCanvasElement,
  accent: [number, number, number]
): OrbRenderer | null {
  const gl = canvas.getContext("webgl2", CONTEXT);
  const program = gl ? linking(gl, ORB_FRAGMENT) : null;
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
    draw: (pose) => {
      if (status === "compiling") {
        status = settled(gl, parallel, [program]);
        at = status === "ready" ? located(gl, program, accent) : null;
      }
      if (at) {
        drawn(gl, at, pose);
      }
      return status;
    },
  };
}
