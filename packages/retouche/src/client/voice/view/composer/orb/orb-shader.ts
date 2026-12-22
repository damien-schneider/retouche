import { COLOR } from "../../../page/wave/gl/wave-shader";

// A ball of light in the edge glow's palette: amber where the lamp sits, the accent across its middle, rose on the far
// side, with a warm white core glowing under the lamp. The colors are painted on the ball and turn with it while the
// lamp stays put, so the turn reads as the colors sliding across the surface. The rim catches the cursor's light, as
// on glass: a hairline on the edge itself slides around toward the cursor.
export const ORB_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uFace;
uniform float uNear;
uniform vec3 uPalette[4];
uniform vec3 uCore;
out vec4 outColor;
${COLOR}
const vec3 VIEW = vec3(0.0, 0.0, 1.0);
const vec3 LAMP = normalize(vec3(-0.5, 0.75, 0.95));
// Where the paint turns fully rose, on the resting ball: low and to the right, away from the lamp.
const vec3 ROSE_SIDE = normalize(vec3(0.6, -0.7, 0.4));
// How far the rim's hairline reaches in from the edge, in radii: 1.2px on the 28px ball.
const float RIM_WIDTH = 0.043;
// The rim's light stays on the lamp's top left and leans only this share of the way toward the cursor, so it shifts
// like a reflection rather than tracking the cursor.
const float RIM_FOLLOW = 0.3;
const float GRAIN = 0.012;

float grain(vec2 at) {
  return fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

// Turns v the way the ball turned its front from the viewer to face.
vec3 turned(vec3 v, vec3 face) {
  vec3 axis = cross(VIEW, face);
  float sine = length(axis);
  if (sine < 1e-4) {
    return v;
  }
  axis /= sine;
  return v * face.z + cross(axis, v) * sine + axis * dot(axis, v) * (1.0 - face.z);
}

void main() {
  vec2 p = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  // The canvas is clipped round by CSS, on the same circle as the ball's shadow. Past the edge the silhouette's color
  // carries on, so the browser's smoothing blends it straight into the shadow, with no see-through seam between.
  p /= max(length(p), 1.0);
  vec3 n = vec3(p, sqrt(max(1.0 - dot(p, p), 0.0)));
  vec3 face = vec3(uFace, sqrt(max(1.0 - dot(uFace, uFace), 0.0)));

  // The paint: amber to rose across the ball, rippled so its bands curve over the surface and turn with it.
  vec2 painted = vec2(dot(n, turned(vec3(1.0, 0.0, 0.0), face)), dot(n, turned(vec3(0.0, 1.0, 0.0), face)));
  float ripple = sin(painted.x * 3.6 + painted.y * 2.2 + 0.8) * 0.5 + sin(painted.y * 5.1 - painted.x * 1.7) * 0.25;
  vec3 lab = paletteAt(0.23 + 0.18 * dot(n, turned(ROSE_SIDE, face)) + 0.035 * ripple);
  float facing = dot(n, LAMP);
  lab.x *= mix(0.9, 1.04, facing * 0.5 + 0.5);

  // Light passing through gathers near the far edge, opposite the lamp, as a warm glow inside the ball.
  vec2 gather = -normalize(LAMP.xy) * 0.6;
  float caustic = exp(-dot(p - gather, p - gather) / 0.07);
  lab = mix(lab, vec3(min(lab.x * 1.1, 0.95), lab.yz * 1.06), caustic * 0.35);

  float core = exp(-pow(max(1.0 - facing, 0.0) / 0.17, 2.0)) * (0.34 + uNear * 0.2);
  lab = mix(lab, uCore, core);

  // The rim's hairline peaks on the edge itself, where glass catches light, and the CSS clip smooths its outer side.
  // It is brightest on the side facing the cursor, the lamp's side when the cursor rests on the ball or is gone, and
  // a fainter warm one answers on the opposite side, where the light leaves the ball.
  float r = length(p);
  float hairline = pow(smoothstep(1.0 - RIM_WIDTH, 1.0, r), 1.6);
  float resting = atan(LAMP.y, LAMP.x);
  float toward = atan(uFace.y, uFace.x) - resting;
  toward -= 6.2831853 * floor((toward + 3.1415927) / 6.2831853);
  float angle = resting + toward * RIM_FOLLOW * smoothstep(0.05, 0.45, length(uFace));
  float along = dot(p / max(r, 1e-4), vec2(cos(angle), sin(angle)));
  // Under the hairline, the light it catches bleeds a few pixels into the ball.
  float bleed = pow(smoothstep(0.78, 1.0, r), 2.5) * pow(max(along, 0.0), 3.0);
  lab = mix(lab, uCore, bleed * 0.2);
  lab = mix(lab, uCore, hairline * pow(max(along, 0.0), 4.0) * (0.8 + uNear * 0.15));
  lab = mix(lab, vec3(min(lab.x * 1.2, 0.97), lab.yz * 0.85), hairline * pow(max(-along, 0.0), 4.0) * 0.55);

  // A faint grain, as on frosted glass.
  lab.x += grain(gl_FragCoord.xy) * GRAIN;

  outColor = vec4(oklabToRgb(lab) + dither(gl_FragCoord.xy) / 255.0, 1.0);
}
`;
