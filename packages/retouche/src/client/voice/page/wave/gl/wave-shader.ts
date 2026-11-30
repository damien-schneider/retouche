import { HOLE_COUNT } from "../movers/wave-movers";
import { EDGE_ROUND, LUMP_COUNT, SPARK_COUNT } from "../wave-sparks";

export const QUAD_VERTEX = `#version 300 es
layout(location = 0) in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const BLUR_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uStep;
uniform float uSigma;
out vec4 outColor;
void main() {
  float reach = ceil(uSigma * 3.0);
  vec4 sum = vec4(0.0);
  float weights = 0.0;
  for (float i = -48.0; i <= 48.0; i += 1.0) {
    if (abs(i) > reach) continue;
    float weight = exp(-0.5 * i * i / (uSigma * uSigma));
    sum += texture(uSource, vUv + uStep * i) * weight;
    weights += weight;
  }
  outColor = sum / weights;
}
`;

const COLOR = `
float dither(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5;
}

vec3 paletteAt(float u) {
  float x = fract(u) * 4.0;
  int i = min(int(x), 3);
  int j = i == 3 ? 0 : i + 1;
  float m = fract(x);
  return mix(uPalette[i], uPalette[j], m * m * (3.0 - 2.0 * m));
}

vec3 oklabToRgb(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  vec3 lms = vec3(l * l * l, m * m * m, s * s * s);
  vec3 linear = clamp(vec3(
    4.0767416621 * lms.x - 3.3077115913 * lms.y + 0.2309699292 * lms.z,
    -1.2684380046 * lms.x + 2.6097574011 * lms.y - 0.3413193965 * lms.z,
    -0.0041960863 * lms.x - 0.7034186147 * lms.y + 1.7076147010 * lms.z
  ), 0.0, 1.0);
  return mix(12.92 * linear, 1.055 * pow(linear, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), linear));
}
`;

const PAGE = `
const vec3 SPECTRUM[5] = vec3[5](
  vec3(0.571, 0.0, 0.0),
  vec3(0.343, 0.206, 0.0),
  vec3(0.086, 0.588, 0.086),
  vec3(0.0, 0.206, 0.343),
  vec3(0.0, 0.0, 0.571)
);

vec2 pageUv(vec2 s) {
  return (s + uShift) / uSize;
}

float onPage(vec2 s) {
  vec2 uv = pageUv(s);
  vec2 edge = min(uv, 1.0 - uv) * uSize;
  return smoothstep(0.0, 2.0, min(edge.x, edge.y));
}

vec3 levels(vec2 s, float near, float far) {
  vec2 uv = pageUv(s);
  vec3 color = textureLod(uSharp, uv, 0.0).rgb;
  if (near > 0.0) color = mix(color, textureLod(uNear, uv, 0.0).rgb, near);
  if (far > 0.0) color = mix(color, textureLod(uFar, uv, 0.0).rgb, far);
  return color;
}

vec3 lensed(vec2 s, vec2 split, float near, float far) {
  if (dot(split, split) < 0.0625) return levels(s, near, far);
  vec3 color = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    color += levels(s + split * (float(i) * 0.5 - 1.0), near, far) * SPECTRUM[i];
  }
  return color;
}

float live(vec2 p) {
  float held = 0.0;
  for (int i = 0; i < ${HOLE_COUNT}; i++) {
    if (i >= uHoleCount) break;
    vec4 hole = uHoles[i];
    vec2 q = abs(p - (hole.xy + hole.zw) * 0.5) - (hole.zw - hole.xy) * 0.5;
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    held = max(held, 1.0 - smoothstep(-HOLE_FEATHER, HOLE_FEATHER, sd));
  }
  return held;
}
`;

const EDGE = `
float frameSd(vec2 c, vec2 extent) {
  float r = c.x > 0.0 ? (c.y > 0.0 ? uCorners.y : uCorners.x) : (c.y > 0.0 ? uCorners.z : uCorners.w);
  r = min(r, min(extent.x, extent.y));
  vec2 q = abs(c) - (extent - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec2 perimeterAt(vec2 c, vec2 extent) {
  float r = min(${EDGE_ROUND}.0, min(extent.x, extent.y));
  float ex = extent.x - r;
  float ey = extent.y - r;
  float arc = 0.5 * PI * r;
  float around = 4.0 * (ex + ey + arc);
  float ax = abs(c.x);
  float ay = abs(c.y);
  if (ax > ex && ay > ey) {
    vec2 v = c - vec2(sign(c.x) * ex, sign(c.y) * ey);
    float a = atan(-v.y, -v.x);
    float start = 3.0 * ex + 3.0 * arc + 4.0 * ey;
    if (c.x >= 0.0 && c.y < 0.0) { a = atan(v.x, -v.y); start = ex; }
    else if (c.x >= 0.0) { a = atan(v.y, v.x); start = ex + arc + 2.0 * ey; }
    else if (c.y >= 0.0) { a = atan(-v.x, v.y); start = 3.0 * ex + 2.0 * arc + 2.0 * ey; }
    return vec2(start + r * clamp(a, 0.0, 0.5 * PI), around);
  }
  bool onSide = ax > ex || (ay <= ey && (extent.x - ax) < (extent.y - ay));
  if (onSide) return vec2(c.x >= 0.0 ? ex + arc + c.y + ey : 3.0 * ex + 3.0 * arc + 2.0 * ey + ey - c.y, around);
  return vec2(c.y < 0.0 ? (c.x >= 0.0 ? c.x : around + c.x) : ex + 2.0 * arc + 2.0 * ey + ex - c.x, around);
}

float rimThickness(float s, float around) {
  float thickness = 0.08;
  for (int i = 0; i < ${LUMP_COUNT}; i++) {
    float ds = s - uLumps[i].x;
    ds -= around * floor(ds / around + 0.5);
    float k = ds / uLumps[i].y;
    thickness += uLumps[i].z * exp(-k * k);
  }
  return thickness / 1.0498;
}

vec4 sparks(vec2 p) {
  float alpha = 0.0;
  for (int i = 0; i < ${SPARK_COUNT}; i++) {
    vec4 spark = uSparks[i];
    float dist = length(p - spark.xy);
    float body = clamp(spark.z * 0.5 - dist + 0.5, 0.0, 1.0);
    float halo = 0.35 * exp(-sq(dist / (spark.z * 2.2)));
    alpha = max(alpha, spark.w * max(body, halo));
  }
  return vec4(uCoreRgb * alpha, alpha);
}
`;

const UNIFORMS = `
uniform vec2 uSize;
uniform float uScale;
uniform vec4 uFrame;
uniform vec2 uOrigin;
uniform float uSpine;
uniform float uRadius;
uniform float uSwell;
uniform float uTime;
uniform float uEnergy;
uniform float uGlow;
uniform float uGravity;
uniform float uClear;
uniform float uHairClear;
uniform float uRim;
uniform sampler2D uSharp;
uniform sampler2D uNear;
uniform sampler2D uFar;
uniform float uPageMix;
uniform vec2 uShift;
uniform float uAmplitude;
uniform float uLensWidth;
uniform float uAberration;
uniform float uBlur;
uniform float uNearBlur;
uniform float uBlurAhead;
uniform float uBlurBehind;
uniform float uLead;
uniform float uTail;
uniform float uStrength;
uniform float uRimWidth;
uniform float uRimSoftness;
uniform float uUneven;
uniform vec4 uCorners;
uniform float uPulse;
uniform float uHairW;
uniform float uHairO;
uniform float uHairWhite;
uniform vec3 uPalette[4];
uniform vec3 uAhead;
uniform vec3 uBehind;
uniform vec3 uCore;
uniform vec3 uCoreRgb;
uniform vec3 uLumps[${LUMP_COUNT}];
uniform vec4 uHoles[${HOLE_COUNT}];
uniform int uHoleCount;
uniform vec4 uSparks[${SPARK_COUNT}];
out vec4 outColor;

const float PI = 3.14159265;
const float GRAVITY_REACH = 320.0;
const float HOLE_FEATHER = 6.0;
float sq(float x) { return x * x; }
float eased(float x) { x = clamp(x, 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
`;

const FRONT = `
float bandAt(float d, float lobes, float inset) {
  if (uGlow <= 0.0 || d >= uLead) return 0.0;
  float band;
  if (d >= 0.0) {
    float k = 1.0 - d / uLead;
    band = k * k * k * (k * (k * 6.0 - 15.0) + 10.0);
  } else {
    band = pow(max(1.0 - clamp(-d / (uTail * mix(0.6, 1.3, lobes)), 0.0, 1.0), 1e-5), 2.3);
  }
  return band * uGlow * uStrength * mix(0.6, 1.0, exp(-inset / 140.0));
}

vec3 bandLab(float turn, float d) {
  vec3 lab = paletteAt(0.62 + turn / (2.0 * PI) + uTime * 0.13 + d * 0.0015);
  lab = mix(lab, uAhead, 0.5 * exp(-sq((d - 30.0) / 50.0)));
  lab = mix(lab, uBehind, 0.5 * exp(-sq((d + 84.0) / 72.0)));
  lab.yz *= 1.15;
  return mix(lab, uCore, 0.45 * exp(-sq((d + 8.0) / 26.0)));
}
`;

export const WAVE_FRAGMENT = `#version 300 es
precision highp float;
${UNIFORMS}${COLOR}${PAGE}${EDGE}${FRONT}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uScale - gl_FragCoord.y) / uScale;
  vec4 dots = sparks(p);
  vec2 q = p - uOrigin;
  vec2 v = vec2(max(abs(q.x) - uSpine, 0.0), q.y);
  float l = max(length(v), 1e-3);
  vec2 normal = vec2(v.x * sign(q.x), v.y) / l;
  float turn = dot(q, q) > 1e-6 ? atan(q.y, q.x) : 0.0;
  float d = l - uRadius + uSwell * (0.62 * sin(2.0 * turn + uTime * 1.1) + 0.38 * sin(3.0 * turn - uTime * 1.5 + 1.7));

  float u = d / (uLensWidth * (d > 0.0 ? 0.85 : 1.5));
  float r = max(length(q), 1.0);
  vec2 swollen = normal * uEnergy * uAmplitude * exp(-u * u);
  vec2 inward = q / r;
  vec2 s = p - swollen + inward * uGravity * exp(-r / GRAVITY_REACH);
  vec2 split = (swollen - inward * uGravity * exp(-r / 240.0)) * uAberration;
  float bu = d / (d > 0.0 ? uBlurAhead : uBlurBehind);
  float blur = uEnergy * uBlur * exp(-bu * bu);
  float own = max(max(smoothstep(0.03, 0.4, length(s - p)), smoothstep(0.03, 0.4, length(split))), smoothstep(0.0, 0.6, blur));
  own *= uPageMix * onPage(s);
  if (own > 0.0) own *= 1.0 - live(p);
  vec3 col = own > 0.0 ? lensed(s, split, eased(blur / uNearBlur), eased((blur - uNearBlur) / max(uBlur - uNearBlur, 1e-3))) : vec3(0.0);

  vec2 extent = (uFrame.zw - uFrame.xy) * 0.5;
  vec2 c = p - (uFrame.xy + uFrame.zw) * 0.5;
  float sd = frameSd(c, extent);
  float inset = max(-sd, 0.0);
  float lobes = 0.5 + 0.5 * sin(2.0 * turn + uTime * 1.4) * cos(turn - uTime * 0.7 + 1.2);
  float bandA = bandAt(d, lobes, inset);

  float rimA = 0.0;
  float hairA = 0.0;
  float shimmer = 0.5;
  if (uRim > 0.0 && sd <= 0.0 && inset < max(uRimWidth * 2.2 * (1.0 + 1.9 * uUneven), uHairW * 0.5 + 0.75)) {
    vec2 edge = perimeterAt(c, extent);
    float thickness = max(1.0 + (rimThickness(edge.x, edge.y) - 1.0) * uUneven, 0.04);
    float hk = inset / (uRimWidth * thickness);
    float reached = 1.0 - smoothstep(-uLead * 0.7, uLead * 0.5, d);
    shimmer = 0.5 + 0.5 * sin(uTime * 3.4 - edge.x / edge.y * 4.0 * PI);
    rimA = exp(-hk * hk) * reached * smoothstep(-uRimSoftness, uRimSoftness, d + uRadius - uClear) * uRim * mix(1.0, 0.7 + 0.3 * shimmer, uPulse);
    float line = 1.0 - smoothstep(uHairW * 0.5, uHairW * 0.5 + 0.75, inset);
    hairA = line * reached * smoothstep(-uRimSoftness, uRimSoftness, d + uRadius - uHairClear) * uRim * uHairO
      * mix(0.5, 1.0, smoothstep(0.1, 1.5, thickness)) * mix(1.0, 0.55 + 0.45 * shimmer, uPulse);
  }

  float a = 1.0 - (1.0 - bandA) * (1.0 - rimA);
  float total = 1.0 - (1.0 - a) * (1.0 - hairA);
  if (total <= 0.0005 && own <= 0.0) {
    outColor = dots;
    return;
  }
  vec3 lab = bandLab(turn, d);
  vec3 rimLab = paletteAt(atan(c.y / max(extent.y, 1.0), c.x / max(extent.x, 1.0)) / (2.0 * PI) + uTime * (0.12 + 0.25 * uPulse) + inset * 0.0012);
  rimLab.yz *= 1.08;
  lab = mix(lab, rimLab, rimA / (rimA + bandA + 1e-4));
  vec3 rgb = oklabToRgb(lab);
  if (hairA > 0.0) {
    vec3 hair = mix(oklabToRgb(rimLab), uCoreRgb, uHairWhite * (0.5 + 0.5 * shimmer));
    rgb = (rgb * a * (1.0 - hairA) + hair * hairA) / max(total, 1e-4);
  }
  float noise = dither(gl_FragCoord.xy) * 2.0 / 255.0;
  float over = clamp(total + noise * step(0.0005, total), 0.0, 1.0);
  vec4 lit = vec4(col * own * (1.0 - over) + clamp(rgb + noise, 0.0, 1.0) * over, 1.0 - (1.0 - own) * (1.0 - over));
  outColor = dots + lit * (1.0 - dots.a);
}
`;
