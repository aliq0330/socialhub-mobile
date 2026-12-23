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
vec3 giIn(vec4 a, vec4 b, vec4 c, vec3 p, vec3 n) {
  vec3 g = clamp((p + n * 0.15 - a.xyz) * b.xyz, vec3(0.0), c.xyz - 1.0);
  vec3 w = n * n;
  return giSide(a, b, c, g, n.x > 0.0 ? 0.0 : 1.0) * w.x + giSide(a, b, c, g, n.y > 0.0 ? 2.0 : 3.0) * w.y + giSide(a, b, c, g, n.z > 0.0 ? 4.0 : 5.0) * w.z;
}
vec3 gi(vec3 p, vec3 n, float room) { return giIn(roomTexel(room, 0), roomTexel(room, 1), roomTexel(room, 2), p, n); }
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
  float z = q.z - (0.012 + uShadowInfo.y * 2.0 * min(3.0, sqrt(1.0 - nl * nl) / nl)) / uShadowInfo.z;
  #if SHADOW_TAPS <= 4
    // the four neighbours, mixed by nearness: soft edges without grain
    vec2 t = q.xy * uShadowInfo.x - 0.5, f = fract(t), b = (floor(t) + 0.5) / uShadowInfo.x;
    float e = 1.0 / uShadowInfo.x;
    vec4 s = step(vec4(z), vec4(shadowDepth(b), shadowDepth(b + vec2(e, 0.0)), shadowDepth(b + vec2(0.0, e)), shadowDepth(b + e)));
    return mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y);
  #else
    float a = (ign(gl_FragCoord.xy) + uTime2) * 6.2831853;
    float sum = 0.0;
    for (int i = 0; i < SHADOW_TAPS; i++) {
      float r = sqrt((float(i) + 0.5) / float(SHADOW_TAPS)) * SHADOW_SOFT;
      float t = a + float(i) * 2.3999632;
      sum += step(z, shadowDepth(q.xy + vec2(cos(t), sin(t)) * r / uShadowInfo.y / uShadowInfo.x));
    }
    return sum / float(SHADOW_TAPS);
  #endif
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
uniform vec2 uLastPart;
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
    vec4 s = textureLod(tLast, uv * uLastPart, 0.0);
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
#ifdef PLAIN
// the light of the rooms and their lamps was worked out at the corners; here only the sun, its shadow and a hint of a mirror are left
vec3 lit(Skin s, vec3 p, vec3 n, vec3 g, vec3 v, vec3 indirect, float shadow, bool open) {
  vec3 sun = uSunColor * 0.32 * max(dot(n, uSunDir), 0.0) * shadow;
  vec3 col = s.base * (1.0 - s.metal) * (indirect * s.ao + sun);
  vec3 f0 = mix(vec3(0.04), s.base, s.metal);
  vec2 ab = envFit(s.rough, max(dot(n, v), 0.001));
  vec3 env = indirect;
  if (s.rough < 0.5) {
    if (shadow > 0.0) col += shine(s.base, n, v, s.rough, s.metal, uSunDir, sun);
    if (open) env = mix(skyAt(reflect(-v, n)), env, smoothstep(0.05, 0.5, s.rough));
  }
  return col + env * (f0 * ab.x + ab.y) * s.ao;
}
#else
vec3 lit(Skin s, vec3 p, vec3 n, vec3 g, vec3 v, vec4 a, vec4 b, vec4 c, vec3 indirect, float shadow, bool open) {
  vec3 lamps = vec3(0.0), col = vec3(0.0);
  int many = min(int(c.w + 0.5), LAMP_COUNT);
  for (int i = 0; i < LAMP_COUNT; i++) {
    if (i >= many) break;
    vec4 l = roomTexel(vInfo.x, 6 + i * 2);
    vec3 d = l.xyz - p;
    float r2 = dot(d, d), near = inversesqrt(r2 + 1e-4), nl = dot(n, d) * near;
    vec3 light = roomTexel(vInfo.x, 7 + i * 2).rgb / (r2 + l.w * l.w + 0.25);
    lamps += light * max(0.0, (nl + 0.12) / 1.12);
    // the strongest lamps leave a highlight
    if (i < 4 && s.rough < 0.75 && nl > 0.0) col += shine(s.base, n, v, clamp(s.rough + l.w * near * 0.35, 0.0, 1.0), s.metal, d * near, light * nl) * s.ao;
  }
  vec3 sun = uSunColor * 0.32 * max(dot(n, uSunDir), 0.0) * shadow;
  col += s.base * (1.0 - s.metal) * (indirect * s.ao + lamps * mix(1.0, s.ao, 0.6) + sun);
  if (shadow > 0.0) col += shine(s.base, n, v, s.rough, s.metal, uSunDir, sun);
  vec3 r = reflect(-v, n);
  if (dot(r, g) < 0.0) r = normalize(r - 2.0 * dot(r, g) * g);
  vec3 env = indirect;
  // a rough surface mirrors about what it is lit by
  if (s.rough < ENV_ROUGH) env = giIn(a, b, c, p, normalize(mix(r, n, s.rough * 0.7)));
  if (open) env = mix(skyAt(r), env, smoothstep(0.05, 0.55, s.rough));
  #ifdef MIRRORS
    if (s.rough < 0.42) { vec4 m = seen(p + g * 0.02, r, s.rough); env = mix(env, m.rgb, m.a * smoothstep(0.42, 0.2, s.rough)); }
  #endif
  vec2 ab = envFit(s.rough, max(dot(n, v), 0.001));
  vec3 f0 = mix(vec3(0.04), s.base, s.metal);
  return col + env * (f0 * ab.x + ab.y) * mix(1.0, s.ao, 0.8);
}
#endif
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

/** The end of every material: light in its full range with the distance in alpha; or, on phones for which that is too much, the finished colour with its brightness in alpha. */
export const OUT = /* glsl */ `
uniform float uDirect;
uniform sampler2D tEye; // how far the eye is open, a quarter of it
// ACES as fitted by Stephen Hill: bright colours go to white the way film does
vec3 aces(vec3 c) {
  c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0);
}
vec3 finished(vec3 c) { return pow(aces(c * uDirect * texelFetch(tEye, ivec2(0), 0).r * 4.0), vec3(1.0 / 2.2)); }
vec4 shown(vec3 c, float depth) {
  if (uDirect > 0.0) { c = finished(c); return vec4(c, dot(c, vec3(0.299, 0.587, 0.114))); }
  return vec4(min(c, vec3(60.0)), depth);
}
vec4 veil(vec3 c, float a) {
  if (uDirect > 0.0) {
    // finished colours cannot be added up like light: what the glass adds is laid over instead, a bright glint covering more than it lets through
    float k = clamp(max(a, dot(c, vec3(0.33)) * uDirect * 0.7), 0.02, 1.0);
    return vec4(finished(c / k) * k, k);
  }
  return vec4(min(c, vec3(60.0)), a);
}
`;
