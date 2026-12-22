import type { MapDef, SurfaceId } from '../engine/map.ts';
import { addBox, hash, newBuf } from './world.ts';
import type { GeoBuf } from './world.ts';

/**
 * What makes the bare collision boxes look like buildings: roof edges, plinths, gutters, air units, cables and painted marks. Looks
 * only: everything here is thin, flat or out of reach, so what you see and what stops a bullet stay the same.
 */
type Surface = (s: SurfaceId) => { buf: GeoBuf; scale: number };

export function addDressing(map: MapDef, surface: Surface): void {
  let seed = 5000;
  const put = (s: SurfaceId, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const { buf, scale } = surface(s);
    addBox(buf, { min: [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)], max: [Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)] }, scale, seed++, false);
  };
  const { x0: mx0, x1: mx1, z0: mz0, z1: mz1 } = map.bounds;
  for (const [i, b] of map.boxes.entries()) {
    if (b.tag !== 'block') continue;
    const [x0, , z0] = b.min;
    const [x1, h, z1] = b.max;
    const o = 0.14;
    const trim: SurfaceId = b.s === 'brick' ? 'concrete' : 'plate';
    // Roof edge, a second thin line under it, and the plinth at the foot.
    for (const [y, t, d] of [[h - 0.12, 0.42, o], [h - 0.5, 0.1, o * 0.5]] as const) {
      put(trim, x0 - d, y, z0 - d, x1 + d, y + t, z0 + 0.02);
      put(trim, x0 - d, y, z1 - 0.02, x1 + d, y + t, z1 + d);
      put(trim, x0 - d, y, z0, x0 + 0.02, y + t, z1);
      put(trim, x1 - 0.02, y, z0, x1 + d, y + t, z1);
    }
    put('concrete', x0 - 0.03, 0, z0 - 0.03, x1 + 0.03, 0.42, z1 + 0.03);
    // Gutters between the window columns and air units above head height.
    const sides = [
      { len: x1 - x0, at: (u: number, d: number): [number, number] => [x0 + u, z0 - d] },
      { len: x1 - x0, at: (u: number, d: number): [number, number] => [x0 + u, z1 + d] },
      { len: z1 - z0, at: (u: number, d: number): [number, number] => [x0 - d, z0 + u] },
      { len: z1 - z0, at: (u: number, d: number): [number, number] => [x1 + d, z0 + u] },
    ];
    sides.forEach((sd, k) => {
      const [cx, cz] = sd.at(sd.len / 2, 0.3);
      if (cx <= mx0 || cx >= mx1 || cz <= mz0 || cz >= mz1) return;
      const n = Math.max(1, Math.floor((sd.len - 1) / 3.4));
      const step = sd.len / n;
      for (let c = 0; c <= n; c++) {
        const r = hash(i * 13 + k * 5 + c);
        const u = Math.min(sd.len - 0.15, Math.max(0.15, c * step));
        if (c % 3 === (i + k) % 3) {
          const [ax, az] = sd.at(u, 0);
          const [bx, bz] = sd.at(u, 0.11);
          const w = 0.055;
          if (k < 2) put('plate', ax - w, 0.1, az, ax + w, h - 0.3, bz);
          else put('plate', ax, 0.1, az - w, bx, h - 0.3, az + w);
        } else if (r > 0.72 && c > 0 && c < n && h > 5.5) {
          const [ax, az] = sd.at(u, 0);
          const [bx, bz] = sd.at(u, 0.42);
          const y = 3.1 + Math.floor(r * 30) % 2 * 2.2;
          if (y + 0.8 > h - 0.7) continue;
          if (k < 2) {
            put('painted', ax - 0.42, y, az, ax + 0.42, y + 0.62, bz);
            put('plate', ax - 0.03, y - 1.4, az, ax + 0.03, y, az + (bz - az) * 0.18);
          } else {
            put('painted', ax, y, az - 0.42, bx, y + 0.62, az + 0.42);
            put('plate', ax, y - 1.4, az - 0.03, ax + (bx - ax) * 0.18, y, az + 0.03);
          }
        }
      }
    });
    // Roof boxes break the straight skyline.
    for (let r = 0; r < 3; r++) {
      const ux = x0 + 1.5 + hash(i * 3 + r) * Math.max(0, x1 - x0 - 5);
      const uz = z0 + 1.5 + hash(i * 7 + r) * Math.max(0, z1 - z0 - 5);
      const s = 1 + hash(i + r * 11) * 1.6;
      put(r === 0 ? 'concrete' : 'sheet', ux, h, uz, ux + s * 1.3, h + 0.8 + s * 0.7, uz + s);
    }
  }

  // Cables across the streets: a sagging pair of thin crossed ribbons.
  const cable = (a: [number, number, number], b: [number, number, number], sag: number) => {
    const { buf } = surface('plate');
    const n = 12;
    const w = 0.018;
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const px = (-(b[2] - a[2]) / len) * w;
    const pz = ((b[0] - a[0]) / len) * w;
    const p = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) {
      const q = [p(i / n), p((i + 1) / n)];
      for (const [ox, oy, oz] of [[px, 0, pz], [0, w, 0]] as const) {
        const base = buf.pos.length / 3;
        for (const [e, sgn] of [[0, -1], [1, -1], [1, 1], [0, 1]] as const) {
          const v = q[e] as [number, number, number];
          buf.pos.push(v[0] + ox * sgn, v[1] + oy * sgn, v[2] + oz * sgn);
          buf.nor.push(0, 1, 0);
          buf.uv.push(0.5, 0.5);
          buf.col.push(0.12, 0.12, 0.14);
        }
        buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
  };
  for (const [z, d, s] of [[-31, 2, 1.1], [-24, -3, 1.4], [-11, 4, 1.2], [2, -2, 1.5], [9, 3, 1.1], [21, -4, 1.4], [27, 1, 1.2]] as const) {
    cable([-12, z < -6 && z > -20 ? 7.1 : 7.7, z], [12, 8.4, z + d], s);
    cable([-12, z < -6 && z > -20 ? 7 : 7.5, z], [12, 8.2, z + d + 0.5], s * 1.25);
  }
  for (const [x, d] of [[-50, 3], [-34, -4], [-20, 2], [22, 3], [36, -2]] as const) cable([x, 7.6, 30], [x + d, 7.4, 38], 0.7);
  cable([-28, 5.6, -44], [-63.4, 6.6, -40], 1.3);
  cable([-28, 5.7, -41], [-54, 7, -20], 1.6);
  cable([-22, 5.7, -45], [22, 8.6, -44], 1.8);
}

/** Flat painted marks: site letters, lane lines, drains, cracks, stains, signs, numbers, sprayed tags and torn posters. */
export function decalGeometry(map: MapDef): GeoBuf {
  const buf = newBuf();
  type V = [number, number, number];
  const quad = (c: V, right: V, up: V, n: V, w: number, h: number, cell: number, color: V) => {
    const base = buf.pos.length / 3;
    const cx = cell % 4;
    const cy = Math.floor(cell / 4);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      buf.pos.push(c[0] + (right[0] * u * w + up[0] * v * h) / 2, c[1] + (right[1] * u * w + up[1] * v * h) / 2, c[2] + (right[2] * u * w + up[2] * v * h) / 2);
      buf.nor.push(...n);
      buf.uv.push((cx + 0.5 + u * 0.49) / 4, (cy + 0.5 - v * 0.49) / 4);
      buf.col.push(...color);
    }
    buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const floor = (x: number, z: number, w: number, h: number, turn: number, cell: number, color: V) => {
    const s = Math.sin(turn);
    const c = Math.cos(turn);
    quad([x, 0.012, z], [c, 0, -s], [-s, 0, -c], [0, 1, 0], w, h, cell, color);
  };
  const WHITE: V = [0.3, 0.31, 0.31];
  const YELLOW: V = [0.42, 0.25, 0.03];
  for (const s of map.sites) floor(s.label.x, s.label.z, 4.6, 4.6, 0, s.id === 'A' ? 0 : 1, YELLOW);
  for (let z = -32; z < 30; z += 5) floor(0, z, 1.1, 2.6, 0, 12, WHITE);
  for (let x = -52; x < 40; x += 5) floor(x, 34, 1.1, 2.6, Math.PI / 2, 12, WHITE);
  floor(0, 27.5, 3, 3, Math.PI / 2, 5, WHITE);
  floor(-9, 34, 3, 3, Math.PI, 5, WHITE);
  // Drains, cracks and oil on open street, kept off covered floors.
  const streets = [
    { x0: -11, x1: 11, z0: -33, z1: 37 },
    { x0: -52, x1: 40, z0: 31, z1: 37 },
    { x0: -63, x1: -55, z0: -18, z1: 30 },
    { x0: -62, x1: -29, z0: -50, z1: -21 },
    { x0: -20, x1: 20, z0: -50, z1: -36 },
    { x0: -14, x1: 14, z0: 39, z1: 50 },
  ];
  streets.forEach((r, k) => {
    const area = (r.x1 - r.x0) * (r.z1 - r.z0);
    const n = Math.round(area / 42);
    for (let i = 0; i < n; i++) {
      const h = hash(k * 97 + i * 3.1);
      const x = r.x0 + 1 + hash(k * 31 + i * 1.7) * (r.x1 - r.x0 - 2);
      const z = r.z0 + 1 + hash(k * 17 + i * 2.3) * (r.z1 - r.z0 - 2);
      if (x > 4 && x < 38 && z > 0 && z < 9) continue; // the open underpass
      if (h < 0.5) floor(x, z, 1.6 + h * 4, 1.6 + h * 4, h * 40, 14, [0.012, 0.012, 0.014]);
      else if (h < 0.85) floor(x, z, 1 + h * 1.6, 0.8 + h * 1.3, h * 30, 15, [0.014, 0.014, 0.018]);
      else floor(x, z, 0.75, 0.75, 0, 13, [0.09, 0.095, 0.1]);
    }
  });
  // Walls: signs at eye level, stripes near the ground, tags and posters.
  for (const [i, b] of map.boxes.entries()) {
    const cont = b.s.startsWith('container');
    if (b.tag !== 'block' && !cont) continue;
    const e = 0.035;
    const sides: { n: V; right: V; at: (u: number, y: number) => V; len: number }[] = [
      { n: [0, 0, 1], right: [1, 0, 0], at: (u, y) => [b.min[0] + u, y, b.max[2] + e], len: b.max[0] - b.min[0] },
      { n: [0, 0, -1], right: [-1, 0, 0], at: (u, y) => [b.min[0] + u, y, b.min[2] - e], len: b.max[0] - b.min[0] },
      { n: [1, 0, 0], right: [0, 0, -1], at: (u, y) => [b.max[0] + e, y, b.min[2] + u], len: b.max[2] - b.min[2] },
      { n: [-1, 0, 0], right: [0, 0, 1], at: (u, y) => [b.min[0] - e, y, b.min[2] + u], len: b.max[2] - b.min[2] },
    ];
    sides.forEach((sd, k) => {
      if (cont) {
        // Container numbers.
        if (sd.len > 3) quad(sd.at(1.2, b.min[1] + 1.95), sd.right, [0, 1, 0], sd.n, 0.9, 0.9, hash(i + k) > 0.5 ? 2 : 3, [0.34, 0.34, 0.33]);
        return;
      }
      const step = sd.len / Math.max(1, Math.floor((sd.len - 1) / 3.4));
      for (let u = step; u < sd.len - 1.5; u += step) {
        const h = hash(i * 11 + k * 7 + u);
        // Between two windows, or low under them.
        if (h < 0.1) quad(sd.at(u, 2), sd.right, [0, 1, 0], sd.n, 0.62, 0.62, 6, [0.45, 0.29, 0.03]);
        else if (h < 0.17) quad(sd.at(u, 2.05), sd.right, [0, 1, 0], sd.n, 0.62, 0.62, 7, [0.33, 0.03, 0.02]);
        else if (h < 0.29) quad(sd.at(u, 1.75), sd.right, [0, 1, 0], sd.n, 0.75, 0.95, 11, [0.28, 0.27, 0.23]);
        else if (h < 0.42) quad(sd.at(u, 0.75), sd.right, [0, 1, 0], sd.n, 1.7, 1.1, 8 + (Math.floor(h * 100) % 3), h < 0.36 ? [0.05, 0.16, 0.24] : [0.26, 0.06, 0.04]);
        else if (h < 0.5) quad(sd.at(u, 0.62), sd.right, [0, 1, 0], sd.n, 2.2, 1.5, 4, YELLOW);
        else if (h < 0.6) quad(sd.at(u, 3), sd.right, [0, 1, 0], sd.n, 3, 3, 14, [0.02, 0.02, 0.022]);
      }
    });
  }
  return buf;
}
