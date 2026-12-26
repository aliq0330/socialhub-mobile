import { length } from '../../../kit/physics/num.ts';

import { DEN, EDGE, HOUSES, STAIRS, WIRES, floorAt, free } from './town.ts';

/**
 * Ways through the neighbourhood for the computer's players, over stairs, roofs, gaps and wires. Places are squares of half a metre on two levels: the
 * street with its stairs, and the roofs. Distance fields from a goal are kept, goals come back again and again.
 */
const CELL = 0.5;
const [X0, Z0, W, H] = [-33.5, -18.5, 123, 74];
const N = W * H;
const FAR = 65535;
/** Costs: 5 a square straight, 7 aslant. */
export interface Link { from: readonly [number, number, number]; to: readonly [number, number, number]; kind: 'jump' | 'drop' | 'wire' }
const drop = (x: number, z: number, y: number, dx: number, dz: number): Link => ({ kind: 'drop', from: [x, z, y], to: [x + dx, z + dz, 0] });
export const LINKS: readonly Link[] = [
  { kind: 'jump', from: [-14.1, 10, 6.4], to: [-10.6, 10, 6.4] },
  { kind: 'jump', from: [-10.7, 10, 6.4], to: [-14.2, 10, 6.4] },
  ...WIRES.map((w): Link => ({ kind: 'wire', from: w.a, to: w.b })),
  drop(-9.4, -7, 6.4, 0, 2.4), drop(9.3, -7, 6.4, 0, 2.4), drop(-6.5, 10.2, 6.4, 2.2, 0), drop(6.5, 9.6, 3.4, -2.2, 0),
];

let level: Float32Array | null = null;
/** Height of a square on a level, NaN = nobody can stand there. */
function heights(): Float32Array {
  if (level) return level;
  level = new Float32Array(N * 2).fill(NaN);
  for (let i = 0; i < N; i += 1) {
    const [x, z] = middle(i);
    if (x < -EDGE.x) { if (Math.abs(z - DEN.z) < DEN.half - 0.4 && x > -31) level[i] = 0; continue; }
    if (free(x, z, 0, 0.4)) level[i] = 0;
    else {
      const s = STAIRS.find((q) => x > q.x0 + 0.2 && x < q.x1 - 0.2 && z > q.z0 + 0.2 && z < q.z1 - 0.2);
      if (s) level[i] = floorAt(x, z, 99);
    }
    for (const h of HOUSES) if (h.top !== null && x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1 && free(x, z, h.top, 0.36)) level[N + i] = h.top;
  }
  // only what can be reached from the street counts
  const seen = flood(cellOf(0, 0, 0), true);
  for (let i = 0; i < N * 2; i += 1) if (seen[i] === FAR) level[i] = NaN;
  knit();
  return level;
}
const middle = (i: number): [number, number] => [X0 + ((i % W) + 0.5) * CELL, Z0 + (Math.floor((i % N) / W) + 0.5) * CELL];
function cellOf(x: number, z: number, y: number): number {
  const h = level ?? heights();
  const [cx, cz] = [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)];
  let best = -1;
  let far = 1e9;
  for (let r = 0; r <= 4 && best < 0; r += 1) for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) {
    const [nx, nz] = [cx + dx, cz + dz];
    if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
    for (const l of [0, N]) {
      const i = nz * W + nx + l;
      if (Number.isNaN(h[i]!) || Math.abs(h[i]! - y) > 1.3) continue;
      const [mx, mz] = middle(nz * W + nx);
      const d = (mx - x) ** 2 + (mz - z) ** 2 + Math.abs(h[i]! - y) * 0.3;
      if (d < far) { far = d; best = i; }
    }
  }
  return best;
}
/** Goals on squares of 1.5 m: somebody who runs does not ask for a new field with every step. */
const goalOf = (b: At): number => cellOf(X0 + (Math.floor((b.x - X0) / 1.5) + 0.5) * 1.5, Z0 + (Math.floor((b.z - Z0) / 1.5) + 0.5) * 1.5, b.y);
/** Links by the square where they end. */
let ends: Map<number, { at: number; cost: number; link: number }[]> | null = null;
let starts: Map<number, number> | null = null;
function links(): Map<number, { at: number; cost: number; link: number }[]> {
  if (ends) return ends;
  ends = new Map(); starts = new Map();
  LINKS.forEach((l, n) => {
    const [a, b] = [cellOf(l.from[0], l.from[1], l.from[2]), cellOf(l.to[0], l.to[1], l.to[2])];
    if (a < 0 || b < 0) return;
    ends!.set(b, [...(ends!.get(b) ?? []), { at: a, cost: Math.round(length(l.to[0] - l.from[0], l.to[1] - l.from[1]) * (l.kind === 'wire' ? 6 : 11)) + 6, link: n }]);
    starts!.set(a, n);
  });
  return ends;
}
/** `both`: over links in both directions, to find out what belongs together. */
function flood(goal: number, both = false): Uint16Array {
  const h = level!;
  const d = new Uint16Array(N * 2).fill(FAR);
  if (goal < 0) return d;
  const via = links();
  const back = new Map<number, number[]>();
  if (both) for (const [to, list] of via) for (const l of list) back.set(l.at, [...(back.get(l.at) ?? []), to]);
  d[goal] = 0;
  const buckets: number[][] = [[goal]];
  const put = (i: number, c: number): void => { if (c < d[i]!) { d[i] = c; (buckets[c] ??= []).push(i); } };
  for (let c = 0; c < buckets.length; c += 1) for (const i of buckets[c] ?? []) {
    if (d[i] !== c) continue;
    const p = i % N;
    const x = p % W;
    const z = (p - x) / W;
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const [nx, nz] = [x + dx, z + dz];
      if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      for (const l of [0, N]) {
        const n = nz * W + nx + l;
        if (!(Math.abs(h[n]! - h[i]!) < 0.72)) continue;
        if (dx !== 0 && dz !== 0 && !(near(h, nz * W + x, h[i]!) && near(h, z * W + nx, h[i]!))) continue;
        put(n, c + (dx !== 0 && dz !== 0 ? 7 : 5));
      }
    }
    for (const l of via.get(i) ?? []) put(l.at, c + l.cost);
    if (both) for (const n of back.get(i) ?? []) put(n, c + 5);
  }
  return d;
}
const near = (h: Float32Array, p: number, y: number): boolean => Math.abs(h[p]! - y) < 0.72 || Math.abs(h[p + N]! - y) < 0.72;

/**
 * The net: every square one can stand on with its neighbours and what a step costs, worked out once. A field from a goal is then a run over plain
 * numbers, and all goals there are fit into memory.
 */
let number_: Int16Array | null = null;
let cells: number[] = [];
let first = new Int32Array(0);
let next_ = new Int16Array(0);
let price = new Uint8Array(0);
/** The distances to a goal, worked out from the goal outwards and only as far as somebody has asked. `rows`: squares that wait, by what they cost. */
interface Field { d: Uint16Array; at: number; left: number; rows: (number[] | undefined)[] | null }
const fields = new Map<number, Field>();
function knit(): void {
  const h = level!;
  number_ = new Int16Array(N * 2).fill(-1);
  cells = [];
  for (let i = 0; i < N * 2; i += 1) if (!Number.isNaN(h[i]!)) { number_[i] = cells.length; cells.push(i); }
  const [to, cost]: [number[], number[]] = [[], []];
  first = new Int32Array(cells.length + 1);
  const via = links();
  cells.forEach((i, n) => {
    first[n] = to.length;
    const p = i % N;
    const x = p % W;
    const z = (p - x) / W;
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const [nx, nz] = [x + dx, z + dz];
      if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      for (const l of [0, N]) {
        const q = nz * W + nx + l;
        if (!(Math.abs(h[q]! - h[i]!) < 0.72)) continue;
        if (dx !== 0 && dz !== 0 && !(near(h, nz * W + x, h[i]!) && near(h, z * W + nx, h[i]!))) continue;
        to.push(number_![q]!); cost.push(dx !== 0 && dz !== 0 ? 7 : 5);
      }
    }
    for (const l of via.get(i) ?? []) if (number_![l.at]! >= 0) { to.push(number_![l.at]!); cost.push(Math.min(255, l.cost)); }
  });
  first[cells.length] = to.length;
  next_ = Int16Array.from(to); price = Uint8Array.from(cost);
  fields.clear();
}
/** The field of a goal, right at least for square `from` and everything nearer: who runs after a neighbour does not wait for the other end of the town. */
function field(goal: number, from: number): Uint16Array {
  let f = fields.get(goal);
  if (!f) {
    const g = number_![goal]!;
    f = { d: new Uint16Array(cells.length).fill(FAR), at: 0, left: 0, rows: null };
    if (g >= 0) { f.d[g] = 0; f.left = 1; f.rows = [[g]]; }
    fields.set(goal, f);
  }
  const { d, rows } = f;
  if (!rows) return d;
  const stop = from < 0 ? -1 : number_![from]!;
  // no step costs more than 255: the rows can be used again and again. Everything that costs less than `at` is final
  while (f.left > 0 && (stop < 0 || d[stop]! >= f.at)) {
    const c = f.at;
    const row = rows[c & 255];
    if (row) {
      for (const i of row) {
        f.left -= 1;
        if (d[i] !== c) continue;
        for (let k = first[i]!; k < first[i + 1]!; k += 1) {
          const q = next_[k]!;
          const v = c + price[k]!;
          if (v < d[q]!) { d[q] = v; (rows[v & 255] ??= []).push(q); f.left += 1; }
        }
      }
      row.length = 0;
    }
    f.at += 1;
  }
  if (f.left === 0) f.rows = null;
  return d;
}
/** What a square costs in a field. */
const costOf = (d: Uint16Array, i: number): number => { const n = number_![i]!; return n < 0 ? FAR : d[n]!; };

/** The net and the whole fields of places everybody goes to again and again, one piece of work a step: for the loading screen of a match on this phone. */
export function* warmWays(goals: readonly At[]): Generator<void> {
  heights();
  yield;
  for (const g of goals) { const i = goalOf(g); if (i < 0) continue; field(i, -1); yield; }
}

export interface At { x: number; z: number; y: number }
/** Metres to walk from one place to another; 1e6 = no way. */
export function way(a: At, b: At): number {
  heights();
  const [goal, from] = [goalOf(b), cellOf(a.x, a.z, a.y)];
  if (goal < 0 || from < 0) return 1e6;
  const d = costOf(field(goal, from), from);
  return d === FAR ? 1e6 : (d / 5) * CELL;
}
/** Which way to walk now; `link` = the gap or wire that begins here. null = there, or no way. */
export function toward(a: At, b: At): { x: number; z: number; link: number } | null {
  const h = heights();
  const goal = goalOf(b);
  let i = cellOf(a.x, a.z, a.y);
  if (goal < 0 || i < 0) return null;
  const d = field(goal, i);
  if (i === goal || costOf(d, i) === FAR) return null;
  let seen = i;
  for (let n = 0; n < 6 && i !== goal; n += 1) {
    const p = i % N;
    const x = p % W;
    const z = (p - x) / W;
    let next = i;
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const [nx, nz] = [x + dx, z + dz];
      if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      for (const l of [0, N]) {
        const q = nz * W + nx + l;
        if (!(Math.abs(h[q]! - h[i]!) < 0.72) || costOf(d, q) >= costOf(d, next)) continue;
        if (dx !== 0 && dz !== 0 && !(near(h, nz * W + x, h[i]!) && near(h, z * W + nx, h[i]!))) continue;
        next = q;
      }
    }
    const l = starts!.get(i);
    if (l !== undefined) {
      const to = LINKS[l]!.to;
      const e = cellOf(to[0], to[1], to[2]);
      if (e >= 0 && costOf(d, e) + 12 < costOf(d, i)) {
        if (n > 1) break;
        const from = LINKS[l]!.from;
        // first to the place where it begins, then over it
        const off = length(from[0] - a.x, from[1] - a.z);
        return off > 0.75 ? unit(from[0] - a.x, from[1] - a.z, -1) : unit(to[0] - a.x, to[1] - a.z, l);
      }
    }
    if (next === i) break;
    const [tx, tz] = middle(next % N);
    let open = true;
    for (let k = 1; k <= 5 && open; k += 1) { const [qx, qz] = [a.x + ((tx - a.x) * k) / 5, a.z + ((tz - a.z) * k) / 5]; open = qx < -EDGE.x || free(qx, qz, a.y + (h[next]! - a.y) * (k / 5), 0.36); }
    if (open || n === 0) seen = next;
    i = next;
  }
  const [sx, sz] = middle(seen % N);
  return unit(sx - a.x, sz - a.z, -1);
}
function unit(x: number, z: number, link: number): { x: number; z: number; link: number } | null {
  const l = length(x, z);
  return l < 1e-6 ? null : { x: x / l, z: z / l, link };
}
/** For tests: can somebody walk there at all? */
export const reachable = (a: At, b: At): boolean => way(a, b) < 1e5;
