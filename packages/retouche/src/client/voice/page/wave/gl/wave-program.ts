import { QUAD_VERTEX } from "./wave-shader";

export interface Level {
  height: number;
  texture: WebGLTexture;
  width: number;
}

export type Readiness = "compiling" | "failed" | "ready";

function compiling(gl: WebGL2RenderingContext, type: GLenum, source: string) {
  const shader = gl.createShader(type);
  if (shader) {
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
  }
  return shader;
}

export function linking(
  gl: WebGL2RenderingContext,
  fragmentSource: string
): WebGLProgram | null {
  const vertex = compiling(gl, gl.VERTEX_SHADER, QUAD_VERTEX);
  const fragment = compiling(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) {
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  return program;
}

export function settled(
  gl: WebGL2RenderingContext,
  parallel: KHR_parallel_shader_compile | null,
  programs: WebGLProgram[]
): Readiness {
  const done = parallel?.COMPLETION_STATUS_KHR;
  if (
    done !== undefined &&
    programs.some((program) => gl.getProgramParameter(program, done) !== true)
  ) {
    return "compiling";
  }
  return programs.every(
    (program) => gl.getProgramParameter(program, gl.LINK_STATUS) === true
  )
    ? "ready"
    : "failed";
}

export function levelOf(
  gl: WebGL2RenderingContext,
  width: number,
  height: number
): Level {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    width,
    height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  return { height, texture, width };
}

export function sharpLevel(
  gl: WebGL2RenderingContext,
  source: HTMLCanvasElement
): Level {
  const level = levelOf(gl, source.width, source.height);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return level;
}
