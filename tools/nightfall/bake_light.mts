/**
 * NIGHTFALL baked light: what the lamps and the evening sky do to every place of the map, computed once here instead of on the phone.
 *
 *   node tools/nightfall/bake_light.mts <work folder>              then   python3 tools/nightfall/build_pictures.py <work folder> assets/nightfall/textures
 *   node tools/nightfall/bake_light.mts <work folder> bazaar       then   python3 tools/nightfall/build_pictures.py <work folder> assets/nightfall/maps/bazaar light
 *
 * Six horizontal slices through the map (SLICES, metres) hold, per 25 cm, the light of all lamps (colour, soft shadows, one bounce),
 * how much open sky the place sees (corners and interiors get darker) and whether the moon reaches it. `render/baked.ts` reads the two pictures. On a map with a sun, what
 * sunlit walls and ground throw on (one bounce, their own colour) is added to the lamps. Run it again whenever `engine/maps/*.ts` changes: `engine/__tests__/light.test.ts` compares the map's fingerprint with `light.json`.
 */
import fs from 'node:fs';
import path from 'node:path';

import { isMapId, MAPS, propBox } from '../../src/features/games/games/nightfall/engine/map.ts';
import { LIGHT_CELL, LIGHT_SLICES, MOON_DIR, mapFingerprint } from '../../src/features/games/games/nightfall/engine/lightGrid.ts';
import type { SurfaceId } from '../../src/features/games/games/nightfall/engine/map.ts';
import { lookOf } from '../../src/features/games/games/nightfall/render/looks.ts';
import { surfaceAverage } from '../../src/features/games/games/nightfall/render/surfaces.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: node tools/nightfall/bake_light.mts <work folder> [map]');
const mapId = process.argv[3] ?? 'industrial';
if (!isMapId(mapId)) throw new Error(`no map ${mapId}`);
const MAP = MAPS[mapId];
const W = Math.round((MAP.bounds.x1 - MAP.bounds.x0) / LIGHT_CELL);
const H = Math.round((MAP.bounds.z1 - MAP.bounds.z0) / LIGHT_CELL);
const N = LIGHT_SLICES.length;

type B6 = [number, number, number, number, number, number];
const THIN = new Set(['fence', 'street_light', 'water_tower', 'cone', 'debris', 'pallet', 'pallet_broken', 'bz_ladder', 'bz_lamp', 'gl_flood']);
const solids: B6[] = [
  ...MAP.boxes.filter((b) => b.glass === undefined && b.tag !== 'rail').map((b) => [...b.min, ...b.max] as B6),
  ...MAP.props.filter((p) => p.solid && !THIN.has(p.id)).map((p) => {
    const b = propBox(p);
    return [...b.min, ...b.max] as B6;
  }),
  ...(MAP.shades ?? []).map((c) => [...c.min, ...c.max] as B6),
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
const [mx, my, mz] = MAP.sun ?? MOON_DIR;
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

// ---------------------------------------------------------------- one bounce of the sunlight and the sky (every 50 cm)
if (MAP.sun) {
  const look = lookOf(MAP);
  const rgb = (hex: number, k: number) => [lin(hex >> 16) * k, lin((hex >> 8) & 255) * k, lin(hex & 255) * k] as const;
  const sunE = rgb(look.sun.color, look.sun.level);
  const skyE = rgb(look.hemi.sky, look.hemi.level * 0.8);
  // Which surface fills a voxel (later boxes win; props are grey-brown on average).
  const kinds: (readonly [number, number, number])[] = [[0, 0, 0]];
  const kindOf = new Map<string, number>();
  const mat = new Uint8Array(vox.length);
  const fill = (lo: readonly number[], hi: readonly number[], key: string, c: readonly [number, number, number]) => {
    let id = kindOf.get(key);
    if (id === undefined) {
      id = kinds.push(c) - 1;
      kindOf.set(key, id);
    }
    const o = [MAP.bounds.x0, Y0, MAP.bounds.z0];
    const n = [vw, vy, vh];
    const a = lo.map((v, i) => Math.max(0, Math.round((v - (o[i] as number)) / V)));
    const e = hi.map((v, i) => Math.min(n[i] as number, Math.max(Math.round((v - (o[i] as number)) / V), (a[i] as number) + 1)));
    for (let k = a[1] as number; k < (e[1] as number); k++) for (let j = a[2] as number; j < (e[2] as number); j++) for (let i = a[0] as number; i < (e[0] as number); i++) mat[(k * vh + j) * vw + i] = id;
  };
  for (const b of MAP.boxes) if (b.glass === undefined && b.tag !== 'rail') fill(b.min, b.max, b.s, surfaceAverage(b.s as SurfaceId));
  for (const p of MAP.props) if (p.solid && !THIN.has(p.id)) fill(propBox(p).min, propBox(p).max, 'prop', [0.2, 0.17, 0.14]);
  for (const c of MAP.shades ?? []) fill(c.min, c.max, 'cloth', [0.4, 0.2, 0.12]);
  /** The first filled voxel along a ray (cells), and the way the face it hits looks; -1 when it leaves the map. */
  const face = [0, 0, 0];
  const hit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number => {
    let i = Math.floor(ox);
    let k = Math.floor(oy);
    let j = Math.floor(oz);
    const si = dx > 0 ? 1 : -1;
    const sk = dy > 0 ? 1 : -1;
    const sj = dz > 0 ? 1 : -1;
    const tx = Math.abs(1 / (dx || 1e-9));
    const ty = Math.abs(1 / (dy || 1e-9));
    const tz = Math.abs(1 / (dz || 1e-9));
    let nx = (dx > 0 ? i + 1 - ox : ox - i) * tx;
    let ny = (dy > 0 ? k + 1 - oy : oy - k) * ty;
    let nz = (dz > 0 ? j + 1 - oz : oz - j) * tz;
    for (;;) {
      let axis = 1;
      if (nx < ny && nx < nz) axis = 0;
      else if (nz < ny) axis = 2;
      const t = axis === 0 ? nx : axis === 1 ? ny : nz;
      if (t > far) return -1;
      if (axis === 0) {
        i += si;
        nx += tx;
      } else if (axis === 1) {
        k += sk;
        ny += ty;
      } else {
        j += sj;
        nz += tz;
      }
      if (i < 0 || j < 0 || k < 0 || i >= vw || j >= vh || k >= vy) return -1;
      const at = (k * vh + j) * vw + i;
      if (mat[at]) {
        face[0] = axis === 0 ? -si : 0;
        face[1] = axis === 1 ? -sk : 0;
        face[2] = axis === 2 ? -sj : 0;
        return at;
      }
    }
  };
  const sunAt = new Int8Array(vox.length).fill(-1);
  const RAYS = 72;
  const dirs = Array.from({ length: RAYS }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / RAYS;
    const a = i * 2.399963;
    const c = Math.sqrt(1 - y * y);
    return [Math.cos(a) * c, y, Math.sin(a) * c] as const;
  });
  for (let s = 0; s < N; s++) {
    const small = new Float32Array(vw * vh * 3);
    const oy = ((LIGHT_SLICES[s] as number) - Y0) / V;
    for (let j = 0; j < vh; j++)
      for (let i = 0; i < vw; i++) {
        if (mat[(Math.floor(oy) * vh + j) * vw + i]) continue;
        const sum = [0, 0, 0];
        for (const [dx, dy, dz] of dirs) {
          const at = hit(i + 0.5, oy, j + 0.5, dx, dy, dz, 90);
          if (at < 0) continue;
          const c = kinds[mat[at] as number] as readonly [number, number, number];
          const front = at + (face[0] as number) + ((face[2] as number) + (face[1] as number) * vh) * vw;
          const ndl = Math.max(0, (face[0] as number) * mx + (face[1] as number) * my + (face[2] as number) * mz);
          let sun = 0;
          if (ndl > 0) {
            if (sunAt[front] === -1) {
              const f = [front % vw, Math.floor(front / vw / vh), Math.floor(front / vw) % vh] as const;
              sunAt[front] = hit(f[0] + 0.5, f[1] + 0.5, f[2] + 0.5, mx, my, mz, 90) < 0 ? 1 : 0;
            }
            sun = sunAt[front] as number;
          }
          // The sky over the spot that is hit: a guess from what the light picture knows about its place.
          const sk = 0.35 + 0.65 * (face[1] as number > 0 ? 1 : 0.4);
          for (let q = 0; q < 3; q++) sum[q] = (sum[q] as number) + (c[q] as number) * ((sunE[q] as number) * ndl * sun + (skyE[q] as number) * sk * (sun ? 1 : 0.25));
        }
        for (let q = 0; q < 3; q++) small[(j * vw + i) * 3 + q] = ((sum[q] as number) / RAYS) * 1.5;
      }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++)
        for (let q = 0; q < 3; q++) {
          const k = (s * W * H + j * W + i) * 3 + q;
          lamp[k] = (lamp[k] as number) + (small[(Math.min(vh - 1, j >> 1) * vw + Math.min(vw - 1, i >> 1)) * 3 + q] as number);
        }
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
fs.writeFileSync(path.join(out, 'bake.json'), JSON.stringify({ w: W, h: H, slices: N, x0: MAP.bounds.x0, z0: MAP.bounds.z0, cell: LIGHT_CELL, fingerprint: mapFingerprint(MAP), puddles: MAP.puddles, sun: MAP.sun !== undefined }));
console.log('light baked', W, H, N, 'max lamp', lamp.reduce((a, b) => Math.max(a, b), 0).toFixed(2));
