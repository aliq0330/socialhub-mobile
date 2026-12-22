import type { MapDef, SurfaceId } from '../engine/map.ts';
import type { Surface } from './dressing.ts';
import { arch, cable, cloth, dome, slab, turned } from './shapes.ts';
import type { Tint, Tree, V3 } from './shapes.ts';
import { addBox, hash } from './world.ts';

/**
 * What makes the Red Bazaar a town: roof walls with second floors and beams, windows with lattice, balconies, arches, the domes of the
 * kiosk and the bath, battlements on the town wall, houses, domes and a minaret beyond it, cloth over the streets, awnings over the
 * stalls, carpets on the walls. Looks only: thin, flat or out of reach (dressing.ts).
 */
const RED: Tint = [0.95, 0.2, 0.09];
const CREAM: Tint = [1.25, 1.05, 0.78];
const BLUE: Tint = [0.12, 0.34, 0.6];
const GOLD: Tint = [1.15, 0.62, 0.12];
const GREEN: Tint = [0.2, 0.42, 0.24];
const CLOTHS: readonly (readonly Tint[])[] = [
  [RED, CREAM, RED, CREAM, RED, CREAM, RED],
  [GOLD, GOLD, GOLD, GOLD, GOLD],
  [BLUE, CREAM, BLUE, CREAM, BLUE, CREAM],
  [CREAM, CREAM, CREAM, CREAM, CREAM],
  [RED, RED, GOLD, RED, RED],
];

export function addBazaar(map: MapDef, surface: Surface): void {
  let seed = 7000;
  const put = (s: SurfaceId, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tint?: Tint) => {
    const { buf, scale } = surface(s);
    const from = buf.col.length;
    addBox(buf, { min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] }, scale, seed++, false);
    if (tint) for (let i = from; i < buf.col.length; i++) buf.col[i] = (buf.col[i] as number) * (tint[i % 3] as number);
  };
  const { x0: mx0, x1: mx1, z0: mz0, z1: mz1 } = map.bounds;
  const DARK: Tint = [0.09, 0.08, 0.08];

  /** A small window on a wall: dark hole, frame, sill, lattice or shutters. `at` gives the place u along and d in front of the wall. */
  type Side = { len: number; x: boolean; at: (u: number, d: number) => [number, number] };
  const bar = (sd: Side, s: SurfaceId, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, tint?: Tint) => {
    const [ax, az] = sd.at(u0, d0);
    const [bx, bz] = sd.at(u1, d1);
    put(s, ax, y0, az, bx, y1, bz, tint);
  };
  const window = (sd: Side, u: number, y: number, w: number, h: number, kind: number) => {
    bar(sd, 'wood', u - w / 2, u + w / 2, y, y + h, 0, 0.02, DARK);
    bar(sd, 'sandstone', u - w / 2 - 0.14, u + w / 2 + 0.14, y - 0.12, y, 0, 0.12);
    bar(sd, 'sandstone', u - w / 2 - 0.14, u + w / 2 + 0.14, y + h, y + h + 0.16, 0, 0.09);
    bar(sd, 'sandstone', u - w / 2 - 0.12, u - w / 2, y, y + h, 0, 0.07);
    bar(sd, 'sandstone', u + w / 2, u + w / 2 + 0.12, y, y + h, 0, 0.07);
    if (kind < 0.55) {
      for (let k = 1; k < 5; k++) bar(sd, 'wood', u - w / 2 + (w * k) / 5 - 0.02, u - w / 2 + (w * k) / 5 + 0.02, y, y + h, 0.02, 0.05);
      for (let k = 1; k < 4; k++) bar(sd, 'wood', u - w / 2, u + w / 2, y + (h * k) / 4 - 0.02, y + (h * k) / 4 + 0.02, 0.02, 0.05);
    } else {
      const c: Tint = kind < 0.8 ? [0.35, 0.9, 1.1] : [0.8, 0.5, 0.3];
      bar(sd, 'wood', u - w - 0.02, u - w / 2 - 0.02, y, y + h, 0.02, 0.07, c);
      bar(sd, 'wood', u + w / 2 + 0.02, u + w + 0.02, y, y + h, 0.02, 0.07, c);
    }
  };

  for (const [i, b] of map.boxes.entries()) {
    if (b.tag !== 'block') continue;
    const [x0, , z0] = b.min;
    const [x1, h, z1] = b.max;
    const s = b.s;
    // A low wall round the roof, sometimes in steps; a ledge of stone under it.
    const t = 0.35;
    const up = 0.45 + hash(i * 3.3) * 0.5;
    put(s, x0, h, z0, x1, h + up, z0 + t);
    put(s, x0, h, z1 - t, x1, h + up, z1);
    put(s, x0, h, z0, x0 + t, h + up, z1);
    put(s, x1 - t, h, z0, x1, h + up, z1);
    const o = 0.1;
    for (const y of [h - 0.05]) {
      put('sandstone', x0 - o, y, z0 - o, x1 + o, y + 0.14, z0 + 0.02);
      put('sandstone', x0 - o, y, z1 - 0.02, x1 + o, y + 0.14, z1 + o);
      put('sandstone', x0 - o, y, z0, x0 + 0.02, y + 0.14, z1);
      put('sandstone', x1 - 0.02, y, z0, x1 + o, y + 0.14, z1);
    }
    put('sandstone', x0 - 0.03, 0, z0 - 0.03, x1 + 0.03, 0.5, z1 + 0.03);
    // Another storey set back on the larger houses, stair heads and tanks on the others.
    const w = x1 - x0;
    const d = z1 - z0;
    if (w > 8 && d > 5) {
      const fx = 0.35 + hash(i * 5.1) * 0.3;
      const ax = x0 + 0.8 + hash(i * 2.7) * w * (1 - fx - 0.15);
      const hh = 2.6 + hash(i * 7.9) * 0.9;
      put(s, ax, h, z0 + 0.8, ax + w * fx, h + hh, z1 - 0.8);
      put('sandstone', ax - 0.1, h + hh, z0 + 0.7, ax + w * fx + 0.1, h + hh + 0.16, z1 - 0.7);
      for (const [zz, dz] of [[z0 + 0.8, -1], [z1 - 0.8, 1]] as const) for (let u = ax + 1.4; u < ax + w * fx - 1; u += 2.6) window({ len: 0, x: true, at: (q, e) => [q, zz + dz * e] }, u, h + 0.9, 0.7, 1.1, hash(u + i));
      if (hash(i * 9.1) > 0.45) turned(surface('plaster_white').buf, x0 + w * (fx < 0.5 ? 0.86 : 0.1) + 0.5, h, z0 + d * 0.5, [[0.7, 0], [0.7, 1.3], [0.5, 1.5], [0, 1.6]], 10, 3);
    } else put(s, x0 + w * 0.3, h, z0 + d * 0.3, x0 + w * 0.7, h + 1.6, z0 + d * 0.7);

    const sides: Side[] = [
      { len: w, x: true, at: (u, e) => [x0 + u, z0 - e] },
      { len: w, x: true, at: (u, e) => [x0 + u, z1 + e] },
      { len: d, x: false, at: (u, e) => [x0 - e, z0 + u] },
      { len: d, x: false, at: (u, e) => [x1 + e, z0 + u] },
    ];
    sides.forEach((sd, k) => {
      const [cx, cz] = sd.at(sd.len / 2, 0.6);
      if (cx <= mx0 || cx >= mx1 || cz <= mz0 || cz >= mz1) return;
      // Nothing where another wall stands right against this one, or inside a house people can walk into.
      const free = (u: number, y: number) => {
        const [px, pz] = sd.at(u, 0.5);
        return !map.boxes.some((q) => {
          if (q.tag === 'ground' || px <= q.min[0] || px >= q.max[0] || pz <= q.min[2] || pz >= q.max[2]) return false;
          const ceiling = q.tag === 'roof' && Math.min(q.max[0] - q.min[0], q.max[2] - q.min[2]) > 4;
          return y < q.max[1] && (ceiling || y > q.min[1]);
        });
      };
      // Ends of the roof beams.
      for (let u = 0.7; u < sd.len - 0.4; u += 0.95) if (free(u, h - 0.7)) bar(sd, 'wood', u - 0.07, u + 0.07, h - 0.78, h - 0.64, -0.05, 0.38);
      const n = Math.max(1, Math.floor((sd.len - 1) / 3.1));
      const step = sd.len / n;
      for (let c = 0; c < n; c++) {
        const u = step * (c + 0.5);
        const r = hash(i * 13 + k * 5 + c * 1.7);
        if (!free(u, 4.2) || !free(u - 0.9, 4.2) || !free(u + 0.9, 4.2)) continue;
        if (r > 0.82 && h > 6 && sd.len > 7) {
          // A balcony of carved wood.
          bar(sd, 'wood', u - 1.15, u + 1.15, 3.5, 3.66, 0, 0.95);
          bar(sd, 'wood', u - 1.1, u + 1.1, 3.66, 4.5, 0.82, 0.9);
          for (const q of [-1.1, 1.02]) bar(sd, 'wood', u + q, u + q + 0.08, 3.66, 5.5, 0, 0.9);
          bar(sd, 'wood', u - 1.2, u + 1.2, 5.5, 5.62, 0, 1);
          for (let q = -0.9; q < 1; q += 0.3) bar(sd, 'wood', u + q, u + q + 0.05, 4.5, 5.5, 0.84, 0.88);
          bar(sd, 'wood', u - 0.5, u + 0.5, 3.66, 5.4, 0, 0.02, DARK);
        } else if (r > 0.18) window(sd, u, 3.7 + (r > 0.6 ? 0.2 : 0), 0.75, 1.15, hash(r * 77 + c));
      }
      // Broken plaster: the stones show.
      if (sd.len > 5) {
        const u = 1 + hash(i * 17 + k) * (sd.len - 3);
        if (free(u, 1.2)) {
          const { buf } = surface('bricks');
          const [ax, az] = sd.at(u, 0.012);
          const p = 7;
          for (let q = 0; q < p; q++) {
            const a0 = (q / p) * Math.PI * 2;
            const a1 = ((q + 1) / p) * Math.PI * 2;
            const r0 = 0.55 + hash(i * 7 + k * 3 + q) * 0.55;
            const r1 = 0.55 + hash(i * 7 + k * 3 + ((q + 1) % p)) * 0.55;
            const y = 1.35;
            const at = (rr: number, a: number): V3 => (sd.x ? [ax + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, az] : [ax, y + Math.sin(a) * rr * 0.8, az + Math.cos(a) * rr]);
            const m: V3 = [ax, y, az];
            const flip = k === 0 || k === 3;
            const e: [V3, V3, V3, V3] = flip ? [m, at(r1, a1), at(r0, a0), m] : [m, at(r0, a0), at(r1, a1), m];
            slab(buf, ...e, 2.5);
          }
        }
      }
    });
  }

  // ---- Battlements on the town wall.
  for (let x = mx0; x < mx1; x += 1.7) for (const z of [mz0 - 0.5, mz1 - 0.5]) put('sandstone', x, 7.5, z, x + 0.9, 8.3, z + 1);
  for (let z = mz0; z < mz1; z += 1.7) for (const x of [mx0 - 0.5, mx1 - 0.5]) put('sandstone', x, 7.5, z, x + 1, 8.3, z + 0.9);
  for (const [x, z] of [[mx0, mz0], [mx1, mz0], [mx0, mz1], [mx1, mz1]] as const) {
    put('sandstone', x - 2.4, 0, z - 2.4, x + 2.4, 10, z + 2.4);
    for (let q = -2.4; q < 2; q += 1.35) for (const e of [-2.4, 1.6]) {
      put('sandstone', x + q, 10, z + e, x + q + 0.8, 10.8, z + e + 0.8);
      put('sandstone', x + e, 10, z + q, x + e + 0.8, 10.8, z + q + 0.8);
    }
  }

  // ---- The town beyond the wall.
  const houses: readonly SurfaceId[] = ['plaster_sand', 'plaster_white', 'plaster_ochre', 'plaster_rose', 'sandstone'];
  for (let i = 0; i < 46; i++) {
    const side = i % 4;
    const t = ((Math.floor(i / 4) + hash(i * 2.1) * 0.7) / 12) * 2 - 1;
    const far = 5 + hash(i * 3.7) * 22;
    const x = side < 2 ? t * 62 : (side === 2 ? mx0 : mx1) + (side === 2 ? -far : far);
    const z = side < 2 ? (side === 0 ? mz0 - far : mz1 + far) : t * 52;
    const w = 4 + hash(i * 5.3) * 5;
    const h = 7.6 + hash(i * 6.1) * 6;
    const s = houses[i % houses.length] as SurfaceId;
    put(s, x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2);
    put('sandstone', x - w / 2 - 0.12, h - 0.1, z - w / 2 - 0.12, x + w / 2 + 0.12, h + 0.2, z + w / 2 + 0.12);
    if (i % 5 === 1) dome(surface('plaster_white').buf, x, h + 0.2, z, w * 0.42, w * 0.4, 12, 3);
    for (let q = -1; q <= 1; q++) for (const e of [-1, 1]) {
      put('wood', x + q * w * 0.28 - 0.3, h - 2.6, z + (e * w) / 2 - 0.03, x + q * w * 0.28 + 0.3, h - 1.5, z + (e * w) / 2 + 0.03, DARK);
      put('wood', x + (e * w) / 2 - 0.03, h - 2.6, z + q * w * 0.28 - 0.3, x + (e * w) / 2 + 0.03, h - 1.5, z + q * w * 0.28 + 0.3, DARK);
    }
  }
  // A mosque in the north-west and two minarets.
  {
    const blue = surface('plaster_blue').buf;
    const white = surface('plaster_white').buf;
    put('plaster_white', -20, 0, -84, 6, 12, -62);
    turned(white, -7, 12, -73, [[8.4, 0], [8.4, 2.4], [8, 2.6]], 20, 3);
    dome(blue, -7, 14.6, -73, 8, 7, 24, 3, [1.3, 1.3, 1.3], 1.6, 9);
    for (const [x, z] of [[-22, -64], [9, -64], [-74, 10]] as const) {
      turned(white, x, 0, z, [[1.5, 0], [1.3, 19], [2.1, 19.6], [2.1, 20.6], [1.05, 20.7], [0.95, 25], [1.2, 25.2]], 12, 3);
      turned(blue, x, 25.2, z, [[1.2, 0], [0.7, 1.6], [0.2, 3.6], [0, 4]], 12, 3, [1.2, 1.2, 1.2]);
    }
  }

  // ---- Domes and arches.
  {
    const white = surface('plaster_white').buf;
    const blue = surface('plaster_blue').buf;
    const stone = surface('sandstone').buf;
    const brick = surface('bricks').buf;
    turned(stone, -41, 5.2, -34.5, [[4.3, 0], [4.3, 0.7], [4.1, 0.8]], 20, 3);
    dome(blue, -41, 6, -34.5, 4.1, 3.4, 24, 3, [1.35, 1.35, 1.35], 0.8, 8);
    for (const [x, z, r] of [[-38.6, -9, 3.6], [-18.4, -9, 3.6], [-29, -14.2, 1.3], [-29, -3.6, 1.3], [-23, -13, 1.2], [-23, -5, 1.2], [-35.4, -14, 1.1], [-35.4, -4, 1.1]] as const) {
      turned(white, x, 5, z, [[r + 0.15, 0], [r + 0.15, 0.5], [r, 0.6]], 16, 3);
      dome(white, x, 5.6, z, r, r * 0.8, 18, 3);
    }
    // The kiosk over A.
    arch(stone, 'x', -44.8, -37.2, 3, 4.65, -38.7, -38.1, 3);
    arch(stone, 'x', -44.8, -37.2, 3, 4.65, -30.9, -30.3, 3);
    arch(stone, 'z', -38, -31, 3, 4.65, -45.5, -44.9, 3);
    arch(stone, 'z', -38, -31, 3, 4.65, -37.1, -36.5, 3);
    // The gate to the market.
    for (const [a, c] of [[-23.8, -23], [-30, -29.2]] as const) arch(stone, 'x', -4.5, 4.5, 2.6, 4.45, a, c, 3);
    // Arcades of the caravanserai and its gates, the gate between the west lane and A.
    for (let x = 26.4; x + 4.4 < 50.1; x += 4.4) arch(brick, 'x', x + 0.35, Math.min(50, x + 4.05), 2.5, 3.75, -42.25, -41.65, 2.5);
    for (let z = -44.6; z + 4.1 < -27.9; z += 4.1) arch(brick, 'z', z + 0.35, z + 3.75, 2.3, 3.35, 50.05, 50.65, 2.5);
    arch(brick, 'x', 29.6, 35.6, 2.6, 4.25, -16.4, -15.6, 2.5);
    arch(stone, 'x', -53.6, -47.6, 2.4, 4.05, -16.4, -15.6, 3);
    // Bands of tiles on the bath and the gate.
    put('plaster_blue', -12.02, 3.4, -15.9, -11.68, 3.8, -2.2);
    put('plaster_blue', -7, 5.2, -23.06, 7, 6.6, -22.94);
    put('plaster_blue', -7, 5.2, -30.06, 7, 6.6, -29.94);
    // The fountain: rim, water, bowl.
    turned(stone, 0, 2.3, 0, [[0.5, 0], [1.3, 0.35], [1.4, 0.5], [1.2, 0.5], [0.3, 0.2]], 14, 3);
    put('plaster_blue', -2.7, 0.75, -2.7, 2.7, 0.78, 2.7, [0.5, 0.7, 0.8]);
    for (const [a, c, e, g] of [[-3.1, -3.1, 3.1, -2.7], [-3.1, 2.7, 3.1, 3.1], [-3.1, -2.7, -2.7, 2.7], [2.7, -2.7, 3.1, 2.7]] as const) put('sandstone', a, 0.7, c, e, 0.92, g);
    // Rims of the well and the steps of the kiosk.
    turned(stone, 39, 0.95, -33.2, [[1.42, -0.95], [1.5, -0.1], [1.5, 0.06], [1, 0.06], [0.95, -0.4]], 16, 3);
    for (const x of [37.7, 40.3]) put('wood', x - 0.07, 0.9, -33.27, x + 0.07, 2.7, -33.13);
    put('wood', 37.5, 2.7, -33.3, 40.5, 2.84, -33.1);
  }

  // ---- Cloth: from roof to roof, awnings over the stalls, carpets on the walls.
  {
    const { buf } = surface('cloth');
    const rope = surface('wood').buf;
    (map.shades ?? []).forEach((c, i) => {
      const y = c.min[1];
      const [x0, z0, x1, z1] = [c.min[0], c.min[2], c.max[0], c.max[2]];
      const st = CLOTHS[i % CLOTHS.length] as readonly Tint[];
      // It hangs along its longer side.
      if (x1 - x0 > z1 - z0) {
        cloth(buf, [x0 + 0.2, y + 0.4, z0], [x0 + 0.2, y + 0.4, z1], [x1 - 0.2, y + 0.3, z1], [x1 - 0.2, y + 0.3, z0], 0.45, st);
        for (const z of [z0, z1]) for (const [x, e] of [[x0 + 0.2, -0.6], [x1 - 0.2, 0.6]] as const) cable(rope, [x, y + 0.35, z], [x + e, y + 0.8, z], 0, 0.012, [0.5, 0.4, 0.3], 1);
      } else cloth(buf, [x0, y + 0.4, z0 + 0.1], [x1, y + 0.4, z0 + 0.1], [x1, y + 0.3, z1 - 0.1], [x0, y + 0.3, z1 - 0.1], 0.45, st);
    });
    for (const [i, p] of map.props.entries()) {
      if (p.id !== 'bz_stand' && p.id !== 'bz_fruit') continue;
      const st = CLOTHS[(i * 3) % CLOTHS.length] as readonly Tint[];
      const w = p.id === 'bz_stand' ? 1.45 : 1.05;
      const e = 1.05;
      // Four poles and a roof that falls to the street.
      const at = (u: number, v: number): [number, number] => (p.q % 2 === 1 ? [p.x + v, p.z + u] : [p.x + u, p.z + v]);
      const out = p.q % 2 === 1 ? -Math.sign(p.x - (p.x > 20 && p.x < 45 ? 32 : 0)) || 1 : -Math.sign(p.z);
      const c = [at(-w, -e * out), at(w, -e * out), at(w, e * out), at(-w, e * out)] as const;
      const ys = [2.85, 2.85, 2.4, 2.4];
      c.forEach(([x, z], k) => put('wood', x - 0.035, 0, z - 0.035, x + 0.035, y4(ys, k), z + 0.035));
      cloth(buf, [c[0][0], 2.85, c[0][1]], [c[1][0], 2.85, c[1][1]], [c[2][0], 2.4, c[2][1]], [c[3][0], 2.4, c[3][1]], 0.08, st);
      // The scalloped edge.
      const n = 7;
      for (let k = 0; k < n; k++) {
        const a = k / n;
        const g = (k + 1) / n;
        const m = (t: number, y: number): V3 => [c[3][0] + (c[2][0] - c[3][0]) * t, y, c[3][1] + (c[2][1] - c[3][1]) * t];
        slab(buf, m(a, 2.2), m(g, 2.2), m(g, 2.4), m(a, 2.4), 1.4, st[k % st.length] as Tint, true);
      }
    }
    // Carpets: a few bands of colour with a pale rim, hung on walls.
    const rug = (x: number, z: number, axis: 'x' | 'z', out: number, w: number, top: number, h: number, a: Tint, c: Tint) => {
      const q = (u0: number, u1: number, y0: number, y1: number, d: number, t: Tint) => {
        const v = (u: number, y: number): V3 => (axis === 'x' ? [x + u, y, z + out * d] : [x + out * d, y, z + u]);
        const flip = axis === 'x' ? out < 0 : out > 0;
        const e: [V3, V3, V3, V3] = flip ? [v(u1, y0), v(u0, y0), v(u0, y1), v(u1, y1)] : [v(u0, y0), v(u1, y0), v(u1, y1), v(u0, y1)];
        slab(buf, ...e, 1.4, t);
      };
      q(-w / 2, w / 2, top - h, top, 0.03, CREAM);
      q(-w / 2 + 0.08, w / 2 - 0.08, top - h + 0.12, top - 0.08, 0.035, a);
      q(-w / 2 + 0.24, w / 2 - 0.24, top - h + 0.3, top - 0.26, 0.04, c);
      for (let k = 0; k < 4; k++) {
        const y = top - 0.5 - ((h - 1) * k) / 3;
        q(-0.16, 0.16, y - 0.14, y + 0.14, 0.045, k % 2 ? CREAM : GOLD);
        q(-w / 2 + 0.32, -w / 2 + 0.44, y - 0.06, y + 0.06, 0.045, CREAM);
        q(w / 2 - 0.44, w / 2 - 0.32, y - 0.06, y + 0.06, 0.045, CREAM);
      }
    };
    rug(12, -8.4, 'z', -1, 1.7, 2.7, 2.3, RED, BLUE);
    rug(12, -14.6, 'z', -1, 1.5, 2.7, 2.2, BLUE, RED);
    rug(12, 8.2, 'z', -1, 1.7, 2.7, 2.3, RED, [0.5, 0.05, 0.05]);
    rug(12, 18.4, 'z', -1, 1.6, 2.7, 2.2, GREEN, RED);
    rug(-11.82, 6.4, 'z', 1, 1.6, 2.7, 2.2, RED, GOLD);
    rug(-12, 22, 'z', 1, 1.6, 2.7, 2.2, BLUE, GREEN);
    rug(38, 5.4, 'z', -1, 1.7, 2.7, 2.3, RED, BLUE);
    rug(38, 10.6, 'z', -1, 1.7, 2.7, 2.3, GREEN, GOLD);
    rug(38, 19.8, 'z', -1, 1.7, 2.7, 2.3, BLUE, RED);
    rug(26, 9.4, 'z', 1, 1.7, 2.7, 2.3, RED, GREEN);
    rug(26, 21.4, 'z', 1, 1.6, 2.7, 2.2, GOLD, RED);
    rug(26, -6.4, 'z', 1, 1.6, 2.7, 2.2, BLUE, GOLD);
    rug(-24, 34, 'x', -1, 1.8, 2.8, 2.3, RED, BLUE);
    rug(28, 34, 'x', -1, 1.8, 2.8, 2.3, BLUE, RED);
  }

  // ---- Strings of small lamps, wires.
  {
    const { buf } = surface('plate');
    const bulb = surface('cloth').buf;
    const string = (a: V3, b: V3, sag: number) => {
      cable(buf, a, b, sag, 0.012);
      const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.1);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        turned(bulb, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - 0.14, a[2] + (b[2] - a[2]) * t, [[0, 0], [0.05, 0.05], [0.03, 0.13]], 5, 1, [1.6, 1.25, 0.7]);
      }
    };
    string([-12, 4.6, -18], [12, 4.8, -15], 0.7);
    string([-12, 4.7, 13], [12, 4.5, 15], 0.8);
    string([-12, 4.8, 23], [12, 4.6, 22], 0.7);
    string([26, 3.95, -2], [38, 3.95, -1], 0.3);
    string([26, 3.95, 6], [38, 3.95, 7], 0.3);
    string([26, 3.95, 13], [38, 3.95, 13.6], 0.3);
    string([24.4, 5.6, -30], [50, 4.1, -36], 0.8);
    cable(buf, [-24, 6, -20], [-44, 4.6, -15.4], 0.8);
    cable(buf, [-30, 6.6, 18], [-24, 6, 19], 0.2);
    cable(buf, [-16, 6.2, 35], [16, 6.5, 36], 1.1);
    for (const l of map.lights) if (l.kind === 'hanging') {
      const y = l.y;
      put('wood', l.x - 0.012, y + 0.2, l.z - 0.012, l.x + 0.012, y + 1, l.z + 0.012, DARK);
      turned(buf, l.x, y - 0.22, l.z, [[0.1, 0], [0.19, 0.08], [0.19, 0.3], [0.06, 0.46]], 6, 2, [1.6, 1, 0.45], true);
    }
  }
}
const y4 = (ys: readonly number[], k: number): number => ys[k] as number;

/** Trees behind the walls, bushes in the big jars, plants on the terraces. */
export function bazaarTrees(): Tree[] {
  const out: Tree[] = [];
  for (let i = 0; i < 34; i++) {
    const side = i % 4;
    const t = ((Math.floor(i / 4) + hash(i * 1.9) * 0.8) / 9) * 2 - 1;
    const far = 2.4 + hash(i * 4.3) * 9;
    out.push({ x: side < 2 ? t * 54 : side === 2 ? -56 - far : 56 + far, y: 0, z: side < 2 ? (side === 0 ? -46 - far : 46 + far) : t * 44, cell: i % 2 ? 1 : 0, h: 9.5 + hash(i * 7.3) * 4.5, turn: hash(i) * 3, tone: 1.3 });
  }
  for (const [x, z] of [[-10.8, -4.2], [10.8, -4.4], [-13.4, 35.6], [13.4, 35.6], [-31, -18], [30, -18]] as const) out.push({ x, y: 0.55, z, cell: 3, h: 1.5, turn: x, tone: 1.5 });
  // On the roofs' edges and the terrace of the caravanserai.
  for (const [x, y, z] of [[13, 7.2, -12], [13, 7.2, -4], [13, 6.6, 12], [-13, 6.2, 1], [-13, 6.2, 22], [-31, 7, 6], [-25, 5.6, -26], [27, 4.2, -44], [33.4, 4.2, -43.6], [44, 4.2, -44], [39, 7, 2], [39, 7, 14], [-15, 7, -36], [15.4, 7.4, -30], [-20, 6.4, 35], [22, 6.8, 35]] as const)
    out.push({ x, y: y - 0.02, z, cell: 2, h: 1.9, turn: x * 3, tone: 1.4 });
  return out;
}
