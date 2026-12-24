import * as THREE from 'three';

import { HIDESEEK_PACKS } from '@/core/packs';

import { loadModel, loadPicture } from '../../../kit/stage/assets';
import type { SightLine } from '../../../kit/stage/sight';
import { LINES, PLACE, POOL } from '../engine/villa';

import { SHINE } from './shine';

/** The game's files travel in one pack (tools/packs.mjs). */
const packed = (name: string) => ({ packs: HIDESEEK_PACKS, name });

const MODEL = packed('villa.glb');
const TILES = packed('tiles.jpg');
const LIGHT = packed('light.jpg');
const STUFF = packed('stuff.jpg');
/** The brightest value of the light picture, and how much brighter than its picture a colour may make a surface (`tools/games/hideseek/finish.py`). */
const RANGE = 2.4;
const TINT = 2;
const SIGNS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Walls as lines, with gaps where the doors are. */
export const SIGHT_LINES: readonly SightLine[] = LINES.flatMap((l): SightLine[] => {
  const out: SightLine[] = [];
  let a = l.from;
  const put = (p: number, q: number) => { if (q > p) out.push(l.across ? [p, l.at, q, l.at, -1] : [l.at, p, l.at, q, -1]); };
  for (const [p, q] of [...l.open].sort((x, y) => x[0] - y[0])) { put(a, p); a = q; }
  put(a, l.to);
  return out;
});

/** What every material of the scene shares: the player's sight, the hour, and the way from the camera to the player that must stay free. */
export interface Shared {
  [name: string]: THREE.IUniform;
  sight: { value: THREE.Texture | null }; frame: { value: THREE.Vector3 };
  /** 0 = everything is in sight, 1 = what the player does not see lies in the shade. */
  shade: { value: number };
  mood: { value: THREE.Color }; time: { value: number };
  focus: { value: THREE.Vector3 };
}
export const sharedOf = (light: string): Shared => ({ sight: { value: null }, frame: { value: new THREE.Vector3(0, 0, 0) }, shade: { value: 0 }, mood: { value: new THREE.Color(light) }, time: { value: 0 }, focus: { value: new THREE.Vector3(0, -50, 0) } });

export const SEEN = /* i18n-ignore: shader code */ `
  uniform sampler2D sight; uniform vec3 frame; uniform float shade; uniform vec3 mood; uniform float time;
  float seen(vec3 w) { vec2 q = (w.xz - frame.xy) * frame.z; vec2 e = step(abs(q), vec2(0.49)); return mix(1.0, texture2D(sight, q + 0.5).r * e.x * e.y, shade); }
  vec3 veiled(vec3 c, float v) { float g = dot(c, vec3(0.3, 0.55, 0.15)); return mix(mix(vec3(g), c, 0.45) * vec3(0.4, 0.45, 0.6), c, v); }`;
/** Whatever stands between the camera and the player opens up. */
const FREE = /* i18n-ignore: shader code */ `
  uniform vec3 focus;
  void open(vec3 w) {
    vec3 a = focus - cameraPosition; float l = length(a); a /= l; vec3 q = w - cameraPosition; float t = dot(q, a); float r = length(q - a * t);
    if (w.y < 0.1 || t > l - 0.45 || r > 1.75) return;
    float keep = smoothstep(0.95, 1.7, r); vec2 p = mod(floor(gl_FragCoord.xy), 4.0);
    float b = mod(p.x * 5.0 + p.y * 9.0 + mod(p.x * p.y, 3.0) * 4.0, 16.0) / 16.0;
    if (keep < b + 0.03) discard;
  }`;

export interface Villa {
  group: THREE.Group;
  /** The daylight on the ground at a place. */
  lightAt(x: number, z: number, out: THREE.Color): THREE.Color;
  dispose(): void;
}

export async function loadVilla(quality: { reflections: boolean; detail: number }, shared: Shared): Promise<Villa> {
  const [model, tiles, light, stuff] = await Promise.all([loadModel(MODEL), loadPicture(TILES), loadPicture(LIGHT), loadPicture(STUFF)]);
  light.anisotropy = 1;
  const group = new THREE.Group();
  const vertex = (own: string) => /* i18n-ignore: shader code */ `
    #ifndef USE_COLOR
    attribute vec3 color;
    #endif
    #ifndef USE_UV1
    attribute vec2 uv1;
    #endif
    varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w;
    void main() { u = uv; ${own} vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`;
  const LIT = `l = uv1; c = color * color * ${TINT.toFixed(1)};`;
  const PLAIN = 'l = uv; c = vec3(1.0);';
  const make = (kind: 'floor' | 'solid' | 'stuff') => new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: kind === 'stuff' ? stuff : tiles }, light: { value: light } }, vertexShader: vertex(kind === 'stuff' ? PLAIN : LIT),
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform sampler2D map; uniform sampler2D light; varying vec2 u; varying vec2 l; varying vec3 c; varying vec3 w; ${SEEN} ${kind === 'floor' ? '' : FREE}
      void main() {
        ${kind === 'floor' ? '' : 'open(w);'}
        vec3 col = texture2D(map, u).rgb * c * mood;
        ${kind === 'stuff' ? '' : `col *= texture2D(light, l).rgb * ${RANGE.toFixed(1)};`}
        gl_FragColor = vec4(veiled(col, seen(w)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mats = { floor: make('floor'), solid: make('solid'), leaves: make('solid'), stuff: make('stuff') };
  const glass = new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: vertex(PLAIN), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 w; ${SEEN} void main() { float s = smoothstep(0.42, 0.5, fract((w.x + w.z) * 0.9 + w.y * 0.8)) * smoothstep(0.62, 0.54, fract((w.x + w.z) * 0.9 + w.y * 0.8)); gl_FragColor = vec4(mix(vec3(0.5, 0.78, 0.9), vec3(1.0), s) * mood, 0.2 + s * 0.22);
      #include <colorspace_fragment>
    }`,
  });
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    m.material = m.name === 'glass' ? glass : (mats[m.name as keyof typeof mats] ?? mats.solid);
    if (m.name === 'glass') m.renderOrder = 4;
  });
  group.add(model);

  // the pool: light runs over the ground, the sky lies on it
  const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `varying vec3 w; ${SEEN}
      float ripple(vec2 p) { float v = 0.0; for (int i = 0; i < ${quality.detail < 1 ? 2 : 3}; i++) { float a = float(i) * 2.1; p += vec2(sin(p.y * 1.7 + time * 0.9 + a), cos(p.x * 1.5 - time * 0.7 + a)) * 0.42; v += abs(sin(p.x * 1.9 + a) + cos(p.y * 2.1 - a)); } return v / ${quality.detail < 1 ? '4.0' : '6.0'}; }
      void main() {
        float line = pow(1.0 - clamp(ripple(w.xz * 1.5), 0.0, 1.0), 2.6);
        vec3 col = mix(vec3(0.05, 0.52, 0.68), vec3(0.75, 1.0, 1.0), clamp(line * 1.5, 0.0, 1.0)) * mood;
        gl_FragColor = vec4(veiled(col, seen(w)), 0.5 + line * 0.42);
        #include <colorspace_fragment>
      }`,
  }));
  water.position.set((POOL.x0 + POOL.x1) / 2, -0.07, (POOL.z0 + POOL.z1) / 2);
  water.renderOrder = 3;
  group.add(water);

  const at = (x: number, z: number, k: number): number => { const row = SHINE[Math.max(0, Math.min(SHINE.length - 1, z))] ?? ''; return SIGNS.indexOf(row[Math.max(0, Math.min(PLACE.w * 2 - 1, x)) * 3 + k] ?? '0'); };
  return {
    group,
    lightAt(x, z, out) {
      const [fx, fz] = [x * 2 - 0.5, z * 2 - 0.5];
      const [x0, z0] = [Math.floor(fx), Math.floor(fz)];
      const [a, b] = [fx - x0, fz - z0];
      const v = [0, 1, 2].map((k) => ((at(x0, z0, k) * (1 - a) + at(x0 + 1, z0, k) * a) * (1 - b) + (at(x0, z0 + 1, k) * (1 - a) + at(x0 + 1, z0 + 1, k) * a) * b) * (RANGE / 61));
      return out.setRGB(v[0]!, v[1]!, v[2]!);
    },
    dispose() { for (const t of [tiles, light, stuff]) t.dispose(); },
  };
}
