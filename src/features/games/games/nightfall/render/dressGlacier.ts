import type { MapDef, SurfaceId } from '../engine/map.ts';
import type { Surface } from './dressing.ts';
import { cable, dome, slab, turned } from './shapes.ts';
import type { Tint, Tree, V3 } from './shapes.ts';
import { addBox, hash } from './world.ts';

/**
 * What makes the Glacier Base a place in the snow: thick snow on every roof and fence with icicles under it, drifts at the foot of the
 * walls, the radar dome, masts and pipes, the painted landing pad, and beyond the fence white slopes with a wood. Looks only
 * (dressing.ts).
 */
/** Height of the slopes outside the fence. */
export function slope(x: number, z: number): number {
  const d = Math.max(Math.abs(x) - 57, Math.abs(z) - 47, 0);
  const wave = Math.sin(x * 0.07 + z * 0.04) * Math.cos(z * 0.09 - x * 0.03);
  return Math.min(1, d / 12) * (1.6 + wave * 1.4) + Math.max(0, d - 10) * (0.2 + wave * 0.06);
}

export function addGlacier(map: MapDef, surface: Surface): void {
  let seed = 9000;
  const put = (s: SurfaceId, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tint?: Tint) => {
    const { buf, scale } = surface(s);
    const from = buf.col.length;
    addBox(buf, { min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] }, scale, seed++, false);
    if (tint) for (let i = from; i < buf.col.length; i++) buf.col[i] = (buf.col[i] as number) * (tint[i % 3] as number);
  };
  const snow = surface('snow');
  const ice = surface('ice');
  const { x0: mx0, x1: mx1, z0: mz0, z1: mz1 } = map.bounds;

  const roofed = (x: number, z: number, y: number) => map.boxes.some((q) => q.min[1] > y - 0.06 && x > q.min[0] && x < q.max[0] && z > q.min[2] && z < q.max[2]);

  /** Snow with a round edge along one side of a roof: from a to b (going so that the outside is on the right), `o` over the edge. */
  const ledge = (ax: number, az: number, bx: number, bz: number, y: number, thick: number, key: number, icy: boolean) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 0.9));
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const [ox, oz] = [dz, -dx];
    const at = (i: number): { t: number; o: number } => ({ t: thick * (0.75 + hash(key + i * 1.3) * 0.5), o: 0.08 + hash(key * 3 + i * 2.1) * 0.12 });
    for (let i = 0; i < n; i++) {
      const p = at(i);
      const q = at(i + 1);
      const u0 = (len * i) / n;
      const u1 = (len * (i + 1)) / n;
      const v = (u: number, o: number, h: number): V3 => [ax + dx * u + ox * o, y + h, az + dz * u + oz * o];
      slab(snow.buf, v(u1, q.o, -0.06), v(u0, p.o, -0.06), v(u0, p.o + 0.04, p.t * 0.45), v(u1, q.o + 0.04, q.t * 0.45), 4, [0.95, 0.96, 1]);
      slab(snow.buf, v(u1, q.o + 0.04, q.t * 0.45), v(u0, p.o + 0.04, p.t * 0.45), v(u0, -0.18, p.t), v(u1, -0.18, q.t), 4);
      slab(snow.buf, v(u1, -0.02, -0.05), v(u0, -0.02, -0.05), v(u0, p.o, -0.06), v(u1, q.o, -0.06), 4, [0.7, 0.75, 0.85]);
      if (icy)
        for (let k = 0; k < 2; k++) {
          const r = hash(key * 7 + i * 3.3 + k * 5.7);
          if (r < 0.45) continue;
          const u = u0 + (u1 - u0) * hash(key + i * 9.1 + k);
          const [x, , z] = v(u, 0.06, 0);
          turned(ice.buf, x, y - 0.05, z, [[0, -0.25 - r * 0.6], [0.035, 0]], 4, 1, [1.3, 1.35, 1.4], true);
        }
    }
  };
  const cap = (x0: number, z0: number, x1: number, z1: number, y: number, thick: number, key: number, icy: boolean) => {
    slab(snow.buf, [x0 + 0.18, y + thick, z1 - 0.18], [x1 - 0.18, y + thick, z1 - 0.18], [x1 - 0.18, y + thick, z0 + 0.18], [x0 + 0.18, y + thick, z0 + 0.18], 4);
    ledge(x0, z0, x1, z0, y, thick, key + 1, icy);
    ledge(x1, z0, x1, z1, y, thick, key + 2, icy);
    ledge(x1, z1, x0, z1, y, thick, key + 3, icy);
    ledge(x0, z1, x0, z0, y, thick, key + 4, icy);
  };
  for (const [i, b] of map.boxes.entries()) {
    const [x0, , z0] = b.min;
    const [x1, h, z1] = b.max;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    if (h < 1 || b.glass !== undefined) continue;
    const out = !roofed(cx, cz, h);
    if (b.tag === 'block' || (b.tag === 'roof' && h > 6)) {
      if (b.tag === 'block' && b.s !== 'rock') put('profile_dark', x0 - 0.1, h - 0.35, z0 - 0.1, x1 + 0.1, h, z1 + 0.1);
      cap(x0 - 0.1, z0 - 0.1, x1 + 0.1, z1 + 0.1, h, b.s === 'rock' ? 0.6 : 0.42, i * 17, true);
    } else if (b.tag === 'container' && out) cap(x0, z0, x1, z1, h, 0.22, i * 17, true);
    else if (b.tag === 'wall' && out && h > 2.5) {
      if (x1 - x0 > z1 - z0) {
        ledge(x0, z0, x1, z0, h, 0.2, i * 17, false);
        ledge(x1, z1, x0, z1, h, 0.2, i * 19, false);
      } else {
        ledge(x1, z0, x1, z1, h, 0.2, i * 17, false);
        ledge(x0, z1, x0, z0, h, 0.2, i * 19, false);
      }
      const t = 0.18;
      slab(snow.buf, [x0 + t, h + 0.2, z1 - t], [x1 - t, h + 0.2, z1 - t], [x1 - t, h + 0.2, z0 + t], [x0 + t, h + 0.2, z0 + t], 4);
    }
    if (b.tag !== 'block' && b.tag !== 'container') continue;
    // Drifts at the foot, where nothing else stands.
    const foot = b.min[1];
    if (foot > 0.1) continue;
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]] as const) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(2, Math.round(len / 1.3));
      const dx = (bx - ax) / len;
      const dz = (bz - az) / len;
      const free = (k: number) => {
        const x = ax + (dx * len * k) / n + dz * 0.3;
        const z = az + (dz * len * k) / n - dx * 0.3;
        if (x < mx0 + 0.6 || x > mx1 - 0.6 || z < mz0 + 0.6 || z > mz1 - 0.6 || roofed(x, z, 1)) return false;
        const under = map.boxes.some((q) => q.tag === 'ground' && q.max[1] > -0.1 && x > q.min[0] && x < q.max[0] && z > q.min[2] && z < q.max[2]);
        return under && !map.boxes.some((q) => q !== b && q.tag !== 'ground' && q.max[1] > 0.2 && q.min[1] < 1 && x > q.min[0] && x < q.max[0] && z > q.min[2] && z < q.max[2]);
      };
      const size = (k: number) => (k === 0 || k === n || !free(k) ? 0.02 : 0.12 + hash(i * 31 + k * 2.7 + ax) * 0.3);
      for (let k = 0; k < n; k++) {
        const s0 = size(k);
        const s1 = size(k + 1);
        if (s0 + s1 < 0.1) continue;
        const v = (kk: number, o: number, y: number): V3 => [ax + (dx * len * kk) / n + dz * o, y, az + (dz * len * kk) / n - dx * o];
        slab(snow.buf, v(k + 1, s1 * 2.2, 0.005), v(k, s0 * 2.2, 0.005), v(k, s0 * 0.7, s0 * 0.75), v(k + 1, s1 * 0.7, s1 * 0.75), 4);
        slab(snow.buf, v(k + 1, s1 * 0.7, s1 * 0.75), v(k, s0 * 0.7, s0 * 0.75), v(k, -0.02, s0), v(k + 1, -0.02, s1), 4);
      }
    }
  }

  // ---- The radar: a white ball of panels on its foot.
  {
    const p: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const a = -0.62 + (i / 10) * (Math.PI / 2 + 0.62);
      p.push([Math.cos(a) * 3.9, 2.35 + Math.sin(a) * 3.9]);
    }
    turned(snow.buf, -41, 3.2, -34.4, p, 14, 4, [0.92, 0.94, 0.98], true);
    turned(surface('profile_orange').buf, -41, 3.2, -34.4, [[3.3, -0.05], [3.3, 0.3], [3.1, 0.3]], 20, 2);
    const seam = surface('profile_dark').buf;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      for (let k = 0; k < 10; k++) {
        const q: [[number, number], [number, number]] = [p[k] as [number, number], p[k + 1] as [number, number]];
        const w = 0.035;
        const v = (e: 0 | 1, s: number): V3 => [-41 + Math.cos(a) * (q[e][0] + 0.02) - Math.sin(a) * w * s, 3.2 + q[e][1], -34.4 + Math.sin(a) * (q[e][0] + 0.02) + Math.cos(a) * w * s];
        slab(seam, v(0, -1), v(0, 1), v(1, 1), v(1, -1), 2, [1.6, 1.6, 1.7], true);
      }
    }
  }
  // ---- Masts with bands of orange and white, dishes.
  const mast = (x: number, z: number, y: number, h: number) => {
    const { buf } = surface('profile_dark');
    const n = Math.round(h / 1.2);
    for (let i = 0; i < n; i++) {
      const s: SurfaceId = i % 4 < 2 ? 'profile_orange' : 'profile_white';
      const y0 = y + (h * i) / n;
      const y1 = y + (h * (i + 1)) / n;
      for (const [ox, oz] of [[-0.28, -0.28], [0.28, -0.28], [0.28, 0.28], [-0.28, 0.28]] as const) put(s, x + ox - 0.03, y0, z + oz - 0.03, x + ox + 0.03, y1, z + oz + 0.03);
      cable(buf, [x - 0.28, y0, z - 0.28], [x + 0.28, y1, z - 0.28], 0, 0.02, [1, 1, 1], 1);
      cable(buf, [x + 0.28, y0, z + 0.28], [x - 0.28, y1, z + 0.28], 0, 0.02, [1, 1, 1], 1);
      cable(buf, [x - 0.28, y0, z + 0.28], [x - 0.28, y1, z - 0.28], 0, 0.02, [1, 1, 1], 1);
      cable(buf, [x + 0.28, y0, z - 0.28], [x + 0.28, y1, z + 0.28], 0, 0.02, [1, 1, 1], 1);
    }
    for (const [ox, oz] of [[4, 3], [-4, 3], [0, -5]] as const) cable(buf, [x, y + h * 0.9, z], [x + ox, y, z + oz], 0.1, 0.012, [0.6, 0.6, 0.6], 4);
    put('profile_white', x - 0.02, y + h, z - 0.02, x + 0.02, y + h + 2.2, z + 0.02);
  };
  mast(-17, -24, 6.2, 13);
  mast(30, 12, 7, 16);
  mast(-36, 14, 6.4, 9);
  const dish = (x: number, y: number, z: number, r: number) => {
    put('profile_dark', x - 0.07, y, z - 0.07, x + 0.07, y + r, z + 0.07);
    turned(surface('profile_white').buf, x, y + r * 0.9, z, [[0.05, 0], [r * 0.6, 0.12], [r, 0.4], [r * 0.95, 0.42], [r * 0.5, 0.2], [0, 0.1]], 14, 2, [1.2, 1.2, 1.2]);
  };
  dish(-13, 6.6, -29, 1.3);
  dish(17, 7.2, -30, 1.6);
  dish(20, 7.4, 2, 1.2);
  // Plant on the roofs: ducts and chimneys with snow on them.
  for (const [x, y, z, w, d] of [[16, 7.4, 8, 4, 2], [32, 7.4, 0, 3, 3], [-21, 6.6, -18, 3, 2], [-28, 5.2, 18, 3, 2], [-15, 5.4, 14, 1.6, 2.4], [28, 5.6, 38, 4, 2.4], [-36, 6, 38, 4, 3]] as const) {
    put('profile_dark', x, y - 0.4, z, x + w, y + 0.9, z + d);
    cap(x, z, x + w, z + d, y + 0.9, 0.2, x * 13, false);
  }
  for (const [x, y, z] of [[35, 7, 14], [36.4, 7, 14], [-22, 6.2, -29]] as const) {
    turned(surface('profile_dark').buf, x, y, z, [[0.4, 0], [0.4, 3], [0.5, 3], [0.5, 3.2], [0, 3.2]], 10, 2, [2, 2, 2]);
  }
  // Pipes on brackets along the walls, above the heads.
  const pipe = (x0: number, z0: number, x1: number, z1: number, y: number, s: SurfaceId) => {
    const w = 0.11;
    if (x0 === x1) put(s, x0 - w, y - w, z0, x0 + w, y + w, z1);
    else put(s, x0, y - w, z0 - w, x1, y + w, z0 + w);
  };
  pipe(11.8, -8, 11.8, 18, 3.4, 'profile_orange');
  pipe(11.8, -8, 11.8, 18, 3.75, 'profile_white');
  pipe(-11.8, 8.4, -11.8, 24.4, 3.4, 'profile_white');
  pipe(12, 18.2, 38, 18.2, 3.6, 'profile_orange');
  pipe(-9.8, -31, -9.8, -14.5, 3.6, 'profile_orange');
  for (let z = -7; z < 18; z += 4) put('profile_dark', 11.6, 3.2, z, 12, 3.95, z + 0.1);
  // Cladding posts of the hall and the hangar.
  for (let x = 24; x < 56; x += 4) put('profile_dark', x - 0.12, 0, -17.82, x + 0.12, 9, -17.7);
  put('profile_orange', 36, 5.4, -17.8, 45.4, 5.9, -17.66);
  for (let z = -6; z < 18; z += 4) put('profile_dark', 38, 0, z - 0.12, 38.1, 7, z + 0.12, [2, 2, 2]);
  // Beams under the hangar's roof.
  for (let x = 25; x < 56; x += 5.2) put('profile_orange', x - 0.14, 8.4, -45.6, x + 0.14, 8.95, -18.4);
  for (const z of [-40, -32, -24]) put('profile_dark', 22.4, 8.6, z - 0.08, 55.6, 8.8, z + 0.08, [2, 2, 2]);
  for (const l of map.lights) {
    if (l.kind !== 'hanging') continue;
    const top = l.x > 22 ? 8.5 : 3.5;
    put('profile_dark', l.x - 0.012, l.y + 0.2, l.z - 0.012, l.x + 0.012, top, l.z + 0.012);
    turned(surface('profile_dark').buf, l.x, l.y + 0.02, l.z, [[0.36, 0], [0.12, 0.2], [0.08, 0.3]], 12, 2, [1.6, 1.6, 1.6]);
  }

  // ---- The landing pad and its paint.
  {
    const { buf } = surface('profile_orange');
    const y = 0.012;
    const n = 40;
    for (const [r0, r1] of [[5.2, 5.6]] as const)
      for (let i = 0; i < n; i++) {
        const v = (r: number, k: number): V3 => [Math.cos((k / n) * Math.PI * 2) * r, y, 37.6 + Math.sin((k / n) * Math.PI * 2) * r];
        slab(buf, v(r0, i + 1), v(r1, i + 1), v(r1, i), v(r0, i), 2);
      }
    const bar = (x0: number, z0: number, x1: number, z1: number) => slab(buf, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 2);
    bar(-2, 35, -1.3, 40.2);
    bar(1.3, 35, 2, 40.2);
    bar(-1.3, 37.25, 1.3, 37.95);
    // Edge posts of the road.
    for (let x = -50; x < 56; x += 7) for (const z of [24.9, 30.7]) if (!roofed(x, z, 1) && !map.boxes.some((q) => q.tag !== 'ground' && x > q.min[0] - 0.1 && x < q.max[0] + 0.1 && z > q.min[2] - 0.1 && z < q.max[2] + 0.1)) put('profile_orange', x - 0.03, 0, z - 0.03, x + 0.03, 1.1, z + 0.03);
  }

  // ---- The tunnel is cut through ice: its walls hide the layers of the ground.
  for (const [x0, z0, x1, z1] of [[22, -14.5, 22.015, 3], [22, 7, 22.015, 24.5], [25.985, -14.5, 26, 24.5], [5.5, 3, 22, 3.015], [5.5, 6.985, 22, 7]] as const) put('ice', x0, -3.3, z0, x1, -0.02, z1);

  // ---- White slopes beyond the fence.
  {
    const S = 8;
    for (let x = -152; x < 152; x += S)
      for (let z = -144; z < 144; z += S) {
        if (x >= mx0 && x + S <= mx1 && z >= mz0 - 2 && z + S <= mz1 + 2) continue;
        const v = (px: number, pz: number): V3 => [px, slope(px, pz) - 0.05, pz];
        slab(snow.buf, v(x, z + S), v(x + S, z + S), v(x + S, z), v(x, z), 4, [0.94, 0.95, 0.98]);
      }
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const x = Math.cos(a) * (74 + hash(i) * 20);
      const z = Math.sin(a) * (66 + hash(i * 3) * 20);
      dome(surface('rock').buf, x, slope(x, z) - 1, z, 3 + hash(i * 5) * 3, 3 + hash(i * 7) * 3, 7, 5);
    }
  }
}

/** The wood beyond the fence: thin near it, dense behind. */
export function glacierTrees(): Tree[] {
  const out: Tree[] = [];
  for (let i = 0; i < 420 && out.length < 210; i++) {
    const a = hash(i * 1.37) * Math.PI * 2;
    const far = 4 + hash(i * 2.91) ** 0.8 * 48;
    const k = Math.min(57 / Math.max(0.01, Math.abs(Math.cos(a))), 47 / Math.max(0.01, Math.abs(Math.sin(a))));
    const x = Math.cos(a) * (k + far);
    const z = Math.sin(a) * (k + far);
    // Clearings: the mountains have to be seen.
    if (Math.sin(a * 5 + 1) + hash(i * 5.7) * 1.4 < 0.1) continue;
    out.push({ x, y: slope(x, z) - 0.15, z, cell: (i % 4) as 0 | 1 | 2 | 3, h: 7.5 + hash(i * 3.3) * 6, turn: hash(i * 9.9) * 3, tone: 0.85 + hash(i * 8.1) * 0.3 });
  }
  return out;
}
