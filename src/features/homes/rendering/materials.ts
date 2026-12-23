import * as THREE from 'three';

import { GI, LAMPS, OUT, SHADOW, SKY, SURFACE, TABLE } from './glsl.ts';

export type HomeQuality = 'low' | 'medium' | 'high';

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
  };
}

const definesFor = (q: HomeQuality, eight: boolean): Record<string, string | number> => ({
  ...(q === 'low' ? { SHADOW_TAPS: 3, LAMP_COUNT: 3 } : q === 'medium' ? { SHADOW_TAPS: 6, LAMP_COUNT: 6, GI_PIXEL: '' } : { SHADOW_TAPS: 9, LAMP_COUNT: 14, GI_PIXEL: '', MIRRORS: '' }),
  SHADOW_SOFT: '0.045',
  ...(eight ? { GI8: '' } : {}),
});

const VARYINGS = /* glsl */ `
varying vec3 vW, vN; varying vec2 vUv; varying vec3 vLight; varying float vAo;
flat varying float vRow, vRoom, vCut, vMark, vSeed;
`;

/** The part of the vertex shader that is the same everywhere. */
const VERTEX_END = /* glsl */ `
  vec4 eye = viewMatrix * vec4(vW, 1.0);
  gl_Position = projectionMatrix * eye;
  #ifdef GI_PIXEL
    vLight = vec3(0.0);
  #else
    vLight = gi(vW, vN, vRoom);
  #endif
`;

const BUILDING_VERTEX = /* glsl */ `
attribute vec4 aPart;
uniform highp sampler2D tLeaves;
${VARYINGS}
${GI}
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
  vUv = uv; vRow = aPart.x; vRoom = aPart.y; vCut = aPart.z; vMark = 0.0; vSeed = 0.0; vAo = 1.0;
  vW = p.xyz;
  ${VERTEX_END}
}`;

const ITEM_VERTEX = /* glsl */ `
attribute vec4 aData; // ao, slot, bend, -
attribute vec4 iInfo; // first line of the table, room, mark, seed
attribute vec2 iCut; // wall it hangs on, -
uniform float uClock;
${VARYINGS}
${GI}
void main() {
  vUv = uv; vAo = aData.x;
  vRow = iInfo.x + floor(aData.y * 255.0 + 0.5); vRoom = iInfo.y; vMark = iInfo.z; vSeed = iInfo.w; vCut = iCut.x;
  vN = mat3(instanceMatrix) * normal;
  vN = dot(vN, vN) > 1e-5 ? normalize(vN) : vec3(0.0, 1.0, 0.0); // the tip of a blade has none
  vec4 w = instanceMatrix * vec4(position, 1.0);
  #ifdef WIND
    float h = max(w.y - instanceMatrix[3].y, 0.0), ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
    float k = min(h, 4.0) * (vRoom > 0.5 ? 0.0008 : 0.007);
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
${TABLE}
${SKY}
${GI}
${LAMPS}
${SHADOW}
${SURFACE}
${OUT}
#ifdef OWN
uniform sampler2D uMap, uBump;
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 marked(vec3 c, float f) { return vMark > 0.5 ? mix(c, vec3(0.16, 0.5, 1.0) * (0.4 + dot(c, vec3(0.4))), (0.1 + 0.5 * f) * (0.8 + 0.2 * sin(uClock * 4.0))) : c; }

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
  if (vCut > 0.5) {
    float top = texelFetch(tCuts, ivec2(int(vCut + 0.5) & 255, int(vCut + 0.5) >> 8), 0).r;
    if (vW.y > top) discard;
  }
  vec4 m0 = matTexel(vRow, 0), m1 = matTexel(vRow, 1), m2 = matTexel(vRow, 2);
  int kind = int(m0.w + 0.5);
  vec3 g = normalize(vN);
  #ifdef BUILDING
    if (!gl_FrontFacing) {
      if (vCut < 0.5) discard;
      // looking into a wall that is cut down: its inside is shown as a solid section
      gl_FragColor = shown(vec3(0.5, 0.49, 0.47) * (0.35 + 0.65 * dot(gi(vW, vec3(0, 1, 0), 0.0), vec3(0.33)) + 0.25 * uSunDir.y * dot(uSunColor, vec3(0.1))), depth);
      return;
    }
  #else
    if (!gl_FrontFacing) g = -g;
  #endif
  vec3 n = g;
  Skin s;
  s.base = m0.rgb; s.rough = m1.z; s.metal = m1.w; s.ao = 1.0;
  float ao = vAo;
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
        n = bumped(g, vec2(d.r, 1.0 - d.g), vUv, vW, 0.9);
      #endif
    #endif
    // a colour over the picture dyes it; white leaves it alone
    s.base = min(linear(t) * m0.rgb, vec3(0.95));
    s.metal = vAoMetal();
    glow = m2.x * vGlow();
  #else
    vec2 uv = vUv * m1.y;
    if (m2.w > 0.5 || kind == 5) uv = vUv; else uv += vSeed * vec2(3.7, 5.3);
    if (m1.x > -0.5 && m2.y > 0.5) {
      vec3 t = texture(tColor, vec3(uv, m1.x)).rgb;
      vec3 d = texture(tDetail, vec3(uv, m1.x)).rgb;
      if (m2.z > 0.5) { // large grounds: two sizes mixed, so that no pattern repeats
        vec2 u2 = mat2(0.8, 0.6, -0.6, 0.8) * uv * 0.41;
        float k = smoothstep(0.3, 0.7, noise(vW.xz * 0.45));
        t = mix(t, texture(tColor, vec3(u2, m1.x)).rgb, k * 0.7) * (0.86 + 0.28 * noise(vW.xz * 0.17));
      }
      s.base *= linear(t);
      s.rough = clamp(d.b * m1.z, 0.03, 1.0);
      n = bumped(g, d.rg, uv, vW, min(1.0, 7.0 / depth) * (m2.w > 0.5 ? 0.25 : 1.0));
    }
  #endif
  // edges far away shimmer less when they are rougher
  vec3 dn = fwidth(n);
  s.rough = min(1.0, sqrt(s.rough * s.rough + min(0.18, dot(dn, dn) * 0.25)));
  s.ao = 0.25 + 0.75 * ao;
  if (dot(n, v) < 0.02) n = normalize(n + v * (0.03 - dot(n, v)));

  #ifdef GI_PIXEL
    vec3 indirect = gi(vW, n, vRoom);
  #else
    vec3 indirect = vLight * (1.0 + 0.4 * dot(n - g, vec3(0.2, 0.9, 0.2)));
  #endif
  #ifdef CUTOUT
    // inside a crown the coarse memory of the light is dark; leaves always see some sky
    if (vRoom < 0.5) indirect = max(indirect, skyAt(normalize(n + vec3(0.0, 1.2, 0.0))) * 0.4);
  #endif
  float shadow = sunShadow(vW, g) * step(0.0, dot(n, uSunDir));
  float f = pow(1.0 - max(dot(g, v), 0.0), 3.0);
  bool open = vRoom < 0.5;

  #ifdef VEIL
    if (kind == 6) { // fire
      if (m2.x <= 0.0) discard;
      vec2 q = vec2(vUv.x * 3.0, vUv.y * 2.2 - uClock * 1.7);
      float w = noise(q + vSeed) * 0.6 + noise(q * 2.3) * 0.4;
      float y = clamp(1.0 - vAo, 0.0, 1.0);
      float a = smoothstep(0.35, 0.75, w + 0.25);
      gl_FragColor = veil(mix(vec3(6.0, 1.3, 0.12), vec3(9.0, 4.0, 0.9), w) * a * 1.1, a * 0.35);
      return;
    }
    if (kind == 7) { // sheer cloth
      vec3 c = s.base * (indirect + lampLight(vW, n, vRoom, LAMP_COUNT) * 0.6 + uSunColor * 0.12 * shadow);
      gl_FragColor = veil(marked(c, f) * 0.72, 0.72);
      return;
    }
    vec3 r = reflect(-v, n);
    vec3 env = open ? skyAt(r) : gi(vW, r, vRoom) * 1.2;
    #ifdef MIRRORS
      vec4 sm = seen(vW + g * 0.03, r, 0.05); env = mix(env, sm.rgb, sm.a);
    #endif
    if (kind == 2) { // water
      vec2 q = vW.xz * 1.1;
      vec2 w = vec2(noise(q * 2.0 + uClock * 0.45) - noise(q * 2.0 - uClock * 0.4 + 5.0), noise(q * 2.3 + uClock * 0.42 + 9.0) - noise(q * 2.1 - uClock * 0.47 + 3.0)) * 0.11;
      n = normalize(vec3(w.x, 1.0, w.y)); r = reflect(-v, n);
      float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
      env = open ? skyAt(r) : gi(vW, r, vRoom);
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
    if (kind == 3) col = s.base * (m2.x > 0.0 ? 2.2 + m2.x * 1.6 : 0.75 * dot(indirect, vec3(0.33)) + 0.05);
    else if (kind == 4) { // a lampshade glows from within
      col = s.base * (indirect * ao + uSunColor * 0.2 * shadow) + s.base * m2.x * vec3(1.0, 0.82, 0.6) * (0.55 + 0.45 * abs(dot(g, v)));
    } else if (kind == 5) {
      vec3 pic = m2.x > 0.0 ? linear(film(vec2(vUv.x, 1.0 - vUv.y), vSeed)) * 1.9 * m2.x : vec3(0.004);
      s.base = vec3(0.005); s.rough = 0.12; s.ao = 1.0;
      col = lit(s, vW, g, g, v, vRoom, indirect, shadow, open) + pic;
    } else {
      if (kind == 9) { s.ao = mix(0.45, 1.0, ao); }
      col = lit(s, vW, n, g, v, vRoom, indirect, shadow, open);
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
  buildingVeil: THREE.ShaderMaterial;
  item: THREE.ShaderMaterial;
  itemVeil: THREE.ShaderMaterial;
  buildingDepth: THREE.ShaderMaterial;
  itemDepth: THREE.ShaderMaterial;
  /** For a model with its own pictures. */
  own(p: OwnPictures, part: string, wind: boolean): { shown: THREE.ShaderMaterial; depth: THREE.ShaderMaterial | null };
  all: THREE.Material[];
  dispose(): void;
}

/** Colours are added the usual way, the distance in alpha stays that of what is behind the glass. */
const VEIL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export function createMaterials(u: HomeUniforms, q: HomeQuality, eight: boolean): HomeMaterials {
  const base = definesFor(q, eight);
  const all: THREE.Material[] = [];
  const make = (defines: Record<string, string | number>, vertexShader: string, more: THREE.ShaderMaterialParameters = {}, uniforms: Record<string, THREE.IUniform> = {}) => {
    const own = defines.OWN !== undefined;
    // the pictures of a model carry metal and glow in its corners' colours
    const vs = own ? vertexShader.replace('vAo = aData.x;', 'vAo = aData.z; vExtra = aData.xy;').replace('floor(aData.y * 255.0 + 0.5)', '0.0').replace('void main() {', 'varying vec2 vExtra;\nvoid main() {') : vertexShader;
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
    building: make({ BUILDING: '' }, BUILDING_VERTEX),
    buildingVeil: make({ VEIL: '' }, BUILDING_VERTEX, VEIL),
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
    dispose() {
      for (const m of all) m.dispose();
    },
  };
}
