import * as THREE from 'three';

import { GI, LAMPS, OUT, SHADOW, SKY, SURFACE, TABLE } from './glsl.ts';
import { HOME_LEVELS, type HomeQuality } from './levels.ts';

export type { HomeQuality };

/** Values all materials of a home share. The renderer sets them, the materials never do. */
export type HomeUniforms = ReturnType<typeof homeUniforms>;
export function homeUniforms() {
  return {
    uClock: { value: 0 },
    uTime2: { value: 0 },
    uEye: { value: new THREE.Vector3() },
    uInside: { value: 0 },
    tMat: { value: null as THREE.Texture | null },
    tColor: { value: null as THREE.Texture | null },
    tDetail: { value: null as THREE.Texture | null },
    tRooms: { value: null as THREE.Texture | null },
    tGi: { value: null as THREE.Texture | null },
    uGiSize: { value: new THREE.Vector2(1, 1) },
    tCuts: { value: null as THREE.Texture | null },
    tLeaves: { value: null as THREE.Texture | null },
    tShadow: { value: null as THREE.Texture | null },
    uShadow: { value: new THREE.Matrix4() },
    uShadowInfo: { value: new THREE.Vector4(1024, 0.02, 60, 0) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    uSunColor: { value: new THREE.Vector3(5, 4.5, 4) },
    uZenith: { value: new THREE.Vector3(0.2, 0.4, 0.9) },
    uHorizon: { value: new THREE.Vector3(0.8, 0.9, 1.1) },
    uGround: { value: new THREE.Vector3(0.1, 0.1, 0.08) },
    uGlow: { value: new THREE.Vector3() },
    uNight: { value: 0 },
    uDirect: { value: 0 },
    uSelected: { value: 0 },
    tLast: { value: null as THREE.Texture | null },
    uLastView: { value: new THREE.Matrix4() },
    uLastOn: { value: 0 },
    /** The part of the last picture that was drawn. */
    uLastPart: { value: new THREE.Vector2(1, 1) },
    tEye: { value: null as THREE.Texture | null },
    /** First line of the building's finishes in the table. */
    uRows: { value: 0 },
  };
}

const LEVELS: Record<HomeQuality, Record<string, string | number>> = {
  low: { SHADOW_TAPS: 4, LAMP_COUNT: HOME_LEVELS.low.lamps, PLAIN: '' },
  medium: { SHADOW_TAPS: 5, LAMP_COUNT: HOME_LEVELS.medium.lamps, ENV_ROUGH: '0.6' },
  high: { SHADOW_TAPS: 9, LAMP_COUNT: HOME_LEVELS.high.lamps, ENV_ROUGH: '2.0', MIRRORS: '' },
};
const definesFor = (q: HomeQuality, eight: boolean): Record<string, string | number> => ({ ...LEVELS[q], SHADOW_SOFT: '0.045', ...(eight ? { GI8: '' } : {}) });

/** What is the same for a whole triangle comes from the corners: the finish (three texels of the table), the grid of the room (three texels), room, wall, mark, seed. */
const VARYINGS = /* glsl */ `
varying vec3 vW, vN; varying vec2 vUv; varying vec4 vLight; // light at the corner, corners darkened
flat varying vec4 vInfo; // room, wall it is cut with, mark, seed
flat varying vec4 vM0, vM1, vM2;
#ifndef PLAIN
flat varying vec4 vGa, vGb, vGc;
#endif
`;

/** The part of the vertex shader that is the same everywhere: `row` is the line of the finish. */
const VERTEX_END = /* glsl */ `
  vM0 = matTexel(row, 0); vM1 = matTexel(row, 1); vM2 = matTexel(row, 2);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  #ifdef PLAIN
    vLight.rgb = gi(vW, vN, vInfo.x) + lampLight(vW, vN, vInfo.x, LAMP_COUNT);
  #else
    vLight.rgb = vec3(0.0);
    vGa = roomTexel(vInfo.x, 0); vGb = roomTexel(vInfo.x, 1); vGc = roomTexel(vInfo.x, 2);
  #endif
`;

const BUILDING_VERTEX = /* glsl */ `
attribute vec4 aPart; // finish, room, wall, moving leaf
uniform highp sampler2D tLeaves;
uniform float uRows;
${VARYINGS}
${TABLE}
${GI}
${LAMPS}
void main() {
  vec4 p = vec4(position, 1.0);
  vN = normal;
  if (aPart.w > 0.5) {
    int k = int(aPart.w + 0.5) - 1;
    vec4 a = texelFetch(tLeaves, ivec2(0, k), 0), b = texelFetch(tLeaves, ivec2(1, k), 0);
    float s = sin(a.z), c = cos(a.z);
    vec2 q = p.xz - a.xy;
    p.xz = a.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c);
    vN.xz = vec2(vN.x * c + vN.z * s, -vN.x * s + vN.z * c);
    p.xyz += b.xyz;
  }
  vUv = uv; vInfo = vec4(aPart.y, aPart.z, 0.0, 0.0); vLight.a = 1.0;
  float row = aPart.x + uRows;
  vW = p.xyz;
  ${VERTEX_END}
}`;

const ITEM_VERTEX = /* glsl */ `
attribute vec4 aData; // ao, slot, bend, -
attribute vec4 iInfo; // first line of the table, room, mark, seed
attribute vec2 iCut; // wall it hangs on, -
uniform float uClock;
uniform highp sampler2D tCuts;
${VARYINGS}
${TABLE}
${GI}
${LAMPS}
void main() {
  // what hangs on a wall goes when the wall sinks past it
  if (iCut.x > 0.5 && texelFetch(tCuts, ivec2(int(iCut.x + 0.5) & 255, int(iCut.x + 0.5) >> 8), 0).r < instanceMatrix[3].y + 0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vUv = uv; vLight.a = aData.x;
  float row = iInfo.x + floor(aData.y * 255.0 + 0.5);
  vInfo = vec4(iInfo.y, 0.0, iInfo.z, iInfo.w);
  vN = mat3(instanceMatrix) * normal;
  vN = dot(vN, vN) > 1e-5 ? normalize(vN) : vec3(0.0, 1.0, 0.0); // the tip of a blade has none
  vec4 w = instanceMatrix * vec4(position, 1.0);
  #ifdef WIND
    float h = max(w.y - instanceMatrix[3].y, 0.0), ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
    float k = min(h, 4.0) * (vInfo.x > 0.5 ? 0.0008 : 0.007);
    w.x += k * (sin(uClock * 1.1 + ph) + 0.4 * sin(uClock * 2.7 + ph * 2.0 + w.z));
    w.z += k * (0.6 * cos(uClock * 0.9 + ph) + 0.4 * sin(uClock * 3.1 + w.x * 1.5));
  #endif
  vW = w.xyz;
  ${VERTEX_END}
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2DArray;
uniform float uClock, uNight, uSelected;
uniform highp sampler2D tCuts;
uniform sampler2DArray tColor, tDetail;
${VARYINGS}
${SKY}
${GI}
${LAMPS}
${SHADOW}
${SURFACE}
${OUT}
#ifdef PLAIN
  #define LIT(N) lit(s, vW, N, g, v, indirect, shadow, open)
#else
  #define LIT(N) lit(s, vW, N, g, v, vGa, vGb, vGc, indirect, shadow, open)
#endif
#ifdef OWN
uniform sampler2D uMap, uBump;
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 marked(vec3 c, float f) { return vInfo.z > 0.5 ? mix(c, vec3(0.16, 0.5, 1.0) * (0.4 + dot(c, vec3(0.4))), (0.1 + 0.5 * f) * (0.8 + 0.2 * sin(uClock * 4.0))) : c; }

// a slow film: shapes of colour that drift, cuts now and then
vec3 film(vec2 uv, float seed) {
  float t = uClock * 0.12 + seed * 13.0, cut = floor(t);
  float h = hash(vec2(cut, seed));
  vec2 p = uv * vec2(1.7, 1.0) + vec2(fract(t) * 0.25, 0.0) + h * 7.0;
  vec3 sky = mix(vec3(0.95, 0.55, 0.32), vec3(0.18, 0.38, 0.75), clamp(uv.y * 1.3 - 0.1 + h * 0.3, 0.0, 1.0));
  float a = noise(p * 2.2) * 0.6 + noise(p * 5.0) * 0.3 + noise(p * 11.0) * 0.1;
  vec3 c = sky;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float ridge = 0.62 - f * 0.14 + 0.22 * (noise(vec2(p.x * (1.2 + f) + f * 9.0, h * 20.0 + f)) - 0.5);
    c = mix(c, mix(vec3(0.5, 0.42, 0.5), vec3(0.02, 0.07, 0.1), f / 3.0) * (0.7 + a), smoothstep(ridge + 0.01, ridge - 0.01, uv.y));
  }
  return c + smoothstep(0.09, 0.05, length((uv - vec2(0.3 + h * 0.4, 0.72)) * vec2(1.7, 1.0))) * vec3(1.2, 0.9, 0.6);
}

void main() {
  vec3 v = normalize(uEye - vW);
  float depth = distance(uEye, vW);
  float room = vInfo.x;
  // only walls that are cut down (and glass) may leave pixels out: a phone draws everything else without looking behind it
  #if defined(CUT) || (defined(BUILDING) && defined(VEIL))
    if (vInfo.y > 0.5 && vW.y > texelFetch(tCuts, ivec2(int(vInfo.y + 0.5) & 255, int(vInfo.y + 0.5) >> 8), 0).r) discard;
  #endif
  int kind = int(vM0.w + 0.5);
  vec3 g = normalize(vN);
  #ifdef CUT
    if (!gl_FrontFacing) {
      if (vInfo.y < 0.5) discard;
      // looking into a wall that is cut down: its inside is shown as a solid section
      gl_FragColor = shown(vec3(0.5, 0.49, 0.47) * (0.35 + 0.65 * dot(gi(vW, vec3(0, 1, 0), 0.0), vec3(0.33)) + 0.25 * uSunDir.y * dot(uSunColor, vec3(0.1))), depth);
      return;
    }
  #elif !defined(BUILDING) || defined(VEIL)
    if (!gl_FrontFacing) g = -g;
  #endif
  vec3 n = g;
  Skin s;
  s.base = vM0.rgb; s.rough = vM1.z; s.metal = vM1.w; s.ao = 1.0;
  float ao = vLight.a;
  float glow = 0.0;
  #ifdef OWN
    vec3 t = texture2D(uMap, vUv).rgb;
    #ifdef BUMP
      vec3 d = texture2D(uBump, vUv).rgb;
      #ifdef CUTOUT
        if (d.b < 0.38) discard;
        t /= clamp(d.b, 0.72, 1.0); // the small pictures mix in the black around the leaves
        s.rough = 0.75;
      #else
        s.rough = d.b;
        #ifndef PLAIN
          n = bumped(g, vec2(d.r, 1.0 - d.g), vUv, vW, 0.9);
        #endif
      #endif
    #endif
    // a colour over the picture dyes it; white leaves it alone
    s.base = min(linear(t) * vM0.rgb, vec3(0.95));
    s.metal = vAoMetal();
    glow = vM2.x * vGlow();
  #else
    vec2 uv = vUv * vM1.y;
    if (vM2.w > 0.5 || kind == 5) uv = vUv; else uv += vInfo.w * vec2(3.7, 5.3);
    if (vM1.x > -0.5 && vM2.y > 0.5) {
      vec3 t = texture(tColor, vec3(uv, vM1.x)).rgb;
      #ifdef PLAIN
        if (vM2.z > 0.5) t *= 0.84 + 0.32 * noise(vW.xz * 0.21); // no pattern repeats evenly over a large ground
      #else
        vec3 d = texture(tDetail, vec3(uv, vM1.x)).rgb;
        if (vM2.z > 0.5) { // large grounds: two sizes mixed, so that no pattern repeats
          vec2 u2 = mat2(0.8, 0.6, -0.6, 0.8) * uv * 0.41;
          float k = smoothstep(0.3, 0.7, noise(vW.xz * 0.45));
          t = mix(t, texture(tColor, vec3(u2, vM1.x)).rgb, k * 0.7) * (0.86 + 0.28 * noise(vW.xz * 0.17));
        }
        s.rough = clamp(d.b * vM1.z, 0.03, 1.0);
        n = bumped(g, d.rg, uv, vW, min(1.0, 7.0 / depth) * (vM2.w > 0.5 ? 0.25 : 1.0));
      #endif
      s.base *= linear(t);
    }
  #endif
  #ifndef PLAIN
    // edges far away shimmer less when they are rougher
    vec3 dn = fwidth(n);
    s.rough = min(1.0, sqrt(s.rough * s.rough + min(0.18, dot(dn, dn) * 0.25)));
  #endif
  s.ao = 0.25 + 0.75 * ao;
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.03 - dot(n, v)));

  #ifdef PLAIN
    vec3 indirect = vLight.rgb;
  #else
    vec3 indirect = giIn(vGa, vGb, vGc, vW, n);
  #endif
  #ifdef CUTOUT
    // inside a crown the coarse memory of the light is dark; leaves always see some sky
    if (room < 0.5) indirect = max(indirect, skyAt(normalize(n + vec3(0.0, 1.2, 0.0))) * 0.4);
  #endif
  float shadow = sunShadow(vW, g) * step(0.0, dot(n, uSunDir));
  float f = pow(1.0 - max(dot(g, v), 0.0), 3.0);
  bool open = room < 0.5;

  #ifdef VEIL
    if (kind == 6) { // fire
      if (vM2.x <= 0.0) discard;
      vec2 q = vec2(vUv.x * 3.0, vUv.y * 2.2 - uClock * 1.7);
      float w = noise(q + vInfo.w) * 0.6 + noise(q * 2.3) * 0.4;
      float y = clamp(1.0 - vLight.a, 0.0, 1.0);
      float a = smoothstep(0.35, 0.75, w + 0.25);
      gl_FragColor = veil(mix(vec3(6.0, 1.3, 0.12), vec3(9.0, 4.0, 0.9), w) * a * 1.1, a * 0.35);
      return;
    }
    if (kind == 7) { // sheer cloth
      #ifndef PLAIN
        indirect += lampLight(vW, n, room, LAMP_COUNT) * 0.6;
      #endif
      vec3 c = s.base * (indirect + uSunColor * 0.12 * shadow);
      gl_FragColor = veil(marked(c, f) * 0.72, 0.72);
      return;
    }
    vec3 r = reflect(-v, n);
    #ifdef PLAIN
      #define INSIDE indirect
    #else
      #define INSIDE gi(vW, r, room)
    #endif
    vec3 env = open ? skyAt(r) : INSIDE * 1.2;
    #ifdef MIRRORS
      vec4 sm = seen(vW + g * 0.03, r, 0.05); env = mix(env, sm.rgb, sm.a);
    #endif
    if (kind == 2) { // water
      vec2 q = vW.xz * 1.1;
      vec2 w = vec2(noise(q * 2.0 + uClock * 0.45) - noise(q * 2.0 - uClock * 0.4 + 5.0), noise(q * 2.3 + uClock * 0.42 + 9.0) - noise(q * 2.1 - uClock * 0.47 + 3.0)) * 0.11;
      n = normalize(vec3(w.x, 1.0, w.y)); r = reflect(-v, n);
      float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      env = open ? skyAt(r) : INSIDE;
      #ifdef MIRRORS
        sm = seen(vW + vec3(0, 0.03, 0), r, 0.05); env = mix(env, sm.rgb, sm.a);
      #endif
      vec3 deep = s.base * (indirect + uSunColor * 0.2 * shadow) * 0.5;
      vec3 c = env * fr + deep * 0.4 + shine(vec3(0.0), n, v, 0.09, 0.0, uSunDir, uSunColor * 0.32 * shadow);
      gl_FragColor = veil(c, clamp(0.42 + fr, 0.0, 1.0));
      return;
    }
    float fr = 0.045 + 0.955 * pow(1.0 - abs(dot(g, v)), 5.0);
    vec3 c = env * fr + shine(vec3(0.0), n, v, 0.06, 0.0, uSunDir, uSunColor * 0.1 * shadow);
    // the tint of coloured glass lies over what is behind it
    float dark = 1.0 - dot(s.base, vec3(0.3, 0.6, 0.1));
    float a = clamp(0.05 + dark * 0.75 + fr, 0.0, 1.0);
    gl_FragColor = veil(marked(c + s.base * indirect * (0.04 + dark * 0.35), f), a);
  #else
    vec3 col;
    if (kind == 3) col = s.base * (vM2.x > 0.0 ? 2.2 + vM2.x * 1.6 : 0.75 * dot(indirect, vec3(0.33)) + 0.05);
    else if (kind == 4) { // a lampshade glows from within
      col = s.base * (indirect * ao + uSunColor * 0.2 * shadow) + s.base * vM2.x * vec3(1.0, 0.82, 0.6) * (0.55 + 0.45 * abs(dot(g, v)));
    } else if (kind == 5) {
      vec3 pic = vM2.x > 0.0 ? linear(film(vec2(vUv.x, 1.0 - vUv.y), vInfo.w)) * 1.9 * vM2.x : vec3(0.004);
      s.base = vec3(0.005); s.rough = 0.12; s.ao = 1.0;
      col = LIT(g) + pic;
    } else {
      if (kind == 9) { s.ao = mix(0.45, 1.0, ao); }
      col = LIT(n);
      // leaves let light through
      if (kind == 9) col += s.base * (uSunColor * 0.1 * max(0.0, dot(-g, uSunDir)) + indirect * 0.2);
      col += s.base * glow;
    }
    gl_FragColor = shown(marked(col, f), depth);
  #endif
}`;

const DEPTH_FRAGMENT = /* glsl */ `
precision highp float;
#ifdef CUTOUT
uniform sampler2D uBump; varying vec2 vUv;
#endif
void main() {
  #ifdef CUTOUT
    if (texture2D(uBump, vUv).b < 0.38) discard;
  #endif
  vec3 e = fract(gl_FragCoord.z * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0);
  gl_FragColor = vec4(e, 1.0);
}`;
const BUILDING_DEPTH = /* glsl */ `
attribute vec4 aPart; uniform highp sampler2D tLeaves;
void main() {
  vec4 p = vec4(position, 1.0);
  if (aPart.w > 0.5) {
    int k = int(aPart.w + 0.5) - 1;
    vec4 a = texelFetch(tLeaves, ivec2(0, k), 0), b = texelFetch(tLeaves, ivec2(1, k), 0);
    float s = sin(a.z), c = cos(a.z); vec2 q = p.xz - a.xy;
    p.xz = a.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c); p.xyz += b.xyz;
  }
  gl_Position = projectionMatrix * viewMatrix * p;
}`;
const ITEM_DEPTH = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * (instanceMatrix * vec4(position, 1.0)); }`;

export interface OwnPictures {
  map: THREE.Texture;
  bump: THREE.Texture | null;
}

export interface HomeMaterials {
  building: THREE.ShaderMaterial;
  /** Walls that are cut down now. */
  buildingCut: THREE.ShaderMaterial;
  buildingVeil: THREE.ShaderMaterial;
  item: THREE.ShaderMaterial;
  itemVeil: THREE.ShaderMaterial;
  buildingDepth: THREE.ShaderMaterial;
  itemDepth: THREE.ShaderMaterial;
  /** For a model with its own pictures. */
  own(p: OwnPictures, part: string, wind: boolean): { shown: THREE.ShaderMaterial; depth: THREE.ShaderMaterial | null };
  all: THREE.Material[];
  /** One material of every kind a piece may bring along later: their shaders are made while the house is still loading. */
  kinds(): THREE.ShaderMaterial[];
  dispose(): void;
}

/** Colours are added the usual way, the distance in alpha stays that of what is behind the glass. */
const VEIL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export function createMaterials(u: HomeUniforms, q: HomeQuality, eight: boolean): HomeMaterials {
  const base = definesFor(q, eight);
  const all: THREE.Material[] = [];
  const extra: THREE.Texture[] = [];
  const make = (defines: Record<string, string | number>, vertexShader: string, more: THREE.ShaderMaterialParameters = {}, uniforms: Record<string, THREE.IUniform> = {}) => {
    const own = defines.OWN !== undefined;
    // the pictures of a model carry metal and glow in its corners' colours
    const vs = own ? vertexShader.replace('vLight.a = aData.x;', 'vLight.a = aData.z; vExtra = aData.xy;').replace('floor(aData.y * 255.0 + 0.5)', '0.0').replace('void main() {', 'varying vec2 vExtra;\nvoid main() {') : vertexShader;
    const fs = own ? FRAGMENT.replace('void main() {', 'varying vec2 vExtra;\nvoid main() {').replace('vAoMetal()', 'vExtra.x').replace('vGlow()', 'vExtra.y * 5.0') : FRAGMENT;
    const m = new THREE.ShaderMaterial({ defines: { ...base, ...defines }, uniforms: { ...u, ...uniforms }, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, toneMapped: false, ...more });
    all.push(m);
    return m;
  };
  const depth = (vertexShader: string, defines: Record<string, string> = {}, uniforms: Record<string, THREE.IUniform> = {}) => {
    const m = new THREE.ShaderMaterial({ defines, uniforms: { tLeaves: u.tLeaves, ...uniforms }, vertexShader, fragmentShader: DEPTH_FRAGMENT, side: THREE.DoubleSide, toneMapped: false, blending: THREE.NoBlending });
    all.push(m);
    return m;
  };
  return {
    building: make({ BUILDING: '' }, BUILDING_VERTEX, { side: THREE.FrontSide }),
    buildingCut: make({ BUILDING: '', CUT: '' }, BUILDING_VERTEX),
    buildingVeil: make({ BUILDING: '', VEIL: '' }, BUILDING_VERTEX, VEIL),
    item: make({}, ITEM_VERTEX),
    itemVeil: make({ VEIL: '' }, ITEM_VERTEX, VEIL),
    buildingDepth: depth(BUILDING_DEPTH),
    itemDepth: depth(ITEM_DEPTH),
    own(p, part, wind) {
      const uniforms = { uMap: { value: p.map }, uBump: { value: p.bump } };
      const veil = part === 'glass';
      const d: Record<string, string> = { OWN: '', ...(p.bump ? { BUMP: '' } : {}), ...(part === 'cut' && p.bump ? { CUTOUT: '' } : {}), ...(wind ? { WIND: '' } : {}), ...(veil ? { VEIL: '' } : {}) };
      return { shown: make(d, ITEM_VERTEX, veil ? VEIL : {}, uniforms), depth: veil ? null : depth(ITEM_DEPTH, part === 'cut' && p.bump ? { CUTOUT: '' } : {}, uniforms) };
    },
    all,
    kinds() {
      const map = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
      map.needsUpdate = true;
      extra.push(map);
      return [this.own({ map, bump: map }, 'body', false), this.own({ map, bump: map }, 'cut', false), this.own({ map, bump: map }, 'cut', true), this.own({ map, bump: null }, 'body', false)].flatMap((m) => (m.depth ? [m.shown, m.depth] : [m.shown]));
    },
    dispose() {
      for (const t of extra) t.dispose();
      for (const m of all) m.dispose();
    },
  };
}
