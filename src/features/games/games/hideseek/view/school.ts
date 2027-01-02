import * as THREE from 'three';

import { loadModel, loadPicture, packed } from '../../../kit/stage/assets';
import { large } from '@/core/gl/halve';
import { PLACE_IDS, worldAt } from '../engine/places';

import { inView, roomsInView, type InView } from './rooms';
import { SHINE } from './shine';
import { SHINE as MUSEUM } from './shineMuseum';
import { SHINE as TOYSHOP } from './shineToyshop';

/** Every place has a pack of its own (tools/packs.mjs); the school lies with the people. */
const FILES = [
  { model: packed('hideseek', 'school.glb'), tiles: packed('hideseek', 'tiles.jpg'), light: packed('hideseek', 'light.jpg'), flicker: packed('hideseek', 'flicker.jpg'), still: packed('hideseek', 'still.jpg'), shine: SHINE },
  { model: packed('hideseekmuseum', 'place.glb'), tiles: packed('hideseekmuseum', 'tiles.jpg'), light: packed('hideseekmuseum', 'light.jpg'), flicker: packed('hideseekmuseum', 'flicker.jpg'), still: packed('hideseekmuseum', 'still.jpg'), shine: MUSEUM },
  { model: packed('hideseektoyshop', 'place.glb'), tiles: packed('hideseektoyshop', 'tiles.jpg'), light: packed('hideseektoyshop', 'light.jpg'), flicker: packed('hideseektoyshop', 'flicker.jpg'), still: packed('hideseektoyshop', 'still.jpg'), shine: TOYSHOP },
] as const satisfies readonly Record<'model' | 'tiles' | 'light' | 'flicker' | 'still' | 'shine', unknown>[];
/** The brightest value of the light pictures, and how much brighter than its picture a colour may make a surface (`tools/games/hideseek/finish.py`). */
const RANGE = 2;
const TINT = 2;
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Torches that shine at the same time. */
export const BEAMS = 4;
/** The way of the moonlight (`moon` in tools/games/hideseek/school.py). */
const MOONS = { school: new THREE.Vector3(0.4, -0.7, 1).normalize(), museum: new THREE.Vector3(0.25, -0.9, 1).normalize(), toyshop: new THREE.Vector3(-0.3, -0.8, 1).normalize() } as const;

/** What every material of the scene shares: the torches, the tubes that flicker, the colour of the night. */
export interface Shared {
  [name: string]: THREE.IUniform;
  /** Where a torch is and where a wall ends its light (0 = off); where it points; its colour. */
  beamAt: { value: THREE.Vector4[] }; beamTo: { value: THREE.Vector3[] }; beamTone: { value: THREE.Color[] };
  /** 0 = the tubes are off, 1 = on. */
  flick: { value: number };
  /** Multiplies everything the night lights; what is left in the darkest corner. */
  mood: { value: THREE.Color }; fill: { value: THREE.Color };
  time: { value: number };
}
export const sharedOf = (light: string): Shared => ({
  beamAt: { value: Array.from({ length: BEAMS }, () => new THREE.Vector4()) }, beamTo: { value: Array.from({ length: BEAMS }, () => new THREE.Vector3(0, 0, 1)) }, beamTone: { value: Array.from({ length: BEAMS }, () => new THREE.Color('#FFF0D2')) },
  flick: { value: 1 }, mood: { value: new THREE.Color(light) }, fill: { value: new THREE.Color(0.055, 0.072, 0.1) }, time: { value: 0 },
});

/** Light of the torches on a surface, and how a colour reaches the eye. `beams` = how many are looked at (fewer on an old phone). */
export const torchCode = (beams: number): string => /* i18n-ignore: shader code */ `
  uniform vec4 beamAt[${BEAMS}]; uniform vec3 beamTo[${BEAMS}]; uniform vec3 beamTone[${BEAMS}]; uniform float flick; uniform vec3 mood; uniform vec3 fill; uniform float time;
  vec3 torches(vec3 w, vec3 n) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${beams}; i++) {
      vec3 v = w - beamAt[i].xyz; float far = beamAt[i].w; float d = length(v);
      if (d > far) continue;
      v /= max(d, 0.001); float c = dot(v, beamTo[i]);
      float ring = smoothstep(0.86, 0.955, c) * 0.62 + smoothstep(0.955, 0.992, c) * 0.5 + smoothstep(0.4, 0.95, c) * 0.05;
      float k = max(0.0, 1.0 - d / 13.0);
      sum += beamTone[i] * ring * (0.22 + 0.78 * max(0.0, -dot(n, v))) * k * (2.2 / (1.0 + d * d * 0.05)) * (0.3 + 0.7 * smoothstep(0.4, 2.6, d));
    }
    return sum;
  }
  vec3 eye(vec3 c, vec3 w) {
    float d = length(w - cameraPosition);
    c = mix(vec3(0.012, 0.02, 0.036) * mood, c, exp(-d * 0.028));
    c = 1.0 - exp(-c * 2.15);
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    return max(vec3(0.0), c + grain * 0.0016);
  }`;

export interface School {
  group: THREE.Group;
  /** The light on the ground at a place, with the tubes as they shine now. */
  lightAt(x: number, z: number, out: THREE.Color): THREE.Color;
  /** The same as it is stored: the night's light, and that of the tubes (`w`), which the shader multiplies by `mood` and `flick`. */
  glowAt(x: number, z: number, out: THREE.Vector4): THREE.Vector4;
  /** Draws only the rooms in the picture; the answer says of every place (and how wide something is there) whether it can be in it. */
  show(camera: THREE.PerspectiveCamera): (x: number, z: number, wide: number) => boolean;
  dispose(): void;
}

export async function loadSchool(quality: { reflections: boolean; detail: number }, shared: Shared, sky: string, place: number): Promise<School> {
  const w = worldAt(place);
  const files = FILES[place] ?? FILES[0]!;
  const MOON = MOONS[PLACE_IDS[place] ?? 'school'];
  const [model, tiles, light, flicker, still] = await Promise.all([loadModel(files.model), loadPicture(files.tiles), loadPicture(files.light), loadPicture(files.flicker), loadPicture(files.still)]);
  large(light);
  large(flicker);
  large(still);
  // every surface has its own rectangle in the light: smaller versions of the picture would mix them
  for (const t of [light, flicker]) { t.anisotropy = 1; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  const weak = quality.detail < 1;
  const TORCH = torchCode(weak ? 2 : BEAMS);
  const group = new THREE.Group();
  const END = /* i18n-ignore: shader code */ `gl_FragColor = vec4(eye(col, w), 1.0);
        #include <colorspace_fragment>`;
  // rooms: small tiles in a colour, times the light that was worked out for every place
  const shell = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: tiles }, light: { value: light }, flicker: { value: flicker } },
    vertexShader: /* i18n-ignore: shader code */ `
      #ifndef USE_COLOR
      attribute vec3 color;
      #endif
      #ifndef USE_UV1
      attribute vec2 uv1;
      #endif
      varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; varying vec3 n;
      void main() { u = uv; l = uv1; c = color * color * ${TINT.toFixed(1)}; n = normal; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; uniform sampler2D flicker; varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; varying vec3 n; ${TORCH}
      void main() {
        vec3 lit = texture2D(light, l).rgb * mood + texture2D(flicker, l).r * vec3(0.84, 0.97, 1.04) * flick;
        vec3 col = texture2D(map, u).rgb * c * (lit * ${(RANGE * 1.28).toFixed(1)} + fill + torches(w, normalize(n)));
        ${END}
      }`,
  });
  // furniture: its own picture, the light in its points
  const props = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: still } }, vertexColors: true,
    vertexShader: /* i18n-ignore: shader code */ `
      varying vec2 u; varying vec4 c; varying vec3 w; varying vec3 n;
      void main() { u = uv; c = color; c *= c; n = normal; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; varying vec2 u; varying vec4 c; varying vec3 w; varying vec3 n; ${TORCH}
      void main() { vec3 col = texture2D(map, u).rgb * ((c.rgb * mood + c.a * vec3(0.84, 0.97, 1.04) * flick) * ${RANGE.toFixed(1)} + fill + torches(w, normalize(n))); ${END} }`,
  });
  // tubes, signs, displays: the ones marked in `uv.x` flicker
  const glow = new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* i18n-ignore: shader code */ `
      #ifndef USE_COLOR
      attribute vec3 color;
      #endif
      varying float f; varying vec3 c; varying vec3 w; void main() { f = uv.x; c = color * ${TINT.toFixed(1)}; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `varying float f; varying vec3 c; varying vec3 w; ${TORCH} void main() { vec3 col = c * mix(1.0, 0.08 + flick, step(0.5, f)); ${END} }`,
    side: THREE.DoubleSide,
  });
  // the night behind the windows is as far away as a sky: trees, stars and the moon follow the direction one looks in
  const glass = new THREE.ShaderMaterial({
    uniforms: { ...shared, sky: { value: new THREE.Color(sky) }, moon: { value: MOON.clone().negate() } }, side: THREE.DoubleSide,
    vertexShader: /* i18n-ignore: shader code */ `varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 w; uniform vec3 sky; uniform vec3 moon; ${TORCH}
      void main() {
        vec3 d = normalize(w - cameraPosition); float a = atan(d.x, d.z); float m = max(0.0, dot(d, moon));
        vec3 col = sky * (0.5 - 0.3 * clamp(d.y * 1.6, 0.0, 1.0)) + vec3(0.75, 0.86, 1.0) * (smoothstep(0.9988, 0.9992, m) * 1.6 + pow(m, 90.0) * 0.5 + pow(m, 12.0) * 0.16);
        vec2 q = vec2(a, d.y) * 46.0; vec2 g = floor(q); float s = fract(sin(dot(g, vec2(12.99, 78.23))) * 43758.5); vec2 o = fract(q) - 0.5 - 0.3 * vec2(fract(s * 91.0) * 2.0 - 1.0, fract(s * 57.0) * 2.0 - 1.0); col += step(0.86, s) * (0.25 + fract(s * 131.0) * 0.6) * smoothstep(0.075, 0.02, length(o));
        float trees = 0.04 + 0.05 * sin(a * 9.0) + 0.035 * sin(a * 23.0 + 1.0) + 0.02 * sin(a * 61.0) + 0.01 * sin(a * 140.0);
        col = mix(vec3(0.006, 0.011, 0.02), col, smoothstep(-0.012, 0.012, d.y - trees));
        // the lamp in the street before the entrance
        col += vec3(1.0, 0.6, 0.26) * pow(max(0.0, dot(d, normalize(vec3(15.6, 4.6, 29.0) - cameraPosition))), 160.0) * 0.9 * step(20.0, w.z);
        gl_FragColor = vec4(1.0 - exp(-col * 1.6), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const rooms = new Map<string, THREE.Mesh[]>();
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.matrixAutoUpdate = false;
    // the loader writes "+" out of names
    const raw = String(m.userData.name ?? m.name);
    const id = w.rooms.find((r) => raw.startsWith(r.id))?.id;
    m.material = raw === 'glass' ? glass : raw === 'glow' ? glow : raw === id ? shell : props;
    if (id) { const list = rooms.get(id) ?? []; list.push(m); rooms.set(id, list); } else m.frustumCulled = false;
  });
  group.add(model);

  // moonlight in the dusty air under the windows that the moon shines through
  if (!weak) {
    const v: number[] = [];
    const k: number[] = [];
    for (const l of w.lines) if (l.across && l.at === 0) for (const [a, b, low, high] of l.glass ?? []) for (let i = 0; i < 3; i += 1) {
      const x = a + ((b - a) * (i + 0.5)) / 3;
      const far = low / -MOON.y;
      const p = [[x - 0.32, high], [x + 0.32, high], [x + 0.32, low], [x - 0.32, low]] as const;
      const quad = (q: readonly (readonly [number, number, number, number])[]) => { for (const n of [0, 1, 2, 0, 2, 3]) { v.push(q[n]![0], q[n]![1], q[n]![2]); k.push(q[n]![3]); } };
      // a sheet from the upper and one from the lower edge of the pane down to the ground
      for (const [s, e] of [[p[0], p[1]], [p[3], p[2]]] as const) { const t = s[1] / -MOON.y; const r = Math.min(t, far + 1.6); quad([[s[0], s[1], 0.2, 1], [e[0], e[1], 0.2, 1], [e[0] + MOON.x * r, e[1] + MOON.y * r, 0.2 + MOON.z * r, 0], [s[0] + MOON.x * r, s[1] + MOON.y * r, 0.2 + MOON.z * r, 0]]); }
      quad([[x, high, 0.2, 1], [x, low, 0.2, 1], [x + MOON.x * far, 0, 0.2 + MOON.z * far, 0], [x + MOON.x * (far + 1.6), Math.max(0, high + MOON.y * (far + 1.6)), 0.2 + MOON.z * (far + 1.6), 0]]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('k', new THREE.Float32BufferAttribute(k, 1));
    const rays = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* i18n-ignore: shader code */ `attribute float k; varying float a; varying vec3 w; void main() { a = k; w = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* i18n-ignore: shader code */ `varying float a; varying vec3 w; uniform vec3 mood; uniform float time;
        void main() { float dust = 0.75 + 0.25 * sin(w.x * 3.1 + time * 0.25) * sin(w.y * 4.3 - time * 0.18); gl_FragColor = vec4(vec3(0.42, 0.6, 0.95) * mood * a * dust * 0.075, 1.0); }`,
    }));
    rays.renderOrder = 3;
    group.add(rays);
  }

  const rows = files.shine;
  const cell = (x: number, z: number, k: number): number => { const row = rows[Math.max(0, Math.min(rows.length - 1, z))] ?? ''; const v = SIGNS.indexOf(row[Math.max(0, Math.min(w.w * 2 - 1, x)) * 4 + k] ?? '0') / 61; return v * v; };
  const v3 = new THREE.Vector3();
  const v4 = new THREE.Vector4();
  const glowAt = (x: number, z: number, out: THREE.Vector4): THREE.Vector4 => {
    const [fx, fz] = [x * 2 - 0.5, z * 2 - 0.5];
    const [x0, z0] = [Math.floor(fx), Math.floor(fz)];
    const [a, b] = [fx - x0, fz - z0];
    const at = (k: number): number => ((cell(x0, z0, k) * (1 - a) + cell(x0 + 1, z0, k) * a) * (1 - b) + (cell(x0, z0 + 1, k) * (1 - a) + cell(x0 + 1, z0 + 1, k) * a) * b) * RANGE;
    return out.set(at(0), at(1), at(2), at(3));
  };
  let shown: InView | null = null;
  const wanted = (x: number, z: number, wide: number): boolean => shown !== null && inView(shown, x, z, wide);
  return {
    group,
    lightAt(x, z, out) {
      const v = glowAt(x, z, v4);
      const [m, f] = [shared.mood.value, v.w * shared.flick.value];
      return out.setRGB(v.x * m.r + f * 0.84, v.y * m.g + f * 0.97, v.z * m.b + f * 1.04);
    },
    glowAt,
    show(camera) {
      camera.getWorldDirection(v3);
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
      // looking steeply up or down the picture reaches further round
      shown = roomsInView(w, camera.position.x, camera.position.z, Math.atan2(v3.x, v3.z), Math.min(Math.PI, half / Math.max(0.35, Math.hypot(v3.x, v3.z)) + 0.06));
      for (const [id, list] of rooms) for (const m of list) m.visible = shown.parts.has(id);
      return wanted;
    },
    dispose() { for (const t of [tiles, light, flicker, still]) t.dispose(); },
  };
}
