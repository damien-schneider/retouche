import { type Level, levelOf } from "./wave-program";

interface Pass {
  from: Level;
  sigma: number;
  step: [number, number];
  to: Level;
}

export interface Blur {
  dispose: () => void;
  level: (from: Level, shrink: number, sigma: number) => Level;
}

export function createBlur(
  gl: WebGL2RenderingContext,
  program: WebGLProgram
): Blur {
  const framebuffer = gl.createFramebuffer();
  const step = gl.getUniformLocation(program, "uStep");
  const sigmaAt = gl.getUniformLocation(program, "uSigma");
  const run = ({ from, sigma, step: [x, y], to }: Pass) => {
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      to.texture,
      0
    );
    gl.viewport(0, 0, to.width, to.height);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(step, x, y);
    gl.uniform1f(sigmaAt, Math.max(sigma, 0.01));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  return {
    dispose: () => {
      gl.deleteFramebuffer(framebuffer);
    },
    level: (from, shrink, sigma) => {
      const width = Math.max(1, Math.ceil(from.width / shrink));
      const height = Math.max(1, Math.ceil(from.height / shrink));
      const across = levelOf(gl, width, height);
      const done = levelOf(gl, width, height);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      run({ from, sigma, step: [1 / width, 0], to: across });
      run({ from: across, sigma, step: [0, 1 / height], to: done });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteTexture(across.texture);
      return done;
    },
  };
}
