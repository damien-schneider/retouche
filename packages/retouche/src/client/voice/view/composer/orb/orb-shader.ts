// A lit sphere: soft wrapped key light that swings toward the cursor, warm light scattering through the far rim,
// bounce from the dock below, a clearcoat highlight and a studio window reflected along the top.
export const ORB_FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform vec2 uTilt;
uniform float uNear;
uniform vec3 uTint;
out vec4 outColor;

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toScreen(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / 2.2)); }

void main() {
  vec2 p = gl_FragCoord.xy / uSize * 2.0 - 1.0;
  float r = length(p);
  float pixel = 2.0 / uSize.x;
  float cover = 1.0 - smoothstep(1.0 - pixel * 1.5, 1.0, r);
  if (cover <= 0.0) {
    outColor = vec4(0.0);
    return;
  }
  vec3 n = vec3(p, sqrt(max(1.0 - r * r, 0.0)));
  float rim = 1.0 - n.z;
  vec3 light = normalize(vec3(-0.5 + uTilt.x * 0.7, 0.7 + uTilt.y * 0.5, 0.65));
  float facing = dot(n, light);
  vec3 tint = toLinear(uTint);
  vec3 deep = tint * vec3(0.32, 0.08, 0.06);
  vec3 lit = tint * vec3(1.0, 1.35, 1.0) + vec3(0.0, 0.03, 0.0);
  vec3 color = mix(deep, lit, smoothstep(-0.4, 0.95, facing));
  color += tint * 0.18 * pow(n.z, 2.0);
  color += tint * vec3(1.0, 0.5, 0.25) * pow(rim, 2.2) * clamp(0.3 - facing, 0.0, 1.0) * 1.3;
  color += vec3(1.0, 0.55, 0.35) * clamp(-n.y, 0.0, 1.0) * pow(rim, 1.6) * 0.14;
  float shine = 0.85 + uNear * 0.3;
  vec3 seen = reflect(vec3(0.0, 0.0, -1.0), n);
  vec2 box = (seen.xy - light.xy * 1.05) / vec2(0.32, 0.17);
  float softbox = smoothstep(1.0, 0.6, length(box));
  color += vec3(1.0, 0.95, 0.9) * softbox * 0.6 * shine;
  float gloss = max(dot(n, normalize(light + vec3(0.0, 0.0, 1.0))), 0.0);
  color += vec3(1.0) * pow(gloss, 600.0) * 0.9 * shine;
  color += vec3(1.0, 0.8, 0.65) * pow(rim, 5.0) * max(dot(normalize(n.xy + 0.0001), light.xy), 0.0) * 0.35;
  color *= 1.0 - pow(rim, 6.0) * 0.35;
  outColor = vec4(toScreen(color) * cover, cover);
}
`;
