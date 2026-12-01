import { COLOR } from "../../../page/wave/gl/wave-shader";

export const GLOW_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uScale;
uniform float uTime;
uniform float uLevel;
uniform float uOn;
uniform float uRadius;
uniform vec2 uPanel;
uniform vec2 uWedge;
uniform vec3 uPalette[4];
uniform vec3 uCore;
out vec4 outColor;
${COLOR}
const float FAR = 180.0;
float sq(float x) { return x * x; }
float hash(float x) { return fract(sin(x * 91.7) * 43758.5453); }
float noise(float x) {
  float i = floor(x);
  float f = fract(x);
  return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
}
float roundBox(vec2 p, vec2 extent, float r) {
  vec2 q = abs(p) - extent + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float pageGap(vec2 p, float x, float r, float toward) {
  vec2 q = vec2((p.x - x) * toward + r, r - p.y);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
vec4 edgeLight(float dist, float s, float hw, float reach, float lift, out float lit) {
  float u = abs(s);
  float drift = hw * 0.4 * sin(uTime * 0.37) * (0.6 + 0.4 * sin(uTime * 0.23 + 1.3));
  float along = smoothstep(0.0, hw, abs(s - drift));
  float climb = reach * (1.0 + 0.35 * sin(uTime * 0.7 + sign(s) * 1.9));
  float envelope = mix(1.0, 0.75, along) * exp(-sq(max(u - hw, 0.0) / climb));
  float wave = 0.5 + 0.3 * sin(s * 0.047 - uTime * 3.4) + 0.2 * sin(s * 0.081 + uTime * 2.2);
  float grain = noise(s * 0.035 + uTime * 1.7);
  float level = (0.3 + 0.7 * uLevel) * (0.65 + 0.35 * noise(uTime * 2.3 + s * 0.006));
  float amp = level * (0.45 + 0.35 * wave + 0.3 * grain) * envelope;
  float soft = (4.0 + 22.0 * amp) * mix(1.0, 0.7, lift);
  float rim = exp(-dist / soft) * (0.8 + 1.1 * amp) * envelope;
  float bloom = exp(-dist / (soft * 3.0)) * 0.35 * amp * mix(1.0, 0.4, lift) * (1.0 - smoothstep(FAR * 0.6, FAR, dist));
  vec3 lab = mix(paletteAt(0.5 - 0.475 * along + 0.06 * sin(uTime * 0.9)), uCore, smoothstep(6.0, 0.0, dist) * 0.55);
  lit = (0.6 + 0.4 * amp) * envelope;
  float alpha = clamp(rim + bloom, 0.0, 1.0);
  return vec4(oklabToRgb(lab) * alpha, alpha);
}
void main() {
  vec2 res = uSize / uScale;
  vec2 p = gl_FragCoord.xy / uScale;
  float hw = (uPanel.y - uPanel.x) * 0.5;
  float cx = uPanel.x + hw;
  float side = min(pageGap(p, uPanel.x, uWedge.x, 1.0), pageGap(p, uPanel.y, uWedge.y, -1.0));
  float edge = min(side, p.y);
  if (uRadius > 0.5) {
    edge = -roundBox(p - vec2(cx, res.y * 4.0), vec2(hw, res.y * 4.0), uRadius);
  }
  if (edge < 0.0 || min(side, p.y) > FAR || uOn <= 0.0) {
    outColor = vec4(0.0);
    return;
  }
  float reach = res.y * mix(0.3, 0.55, uLevel);
  float bottomLit;
  float sideLit;
  vec4 bottom = edgeLight(p.y, p.x - cx, hw, reach, 0.0, bottomLit);
  vec4 sides = edgeLight(side, sign(p.x - cx) * (hw + p.y), hw, reach, 1.0, sideLit) * (1.0 - smoothstep(res.y * 0.7, res.y, p.y));
  vec4 light = sides + bottom * (1.0 - sides.a);
  float hair = smoothstep(1.6, 0.2, edge) * (p.y < side ? bottomLit : sideLit);
  float alpha = clamp((light.a + hair) * uOn + dither(gl_FragCoord.xy) / 255.0, 0.0, 1.0);
  outColor = vec4(clamp(light.rgb / max(light.a, 0.0001), 0.0, 1.0) * alpha, alpha);
}
`;
