/**
 * The light of a home, shared by every material: the table of finishes, the light that rooms remember (`light/gi.ts`), lamps, sun and sky, and the way
 * a surface answers to them. Light is counted so that a white surface shows exactly the number that arrives.
 */
export const TABLE = /* glsl */ `
uniform highp sampler2D tMat;
vec4 matTexel(float row, int k) { int r = int(row + 0.5); return texelFetch(tMat, ivec2((r & 63) * 4 + k, r >> 6), 0); }
`;

export const SKY = /* glsl */ `
uniform vec3 uSunDir, uSunColor, uZenith, uHorizon, uGround, uGlow;
vec3 skyAt(vec3 d) {
  float h = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 3.2));
  float s = max(dot(d, uSunDir), 0.0);
  float low = exp(-h * 5.0);
  c += uGlow * (pow(s, 5.0) * 0.55 * low + pow(s, 28.0) * 0.5) + uSunColor * pow(s, 300.0) * 0.04;
  return d.y < 0.0 ? mix(c, uGround, smoothstep(0.0, -0.08, d.y)) : c;
}
`;

/** Reading what a room remembers. `p` metres, `n` the side it looks to. */
export const GI = /* glsl */ `
uniform highp sampler2D tRooms;
uniform highp sampler2D tGi;
uniform vec2 uGiSize;
#ifdef GI8
  vec3 giOut(vec3 c) { return c * c * 8.0; }
#else
  vec3 giOut(vec3 c) { return c; }
#endif
vec4 roomTexel(float room, int k) { return texelFetch(tRooms, ivec2(k, int(room + 0.5)), 0); }
vec3 giSide(vec4 a, vec4 b, vec4 c, vec3 g, float side) {
  float y = min(g.y, c.y - 1.0001);
  float s = floor(y);
  vec2 uv = vec2(a.w + side * c.x + 0.5 + g.x, b.w + s * c.z + 0.5 + g.z);
  vec3 lo = giOut(texture2D(tGi, uv / uGiSize).rgb);
  vec3 hi = giOut(texture2D(tGi, (uv + vec2(0.0, c.z)) / uGiSize).rgb);
  return mix(lo, hi, y - s);
}
vec3 gi(vec3 p, vec3 n, float room) {
  vec4 a = roomTexel(room, 0), b = roomTexel(room, 1), c = roomTexel(room, 2);
  vec3 g = clamp((p + n * 0.15 - a.xyz) * b.xyz, vec3(0.0), c.xyz - 1.0);
  vec3 w = n * n;
  return giSide(a, b, c, g, n.x > 0.0 ? 0.0 : 1.0) * w.x + giSide(a, b, c, g, n.y > 0.0 ? 2.0 : 3.0) * w.y + giSide(a, b, c, g, n.z > 0.0 ? 4.0 : 5.0) * w.z;
}
`;

export const LAMPS = /* glsl */ `
vec3 lampLight(vec3 p, vec3 n, float room, int most) {
  int many = min(int(roomTexel(room, 2).w + 0.5), most);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 14; i++) {
    if (i >= many) break;
    vec4 l = roomTexel(room, 6 + i * 2);
    vec3 d = l.xyz - p;
    float r2 = dot(d, d);
    float nl = max(0.0, (dot(n, d) / sqrt(r2 + 1e-4) + 0.12) / 1.12);
    sum += roomTexel(room, 7 + i * 2).rgb * nl / (r2 + l.w * l.w + 0.25);
  }
  return sum;
}
`;

export const SHADOW = /* glsl */ `
uniform highp sampler2D tShadow;
uniform mat4 uShadow;
uniform vec4 uShadowInfo; // size, metres per texel, depth range, on
uniform float uTime2;
float shadowDepth(vec2 uv) { vec4 e = texture2D(tShadow, uv); return dot(e.rgb, vec3(1.0, 1.0 / 255.0, 1.0 / 65025.0)); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float sunShadow(vec3 p, vec3 n) {
  float nl = dot(n, uSunDir);
  if (nl <= 0.0 || uShadowInfo.w < 0.5) return nl <= 0.0 ? 0.0 : 1.0;
  vec3 q = (uShadow * vec4(p + n * uShadowInfo.y * 1.6, 1.0)).xyz;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float bias = (0.012 + uShadowInfo.y * 1.5 * min(3.0, sqrt(1.0 - nl * nl) / nl)) / uShadowInfo.z;
  float a = (ign(gl_FragCoord.xy) + uTime2) * 6.2831853;
  float sum = 0.0;
  for (int i = 0; i < SHADOW_TAPS; i++) {
    float r = sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * SHADOW_SOFT;
    float t = a + float(i) * 2.3999632;
    vec2 uv = q.xy + vec2(cos(t), sin(t)) * r / uShadowInfo.y / uShadowInfo.x;
    sum += step(q.z - bias, shadowDepth(uv));
  }
  return sum / float(SHADOW_TAPS);
}
`;

/** How a surface answers: matte part, shine of the sun and the lamps, mirror image. */
export const SURFACE = /* glsl */ `
uniform vec3 uEye;
uniform float uInside;
struct Skin { vec3 base; float metal; float rough; float ao; };
vec2 envFit(float rough, float nv) {
  vec4 r = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return vec2(-1.04, 1.04) * a + r.zw;
}
float ggx(float nh, float a) { float d = nh * nh * (a * a - 1.0) + 1.0; return a * a / (3.14159 * d * d); }
#ifdef MIRRORS
uniform highp sampler2D tLast;
uniform mat4 uLastView;
uniform float uLastOn;
// what the last picture shows along the mirrored ray
vec4 seen(vec3 p, vec3 r, float rough) {
  if (uLastOn < 0.5) return vec4(0.0);
  float stepLen = 0.07, t = 0.05 + 0.06 * ign(gl_FragCoord.xy + 7.0);
  for (int i = 0; i < 26; i++) {
    vec3 q = p + r * t;
    vec4 c = uLastView * vec4(q, 1.0);
    if (c.w <= 0.0) break;
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    vec4 s = textureLod(tLast, uv, 0.0);
    float gap = c.w - s.a;
    if (gap > 0.0 && gap < 0.12 + stepLen * 1.6) {
      vec2 e = smoothstep(vec2(0.0), vec2(0.12), uv) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - uv);
      return vec4(min(s.rgb, vec3(12.0)), e.x * e.y);
    }
    t += stepLen;
    stepLen *= 1.17;
  }
  return vec4(0.0);
}
#endif
vec3 shine(vec3 base, vec3 n, vec3 v, float rough, float metal, vec3 l, vec3 light) {
  vec3 h = normalize(l + v);
  float nh = max(dot(n, h), 0.0), lh = max(dot(l, h), 0.0);
  float a = max(rough * rough, 0.02);
  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 f = f0 + (1.0 - f0) * pow(1.0 - lh, 5.0);
  return light * f * ggx(nh, a) / max(4.0 * lh * lh * (a * 4.0 + 2.0) * 0.25, 0.1);
}
vec3 lit(Skin s, vec3 p, vec3 n, vec3 g, vec3 v, float room, vec3 indirect, float shadow, bool open) {
  vec3 lamps = lampLight(p, n, room, LAMP_COUNT);
  vec3 sun = uSunColor * 0.32 * max(dot(n, uSunDir), 0.0) * shadow;
  vec3 col = s.base * (1.0 - s.metal) * (indirect * s.ao + lamps * mix(1.0, s.ao, 0.6) + sun);
  if (shadow > 0.0) col += shine(s.base, n, v, s.rough, s.metal, uSunDir, uSunColor * 0.32 * max(dot(n, uSunDir), 0.0) * shadow);
  // the brightest lamp leaves a highlight
  #if LAMP_COUNT > 0
  if (s.rough < 0.75) {
    int many = min(int(roomTexel(room, 2).w + 0.5), 4);
    for (int i = 0; i < 4; i++) {
      if (i >= many) break;
      vec4 lp = roomTexel(room, 6 + i * 2);
      vec3 d = lp.xyz - p;
      float r2 = dot(d, d);
      vec3 l = d / sqrt(r2 + 1e-4);
      float soft = clamp(s.rough + lp.w / sqrt(r2 + 0.1) * 0.35, 0.0, 1.0);
      col += shine(s.base, n, v, soft, s.metal, l, roomTexel(room, 7 + i * 2).rgb * max(dot(n, l), 0.0) / (r2 + lp.w * lp.w + 0.25)) * s.ao;
    }
  }
  #endif
  vec3 r = reflect(-v, n);
  if (dot(r, g) < 0.0) r = normalize(r - 2.0 * dot(r, g) * g);
  vec3 env = gi(p, normalize(mix(r, n, s.rough * 0.7)), room);
  if (open) env = mix(skyAt(r), env, smoothstep(0.05, 0.55, s.rough));
  #ifdef MIRRORS
    if (s.rough < 0.42) { vec4 m = seen(p + g * 0.02, r, s.rough); env = mix(env, m.rgb, m.a * smoothstep(0.42, 0.2, s.rough)); }
  #endif
  vec2 ab = envFit(s.rough, max(dot(n, v), 0.001));
  vec3 f0 = mix(vec3(0.04), s.base, s.metal);
  return col + env * (f0 * ab.x + ab.y) * mix(1.0, s.ao, 0.8);
}
// bumps of a picture without stored tangents
vec3 bumped(vec3 n, vec2 m, vec2 uv, vec3 p, float k) {
  vec3 q0 = dFdx(p), q1 = dFdy(p);
  vec2 s0 = dFdx(uv), s1 = dFdy(uv);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x, c = a * s0.y + b * s1.y;
  float det = max(dot(t, t), dot(c, c));
  if (det <= 0.0) return n;
  vec2 e = (m * 2.0 - 1.0) * k;
  return normalize(n + (t * e.x + c * e.y) * inversesqrt(det));
}
`;

/** The end of every material: HDR with the distance in alpha, or straight to the screen where the phone cannot draw into such a picture. */
export const OUT = /* glsl */ `
uniform float uDirect;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec4 shown(vec3 c, float depth) {
  if (uDirect > 0.0) return vec4(pow(aces(c * uDirect), vec3(1.0 / 2.2)), 1.0);
  return vec4(min(c, vec3(60.0)), depth);
}
vec4 veil(vec3 c, float a) {
  if (uDirect > 0.0) return vec4(pow(aces(c * uDirect), vec3(1.0 / 2.2)) * 1.0, a);
  return vec4(min(c, vec3(60.0)), a);
}
`;
