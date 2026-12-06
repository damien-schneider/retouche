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
import type { FigureFocus } from "../figure-geometry";
import { DEVELOP_FRAGMENT } from "./develop-shader";

export interface DevelopFrame {
  progress: number;
  time: number;
}

export interface DevelopRenderer {
  dispose: () => void;
  draw: (frame: DevelopFrame) => Readiness;
}

export interface DevelopScene {
  focus: FigureFocus;
  image: ImageBitmap;
  tones: WaveTones;
}

const NOISE_SPAN = 64;

function imageTexture(
  gl: WebGL2RenderingContext,
  image: ImageBitmap
): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}

function painter(
  gl: WebGL2RenderingContext,
  program: WebGLProgram,
  { focus, tones }: Pick<DevelopScene, "focus" | "tones">
): (frame: DevelopFrame) => void {
  const at = (name: string) => gl.getUniformLocation(program, name);
  const palette = glowPaletteOf(tones.red);
  gl.useProgram(program);
  gl.uniform3fv(at("uPalette"), palette.stops);
  gl.uniform3fv(at("uCore"), palette.core);
  gl.uniform1i(at("uImage"), 0);
  gl.uniform2f(at("uFocus"), focus.x, 1 - focus.y);
  gl.uniform1f(at("uSeed"), Math.random() * NOISE_SPAN);
  const size = at("uSize");
  const progress = at("uProgress");
  const time = at("uTime");
  return (frame) => {
    const { height, width } = gl.canvas;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(size, width / devicePixelRatio, height / devicePixelRatio);
    gl.uniform1f(progress, frame.progress);
    gl.uniform1f(time, frame.time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

export function createDevelopRenderer(
  canvas: HTMLCanvasElement,
  scene: DevelopScene
): DevelopRenderer | null {
  const gl = canvas.getContext("webgl2", CONTEXT);
  const program = gl ? linking(gl, DEVELOP_FRAGMENT) : null;
  if (!gl || !program) {
    return null;
  }
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const buffer = bound(gl);
  const texture = imageTexture(gl, scene.image);
  let status: Readiness = "compiling";
  let paint: ((frame: DevelopFrame) => void) | null = null;
  return {
    dispose: () => {
      gl.deleteTexture(texture);
      gl.deleteProgram(program);
      gl.deleteBuffer(buffer);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
    draw: (frame) => {
      if (status === "compiling") {
        status = settled(gl, parallel, [program]);
        paint = status === "ready" ? painter(gl, program, scene) : null;
      }
      paint?.(frame);
      return status;
    },
  };
}
