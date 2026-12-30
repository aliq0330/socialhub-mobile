import * as THREE from 'three';

import { loadModel, loadPicture, meshGeometry, packed } from '../../../kit/stage/assets';
import { large } from '@/core/gl/halve';
import type { Air, Day } from '../engine/sim';
import { DEN, JAIL_DOOR } from '../engine/town';

import { createFine, type Fine } from './fine';
import * as FINE from './fineShaders';
import { LIGHT } from './light';

const MODEL = packed('copsrobbers', 'town.glb');
const TILES = packed('copsrobbers', 'tiles.jpg');
const LEAVES = packed('copsrobbers', 'leaves.png');
const COBBLES = packed('copsrobbers', 'ground.jpg');
const LIGHTS = {
  noon: [packed('copsrobbers', 'light_noon.jpg'), packed('copsrobbers', 'ground_noon.jpg')],
  golden: [packed('copsrobbers', 'light_golden.jpg'), packed('copsrobbers', 'ground_golden.jpg')],
  night: [packed('copsrobbers', 'light_night.jpg'), packed('copsrobbers', 'ground_night.jpg')],
  cloudy: [packed('copsrobbers', 'light_cloudy.jpg'), packed('copsrobbers', 'ground_cloudy.jpg')],
} as const;
/** The brightest light and tint a file can hold (`tools/games/copsrobbers/finish.py`). */
const RANGE = '4.0';
const TINT = '2.0';

/** What one day with one weather looks like. Colours are linear. */
interface Look { map: keyof typeof LIGHTS; mood: Tone; top: Tone; mid: Tone; low: Tone; haze: Tone; thick: number; glow: number; night: number; clouds: number; sun: number; exposure: number }
type Tone = readonly [number, number, number];
const CLEAR: Record<Day, Look> = {
  noon: { map: 'noon', mood: [1, 1, 1], top: [0.10, 0.30, 0.78], mid: [0.34, 0.62, 0.98], low: [0.80, 0.92, 1.0], haze: [0.72, 0.84, 0.97], thick: 0.0035, glow: 0.15, night: 0, clouds: 0.42, sun: 1, exposure: 0.8 },
  golden: { map: 'golden', mood: [1, 1, 1], top: [0.16, 0.24, 0.55], mid: [0.80, 0.40, 0.27], low: [1.30, 0.70, 0.30], haze: [0.86, 0.47, 0.27], thick: 0.0042, glow: 0.85, night: 0, clouds: 0.62, sun: 1, exposure: 0.94 },
  night: { map: 'night', mood: [1, 1, 1], top: [0.012, 0.022, 0.075], mid: [0.035, 0.055, 0.155], low: [0.11, 0.11, 0.21], haze: [0.075, 0.085, 0.17], thick: 0.0055, glow: 2.1, night: 1, clouds: 0.35, sun: 1, exposure: 1.5 },
};
/** The look of a match; the weather draws the day after itself. */
export function lookOf(day: Day, air: Air): Look {
  const c = CLEAR[day];
  if (air === 'clear') return c;
  const dark = day === 'night';
  const warm = day === 'golden';
  if (air === 'rain') return dark ? { ...c, mid: [0.03, 0.04, 0.085], low: [0.075, 0.08, 0.125], haze: [0.065, 0.075, 0.12], thick: 0.011, clouds: 1, sun: 0, exposure: 1.55 }
    : { map: 'cloudy', mood: warm ? [1.0, 0.82, 0.72] : [0.86, 0.92, 1.0], top: [0.17, 0.20, 0.26], mid: warm ? [0.42, 0.36, 0.38] : [0.33, 0.38, 0.45], low: warm ? [0.72, 0.52, 0.44] : [0.50, 0.55, 0.61], haze: warm ? [0.55, 0.44, 0.40] : [0.45, 0.50, 0.56], thick: 0.011, glow: 1.5, night: 0, clouds: 1, sun: 0, exposure: 1.12 };
  if (air === 'snow') return dark ? { ...c, mid: [0.06, 0.075, 0.15], low: [0.13, 0.14, 0.22], haze: [0.13, 0.145, 0.23], thick: 0.012, clouds: 1, sun: 0, exposure: 1.4 }
    : { map: 'cloudy', mood: warm ? [1.18, 0.98, 0.90] : [1.06, 1.10, 1.18], top: [0.50, 0.57, 0.68], mid: warm ? [0.85, 0.72, 0.72] : [0.68, 0.75, 0.84], low: warm ? [1.0, 0.82, 0.74] : [0.80, 0.86, 0.93], haze: warm ? [0.92, 0.78, 0.73] : [0.76, 0.82, 0.90], thick: 0.012, glow: 1.3, night: 0, clouds: 1, sun: 0, exposure: 0.98 };
  return dark ? { ...c, top: [0.03, 0.04, 0.09], mid: [0.085, 0.10, 0.17], low: [0.13, 0.14, 0.21], haze: [0.13, 0.145, 0.215], thick: 0.034, clouds: 1, sun: 0, exposure: 1.55 }
    : { map: 'cloudy', mood: warm ? [1.12, 0.92, 0.80] : [1.0, 1.02, 1.05], top: [0.62, 0.66, 0.70], mid: warm ? [0.95, 0.76, 0.62] : [0.74, 0.78, 0.81], low: warm ? [1.0, 0.79, 0.63] : [0.77, 0.80, 0.82], haze: warm ? [0.96, 0.75, 0.60] : [0.74, 0.77, 0.79], thick: 0.034, glow: 1.4, night: 0, clouds: 1, sun: 0, exposure: 1.0 };
}
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** At night a wall right beside a lamp gets very much light: it is held back, the rest stays. */
const SOFT = '\n#ifdef DARK\nL *= 1.08 / (1.0 + 0.20 * max(L.r, max(L.g, L.b)));\n#endif\n'; // i18n-ignore: shader code
/** The bulbs in the cage and in the depot: the bake has them, but by day the camera is set for the sun outside and whoever sits there would see nothing. */
const CELL = '\nif (w.x > 28.25 && w.x < 33.3 && w.z > 2.4 && w.z < 8.3 && w.y < 3.6) L = max(L, vec3(0.0)) * 1.6 + vec3(0.62, 0.42, 0.25) * (0.45 + 0.55 * smoothstep(5.5, 0.5, distance(w, vec3(30.6, 3.1, 5.3))));\n#ifdef BRIGHT\nif (w.x < -28.1 && w.z > -4.4 && w.z < 4.4 && w.y < 4.4) L = L * 1.35 + vec3(0.34, 0.23, 0.13);\n#endif\n'; // i18n-ignore: shader code
const PORCH = '\nif (w.x > 28.15 && w.x < 28.25 && w.y > 3.15 && w.y < 4.1 && w.z > -5.4 && w.z < -0.6) L = max(L, mood * 0.45);\n'; // i18n-ignore: shader code, the strip of wall the porch's roof touches is black in the bake
const END = /* i18n-ignore: shader code */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const NOISE = /* i18n-ignore: shader code */ `
  float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const AIR = /* i18n-ignore: shader code */ `
  uniform vec3 mood; uniform vec3 haze; uniform float thick; uniform vec3 sky; uniform float flash;
  vec3 misty(vec3 c, vec3 at) { float d = distance(at, cameraPosition); float f = 1.0 - exp(-max(0.0, d - 7.0) * thick * (1.0 - 0.5 * smoothstep(6.0, 40.0, at.y))); return mix(c, haze * (1.0 + flash), f); }`;

export type Town = Awaited<ReturnType<typeof loadTown>>;

/** The neighbourhood: walls, roofs and things in twelve parts (what is behind the camera is not drawn), leaves, cobbles and the sky. Its light was worked out in Blender. */
export async function loadTown(quality: { detail: number }, day: Day, air: Air, ultra: THREE.WebGLRenderer | null = null) {
  const look = lookOf(day, air);
  const lights = LIGHTS[look.map];
  const [model, tiles, leaf, cobbles, light, under] = await Promise.all([loadModel(MODEL), loadPicture(TILES), loadPicture(LEAVES), loadPicture(COBBLES, { repeat: 1 }), loadPicture(lights[0]), loadPicture(lights[1])]);
  large(light).anisotropy = under.anisotropy = leaf.anisotropy = 1;
  cobbles.anisotropy = quality.detail < 0.7 ? 2 : 8;
  const group = new THREE.Group();
  const at = LIGHT[look.map];
  const v3 = (t: Tone) => new THREE.Vector3(...t);
  const shared = {
    time: { value: 0 }, mood: { value: v3(look.mood) }, haze: { value: v3(look.haze) }, thick: { value: look.thick }, glow: { value: look.glow }, sky: { value: v3(look.mid) }, flash: { value: 0 }, wind: { value: air === 'rain' ? 1.6 : 1 },
    sunDir: { value: v3(at.dir) }, sunTone: { value: v3(at.sun).multiplyScalar(look.sun) },
  };
  // "Ultra": the same places in finer surfaces (fine.ts)
  const fine: Fine | null = ultra ? createFine(ultra, { ...look, clear: air === 'clear', day }, at, NOISE) : null;
  const all = fine ? { ...shared, ...fine.uniforms } : shared;
  const defines: Record<string, string> = { ...fine?.defines };
  if (look.night) defines.DARK = '';
  if (look.exposure < 0.9) defines.BRIGHT = '';
  if (air === 'snow') defines.SNOW = '';
  if (air === 'rain') defines.WET = '';
  if (quality.detail >= 0.7) defines.FINE = '';

  const PLACE = /* i18n-ignore: shader code */ `
    vec3 picture(sampler2D map, vec2 u, float tile) {
      if (tile > 30.0) return texture2D(map, u).rgb;
      vec2 cell = vec2(mod(tile, 4.0), floor(tile * 0.25)) * 0.25;
      return textureGrad(map, cell + 0.015625 + fract(u) * 0.21875, dFdx(u) * 0.21875, dFdy(u) * 0.21875).rgb;
    }`;
  const solid = new THREE.ShaderMaterial({
    uniforms: { ...all, map: { value: tiles }, light: { value: light } }, defines,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec2 uv1; attribute vec2 uv2; attribute vec4 color; uniform float time; uniform float wind;
      varying vec2 u; varying vec2 l; varying vec4 c; varying vec3 w; flat varying float tile;
      void main() {
        u = uv; l = uv1; tile = uv2.x; c = vec4(color.rgb * color.rgb * ${TINT}, color.a); vec4 p = modelMatrix * vec4(position, 1.0);
        float s = uv2.y * 0.005; if (s > 0.0) { float a = time * 2.1 * wind + p.x * 0.9 + p.z * 1.1; p.x += (sin(a) * 0.09 + sin(a * 0.43 + 1.7) * 0.08) * s * wind; p.z += (cos(a * 0.83) * 0.12 + 0.10 * sin(a * 0.37)) * s * wind; }
        // roof and columns of the police station's porch are not there (all their corners in one point behind the wall) while the camera is in it: the police start there and look at the street
        if (p.x > 26.3 && p.x < 28.08 && p.z > -5.4 && p.z < -0.6 && p.y < 4.45 && (p.y > 0.32 || (p.y > 0.2 && p.x > 26.74)) && cameraPosition.x > 25.9 && cameraPosition.y < 4.8 && cameraPosition.z > -5.9 && cameraPosition.z < -0.1) p.xyz = vec3(31.0, 1.5, -3.0);
        w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: fine ? FINE.SOLID({ range: RANGE, soft: SOFT, cell: CELL, porch: PORCH, place: PLACE, noise: NOISE, end: END }) : /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; uniform float glow; varying vec2 u; varying vec2 l; varying vec4 c; varying vec3 w; flat varying float tile; ${AIR} ${PLACE} ${NOISE}
      void main() {
        vec3 own = picture(map, u, tile); vec3 base = own * c.rgb; vec3 L = texture2D(light, l).rgb * ${RANGE} * mood + flash * 0.5; ${SOFT} ${CELL} ${PORCH}
        #if defined(SNOW) || defined(WET)
          vec3 n = normalize(cross(dFdx(w), dFdy(w))); float open = smoothstep(0.22, 0.55, max(L.g, L.b)) * (abs(w.x) > 28.05 && w.y < 4.2 ? 0.0 : 1.0);
          #ifdef SNOW
            float lies = smoothstep(0.45, 0.8, n.y + (noise(w.xz * 2.3 + w.y) - 0.5) * 0.35) * open; base = mix(base, vec3(0.80, 0.84, 0.92) * (0.93 + 0.10 * noise(w.xz * 9.0)), lies * 0.94);
          #else
            float lies = smoothstep(0.4, 0.8, n.y) * open; base *= 1.0 - 0.38 * lies;
          #endif
        #endif
        vec3 col = base * L + own * c.rgb * c.a * glow * (0.55 + 0.75 * max(own.r, own.g));
        #ifdef WET
          vec3 e = normalize(cameraPosition - w); col = mix(col, sky * 1.1, lies * (0.10 + 0.55 * pow(1.0 - max(e.y, 0.0), 4.0)));
        #endif
        gl_FragColor = vec4(misty(col, w), 1.0); ${END}
      }`,
  });
  const add = (name: string, mat: THREE.Material, scale = 1): THREE.Mesh => { const g = meshGeometry(model, name); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.scale.setScalar(scale); m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m); return m; };
  const thin: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i += 1) { add(`solid${i}`, solid, 1 / 400); thin.push(add(`thin${i}`, solid, 1 / 400)); } // i18n-ignore: names in the model

  // the city behind: light by a formula, no picture of it
  add('far', new THREE.ShaderMaterial({
    uniforms: { ...all, map: { value: tiles }, high: { value: v3(at.high) } }, defines,
    vertexShader: `attribute vec2 uv2; attribute vec4 color; varying vec2 u; varying vec4 c; varying vec3 w; flat varying float tile; void main() { u = uv; tile = uv2.x; c = vec4(color.rgb * color.rgb * ${TINT}, color.a); vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, // i18n-ignore: shader code
    fragmentShader: fine ? FINE.FAR({ place: PLACE, noise: NOISE, end: END }) : /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform float glow; uniform vec3 sunDir; uniform vec3 sunTone; uniform vec3 high; varying vec2 u; varying vec4 c; varying vec3 w; flat varying float tile; ${AIR} ${PLACE}
      void main() {
        vec3 n = normalize(cross(dFdx(w), dFdy(w))); vec3 own = picture(map, u, tile); vec3 base = own * c.rgb;
        #ifdef SNOW
          base = mix(base, vec3(0.82, 0.86, 0.94), smoothstep(0.35, 0.7, n.y));
        #endif
        vec3 L = (high * (0.55 + 0.35 * n.y) + sunTone * max(0.0, dot(n, sunDir)) * 0.85) * mood; vec3 col = base * L + own * c.rgb * c.a * glow * 0.8;
        float d = distance(w, cameraPosition); gl_FragColor = vec4(mix(misty(col, w), haze * (1.0 + flash), 1.0 - exp(-d * 0.0042)), 1.0); ${END}
      }`,
  }), 1 / 200);

  const dayIs = ['noon', 'golden', 'night', 'cloudy'].indexOf(look.map); // i18n-ignore: names of pictures
  const leaves = add('leaves', new THREE.ShaderMaterial({
    uniforms: { ...all, map: { value: leaf }, tone: { value: new THREE.Vector3(...({ noon: [1.0, 1.0, 0.86], golden: [1.28, 0.95, 0.60], night: [0.75, 0.98, 1.3], cloudy: [0.96, 1.0, 1.04] } as const)[look.map]) } }, defines, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 color; uniform float time; uniform float wind; varying vec2 u; varying float k; varying vec3 w; void main() { u = uv; k = color[${dayIs}]; k = k * k * ${RANGE}; vec4 p = modelMatrix * vec4(position, 1.0); float a = time * 1.7 * wind + p.x * 0.7 + p.z * 0.9; float s = smoothstep(1.0, 5.0, p.y) * 0.06 * wind; p.x += sin(a) * s; p.y += sin(a * 1.7 + p.x) * s * 0.6; w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`, // i18n-ignore: shader code
    fragmentShader: fine ? FINE.LEAVES({ noise: NOISE, end: END }) : /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform vec3 tone; varying vec2 u; varying float k; varying vec3 w; ${AIR}
      void main() {
        vec4 t = texture2D(map, u); if (t.a < 0.42) discard; vec3 base = t.rgb;
        #ifdef SNOW
          base = mix(base, vec3(0.80, 0.84, 0.92), smoothstep(0.10, 0.30, t.g) * 0.75);
        #endif
        gl_FragColor = vec4(misty(base * (k * tone * mood + flash * 0.4) * 1.12, w), 1.0); ${END}
      }`,
  }));
  leaves.frustumCulled = false;

  /* ------------------------------------------------ the cobbles, with chalk, puddles or snow on them */
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(56.6, 38).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...all, map: { value: cobbles }, light: { value: under }, atlas: { value: tiles }, den: { value: new THREE.Vector4(DEN.x, DEN.z, DEN.r, 0) }, door: { value: new THREE.Vector4(JAIL_DOOR.x, JAIL_DOOR.z, JAIL_DOOR.r, 0) } }, defines,
    vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: fine ? FINE.GROUND({ range: RANGE, soft: SOFT, cell: CELL, noise: NOISE, end: END }) : /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; uniform sampler2D atlas; uniform vec4 den; uniform vec4 door; uniform float time; uniform float glow; varying vec3 w; ${AIR} ${NOISE}
      float line(float d, float half_) { float e = fwidth(d) + 0.004; return 1.0 - smoothstep(half_ - e, half_ + e, abs(d)); }
      void main() {
        vec2 q = w.xz; vec3 base = texture2D(map, q * 0.27).rgb; float grain = base.g; float wide = noise(q * 0.33) * 0.65 + noise(q * 1.1) * 0.35;
        base *= 0.80 + 0.42 * wide; vec3 L = texture2D(light, vec2((q.x + 28.3) / 56.6, (q.y + 19.0) / 38.0)).rgb * ${RANGE} * mood + flash * 0.5; ${SOFT} ${CELL}
        // chalk: the line no policeman crosses, the place at the cage, and a game of hopscotch
        float d = distance(q, den.xy) - den.z; float chalk = line(d, 0.09) * (0.55 + 0.45 * noise(q * 14.0)); chalk = max(chalk, line(distance(q, door.xy) - door.z, 0.06) * step(0.0, sin(atan(q.y - door.y, q.x - door.x) * 14.0)) * 0.7);
        vec2 h = (q - vec2(4.4, -1.9)) / vec2(4.6, 1.72); if (h.x > 0.0 && h.x < 1.0 && h.y > 0.0 && h.y < 1.0) chalk = max(chalk, texture2D(atlas, vec2(0.50049, 0.90674) + h * vec2(0.24902, 0.09277)).r * 0.8);
        chalk *= 0.45 + 0.75 * smoothstep(0.10, 0.42, grain);
        #ifdef SNOW
          float lies = smoothstep(0.25, 0.55, wide + 0.22) * 0.9; base = mix(base, vec3(0.80, 0.84, 0.92) * (0.90 + 0.14 * noise(q * 5.0)), clamp(lies, 0.0, 0.94)); chalk *= 0.35; base = mix(base, vec3(0.55, 0.62, 0.75), line(d, 0.09) * 0.5);
        #endif
        base = mix(base, vec3(0.92, 0.90, 0.85), chalk);
        base *= mix(vec3(1.0), vec3(1.04, 1.0, 0.93), smoothstep(0.2, -0.6, d));
        vec3 col = base * L;
        #ifdef WET
          vec3 e = normalize(cameraPosition - w); float pool = smoothstep(0.50, 0.68, wide + (0.3 - grain) * 0.25); col *= mix(0.62, 0.40, pool); vec2 rip = vec2(0.0);
          #ifdef FINE
            vec2 c0 = floor(q * 1.6); vec2 f = fract(q * 1.6) - 0.5; float t = fract(time * 0.9 + hash(c0)); vec2 o = f - (vec2(hash(c0 + floor(time * 0.9 + hash(c0))), hash(c0 + 7.0)) - 0.5) * 0.5; float r = length(o); rip = o * sin((r - t * 0.42) * 44.0) * smoothstep(0.09, 0.0, abs(r - t * 0.42)) * (1.0 - t) * 1.6;
          #endif
          vec3 r3 = reflect(-e, normalize(vec3((grain - 0.3) * 0.22 * (1.0 - pool) + rip.x, 1.0, (base.r - 0.3) * 0.18 * (1.0 - pool) + rip.y)));
          // where the look, bounced off the street, meets the houses: warm windows and lamps, above them the sky
          vec2 k2 = (vec2(28.0, 6.4) * sign(r3.xz) - q) / (r3.xz + sign(r3.xz) * 0.0001); float hit = max(0.6, max(0.0, min(max(k2.x, 0.0), max(k2.y, 0.0)))); vec3 m = w + r3 * hit; float along = k2.x < k2.y ? m.z : m.x; float bay = 0.5 + 0.5 * cos(along * 2.1);
          vec3 over = mix(vec3(1.0, 0.56, 0.24) * glow * 0.42 * bay * bay * smoothstep(3.4, 1.6, m.y) + sky * 0.35, sky * 1.25, smoothstep(5.0, 9.0, m.y)); float grazing = pow(1.0 - max(e.y, 0.0), 3.0);
          col = mix(col, over, clamp((0.10 + 0.75 * grazing) * (0.35 + 0.65 * pool), 0.0, 0.85));
        #endif
        gl_FragColor = vec4(misty(col, w), 1.0); ${END}
      }`,
  }));
  floor.matrixAutoUpdate = false;
  group.add(floor);

  /* ------------------------------------------------ the sky */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, defines,
    uniforms: { ...all, top: { value: v3(look.top) }, mid: { value: v3(look.mid) }, low: { value: v3(look.low) }, night: { value: look.night * look.sun }, clouds: { value: look.clouds }, disc: { value: look.sun } },
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: fine ? FINE.DOME({ noise: NOISE, end: END }) : /* i18n-ignore: shader code */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; uniform vec3 sunTone; uniform float night; uniform float clouds; uniform float disc; uniform float time; uniform float flash; varying vec3 d; ${NOISE}
      void main() {
        vec3 v = normalize(d); float y = max(v.y, 0.0); vec3 c = mix(mix(low, mid, smoothstep(0.0, 0.26, y)), top, smoothstep(0.18, 0.85, y)); float s = max(dot(v, sunDir), 0.0);
        vec2 q = v.xz / (y + 0.22) * 1.7; float n = noise(q + time * 0.012) * 0.50 + noise(q * 2.3 - time * 0.016) * 0.28;
        #ifdef FINE
          n += noise(q * 5.1 + time * 0.02) * 0.14 + noise(q * 11.0) * 0.08;
        #else
          n += 0.11;
        #endif
        float cover = smoothstep(0.80 - clouds * 0.42, 1.02 - clouds * 0.36, n) * smoothstep(0.02, 0.16, y); vec3 lit = mix(low, vec3(1.0), 0.35 * (1.0 - night)) * (0.75 + 0.5 * n) * mix(1.0, 0.35, night) + sunTone * 0.16 * pow(s, 6.0);
        c = mix(c, disc > 0.5 ? lit : mix(mid, low, 0.45) * (0.72 + 0.5 * n), cover * 0.8);
        c += sunTone * disc * (pow(s, 90.0) * 0.30 + pow(s, 9.0) * 0.10) * (1.0 - night) * (1.0 - cover * 0.6);
        c += disc * (1.0 - cover) * mix(sunTone * 2.4 * smoothstep(0.9988, 0.9993, s), vec3(1.0, 0.96, 0.86) * (smoothstep(0.9984, 0.9988, s) * (0.8 + 0.2 * noise(v.xy * 60.0)) + pow(s, 260.0) * 0.35), night);
        #ifdef FINE
          if (night > 0.5) { vec3 g = floor(v * 140.0); float k = hash(g.xy + g.z * 17.3); c += step(0.9945, k) * smoothstep(0.08, 0.4, y) * (1.0 - cover) * (0.5 + 0.4 * sin(time * 2.0 + k * 900.0)); }
        #endif
        gl_FragColor = vec4(c + flash * 0.45, 1.0); ${END}
      }`,
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; group.add(dome);

  if (fine) {
    const built = group.children.filter((o): o is THREE.Mesh => o !== floor && o !== dome && o !== leaves);
    fine.shadows(built.map((m) => m.geometry), built.map((m) => m.scale.x), leaves.geometry, leaf);
    // the street as windows and puddles see it: the same things once more, without rails and wires
    for (const o of group.children as THREE.Mesh[]) if (!thin.includes(o)) { const m = new THREE.Mesh(o.geometry, o.material); m.scale.copy(o.scale); m.matrixAutoUpdate = false; m.updateMatrix(); m.renderOrder = o.renderOrder; m.frustumCulled = o.frustumCulled; fine.street.add(m); }
  }

  const sunny = (x: number, z: number, y: number): number => {
    const list = y > 3 ? at.roofs : at.street;
    if (!list || look.sun === 0) return 0;
    const fx = Math.max(0, Math.min(55.99, x + 28)); const fz = Math.max(0, Math.min(36.99, z + 18.5)); const i = Math.floor(fx); const j = Math.floor(fz); const a = fx - i; const b = fz - j;
    const g = (p: number, q: number) => (list.charCodeAt(q * 57 + p) - 48) / 9;
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  return {
    group, look, fine, exposure: look.exposure,
    /** The sun and the sky for whoever stands here: `sun` 0..1 of the full sun, `sky` the light from everywhere. */
    lightAt(x: number, z: number, y: number, sky: THREE.Color): number {
      const i = Math.max(0, Math.min(28, Math.round((x + 28) / 2))); const j = Math.max(0, Math.min(18, Math.round((z + 18) / 2)));
      if (y > 3) sky.setRGB(at.high[0] * 0.6 + at.low[0] * 0.4, at.high[1] * 0.6 + at.low[1] * 0.4, at.high[2] * 0.6 + at.low[2] * 0.4);
      else { const n = (j * 29 + i) * 3; const v = (k: number) => (SIGNS.indexOf(at.sky[n + k]!) / 61) ** 2 * 4; sky.setRGB(v(0), v(1), v(2)); }
      sky.r *= look.mood[0]; sky.g *= look.mood[1]; sky.b *= look.mood[2];
      return sunny(x, z, y);
    },
    sun: { dir: at.dir, tone: at.sun.map((c) => c * look.sun) as unknown as Tone },
    /** A flash of lightning, 0..1. */
    flash(k: number) { shared.flash.value = k; },
    update(dt: number) { shared.time.value = (shared.time.value + dt) % 4000; },
    /** Too slow: rails and wires far from the middle go. */
    lighten() { thin.forEach((m, i) => { m.visible = i === 1 || i === 4; }); },
    dispose() { fine?.dispose(); for (const t of [tiles, leaf, cobbles, light, under]) t.dispose(); },
  };
}
