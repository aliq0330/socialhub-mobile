import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { COLS, TILE, nestEdge, rowZ, tileX, tileZ } from '../engine/course';
import { GLASS } from '../engine/sim';
import type { Glass } from '../skins';

import { LAKE } from './volcano';

const THICK = 0.2;
const SHARDS = 9;

export interface Bridge {
  group: THREE.Group;
  /** The glass as one word and which tiles redden (0..1 how soon). */
  update(dt: number, time: number, glass: string, warn: (tile: number) => number): void;
  /** Everything has come back: a wave of light runs along the bridge. */
  wave(): void;
  dispose(): void;
}

/** The bridge: one instanced mesh for all the glass, one for its splinters, one for the iron it lies on. */
export function createBridge(rows: number, look: Glass, heat: THREE.Texture, quality: { detail: number }, motion: boolean): Bridge {
  const group = new THREE.Group();
  const many = rows * COLS;
  const u = { time: { value: 0 }, heat: { value: heat }, deep: { value: new THREE.Color(look.deep) }, body: { value: new THREE.Color(look.body) }, hot: { value: new THREE.Color(look.hot) }, wave: { value: -99 } };

  const geo = new RoundedBoxGeometry(TILE.w, THICK, TILE.d, quality.detail < 1 ? 1 : 2, 0.07).translate(0, -THICK / 2, 0);
  // x: kind of the glass, y: when that began, z: warning 0..1, w: a number of its own
  const live = new THREE.InstancedBufferAttribute(new Float32Array(many * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('live', live);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: true,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 live; uniform float time; uniform float wave; varying vec3 p; varying vec3 n; varying vec3 e; varying vec4 s; varying float z;
      void main() {
        s = live; vec3 q = position;
        float t = time - live.y;
        if (live.x > 2.5) q *= 0.0; // gone: the splinters take over
        else if (live.x > 1.5) { q.x += sin(time * 70.0 + live.w * 9.0) * 0.012; q.y -= min(0.05, t * 0.12); }
        else if (live.x < 0.5) { float k = clamp(t * 2.4, 0.0, 1.0); q.xz *= 1.0 + 0.06 * sin(k * 3.14159); q *= smoothstep(0.0, 0.55, k); }
        p = q; n = normal; vec4 w = instanceMatrix * vec4(q, 1.0); z = w.z; e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* i18n-ignore: shader code */ `
      uniform float time; uniform sampler2D heat; uniform vec3 deep; uniform vec3 body; uniform vec3 hot; uniform float wave; varying vec3 p; varying vec3 n; varying vec3 e; varying vec4 s; varying float z;
      void main() {
        vec3 m = normalize(n);
        vec2 q = abs(p.xz) - vec2(${(TILE.w / 2 - 0.02).toFixed(3)}, ${(TILE.d / 2 - 0.02).toFixed(3)});
        float edge = min(-q.x, -q.y);                                            // metres to the nearest border
        // embers that drift inside, seen a little below the surface
        vec2 inside = p.xz - e.xz / max(0.35, e.y) * 0.16;
        float cloud = texture2D(heat, inside * 0.17 + s.w * vec2(0.37, 0.71) + vec2(time * 0.012, time * 0.017)).g;
        float vein = texture2D(heat, inside * 0.11 + s.w * vec2(0.13, 0.57)).r;
        vec3 c = mix(deep, body, smoothstep(0.28, 0.92, cloud));
        c += hot * pow(1.0 - vein, 3.0) * 0.42;
        // the poured edge still glows
        float rim = exp(-max(0.0, edge) * 13.0);
        c = mix(c, mix(body, hot, 0.62) * 1.35, rim * 0.9);
        c += body * exp(-max(0.0, edge) * 4.2) * 0.4;
        float solid = 0.76 + rim * 0.24;
        // proven by somebody's feet: brighter and calm, with a seal in the middle
        if (s.x > 0.5 && s.x < 1.5) {
          float d = length(p.xz * vec2(1.0, 1.05)); float a = atan(p.x, p.z);
          float seal = smoothstep(0.035, 0.015, abs(d - 0.55)) + smoothstep(0.03, 0.012, abs(d - 0.40 - 0.055 * cos(a * 6.0))) * 0.8;
          c = mix(c, body * 0.75 + hot * 0.34, 0.55); c += hot * seal * 0.95 * step(0.5, m.y); solid = 0.94;
        }
        if (s.x > 1.5) { float k = texture2D(heat, p.xz * 0.38 + 0.5).b; float t = clamp((time - s.y) * 5.0, 0.0, 1.0); c = mix(c, vec3(1.0, 0.97, 0.9) * 1.7, k * smoothstep(1.5, 0.2, length(p.xz) / max(0.05, t))); }
        // what an attack will hit
        float beat = 0.5 + 0.5 * sin(time * (7.0 + s.z * 9.0));
        c = mix(c, vec3(1.35, 0.06, 0.02) * (0.6 + 0.75 * beat), step(0.001, s.z) * (0.45 + 0.4 * s.z) * (0.72 + rim * 0.28));
        // light of the sky on the surface, and a wave when the glass comes back
        vec3 r = reflect(-e, m);
        float gloss = pow(1.0 - max(0.0, dot(e, m)), 3.0);
        c += vec3(0.42, 0.36, 0.62) * gloss * 0.20 + vec3(1.0, 0.92, 0.8) * pow(max(0.0, dot(r, normalize(vec3(-0.35, 0.72, -0.6)))), 48.0) * 0.9;
        c += hot * exp(-abs(z - wave) * 0.55) * 1.1;
        c *= m.y < 0.4 ? 0.72 + rim * 0.5 : 1.0;
        gl_FragColor = vec4(c, clamp(solid + gloss * 0.1, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const tiles = new THREE.InstancedMesh(geo, mat, many);
  const o = new THREE.Object3D();
  for (let i = 0; i < many; i += 1) { o.position.set(tileX(i), 0, tileZ(i)); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix); live.setXYZW(i, 0, -9, 0, (i * 0.618034) % 1); }
  tiles.frustumCulled = false;
  tiles.renderOrder = 1;
  group.add(tiles);

  /* ------------------------------------------------ iron: two bars under each column, cross pieces, chains down to the rock */
  const end = nestEdge(rows);
  const parts: [number, number, number, number, number, number][] = [];
  const bar = (x: number, y: number, z: number, w: number, h: number, d: number) => parts.push([x, y, z, w, h, d]);
  for (let c = 0; c < COLS; c += 1) for (const s of [-1, 1]) bar(tileX(c) + s * 0.86, -0.34, end / 2, 0.12, 0.16, -end + 1.2);
  for (let r = 0; r < rows; r += 1) for (const s of [-0.62, 0.62]) bar(0, -0.27, rowZ(r) + s, TILE.stepX * 2 + 2.1, 0.08, 0.1);
  for (let r = 1; r < rows; r += 4) for (const s of [-1, 1]) bar(s * (TILE.stepX + 0.86), (LAKE - 0.4) / 2, rowZ(r) + 1.4, 0.34, -LAKE, 0.34);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const iron = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({
    uniforms: u,
    defines: { DEEP: LAKE.toFixed(1) },
    vertexShader: 'varying float y; varying vec3 n; void main() { vec4 w = instanceMatrix * vec4(position, 1.0); y = w.y; n = normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 body; varying float y; varying vec3 n; void main() { float k = clamp(1.0 - y / DEEP, 0.0, 1.0); vec3 c = mix(body * 0.55, vec3(0.055, 0.045, 0.065), smoothstep(0.0, 0.75, k)) * (0.7 + 0.5 * max(0.0, n.y) + 0.25 * abs(n.x)) + body * max(0.0, -n.y) * 0.3; gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }), parts.length);
  parts.forEach(([x, y, z, w, h, d], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); iron.setMatrixAt(i, o.matrix); });
  iron.frustumCulled = false;
  group.add(iron);

  /* ------------------------------------------------ splinters: thrown by the graphics chip, a handful for each broken tile */
  const wedge = new THREE.BufferGeometry();
  { const v: number[] = []; const [a, b, c] = [[-0.5, 0, 0.35], [0.5, 0, 0.2], [0.05, 0, -0.55]] as const; for (const [p, q, r] of [[a, b, c], [a, c, b]] as const) for (const k of [p, q, r]) v.push(k[0], v.length < 9 ? 0.06 : -0.06, k[2]); wedge.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); }
  const POOL = 6;
  const flying = new THREE.InstancedBufferGeometry();
  flying.setAttribute('position', wedge.attributes.position!);
  flying.instanceCount = POOL * SHARDS;
  const from = new THREE.InstancedBufferAttribute(new Float32Array(POOL * SHARDS * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
  const own = new Float32Array(POOL * SHARDS * 4).map(() => Math.random());
  flying.setAttribute('from', from);
  flying.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
  const shards = new THREE.Mesh(flying, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* i18n-ignore: shader code */ `
      attribute vec4 from; attribute vec4 own; uniform float time; varying float k; varying float g;
      void main() {
        float t = time - from.w; float on = step(0.0, t) * step(t, 1.5); float a = own.w * 6.283 + t * (3.0 + own.x * 6.0); float b = own.y * 6.283 + t * (2.0 + own.z * 7.0);
        vec3 q = position * (0.32 + own.x * 0.42);
        q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz; float tip = min(1.0, t * 3.0); q.yz = mix(q.yz, mat2(cos(b), sin(b), -sin(b), cos(b)) * q.yz, tip);
        vec3 c = from.xyz + vec3((own.y - 0.5) * 1.9 * (1.0 + t * 0.9), -0.05 + (own.z - 0.35) * 2.2 * t - 7.5 * t * t, (own.w - 0.5) * 1.6 * (1.0 + t * 0.9));
        k = own.x; g = t; gl_Position = projectionMatrix * viewMatrix * vec4(c + q * on, 1.0); if (on < 0.5) gl_Position = vec4(0.0, 0.0, 9.0, 1.0);
      }`,
    fragmentShader: 'uniform vec3 body; uniform vec3 hot; varying float k; varying float g; void main() { gl_FragColor = vec4(mix(body * 1.1, hot * 1.5, k * k) * (1.1 - g * 0.3), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  shards.frustumCulled = false;
  group.add(shards);
  let slot = 0;
  let last = '';
  let waving = false;
  return {
    group,
    wave() { if (motion) { u.wave.value = 3; waving = true; } },
    update(dt, time, glass, warn) {
      u.time.value = time;
      if (waving) { u.wave.value -= dt * 46; if (u.wave.value < end - 12) { waving = false; u.wave.value = -99; } }
      let dirty = false;
      for (let i = 0; i < many; i += 1) {
        const now = Number(glass[i] ?? 0);
        if (glass !== last && now !== Number(last[i] ?? 0)) {
          const old = Number(last[i] ?? 0);
          live.setX(i, now);
          // glass that was there is not poured anew
          live.setY(i, now === GLASS.whole && old !== GLASS.gone ? -9 : last === '' ? -9 : time);
          if (now === GLASS.gone && last !== '') { for (let k = 0; k < SHARDS; k += 1) from.setXYZW(slot * SHARDS + k, tileX(i), 0, tileZ(i), time); slot = (slot + 1) % POOL; from.needsUpdate = true; }
          dirty = true;
        }
        const w = warn(i);
        if (Math.abs(live.getZ(i) - w) > 0.02 || (w === 0 && live.getZ(i) !== 0)) { live.setZ(i, w); dirty = true; }
      }
      last = glass;
      if (dirty) live.needsUpdate = true;
    },
    dispose() { wedge.dispose(); },
  };
}
