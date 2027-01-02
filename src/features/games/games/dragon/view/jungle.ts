import * as THREE from 'three';

import { nestEdge } from '../engine/course';
import { GLASSES, SNAKES, SNAKE_ELSE, pick } from '../skins';

import { OUT, bakedMaterial, createMotes, loadPart } from './bake';
import { VENOM, createFire } from './fire';
import type { Place, PlaceStyle } from './place';
import { createSnakes } from './snake';
import { createTiles } from './tiles';
import { wayOf } from './way';

const WATER = -9;
/** Rows the city was built for (`worlds/temple.py`); for a longer or shorter way it is moved and stretched along the gorge. */
const BUILT = 11;

/** Yılan Tapınağı: two terraces that look at each other over a gorge in the jungle; late sun through the leaves, falling water, a river far below. */
export async function buildJungle(rows: number, style: PlaceStyle, heat: THREE.Texture, quality: { detail: number }): Promise<Place> {
  const few = quality.detail < 1;
  const [near, far, guard] = await Promise.all([loadPart('dragontemple', 'near', few), loadPart('dragontemple', 'far', few), loadPart('dragontemple', 'guard')]);
  const group = new THREE.Group();
  const way = wayOf('temple', rows);
  const time = { value: 0 };
  const air = new THREE.Color('#5E8478');
  const flash = { value: new THREE.Color(0, 0, 0) };
  const edge = nestEdge(rows);
  const mid = edge / 2;
  const mat = bakedMaterial(near.picture, { color: air, from: 22, to: 90, most: 0.4 }, flash, 1.35);
  const shape = near.shape('start');
  const [home, away] = [new THREE.Mesh(shape, mat), new THREE.Mesh(shape, mat)];
  away.position.z = edge; away.rotation.y = Math.PI;
  const city = new THREE.Mesh(far.shape('city'), bakedMaterial(far.picture, { color: air, from: 5, to: 85, most: 0.72 }, flash, 1.55, { both: true }));
  const grow = edge / nestEdge(BUILT);
  // what stands beside the way keeps its size; only its place along the gorge follows the length
  if (Math.abs(grow - 1) > 0.01) { const p = city.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i += 1) { const z = p.getZ(i); const m = nestEdge(BUILT) / 2; const side = Math.min(1, Math.max(-1, (z - m) / 12)); p.setZ(i, mid + (z - m) + side * (edge - nestEdge(BUILT)) * -0.5); } }
  group.add(home, away, city);

  /* ------------------------------------------------ the evening sky */
  const SUN = new THREE.Vector3(0.62, 0.52, 0.34).normalize();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(115, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { time, heat: { value: heat }, sun: { value: SUN } },
    vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform vec3 sun; varying vec3 d;
      void main() {
        vec3 v = normalize(d); float up = max(0.0, v.y); float k = max(0.0, dot(v, sun)); vec2 q = v.xz / (0.25 + up);
        vec3 c = mix(vec3(0.86, 0.66, 0.42), vec3(0.16, 0.44, 0.56), smoothstep(0.0, 0.55, up));
        // hills of trees in the haze
        float hill = 0.10 + 0.05 * sin(atan(v.x, v.z) * 5.0) + texture2D(heat, vec2(atan(v.x, v.z) * 0.9, 0.3)).g * 0.10; c = mix(vec3(0.30, 0.42, 0.30), c, smoothstep(hill - 0.015, hill + 0.015, v.y)); c = mix(c, vec3(0.80, 0.68, 0.46), (1.0 - smoothstep(0.0, 0.16, up)) * 0.55);
        float cloud = smoothstep(0.46, 0.84, texture2D(heat, q * 0.09 + vec2(time * 0.0012, 0.0)).g * 0.7 + texture2D(heat, q * 0.24).g * 0.4); c = mix(c, vec3(1.05, 0.86, 0.66), cloud * 0.6 * smoothstep(0.08, 0.3, up));
        c += vec3(1.0, 0.72, 0.36) * (pow(k, 8.0) * 0.35 + pow(k, 120.0) * 1.3);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  }));
  sky.position.set(0, -4, mid); sky.renderOrder = -2;
  const river = new THREE.Mesh(new THREE.PlaneGeometry(64, 170).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { time, heat: { value: heat }, air: { value: air }, sun: { value: SUN } },
    vertexShader: 'varying vec3 w; void main() { vec4 q = modelMatrix * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform vec3 air; uniform vec3 sun; varying vec3 w;
      void main() {
        vec3 e = cameraPosition - w; float far = length(e); e /= far;
        vec4 a = texture2D(heat, w.xz * 0.060 + vec2(0.0, time * 0.045)); vec4 b = texture2D(heat, w.zx * 0.085 + vec2(time * 0.06, 0.0));
        vec2 s = (a.rg - 0.5) + (b.gr - 0.5); vec3 n = normalize(vec3(s.x * 0.6, 1.0, s.y * 0.6)); float fres = pow(1.0 - max(0.0, dot(e, n)), 3.0);
        vec3 c = mix(vec3(0.010, 0.085, 0.075), vec3(0.05, 0.30, 0.23), smoothstep(0.1, 0.8, a.g)); c = mix(c, vec3(0.55, 0.66, 0.50), fres * 0.7);
        c += vec3(1.0, 0.85, 0.55) * pow(max(0.0, dot(reflect(-e, n), sun)), 60.0) * 1.2; c += vec3(0.5, 0.6, 0.55) * smoothstep(0.72, 0.95, a.b * 0.55 + b.b * 0.6) * 0.5;
        gl_FragColor = vec4(mix(c, air, smoothstep(14.0, 75.0, far) * 0.7), 1.0); ${OUT}
      }`,
  }));
  river.position.set(0, WATER, mid);
  const water = new THREE.Mesh(falls(mid), new THREE.ShaderMaterial({
    uniforms: { time, heat: { value: heat }, air: { value: air } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 u; varying float far; void main() { u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); far = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: /* i18n-ignore: shader code */ `uniform sampler2D heat; uniform float time; uniform vec3 air; varying vec2 u; varying float far; void main() { float a = texture2D(heat, vec2(u.x * 0.35, u.y * 0.05 + time * 0.30)).g; float b = texture2D(heat, vec2(u.x * 0.8 + 0.3, u.y * 0.09 + time * 0.52)).r; float k = a * 0.8 + b * 0.5; vec3 c = mix(vec3(0.32, 0.60, 0.58), vec3(1.0, 1.0, 0.94), smoothstep(0.35, 1.0, k)); gl_FragColor = vec4(mix(c, air, smoothstep(20.0, 80.0, far) * 0.35), smoothstep(0.0, 0.25, 1.0 - abs(u.x)) * (0.55 + 0.4 * k)); ${OUT} }`,
  }));
  water.renderOrder = 2;
  /* light between the leaves */
  const rays = new THREE.Mesh(beams(mid, edge), new THREE.ShaderMaterial({
    uniforms: { time }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float time; varying vec2 u; void main() { float n = floor(u.y); float k = pow(max(0.0, 1.0 - abs(u.x)), 1.5) * (1.0 - fract(u.y)) * smoothstep(0.0, 0.2, fract(u.y)); gl_FragColor = vec4(vec3(1.0, 0.80, 0.45) * k * (0.13 + 0.05 * sin(time * 0.5 + n * 2.0)), 1.0); }', // i18n-ignore: shader code
  }));
  rays.renderOrder = 5;
  const flies = createMotes(few ? 36 : 90, [0, WATER + 2, mid, 22, 15, -edge + 26], { color: '#FFF0A0', size: 0.06, rise: 0.014, sway: 1.6, blink: 0.95 }, time);
  for (const m of [sky, river, water, rays]) m.frustumCulled = false;
  group.add(sky, river, water, rays, flies);

  const look = pick(GLASSES, style.glass);
  const bridge = createTiles('temple', { tile: near.shape('tile') }, near.picture, heat, rows, way, look, air, flash, 1.45, style.motion);
  group.add(bridge.group);
  const coat = pick(SNAKES, style.snake);
  const snakes = createSnakes(guard, [coat, coat === SNAKE_ELSE ? pick(SNAKES, '') : SNAKE_ELSE], [createFire(heat, quality, VENOM), createFire(heat, quality, VENOM)], rows, air);
  group.add(snakes.group);
  for (const m of [home, away, city, sky, river, water, rays, flies]) { m.updateMatrix(); m.matrixAutoUpdate = false; }
  return {
    way, sky: '#7E9A86', exposure: 1.08,
    lamps: { above: '#FFF0D0', below: '#3E5A3A', soft: 2.2, key: '#FFE0A8', bright: 2.7, from: [6, 10, 4], rim: '#9CE8D0', edge: 1.0 },
    group, bridge, guards: snakes.guards, deep: WATER - 0.6, splash: '#D8F4E4', line: '#9CFF6A',
    update(_dt, t, f) { time.value = t; flash.value.setRGB(f * 0.15, f * 0.4, f * 0.1); },
    tint(f, out) { out.setRGB(1.04, 1.02 + f * 0.2, 0.95); },
    spare: [flies, rays], dispose() { bridge.dispose(); },
  };
}
/** Water that falls over the walls of the gorge: [x, z from the middle, width, height it comes from]. */
function falls(mid: number): THREE.BufferGeometry {
  const [p, u, ix] = [[] as number[], [] as number[], [] as number[]];
  for (const [x, z, w, top] of [[-11.6, 1.2, 1.5, 3.4], [11.6, -1.2, 1.5, 3.4], [-12.4, -13.5, 1.0, 2.6], [12.4, 13.5, 1.0, 2.6]] as const) {
    const b = p.length / 3;
    const s = Math.sign(x);
    ([[2.6, top], [0.6, top + 0.1], [0, top - 0.6], [-0.35, top - 3], [-0.5, WATER]] as const).forEach(([d, y], i) => { for (const e of [-1, 1]) { p.push(x + s * d, y, mid + z + e * w); u.push(e, (top - y) * 1.0 + i * 0.3); } });
    for (let i = 0; i < 4; i += 1) { const q = b + i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  return sheet(p, u, ix);
}
function beams(mid: number, edge: number): THREE.BufferGeometry {
  const [p, u, ix] = [[] as number[], [] as number[], [] as number[]];
  for (let i = 0; i < 7; i += 1) {
    const b = p.length / 3;
    const z = mid + (i / 6 - 0.5) * (-edge + 10);
    const x = ((i * 2.7) % 7) - 3;
    const w = 0.7 + ((i * 0.37) % 0.8);
    for (const [t, wide] of [[0, 1], [1, 1.7]] as const) for (const e of [-1, 1]) { p.push(x + 11 * (1 - t) - 2 * t, 17 * (1 - t) - 7 * t, z + 6 * (1 - t) + e * w * wide); u.push(e, i + t * 0.999); }
    ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  return sheet(p, u, ix);
}
function sheet(p: number[], u: number[], ix: number[]): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }
