import { BLOCKS, BODY, ROUNDS, SHIP, WALLS, roomAt } from './ship.ts';

/** Ways through the ship for the computer players: how far every place is from a goal, on a grid of half metres. */
const CELL = 0.5;
const W = SHIP.w / CELL;
const H = SHIP.h / CELL;
const FAR = 65535;
const at = (x: number, z: number): number => z * W + x;
const middle = (i: number): number => (i + 0.5) * CELL;

export function standable(x: number, z: number): boolean {
  if (roomAt(x, z) < 0) return false;
  const near = (b: { x0: number; z0: number; x1: number; z1: number }) => {
    const dx = x < b.x0 ? b.x0 - x : x > b.x1 ? x - b.x1 : 0;
    const dz = z < b.z0 ? b.z0 - z : z > b.z1 ? z - b.z1 : 0;
    return dx * dx + dz * dz < (BODY - 0.02) * (BODY - 0.02);
  };
  return !WALLS.some(near) && !BLOCKS.some(near) && !ROUNDS.some((c) => (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < (c.r + BODY - 0.02) * (c.r + BODY - 0.02));
}
let open: Uint8Array | null = null;
const floor = (): Uint8Array => {
  if (!open) { open = new Uint8Array(W * H); for (let z = 0; z < H; z += 1) for (let x = 0; x < W; x += 1) open[at(x, z)] = standable(middle(x), middle(z)) ? 1 : 0; }
  return open;
};

const fields = new Map<number, Uint16Array>();
/** The free cell next to a place. */
function cellOf(x: number, z: number): number {
  const f = floor();
  const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  let best = -1;
  let far = 1e9;
  for (let r = 0; r <= 4 && best < 0; r += 1) for (let dz = -r; dz <= r; dz += 1) for (let dx = -r; dx <= r; dx += 1) {
    const [nx, nz] = [cx + dx, cz + dz];
    if (nx < 0 || nz < 0 || nx >= W || nz >= H || !f[at(nx, nz)]) continue;
    const d = (middle(nx) - x) ** 2 + (middle(nz) - z) ** 2;
    if (d < far) { far = d; best = at(nx, nz); }
  }
  return best;
}
function field(goal: number): Uint16Array {
  let d = fields.get(goal);
  if (d) return d;
  const f = floor();
  d = new Uint16Array(W * H).fill(FAR);
  d[goal] = 0;
  // cost 5 straight, 7 aslant: buckets instead of a sorted queue
  const buckets: number[][] = [[goal]];
  for (let c = 0; c < buckets.length; c += 1) for (const i of buckets[c] ?? []) {
    if (d[i] !== c) continue;
    const x = i % W;
    const z = (i - x) / W;
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const [nx, nz] = [x + dx, z + dz];
      if ((dx === 0 && dz === 0) || nx < 0 || nz < 0 || nx >= W || nz >= H || !f[at(nx, nz)]) continue;
      if (dx !== 0 && dz !== 0 && (!f[at(nx, z)] || !f[at(x, nz)])) continue;
      const n = c + (dx !== 0 && dz !== 0 ? 7 : 5);
      if (n < d[at(nx, nz)]!) { d[at(nx, nz)] = n; (buckets[n] ??= []).push(at(nx, nz)); }
    }
  }
  fields.set(goal, d);
  return d;
}

/** Metres to walk from one place to another. */
export function wayLength(ax: number, az: number, bx: number, bz: number): number {
  const goal = cellOf(bx, bz);
  const from = cellOf(ax, az);
  if (goal < 0 || from < 0) return 1e6;
  const d = field(goal)[from]!;
  return d === FAR ? 1e6 : (d / 5) * CELL;
}

/** Which way to walk now to get from a place to a goal; null = already there (as near as one can stand). */
export function wayTo(x: number, z: number, gx: number, gz: number): readonly [number, number] | null {
  const goal = cellOf(gx, gz);
  let i = cellOf(x, z);
  if (goal < 0 || i < 0) return null;
  const d = field(goal);
  if (i === goal || d[i] === FAR) return null;
  const f = floor();
  let seen = i;
  for (let n = 0; n < 5 && i !== goal; n += 1) {
    const cx = i % W;
    const cz = (i - cx) / W;
    let next = i;
    for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const [nx, nz] = [cx + dx, cz + dz];
      if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue;
      if (dx !== 0 && dz !== 0 && (!f[at(nx, cz)] || !f[at(cx, nz)])) continue;
      if (d[at(nx, nz)]! < d[next]!) next = at(nx, nz);
    }
    if (next === i) break;
    // as far ahead as one can walk straight
    const [tx, tz] = [middle(next % W), middle(Math.floor(next / W))];
    let free = true;
    for (let k = 1; k <= 6 && free; k += 1) free = standable(x + ((tx - x) * k) / 6, z + ((tz - z) * k) / 6);
    if (free || n === 0) seen = next;
    i = next;
  }
  const [vx, vz] = [middle(seen % W) - x, middle(Math.floor(seen / W)) - z];
  const l = Math.sqrt(vx * vx + vz * vz);
  return l < 1e-6 ? null : [vx / l, vz / l];
}

/** Points on the way to a goal, `gap` metres apart: the row of lights on the floor that shows a player where the next job is. */
export function trail(x: number, z: number, gx: number, gz: number, most: number, gap = 0.7): [number, number][] {
  const out: [number, number][] = [];
  let [px, pz] = [x, z];
  for (let n = 0; n < most; n += 1) {
    const d = wayTo(px, pz, gx, gz);
    if (!d) break;
    px += d[0] * gap;
    pz += d[1] * gap;
    out.push([px, pz]);
  }
  return out;
}
