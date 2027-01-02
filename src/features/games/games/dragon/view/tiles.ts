import * as THREE from 'three';

import { COLS, TILE, floorOf, isLanding, rowZ, tileX, tileZ, TILES, nestEdge } from '../engine/course';
import type { MapId } from '../engine/maps';
import { GLASS, SPIN } from '../engine/sim';
import type { Glass } from '../skins';

import { OUT, RANGE } from './bake';
import type { Bridge } from './glass';
import { createShards } from './shards';
import type { Way } from './way';

/** How a tile moves with its state (`live.x`, begun `t` seconds ago) in each world. `q` is the point, `own` a number of the tile's own, `sgn` its sense of turning. */
const MOVES: Readonly<Record<Exclude<MapId, 'dragon'>, string>> = {
  // boards: they float a little, sag under the first feet, tilt under the second, go down and come up again
  kraken: /* i18n-ignore: shader code */ `
    q.y += sin(time * 1.1 + own * 40.0) * 0.012 + q.x * sin(time * 0.9 + own * 30.0) * 0.008; float lean = own > 0.5 ? 1.0 : -1.0;
    if (live.x > 2.5) { q.y += q.x * lean * (0.10 + min(0.9, t * 2.2)) - min(7.0, 0.1 + 9.0 * t * t); }
    else if (live.x > 1.5) { float k = min(1.0, t * 1.4); q.y += q.x * lean * 0.10 * k - 0.07 - 0.10 * k; q.x += sin(time * 62.0 + own * 9.0) * 0.016; }
    else if (live.x > 0.5) q.y += -0.055 * min(1.0, t * 6.0) + q.x * lean * 0.018;
    else { float k = 1.0 - smoothstep(0.0, 0.75, t); q.y -= 5.5 * k; q.y += q.z * k * 0.5; }`,
  // gears: they turn; the one that will go shakes, sinks away, and the next one rises out of the deep
  clock: /* i18n-ignore: shader code */ `
    float a = gear * sgn; q.xz = vec2(q.x * cos(a) + q.z * sin(a), -q.x * sin(a) + q.z * cos(a)); n.xz = vec2(n.x * cos(a) + n.z * sin(a), -n.x * sin(a) + n.z * cos(a));
    if (live.x > 2.5) { q.y -= 16.0 * t * t; if (t > 1.1) q *= 0.0; }
    else if (live.x > 1.5) { q.x += sin(time * 66.0 + own * 9.0) * 0.016; q.y -= 0.10 * min(1.0, t * 0.9); }
    else { float k = 1.0 - smoothstep(0.0, 0.42, t); q.y -= 7.0 * k * k; }`,
  // stones: the false ones shiver while they show themselves, and fall as a whole
  temple: /* i18n-ignore: shader code */ `
    if (live.x > 3.5) q.y += sin(time * 40.0 + own * 9.0) * 0.008 - 0.03;
    else if (live.x > 2.5) { q.y -= 12.0 * t * t; q.y += q.x * t * 0.35 * (own > 0.5 ? 1.0 : -1.0); if (t > 1.3) q *= 0.0; }
    else if (live.x > 1.5) { q.x += sin(time * 70.0 + own * 9.0) * 0.014; q.y -= min(0.07, t * 0.2); }
    else if (live.x > 0.5) q.y -= 0.035 * smoothstep(0.0, 0.12, t) * smoothstep(0.5, 0.2, t);
    else { float k = 1.0 - smoothstep(0.0, 0.7, t); q.y -= 4.0 * k * k; }`,
};
/** What a state looks like: `c` is the colour, `p` the point in the tile. */
const LOOKS: Readonly<Record<Exclude<MapId, 'dragon'>, string>> = {
  kraken: /* i18n-ignore: shader code */ `
    float split = texture2D(heat, p.xz * 0.30 + s.w).b;
    if (s.x > 0.5 && s.x < 1.5) { c *= 0.72; c = mix(c, vec3(0.012, 0.010, 0.014), split * step(0.5, m.y) * 0.85); }
    if (s.x > 1.5) { c *= 0.62; c = mix(c, hot * 1.2, split * step(0.5, m.y) * (0.55 + 0.45 * sin(time * 24.0))); }`,
  clock: /* i18n-ignore: shader code */ `
    if (s.x > 1.5) { float beat = 0.5 + 0.5 * sin(time * 15.0); c = mix(c, vec3(1.3, 0.10, 0.03) * (0.5 + 0.9 * beat), 0.62); }
    c += hot * 0.9 * exp(-t * 5.0) * step(s.x, 0.5);`,
  temple: /* i18n-ignore: shader code */ `
    float r = length(p.xz); float a = atan(p.z, p.x); float turn = fract((r - 0.07) / 0.31416 - a / 6.28318);
    float line = step(0.5, m.y) * max(smoothstep(0.16, 0.02, min(turn, 1.0 - turn)) * step(r, 0.57) * step(0.06, r), smoothstep(0.06, 0.02, abs(r - 0.635)));
    if (s.x > 0.5 && s.x < 1.5) { float k = smoothstep(0.0, 0.5, t); c += hot * line * (0.85 + 0.15 * sin(time * 2.0 + s.w * 9.0)) * k + hot * 0.10 * k + hot * 1.4 * exp(-t * 4.0) * line; }
    if (s.x > 1.5 && s.x < 2.5) c = mix(c, vec3(1.2, 0.5, 0.2), texture2D(heat, p.xz * 0.36 + 0.5).b * smoothstep(0.0, 0.15, t));
    if (s.x > 3.5) { float beat = 0.6 + 0.4 * sin(time * 9.0); c = mix(c, vec3(0.9, 0.05, 0.03), 0.45 * step(0.5, m.y)); c += vec3(1.6, 0.16, 0.05) * line * beat; }`,
};

/**
 * What one walks on in the three newer worlds: one mesh for every tile, lit in Blender, whose state lives in four numbers a tile. `landing` replaces the three
 * gears of a resting row. The same interface as the dragon's glass (`glass.ts`).
 */
export function createTiles(map: Exclude<MapId, 'dragon'>, shapes: { tile: THREE.BufferGeometry; landing?: THREE.BufferGeometry }, picture: THREE.Texture, heat: THREE.Texture, rows: number, way: Way, look: Glass, air: THREE.Color, flash: { value: THREE.Color }, gain: number, motion: boolean): Bridge & { spin(way: number): void } {
  const group = new THREE.Group();
  const many = rows * COLS;
  const u = {
    time: { value: 0 }, gear: { value: 0 }, heat: { value: heat }, map: { value: picture }, body: { value: new THREE.Color(map === 'clock' ? '#B07818' : map === 'kraken' ? '#5A3A20' : '#8A7A58') }, hot: { value: new THREE.Color(look.hot) }, wave: { value: -99 }, air: { value: air }, flash, gain: { value: gain * RANGE },
  };
  const material = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 live; uniform float time; uniform float gear; varying vec2 w; varying vec3 p; varying vec3 m; varying vec4 s; varying float z; varying float far; varying float t;
      void main() {
        s = live; w = uv; p = position; vec3 q = position; vec3 n = normal; t = time - live.y; float own = live.w; float sgn = mod(floor(live.w * 1000.0 + 0.5), 2.0) * 2.0 - 1.0;
        ${MOVES[map]}
        m = n; vec4 a_ = instanceMatrix * vec4(q, 1.0); z = a_.z; vec4 v = viewMatrix * a_; far = -v.z; gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform sampler2D map; uniform vec3 hot; uniform vec3 air; uniform vec3 flash; uniform float wave; uniform float gain; varying vec2 w; varying vec3 p; varying vec3 m; varying vec4 s; varying float z; varying float far; varying float t;
      void main() {
        vec3 c = texture2D(map, w).rgb * gain * (1.0 + flash);
        ${LOOKS[map]}
        float beat = 0.5 + 0.5 * sin(time * (7.0 + s.z * 9.0));
        c = mix(c, vec3(1.35, 0.06, 0.02) * (0.45 + 0.7 * beat), step(0.001, s.z) * (0.42 + 0.34 * s.z));
        c += hot * exp(-abs(z - wave) * 0.55) * 0.8;
        c = mix(c, air, smoothstep(18.0, 70.0, far) * 0.4);
        gl_FragColor = vec4(c, 1.0); ${OUT}
      }`,
  });
  const o = new THREE.Object3D();
  const at = new THREE.Vector3();
  const spot = (i: number): THREE.Vector3 => way.point(at.set(tileX(i), floorOf(TILES + i, rows, map), tileZ(i)));
  /** Which tiles a mesh draws. */
  const sets: { list: number[]; mesh: THREE.InstancedMesh; live: THREE.InstancedBufferAttribute }[] = [];
  const make = (shape: THREE.BufferGeometry, list: number[]) => {
    if (!list.length) return;
    const live = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('live', live);
    const mesh = new THREE.InstancedMesh(shape, material(), list.length);
    list.forEach((i, k) => {
      o.position.copy(spot(i)); o.rotation.set(0, way.turn(tileZ(i)), 0); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix);
      // the last figure of the number tells which way the gear turns: the same rule as in `drive`
      live.setXYZW(k, 0, -9, 0, (Math.floor(((i * 0.618034) % 1) * 499) * 2 + (i % 2 ? 1 : 0)) / 1000);
    });
    mesh.frustumCulled = false; mesh.renderOrder = 1;
    group.add(mesh);
    sets.push({ list, mesh, live });
  };
  const all = Array.from({ length: many }, (_, i) => i);
  const rests = (i: number): boolean => !!shapes.landing && isLanding(map, Math.floor(i / COLS));
  make(shapes.tile, all.filter((i) => !rests(i)));
  if (shapes.landing) make(shapes.landing, all.filter((i) => rests(i) && i % COLS === 1));
  const shards = createShards(u);
  group.add(shards.mesh);
  const end = nestEdge(rows);
  let last = '';
  let waving = false;
  let sense = 1;
  return {
    group,
    spin(v) { sense = v; },
    wave() { if (motion) { u.wave.value = 3; waving = true; } },
    update(dt, time, glass, warn) {
      u.time.value = time;
      u.gear.value += dt * SPIN * sense;
      if (waving) { u.wave.value -= dt * 46; if (u.wave.value < end - 12) { waving = false; u.wave.value = -99; } }
      for (const { list, live } of sets) {
        let dirty = false;
        list.forEach((i, k) => {
          const now = Number(glass[i] ?? 0);
          const old = Number(last[i] ?? 0);
          if (glass !== last && now !== old) {
            live.setX(k, now);
            // what was there is not made anew; what is not there at the start is not there from the start
            live.setY(k, last === '' || (now === GLASS.whole && old !== GLASS.gone) ? -9 : time);
            if (now === GLASS.gone && last !== '' && map !== 'clock') { const q = spot(i); shards.fly(q.x, q.y, q.z, time); }
            dirty = true;
          }
          const w = rests(i) ? Math.max(warn(i - 1), warn(i), warn(i + 1)) : warn(i);
          if (Math.abs(live.getZ(k) - w) > 0.02 || (w === 0 && live.getZ(k) !== 0)) { live.setZ(k, w); dirty = true; }
        });
        if (dirty) live.needsUpdate = true;
      }
      last = glass;
    },
    dispose() { shards.dispose(); },
  };
}
/** Where the ribs and pendulums of a row stand. */
export const rowPlace = (way: Way, x: number, y: number, row: number, v: THREE.Vector3): THREE.Vector3 => way.point(v.set(x, y, rowZ(row)));
