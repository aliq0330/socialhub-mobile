/**
 * The body triangles a garment covers everywhere (all three corners under it, away from its openings). The app does not draw them
 * while the garment is worn, so nothing of the body can poke through the cloth in any pose. What stays drawn: the arms under a
 * top (looking into a sleeve must show the arm), the face under hair, anything near an opening.
 * Tops and trousers: a body point is covered when the garment lies within a few centimetres of it, well away from any opening
 * (measured along the cloth). Shoes and hair are solid pieces whose openings are not rims (a shoe's foot hole is a hollow, a
 * wig's face is cut away), so a body point is covered there only when it is enclosed: every ray leaving it outwards meets the
 * piece. The covered region then gives up a strip along its edge, so a bending ankle or a turning head never opens a gap.
 * Returns a bit mask (bit t of byte t >> 3, lowest bit first) as base64, with the number of body triangles.
 */
import { DoubleSide, Ray, Vector3 } from 'three';

import type { Body } from './body.ts';
import { garmentBvh } from './layers.ts';
import { boundaryEdges, type Mesh } from './mesh.ts';
import type { Slot } from './params.ts';

export interface HiddenTriangles {
  count: number;
  mask: string;
  hidden: number;
  /** the hidden flag per body triangle (for the studio's preview) */
  flags: Uint8Array;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!, b = bytes[i + 1], c = bytes[i + 2];
    out += B64[a >> 2]! + B64[((a & 3) << 4) | ((b ?? 0) >> 4)]!;
    out += b === undefined ? '=' : B64[((b & 15) << 2) | ((c ?? 0) >> 6)]!;
    out += c === undefined ? '=' : B64[c & 63]!;
  }
  return out;
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (i + k < clean.length ? B64.indexOf(clean[i + k]!) : 0));
    const v = (n[0]! << 18) | (n[1]! << 12) | (n[2]! << 6) | n[3]!;
    if (o < out.length) out[o++] = (v >> 16) & 255;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

/** Shortest path along the garment's edges from any opening (multi-source Dijkstra). */
function distanceFromOpenings(m: Mesh): Float64Array {
  const nv = m.pos.length / 3;
  const nb: Array<Array<[number, number]>> = Array.from({ length: nv }, () => []);
  const p = m.pos;
  for (let t = 0; t < m.faces.length; t += 3) for (let k = 0; k < 3; k += 1) {
    const a = m.faces[t + k]!, b = m.faces[t + ((k + 1) % 3)]!;
    const l = Math.hypot(p[a * 3]! - p[b * 3]!, p[a * 3 + 1]! - p[b * 3 + 1]!, p[a * 3 + 2]! - p[b * 3 + 2]!);
    nb[a]!.push([b, l]);
    nb[b]!.push([a, l]);
  }
  const dist = new Float64Array(nv).fill(Infinity);
  // binary heap of [distance, vertex]
  const heap: Array<[number, number]> = [];
  const push = (d: number, v: number) => {
    heap.push([d, v]);
    let i = heap.length - 1;
    while (i > 0) {
      const pi = (i - 1) >> 1;
      if (heap[pi]![0] <= heap[i]![0]) break;
      [heap[pi], heap[i]] = [heap[i]!, heap[pi]!];
      i = pi;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let s = i;
        if (l < heap.length && heap[l]![0] < heap[s]![0]) s = l;
        if (r < heap.length && heap[r]![0] < heap[s]![0]) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i]!, heap[s]!];
        i = s;
      }
    }
    return top;
  };
  for (const [u, v] of boundaryEdges(m)) {
    for (const x of [u, v]) if (dist[x] !== 0) {
      dist[x] = 0;
      push(0, x);
    }
  }
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist[v]!) continue;
    for (const [u, l] of nb[v]!) if (d + l < dist[u]!) {
      dist[u] = d + l;
      push(d + l, u);
    }
  }
  return dist;
}

export function hiddenBodyTriangles(m: Mesh, body: Body, slot: Slot): HiddenTriangles {
  const lm = body.lm;
  const reach = slot === 'hair' ? 0.03 : slot === 'shoes' ? 0.035 : 0.04;
  const margin = slot === 'shoes' ? 0.02 : 0.03;
  const room = distanceFromOpenings(m);
  // garment vertices in a grid
  const CELL = 0.03;
  const grid = new Map<string, number[]>();
  const gp = m.pos;
  for (let v = 0; v < gp.length / 3; v += 1) {
    const key = `${Math.floor(gp[v * 3]! / CELL)},${Math.floor(gp[v * 3 + 1]! / CELL)},${Math.floor(gp[v * 3 + 2]! / CELL)}`;
    const c = grid.get(key);
    if (c) c.push(v);
    else grid.set(key, [v]);
  }
  const armChain = new Set<number>();
  const headJ = body.jointIndex.get('Head')!;
  const feet = new Set(['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'].map((n) => body.jointIndex.get(n)!));
  body.jointNames.forEach((n, j) => {
    if (/(Arm|ForeArm|Hand)/.test(n)) armChain.add(j);
  });
  const allowed = (v: number) => {
    const x = body.pos[v * 3]!, y = body.pos[v * 3 + 1]!, z = body.pos[v * 3 + 2]!;
    const dom = body.dominant[v]!;
    switch (slot) {
      case 'top':
        return !armChain.has(dom) && Math.abs(x) < lm.armpitX + 0.02;
      case 'bottom':
        return !armChain.has(dom) && !feet.has(dom);
      case 'shoes':
        return y < 0.2;
      case 'hair':
        return dom === headJ && (y > lm.eyeY + 0.035 || (z < lm.headZ - 0.03 && y > lm.neckY + 0.02));
    }
  };
  const nvb = body.pos.length / 3;
  const covered = new Uint8Array(nvb);
  if (slot === 'shoes' || slot === 'hair') enclosed(m, body, allowed, covered, slot === 'shoes' ? 0.012 : 0.015);
  else for (let v = 0; v < nvb; v += 1) {
    if (!allowed(v)) continue;
    const x = body.pos[v * 3]!, y = body.pos[v * 3 + 1]!, z = body.pos[v * 3 + 2]!;
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL);
    let best = -1, bestD = reach * reach;
    for (let i = ci - 2; i <= ci + 2; i += 1) for (let j = cj - 2; j <= cj + 2; j += 1) for (let k = ck - 2; k <= ck + 2; k += 1) {
      const c = grid.get(`${i},${j},${k}`);
      if (!c) continue;
      for (const g of c) {
        const d = (gp[g * 3]! - x) ** 2 + (gp[g * 3 + 1]! - y) ** 2 + (gp[g * 3 + 2]! - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      }
    }
    if (best >= 0 && room[best]! - margin > 0) covered[v] = 1;
  }
  const nt = body.idx.length / 3;
  const flags = new Uint8Array(nt);
  const bytes = new Uint8Array(Math.ceil(nt / 8));
  let hidden = 0;
  for (let t = 0; t < nt; t += 1) {
    if (covered[body.idx[t * 3]!] && covered[body.idx[t * 3 + 1]!] && covered[body.idx[t * 3 + 2]!]) {
      flags[t] = 1;
      bytes[t >> 3] = bytes[t >> 3]! | (1 << (t & 7));
      hidden += 1;
    }
  }
  return { count: nt, mask: toBase64(bytes), hidden, flags };
}

/** Directions spread evenly over the sphere (Fibonacci). */
function sphereDirections(n: number): Float64Array {
  const out = new Float64Array(n * 3);
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i += 1) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    out[i * 3] = Math.cos(ga * i) * r;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = Math.sin(ga * i) * r;
  }
  return out;
}

/** Marks the body vertices every outward ray of which meets the garment, then takes back a strip `margin` wide along the edge. */
function enclosed(m: Mesh, body: Body, allowed: (v: number) => boolean, covered: Uint8Array, margin: number): void {
  const bvh = garmentBvh(m);
  const dirs = sphereDirections(40);
  const ray = new Ray(new Vector3(), new Vector3());
  const nvb = body.pos.length / 3;
  const bp = body.pos, bn = body.nor;
  const maxD = 0.4;
  for (let v = 0; v < nvb; v += 1) {
    if (!allowed(v)) continue;
    const nx = bn[v * 3]!, ny = bn[v * 3 + 1]!, nz = bn[v * 3 + 2]!;
    ray.origin.set(bp[v * 3]! + nx * 0.001, bp[v * 3 + 1]! + ny * 0.001, bp[v * 3 + 2]! + nz * 0.001);
    let all = true;
    for (let d = 0; d < dirs.length && all; d += 3) {
      const dx = dirs[d]!, dy = dirs[d + 1]!, dz = dirs[d + 2]!;
      if (dx * nx + dy * ny + dz * nz < 0.15) continue;
      ray.direction.set(dx, dy, dz);
      const hit = bvh.raycastFirst(ray, DoubleSide, 0, maxD);
      if (!hit) all = false;
    }
    if (all) covered[v] = 1;
  }
  // the strip along the edge: covered points within `margin` of an uncovered allowed-or-not point lose their flag
  const CELL = margin;
  const open = new Map<string, number[]>();
  for (let v = 0; v < nvb; v += 1) {
    if (covered[v]) continue;
    const key = `${Math.floor(bp[v * 3]! / CELL)},${Math.floor(bp[v * 3 + 1]! / CELL)},${Math.floor(bp[v * 3 + 2]! / CELL)}`;
    const c = open.get(key);
    if (c) c.push(v);
    else open.set(key, [v]);
  }
  const drop: number[] = [];
  for (let v = 0; v < nvb; v += 1) {
    if (!covered[v]) continue;
    const x = bp[v * 3]!, y = bp[v * 3 + 1]!, z = bp[v * 3 + 2]!;
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL), ck = Math.floor(z / CELL);
    let near = false;
    for (let i = ci - 1; i <= ci + 1 && !near; i += 1) for (let j = cj - 1; j <= cj + 1 && !near; j += 1) for (let k = ck - 1; k <= ck + 1 && !near; k += 1) {
      const c = open.get(`${i},${j},${k}`);
      if (!c) continue;
      for (const u of c) if ((bp[u * 3]! - x) ** 2 + (bp[u * 3 + 1]! - y) ** 2 + (bp[u * 3 + 2]! - z) ** 2 < margin * margin) {
        near = true;
        break;
      }
    }
    if (near) drop.push(v);
  }
  for (const v of drop) covered[v] = 0;
}
