/**
 * NIGHTFALL baked light: what the lamps and the evening sky do to every place of the map, computed once here instead of on the phone.
 *
 *   node tools/nightfall/bake_light.mts <work folder>      then      python3 tools/nightfall/build_pictures.py <work folder> assets/nightfall/textures
 *
 * Six horizontal slices through the map (SLICES, metres) hold, per 25 cm, the light of all lamps (colour, soft shadows, one bounce),
 * how much open sky the place sees (corners and interiors get darker) and whether the moon reaches it. `render/baked.ts` reads the two pictures. Run it again
 * whenever `engine/map.ts` changes: `engine/__tests__/light.test.ts` compares the map's fingerprint with `textures/light.json`.
 */
import fs from 'node:fs';
import path from 'node:path';

import { INDUSTRIAL_DISTRICT as MAP, propBox } from '../../src/features/games/games/nightfall/engine/map.ts';
import { LIGHT_CELL, LIGHT_SLICES, MOON_DIR, mapFingerprint } from '../../src/features/games/games/nightfall/engine/lightGrid.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/nightfall/bake_light.mts <work folder>');
const W = Math.round((MAP.bounds.x1 - MAP.bounds.x0) / LIGHT_CELL);
const H = Math.round((MAP.bounds.z1 - MAP.bounds.z0) / LIGHT_CELL);
const N = LIGHT_SLICES.length;

type B6 = [number, number, number, number, number, number];
const THIN = new Set(['fence', 'street_light', 'water_tower', 'cone', 'debris', 'pallet', 'pallet_broken']);
const solids: B6[] = [
  ...MAP.boxes.filter((b) => b.glass === undefined && b.tag !== 'rail').map((b) => [...b.min, ...b.max] as B6),
  ...MAP.props.filter((p) => p.solid && !THIN.has(p.id)).map((p) => {
    const b = propBox(p);
    return [...b.min, ...b.max] as B6;
  }),
];
const inside = (x: number, y: number, z: number) => solids.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]);

/** Does the straight line from a to b hit one of `list`? */
function blocked(list: B6[], ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  for (const b of list) {
    let t0 = 0.001;
    let t1 = 0.97;
    let hit = true;
    for (const [o, d, lo, hi] of [[ax, dx, b[0], b[3]], [ay, dy, b[1], b[4]], [az, dz, b[2], b[5]]] as const) {
      if (Math.abs(d) < 1e-9) {
        if (o <= lo || o >= hi) {
          hit = false;
          break;
        }
        continue;
      }
      const a = (lo - o) / d;
      const c = (hi - o) / d;
      t0 = Math.max(t0, Math.min(a, c));
      t1 = Math.min(t1, Math.max(a, c));
      if (t0 >= t1) {
        hit = false;
        break;
      }
    }
    if (hit) return true;
  }
  return false;
}

// ---------------------------------------------------------------- lamps
const lamp = new Float32Array(W * H * N * 3);
const lin = (c: number) => Math.pow(c / 255, 2.2);
const JIT = [[0, 0], [0.35, 0.1], [-0.15, 0.33], [-0.2, -0.3]];
for (const l of MAP.lights) {
  const R = l.range * 1.25;
  const near = solids.filter((b) => b[0] < l.x + R && b[3] > l.x - R && b[2] < l.z + R && b[5] > l.z - R);
  const col = [lin((l.color >> 16) & 255), lin((l.color >> 8) & 255), lin(l.color & 255)];
  const down = l.kind === 'street' || l.kind === 'flood' || l.kind === 'hanging';
  for (let s = 0; s < N; s++) {
    const y = LIGHT_SLICES[s] as number;
    for (let j = Math.max(0, Math.floor((l.z - R - MAP.bounds.z0) / LIGHT_CELL)); j < Math.min(H, (l.z + R - MAP.bounds.z0) / LIGHT_CELL); j++)
      for (let i = Math.max(0, Math.floor((l.x - R - MAP.bounds.x0) / LIGHT_CELL)); i < Math.min(W, (l.x + R - MAP.bounds.x0) / LIGHT_CELL); i++) {
        const x = MAP.bounds.x0 + (i + 0.5) * LIGHT_CELL;
        const z = MAP.bounds.z0 + (j + 0.5) * LIGHT_CELL;
        const dx = x - l.x;
        const dy = y - l.y;
        const dz = z - l.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > R) continue;
        // A shade over the lamp: most of the light goes down, a little spills sideways and up.
        const cos = -dy / Math.max(0.05, d);
        const shade = down ? 0.1 + 0.9 * Math.min(1, Math.max(0, (cos - 0.05) / 0.55)) : 1;
        const fall = ((1 - (d / R) ** 4) ** 2 * shade) / (d * d + 1.2);
        let open = 0;
        for (const [ox, oz] of JIT) if (!blocked(near, x, y, z, l.x + (ox as number), l.y - 0.25, l.z + (oz as number))) open += 0.25;
        if (!open) continue;
        const e = l.intensity * fall * open * 9;
        const k = (s * W * H + j * W + i) * 3;
        for (let c = 0; c < 3; c++) lamp[k + c] = (lamp[k + c] as number) + (col[c] as number) * e;
      }
  }
}

// ---------------------------------------------------------------- open sky (every 50 cm, rays through a 50 cm voxel grid)
const V = 0.5;
const Y0 = -4;
const vw = Math.round((MAP.bounds.x1 - MAP.bounds.x0) / V);
const vh = Math.round((MAP.bounds.z1 - MAP.bounds.z0) / V);
const vy = 36;
const vox = new Uint8Array(vw * vh * vy);
for (const b of solids)
  for (let k = Math.max(0, Math.round((b[1] - Y0) / V)); k < Math.min(vy, Math.max(Math.round((b[4] - Y0) / V), Math.round((b[1] - Y0) / V) + 1)); k++)
    for (let j = Math.max(0, Math.round((b[2] - MAP.bounds.z0) / V)); j < Math.min(vh, Math.max(Math.round((b[5] - MAP.bounds.z0) / V), Math.round((b[2] - MAP.bounds.z0) / V) + 1)); j++)
      for (let i = Math.max(0, Math.round((b[0] - MAP.bounds.x0) / V)); i < Math.min(vw, Math.max(Math.round((b[3] - MAP.bounds.x0) / V), Math.round((b[0] - MAP.bounds.x0) / V) + 1)); i++) vox[(k * vh + j) * vw + i] = 1;
const rays: [number, number, number, number][] = [];
for (let i = 0; i < 40; i++) {
  const u = (i + 0.5) / 40;
  const a = i * 2.399963;
  const h = Math.sqrt(1 - u);
  rays.push([Math.cos(a) * Math.sqrt(u), h, Math.sin(a) * Math.sqrt(u), 1 / 40]);
}
const sky = new Float32Array(W * H * N);
for (let s = 0; s < N; s++) {
  const small = new Float32Array(vw * vh);
  for (let j = 0; j < vh; j++)
    for (let i = 0; i < vw; i++) {
      let sum = 0;
      for (const [rx, ry, rz, w] of rays) {
        let x = i + 0.5;
        let y = ((LIGHT_SLICES[s] as number) - Y0) / V;
        let z = j + 0.5;
        let open = 1;
        for (let t = 0; t < 70; t++) {
          x += rx * 0.9;
          y += ry * 0.9;
          z += rz * 0.9;
          if (y >= vy || x < 0 || z < 0 || x >= vw || z >= vh) break;
          if (vox[(Math.floor(y) * vh + Math.floor(z)) * vw + Math.floor(x)]) {
            open = 0;
            break;
          }
        }
        sum += open * w;
      }
      small[j * vw + i] = sum;
    }
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = Math.min(vw - 1.001, Math.max(0, (i + 0.5) / 2 - 0.5));
      const z = Math.min(vh - 1.001, Math.max(0, (j + 0.5) / 2 - 0.5));
      const x0 = Math.floor(x);
      const z0 = Math.floor(z);
      const g = (a: number, b: number) => small[b * vw + a] as number;
      sky[s * W * H + j * W + i] = (g(x0, z0) * (1 - x + x0) + g(x0 + 1, z0) * (x - x0)) * (1 - z + z0) + (g(x0, z0 + 1) * (1 - x + x0) + g(x0 + 1, z0 + 1) * (x - x0)) * (z - z0);
    }
}

// ---------------------------------------------------------------- moonlight with soft shadows
const moon = new Float32Array(W * H * N);
const [mx, my, mz] = MOON_DIR;
for (let s = 0; s < N; s++) {
  const y = LIGHT_SLICES[s] as number;
  const above = solids.filter((b) => b[4] > y);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      if ((sky[s * W * H + j * W + i] as number) < 0.004) continue;
      const x = MAP.bounds.x0 + (i + 0.5) * LIGHT_CELL;
      const z = MAP.bounds.z0 + (j + 0.5) * LIGHT_CELL;
      let open = 0;
      for (const [ox, oz] of [[-0.02, 0.012], [0.02, -0.012]] as const) if (!blocked(above, x, y, z, x + (mx + ox) * 26, y + my * 26, z + (mz + oz) * 26)) open += 0.5;
      moon[s * W * H + j * W + i] = open;
    }
}

// ---------------------------------------------------------------- places inside walls: marked, filled from outside by the picture script
const solid = new Uint8Array(W * H * N);
for (let s = 0; s < N; s++)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) if (inside(MAP.bounds.x0 + (i + 0.5) * LIGHT_CELL, LIGHT_SLICES[s] as number, MAP.bounds.z0 + (j + 0.5) * LIGHT_CELL)) solid[s * W * H + j * W + i] = 1;

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'lamp.f32'), Buffer.from(lamp.buffer));
fs.writeFileSync(path.join(out, 'sky.f32'), Buffer.from(sky.buffer));
fs.writeFileSync(path.join(out, 'moon.f32'), Buffer.from(moon.buffer));
fs.writeFileSync(path.join(out, 'solid.u8'), Buffer.from(solid.buffer));
fs.writeFileSync(path.join(out, 'bake.json'), JSON.stringify({ w: W, h: H, slices: N, x0: MAP.bounds.x0, z0: MAP.bounds.z0, cell: LIGHT_CELL, fingerprint: mapFingerprint(MAP), puddles: MAP.puddles }));
console.log('light baked', W, H, N, 'max lamp', lamp.reduce((a, b) => Math.max(a, b), 0).toFixed(2));
