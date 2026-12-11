import { bound, CONTEXT } from "../../../page/wave/gl/wave-gl";
import {
  linking,
  type Readiness,
  settled,
} from "../../../page/wave/gl/wave-program";
import { ORB_FRAGMENT } from "./orb-shader";

export interface OrbLight {
  near: number;
  x: number;
  y: number;
}

export interface OrbRenderer {
  dispose: () => void;
  draw: (light: OrbLight) => Readiness;
}

type Uniform = "uNear" | "uSize" | "uTilt" | "uTint";

type Locate = Record<Uniform, WebGLUniformLocation | null>;

function located(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  tint: readonly [number, number, number]
): Locate {
  const at = (name: Uniform) => gl.getUniformLocation(program, name);
  const locate: Locate = {
    uNear: at("uNear"),
    uSize: at("uSize"),
    uTilt: at("uTilt"),
    uTint: at("uTint"),
  };
  gl.useProgram(program);
  gl.uniform3f(locate.uTint, ...tint);
  return locate;
}

function drawn(gl: WebGL2RenderingContext, at: Locate, light: OrbLight) {
  const { height, width } = gl.canvas;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(at.uSize, width, height);
  gl.uniform2f(at.uTilt, light.x, light.y);
  gl.uniform1f(at.uNear, light.near);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

export function createOrbRenderer(
  canvas: HTMLCanvasElement,
  tint: readonly [number, number, number]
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
    draw: (light) => {
      if (status === "compiling") {
        status = settled(gl, parallel, [program]);
        at = status === "ready" ? located(gl, program, tint) : null;
      }
      if (at) {
        drawn(gl, at, light);
      }
      return status;
    },
  };
}
