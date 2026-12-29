import * as THREE from 'three';

import { sceneClock } from '../threeShared.ts';

import { SHOW, showUniforms, type ShowUniforms } from './show.ts';

/**
 * The shaders of the dressed venues. All light is baked by tools/venues (Blender Cycles): buildings carry a light map, every piece of furniture carries the light
 * that arrives at it from six sides. So a venue costs no light loops and no shadow maps on the phone, only one or two texture reads per pixel,
 * and polished surfaces mirror a small picture of their own room.
 */

/** Values every material of a venue shares; the renderer changes them, the materials never do. */
export interface VenueUniforms extends ShowUniforms {
  [name: string]: { value: unknown };
  uClock: { value: number };
  /** What to add to the clock for the seconds since midnight on the phone: the clocks on the walls tell the real time. */
  uDay: { value: number };
  uEnv: { value: THREE.Texture | null };
  uEnvAt: { value: THREE.Vector3 };
  uEnvMin: { value: THREE.Vector3 };
  uEnvMax: { value: THREE.Vector3 };
  uEnvRange: { value: number };
  uRange: { value: number };
  uExposure: { value: number };
  uFog: { value: THREE.Vector4 };
  uFogFar: { value: number };
  /** The player's head (three.js axes): what hangs between it and the camera dissolves. w = 0: nobody to look at (a film, a photograph). */
  uHead: { value: THREE.Vector4 };
}

export function venueUniforms(): VenueUniforms {
  return {
    uClock: sceneClock,
    uDay: { value: 0 },
    uEnv: { value: null },
    uEnvAt: { value: new THREE.Vector3(0, 1.6, 0) },
    uEnvMin: { value: new THREE.Vector3(-10, 0, -10) },
    uEnvMax: { value: new THREE.Vector3(10, 4, 10) },
    uEnvRange: { value: 4 },
    uRange: { value: 4 },
    uExposure: { value: 1 },
    uFog: { value: new THREE.Vector4(0, 0, 0, 1e6) },
    uFogFar: { value: 1e6 + 1 },
    uHead: { value: new THREE.Vector4(0, 0, 0, 0) },
    ...showUniforms(),
  };
}

/** How much of a hanging lamp and its cable is there (0..1), seen from above: gone where it would stand between the camera and the player. */
export const VEIL = /* glsl */ `
uniform vec4 uHead;
float veil(vec3 at) {
  vec2 line = uHead.xz - cameraPosition.xz;
  float along = clamp(dot(at.xz - cameraPosition.xz, line) / max(dot(line, line), 0.01), 0.0, 1.0);
  // beyond the player it stays: the lamp over one's own table belongs into the picture
  float beside = smoothstep(0.45, 0.95, distance(at.xz, cameraPosition.xz + line * along) + 2.0 * smoothstep(0.96, 1.0, along));
  return mix(1.0, beside, uHead.w);
}
float grain() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
`;

const COMMON = /* glsl */ `
precision highp float;
uniform float uClock, uRange, uExposure, uEnvRange, uFogFar;
uniform vec4 uFog;
uniform vec3 uEnvAt, uEnvMin, uEnvMax;
uniform sampler2D uEnv;
varying vec3 vW;
varying vec3 vN;

// the bumps of a normal picture, without stored tangents
vec3 bump(vec3 n, vec2 m, vec2 at, float k0) {
  vec3 q0 = dFdx(vW), q1 = dFdy(vW);
  vec2 s0 = dFdx(at), s1 = dFdy(at);
  vec3 a = cross(q1, n), b = cross(n, q0);
  vec3 t = a * s0.x + b * s1.x;
  vec3 c = a * s0.y + b * s1.y;
  float det = max(dot(t, t), dot(c, c));
  if (det <= 0.0) return n;
  float k = inversesqrt(det);
  vec2 e = m * 2.0 - 1.0;
  // the picture's rows run downwards, so its green axis is turned
  return normalize(n + (t * e.x - c * e.y) * k * k0);
}

vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }

// the room's own picture, seen along a mirrored ray that is bent to the walls of the room
vec3 roomAt(vec3 dir, float lod) {
  vec3 a = (uEnvMax - vW) / dir;
  vec3 b = (uEnvMin - vW) / dir;
  vec3 m = max(a, b);
  float d = max(0.0, min(min(m.x, m.y), m.z));
  vec3 q = normalize(vW + dir * d - uEnvAt);
  vec2 uv = vec2(atan(q.x, -q.z) * 0.15915494 + 0.5, acos(clamp(q.y, -1.0, 1.0)) * 0.31830989);
  vec3 c = textureLod(uEnv, uv, lod).rgb;
  c = c * c * uEnvRange;
  // the sun and the brightest lamps are cut off in the picture; without this they turn lemon yellow on wet sand and polished floors
  float lit = min(c.r, c.g);
  c.b = max(c.b, 0.75 * lit * smoothstep(0.4, 1.0, lit));
  return c;
}

// after Khronos PBR Neutral, without its dark offset: colours keep their hue, only the brightest parts are pressed together
vec3 neutral(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  if (peak < 0.76) return c;
  float np = 1.0 - 0.0576 / (peak + 0.24 - 0.76);
  c *= np / peak;
  float g = 1.0 - 1.0 / (0.15 * (peak - np) + 1.0);
  return mix(c, vec3(np), g);
}

vec4 finish(vec3 c, float a) {
  float d = distance(vW, cameraPosition);
  c = mix(c, uFog.rgb, smoothstep(uFog.w, uFogFar, d));
  c = pow(max(neutral(c * uExposure), 0.0), vec3(1.0 / 2.2));
  // half a grey step of noise: no bands on softly lit walls
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  return vec4(c, a);
}
`;

const SURFACE_VERTEX = /* glsl */ `
attribute vec2 uv1;
attribute vec4 aTint;
uniform vec2 uRepeat;
varying vec2 vUv, vUv2;
varying vec3 vW, vN;
varying vec4 vC;
void main() {
  vUv = uv * uRepeat;
  vUv2 = uv1;
  vC = aTint;
  vN = normal;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const SURFACE_FRAGMENT = COMMON + VEIL + SHOW + /* glsl */ `
uniform sampler2D uMap, uLight, uDir, uBump;
uniform float uGloss, uRough, uMetal, uAlpha;
varying vec2 vUv, vUv2;
varying vec4 vC;
void main() {
  #ifdef HANGS
    if (veil(vW) < grain()) discard;
  #endif
  #ifdef GLOW
    vec3 g = toLinear(vC.rgb);
    if (g.b > g.g * 1.25) g = dyed(g, step(g.b, g.r)) * beatLight();
    g *= vC.a * vC.a * 16.0;
    #ifdef MAP
      g *= toLinear(texture2D(uMap, vUv).rgb); // a lit picture: poster case, sign, menu
    #endif
    gl_FragColor = finish(g, 1.0);
  #else
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  #ifdef GLASS
    float f = 0.05 + 0.95 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
    vec3 r = roomAt(reflect(-v, n), 0.0);
    vec3 tint = toLinear(vC.rgb);
    float a = clamp(vC.a + f, 0.0, 1.0);
    gl_FragColor = finish(tint * vC.a + r * f, a);
  #else
    vec3 light = texture2D(uLight, vUv2).rgb;
    light = toLinear(light) * uRange;
    float rough = uRough;
    #ifdef BUMP
      vec3 bm = texture2D(uBump, vUv).rgb;
      vec3 nb = bump(n, bm.rg, vUv, 1.0);
      rough = clamp(uRough + (bm.b - 0.5) * 0.7, 0.03, 1.0);
      #ifdef DIR
        // the baked light of a surface tilted a little to one side and to the other: a bump that looks at the lamp is brighter, one that looks away darker
        vec3 T = normalize(abs(vN.y) > 0.9 ? vec3(1.0, 0.0, 0.0) - vN * vN.x : cross(vec3(0.0, 1.0, 0.0), vN));
        vec3 B = cross(vN, T);
        vec2 g = texture2D(uDir, vUv2).rg * 3.0 - 1.5;
        light *= clamp(1.0 + dot(vec2(dot(nb, T), dot(nb, B)), g) * 1.5, 0.25, 2.2);
      #endif
      // a polished floor mirrors almost flat, with only a hint of its boards; tiles and leather keep their waves
      n = normalize(mix(n, nb, abs(vN.y) > 0.9 ? 0.22 : 0.75));
    #endif
    vec3 col = toLinear(vC.rgb);
    float lum = 0.5;
    #ifdef MAP
      vec3 t = texture2D(uMap, vUv).rgb;
      #ifdef CUTOUT
        if (texture2D(uMap, vUv).a < 0.4) discard;
      #endif
      lum = dot(t, vec3(0.33));
      col *= toLinear(t);
    #endif
    #ifdef DIR
      vec3 outc = col * light * (1.0 - uMetal * 0.65); // gilding shines in the light of the room even where its mirror picture is dark
    #else
      vec3 outc = col * light * (1.0 - uMetal);
    #endif
    #ifdef MIRROR
      float f = pow(1.0 - max(dot(n, v), 0.0), 5.0);
      vec3 f0 = mix(vec3(0.04), col, uMetal);
      vec3 r = roomAt(reflect(-v, n), rough * 7.0 + (0.5 - lum) * 1.2);
      // the light wall in a polished floor has the colour of the wall now, not the one it was baked with
      if (uBeat.w > 0.01 && r.b > r.g * 1.25) r = mix(r, dyed(r, 0.0) * (0.3 + 0.25 * uBeat.y), uBeat.w);
      float amount = uGloss * vC.a;
      // where the baked light is dim the mirror picture is dimmed too (under a table, in a corner)
      float open = clamp(dot(light, vec3(0.33)) * 2.2, 0.12, 1.0);
      outc += r * (f0 + (1.0 - f0) * f * (1.0 - rough * 0.7)) * amount * open;
    #endif
    gl_FragColor = finish(outc, 1.0);
  #endif
  #endif
}`;

export interface SurfaceSpec {
  kind: 'surface' | 'glow' | 'glass';
  map: THREE.Texture | null;
  /** Pictures per metre, across and up. */
  repeat: [number, number];
  light: THREE.Texture | null;
  /** Bumps (red, green) and roughness (blue) of the tiling picture, and where the baked light comes from. */
  bump?: THREE.Texture | null;
  dir?: THREE.Texture | null;
  gloss: number;
  rough: number;
  metal: number;
  mirror: boolean;
  double?: boolean;
  /** The cable of a lamp: it dissolves between the camera and the player. */
  hangs?: boolean;
}

/** Walls, floors, joinery: a tiling picture, the baked light map and (when polished) the mirrored room. */
export function surfaceMaterial(u: VenueUniforms, s: SurfaceSpec): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (s.hangs) defines.HANGS = '';
  if (s.kind === 'glow') defines.GLOW = '';
  if (s.kind === 'glass') defines.GLASS = '';
  if (s.map) defines.MAP = '';
  if (s.mirror && s.gloss > 0) defines.MIRROR = '';
  if (s.bump && s.kind === 'surface') defines.BUMP = '';
  if (s.bump && s.dir && s.kind === 'surface') defines.DIR = '';
  return new THREE.ShaderMaterial({
    defines,
    uniforms: {
      ...u,
      uMap: { value: s.map },
      uLight: { value: s.light },
      uDir: { value: s.dir ?? null },
      uBump: { value: s.bump ?? null },
      uRepeat: { value: new THREE.Vector2(...s.repeat) },
      uGloss: { value: s.gloss },
      uRough: { value: s.rough },
      uMetal: { value: s.metal },
      uAlpha: { value: 1 },
    },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: SURFACE_FRAGMENT,
    transparent: s.kind === 'glass',
    depthWrite: s.kind !== 'glass',
    side: s.double || s.kind === 'glass' ? THREE.DoubleSide : THREE.FrontSide,
  });
}

const PROP_VERTEX = /* glsl */ `
attribute vec4 aData;
#ifdef CORNERS
attribute float aCorner, aFrom;
uniform highp sampler2D uCorners;
#else
attribute vec3 aL0, aL1, aL2, aL3, aL4, aL5;
#endif
uniform float uClock;
varying vec2 vUv;
varying vec3 vW, vN;
varying vec4 vC;
varying vec3 vX;
void main() {
  vUv = uv;
  vC = aData;
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  vN = n;
  #ifdef CORNERS
  // the light that was calculated for this very corner of this very piece
  int at = int(aFrom + aCorner + 0.5);
  int wide = textureSize(uCorners, 0).x;
  vX = texelFetch(uCorners, ivec2(at % wide, at / wide), 0).rgb;
  vX *= vX;
  #else
  // light from the side a corner faces: the six directions blend by the square of the normal
  vec3 vY, vZ;
  vX = n.x > 0.0 ? aL0 : aL1;
  vY = n.y > 0.0 ? aL2 : aL3;
  vZ = n.z > 0.0 ? aL4 : aL5;
  vec3 q = n * n;
  vX = vX * vX * q.x + vY * vY * q.y + vZ * vZ * q.z;
  #endif
  vec4 w = instanceMatrix * vec4(position, 1.0);
  #ifdef WIND
    float h = max(w.y - instanceMatrix[3].y, 0.0);
    float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
    float k = min(h, 4.0) * 0.012;
    w.x += k * (sin(uClock * 1.1 + ph) + 0.4 * sin(uClock * 2.7 + ph * 2.0 + w.z));
    w.z += k * (0.6 * cos(uClock * 0.9 + ph) + 0.4 * sin(uClock * 3.1 + w.x * 1.5));
    w.y += 0.1 * k * sin(uClock * 3.7 + (w.x + w.z) * 2.0);
  #endif
  w = modelMatrix * w;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PROP_FRAGMENT = COMMON + VEIL + /* glsl */ `
uniform sampler2D uMap, uDetail;
uniform float uRough;
varying vec2 vUv;
varying vec4 vC;
varying vec3 vX;

void main() {
  #ifdef HANGS
    if (veil(vW) < grain()) discard;
  #endif
  #if defined(CUT) || defined(WIND)
    // a plant right before the camera dissolves, leaves and branches alike, so it never fills the screen
    if (smoothstep(0.9, 2.2, distance(vW, cameraPosition)) < grain()) discard;
  #endif
  vec3 n = normalize(vN);
  #ifndef CUT
    if (!gl_FrontFacing) n = -n; // a leaf is lit the same from both sides
  #endif
  vec3 v = normalize(cameraPosition - vW);
  float rough = uRough;
  #ifdef DETAIL
    vec3 d = texture2D(uDetail, vUv).rgb;
    #ifdef CUT
      if (d.b < 0.38) discard;
      rough = 0.75;
    #else
      rough = d.b;
      n = bump(n, d.rg, vUv, 0.9);
    #endif
  #endif
  vec3 base = toLinear(texture2D(uMap, vUv).rgb);
  vec3 light = vX * uRange;
  #ifdef GLASS
    float gf = 0.06 + 0.94 * pow(1.0 - abs(dot(n, v)), 4.0);
    vec3 gr = roomAt(reflect(-v, n), 1.0);
    gl_FragColor = finish(base * light * 0.35 + gr * gf + base * vC.g * 5.0, clamp(0.16 + gf + vC.g, 0.0, 0.95));
  #else
    float metal = vC.r;
    #ifdef CORNERS
      float ao = 1.0; // is in the light already
    #else
      float ao = vC.b;
    #endif
    // the finer normal turns part of the light: brighter where a bump faces up
    #ifdef DETAIL
      light *= 1.0 + 0.55 * dot(n - normalize(vN), vec3(0.25, 0.85, 0.25));
    #endif
    vec3 col = base * (1.0 - metal) * light * ao;
    #ifdef CUT
      col *= 1.0 + 0.25 * max(0.0, dot(-v, normalize(vec3(0.3, 0.6, 0.2))));
    #endif
    #ifdef MIRROR
      vec3 f0 = mix(vec3(0.04), base, metal);
      float nv = max(dot(n, v), 0.001);
      vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
      vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
      vec4 r4 = rough * c0 + c1;
      float a004 = min(r4.x * r4.x, exp2(-9.28 * nv)) * r4.x + r4.y;
      vec2 ab = vec2(-1.04, 1.04) * a004 + r4.zw;
      vec3 r = roomAt(reflect(-v, n), rough * 7.0);
      float open = clamp(dot(light, vec3(0.33)) * 2.0, 0.15, 1.0) * mix(1.0, ao, 0.7);
      col += r * (f0 * ab.x + ab.y) * open;
    #else
      col += base * metal * light * ao * 0.6;
    #endif
    col += base * vC.g * 5.0;
    gl_FragColor = finish(col, 1.0);
  #endif
}`;

export interface PropSpec {
  kind: 'solid' | 'cut' | 'glass';
  map: THREE.Texture;
  detail: THREE.Texture | null;
  rough: number;
  mirror: boolean;
  wind: boolean;
  /** The light on every corner (light.bin). */
  corners: THREE.Texture | null;
  /** A lamp that hangs into the room: it dissolves between the camera and the player. */
  hangs?: boolean;
}

export function propMaterial(u: VenueUniforms, s: PropSpec): THREE.ShaderMaterial {
  const defines: Record<string, string> = {};
  if (s.hangs) defines.HANGS = '';
  if (s.detail) defines.DETAIL = '';
  if (s.kind === 'cut') defines.CUT = '';
  if (s.kind === 'glass') defines.GLASS = '';
  if (s.mirror) defines.MIRROR = '';
  if (s.wind) defines.WIND = '';
  if (s.corners) defines.CORNERS = '';
  return new THREE.ShaderMaterial({
    defines,
    uniforms: { ...u, uMap: { value: s.map }, uDetail: { value: s.detail }, uRough: { value: s.rough }, uCorners: { value: s.corners } },
    vertexShader: PROP_VERTEX,
    fragmentShader: PROP_FRAGMENT,
    transparent: s.kind === 'glass',
    depthWrite: s.kind !== 'glass',
    side: s.kind === 'solid' ? THREE.FrontSide : THREE.DoubleSide,
  });
}

/** The far view: a photographed sky around the camera (open air, or behind the windows). */
export function skyMaterial(u: VenueUniforms, map: THREE.Texture, turn: number, gain: number, tint: [number, number, number], band: [number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uMap: { value: map }, uTurn: { value: turn }, uGain: { value: gain }, uTint: { value: new THREE.Vector3(...tint) }, uBand: { value: new THREE.Vector2(...band) } },
    vertexShader: /* glsl */ `
      varying vec3 vD, vW, vN;
      void main() { vD = position; vW = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform float uTurn, uGain;
      uniform vec3 uTint;
      uniform vec2 uBand;
      varying vec3 vD;
      void main() {
        vec3 q = normalize(vD);
        vec2 uv = vec2(atan(q.x, -q.z) * 0.15915494 + 0.5 + uTurn, acos(clamp(q.y, -1.0, 1.0)) * 0.31830989);
        uv.y = clamp((uv.y - uBand.x) / (uBand.y - uBand.x), 0.002, 0.998); // the picture holds only the rows that can be seen
        vec3 c = textureLod(uMap, uv, 0.0).rgb;
        // a low sun is clipped to flat yellow in the picture: its core is warm white
        c.b = max(c.b, 0.88 * smoothstep(0.7, 1.0, min(c.r, c.g)));
        c *= uGain * uTint;
        gl_FragColor = vec4(c, 1.0);
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
}
