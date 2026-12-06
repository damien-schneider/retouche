import { COLOR } from "../../../page/wave/gl/wave-shader";

export const DEVELOP_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uImage;
uniform vec2 uSize;
uniform vec2 uFocus;
uniform float uProgress;
uniform float uTime;
uniform float uSeed;
uniform vec3 uPalette[4];
uniform vec3 uCore;
out vec4 outColor;
${COLOR}
const float CELL = 90.0;
const float MOST_BLUR = 5.0;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float bottom = mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x);
  float top = mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), u.x);
  return mix(bottom, top, u.y);
}
float fbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * noise(p);
    p = p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return sum / 0.9375;
}
void main() {
  vec2 px = vUv * uSize;
  vec2 focus = uFocus * uSize;
  float reach = length(max(focus, uSize - focus));
  vec2 q = px / CELL + uSeed;
  float drift = uTime * 0.45;
  float grain = fbm(q + vec2(drift, -drift * 0.6));
  float gap = length(px - focus) / reach + (grain - 0.5) * 0.6 - mix(-0.32, 1.42, uProgress);
  float shown = 1.0 - smoothstep(-0.12, 0.0, gap);
  float near = exp(-abs(gap) / 0.06);
  float settle = 1.0 - smoothstep(0.6, 1.0, uProgress);
  vec2 warp = vec2(fbm(q * 1.7 + 5.2 + drift), fbm(q * 1.7 - 3.7 - drift)) - 0.5;
  vec2 uv = vUv + warp * near * 0.04 * settle;
  vec3 image = texture(uImage, uv, MOST_BLUR * smoothstep(-0.45, 0.0, gap) * settle).rgb;
  float turn = atan(px.y - focus.y, px.x - focus.x) / 6.2831853;
  vec3 lab = mix(paletteAt(turn + grain * 0.8 + uTime * 0.12), uCore, exp(-abs(gap) / 0.012) * 0.5);
  float rim = clamp(near * (0.55 + 0.6 * grain) * (1.0 - smoothstep(0.75, 1.0, uProgress)), 0.0, 1.0);
  float alpha = clamp(shown + rim * (1.0 - shown) + dither(gl_FragCoord.xy) / 255.0, 0.0, 1.0);
  vec3 color = image * shown + oklabToRgb(lab) * rim;
  outColor = vec4(min(color, vec3(alpha)), alpha);
}
`;
