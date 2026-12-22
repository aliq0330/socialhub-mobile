import { TAU, clamp, cos, sin } from '../../../kit/physics/num.ts';

import { CASTLE, MILL, type Hole, type P2 } from './holes.ts';

/** A golf ball on one hole: hills, sand, boards that give it back, and things that move by the clock. The same steps on the referee and on every phone. */
export const R = 0.075;
export const CUP = 0.14;
/** Directions are whole numbers, this many to a full turn. */
export const TURN = 36_000;
const G = 5.2;
const ROLL = 1.15;
const LONGEST = 14;
const PIPE = 0.7;

export interface Putt { /** 0..TURN-1; 0 = +x, a quarter = +z. */ angle: number; /** 1..100. */ power: number; /** ms since the hole began: where sails and blocks stand. */ tick: number }
export interface Bang { t: number; kind: 'wall' | 'post' | 'move' | 'water' | 'cup' | 'pipe' | 'lip' | 'sand'; speed: number }
export interface Ball { x: number; z: number; vx: number; vz: number; t: number; /** Seconds it is still inside a pipe. */ hidden: number; out: 'cup' | 'water' | null; bangs: Bang[]; still: number; inSand: boolean }

export const speedOf = (power: number): number => { const q = power / 100; return 0.5 + 3.2 * q + 4 * q * q; };
/** The power that rolls about this far on flat grass. */
export function powerFor(far: number): number {
  const v = Math.sqrt(2 * ROLL * Math.max(0.05, far));
  for (let p = 1; p <= 100; p += 1) if (speedOf(p) >= v) return p;
  return 100;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);
/** Height of the grass. */
export function heightAt(h: Hole, x: number, z: number): number {
  let y = 0;
  for (const [cx, cz, r, top] of h.hills ?? []) { const q = ((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (r * r); if (q < 1) y += top * (1 - q) * (1 - q); }
  for (const s of h.ramps ?? []) y += s.h * smooth(clamp((s.from - z) / (s.from - s.to), 0, 1));
  return y;
}
function slope(h: Hole, x: number, z: number): P2 {
  let gx = 0;
  let gz = 0;
  for (const [cx, cz, r, top] of h.hills ?? []) {
    const q = ((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (r * r);
    if (q < 1) { const k = (-4 * top * (1 - q)) / (r * r); gx += k * (x - cx); gz += k * (z - cz); }
  }
  for (const s of h.ramps ?? []) { const t = (s.from - z) / (s.from - s.to); if (t > 0 && t < 1) gz -= (s.h * 6 * t * (1 - t)) / (s.from - s.to); }
  return [gx, gz];
}

interface Edge { ax: number; az: number; bx: number; bz: number }
const edges = new WeakMap<Hole, readonly Edge[]>();
/** Boards of a hole: outline, islands and the two cheeks of a windmill or a castle. */
export function solids(h: Hole): readonly (readonly P2[])[] {
  const cheeks = (x: number, z: number, s: { open: number; lane: number; deep: number }): P2[][] => [-1, 1].map((k) => [[x + k * s.open, z - s.deep], [x + k * (s.lane + 0.05), z - s.deep], [x + k * (s.lane + 0.05), z + s.deep], [x + k * s.open, z + s.deep]]);
  return [...(h.islands ?? []), ...(h.mill ? cheeks(h.mill.x, h.mill.z, MILL) : []), ...(h.castle ? cheeks(h.castle[0], h.castle[1], CASTLE) : [])];
}
function wallsOf(h: Hole): readonly Edge[] {
  const known = edges.get(h);
  if (known) return known;
  const out = [h.out, ...solids(h)].flatMap((ring) => ring.map((p, i) => { const q = ring[(i + 1) % ring.length]!; return { ax: p[0], az: p[1], bx: q[0], bz: q[1] }; }));
  edges.set(h, out);
  return out;
}

/** The nearest sail to straight down, in radians; the opening is shut below `SHUT`. */
export const sailAngle = (turn: number, t: number): number => { const q = (t / turn) * 4; const f = q - Math.floor(q); return (f > 0.5 ? f - 1 : f) * (TAU / 4); };
export const SHUT = 0.2;
export const slideAt = (s: { x: number; far: number; turn: number }, t: number): number => s.x + s.far * sin((t / s.turn) * TAU);
export const spinAt = (s: { turn: number }, t: number): number => (t / s.turn) * TAU;

export function setBall(at: P2, putt: Putt): Ball {
  const a = (putt.angle / TURN) * TAU;
  const v = speedOf(putt.power);
  return { x: at[0], z: at[1], vx: cos(a) * v, vz: sin(a) * v, t: 0, hidden: 0, out: null, bangs: [], still: 0, inSand: false };
}

/** Gives the ball back from the point (px, pz) of something that moves with (mx, mz). */
function push(b: Ball, px: number, pz: number, reach: number, bounce: number, kind: Bang['kind'], mx = 0, mz = 0): boolean {
  let nx = b.x - px;
  let nz = b.z - pz;
  const q = nx * nx + nz * nz;
  if (q >= reach * reach || q === 0) return false;
  const d = Math.sqrt(q);
  nx /= d; nz /= d;
  b.x = px + nx * reach; b.z = pz + nz * reach;
  const vn = (b.vx - mx) * nx + (b.vz - mz) * nz;
  if (vn >= 0) return false;
  b.vx -= nx * vn * (1 + bounce); b.vz -= nz * vn * (1 + bounce);
  if (-vn > 0.12) b.bangs.push({ t: b.t, kind, speed: -vn });
  return true;
}

/** One small step; false = it lies still, is in the cup or in the water. */
export function step(h: Hole, b: Ball, tick: number): boolean {
  if (b.out || b.t >= LONGEST) return false;
  const speed = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  const dt = Math.min(1 / 120, 0.045 / Math.max(0.1, speed));
  b.t += dt;
  if (b.hidden > 0) { b.hidden -= dt; return true; }
  const now = tick / 1000 + b.t;
  const [gx, gz] = slope(h, b.x, b.z);
  b.vx -= gx * G * dt; b.vz -= gz * G * dt;
  let drag = ROLL;
  let sand = false;
  for (const [x, z, r] of h.sand ?? []) if ((b.x - x) * (b.x - x) + (b.z - z) * (b.z - z) < r * r) sand = true;
  if (sand) { drag = ROLL * 5.5; if (!b.inSand && speed > 0.3) b.bangs.push({ t: b.t, kind: 'sand', speed }); }
  b.inSand = sand;
  for (const s of h.boosts ?? []) if (Math.abs(b.x - s.x) < s.w && Math.abs(b.z - s.z) < s.d) { b.vx += s.to[0] * 9 * dt; b.vz += s.to[1] * 9 * dt; drag = 0; }
  const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  const lose = drag * dt;
  const k = v <= lose ? 0 : (v - lose) / v;
  b.vx *= k; b.vz *= k;
  b.x += b.vx * dt; b.z += b.vz * dt;

  for (const e of wallsOf(h)) {
    const ex = e.bx - e.ax;
    const ez = e.bz - e.az;
    const t = clamp(((b.x - e.ax) * ex + (b.z - e.az) * ez) / (ex * ex + ez * ez), 0, 1);
    push(b, e.ax + ex * t, e.az + ez * t, R, 0.74, 'wall');
  }
  for (const [x, z, r] of h.posts ?? []) if (push(b, x, z, r + R, 1, 'post')) { b.vx *= 1.08; b.vz *= 1.08; }
  let near = false;
  if (h.mill && Math.abs(sailAngle(h.mill.turn, now)) < SHUT) push(b, clamp(b.x, h.mill.x - MILL.open, h.mill.x + MILL.open), h.mill.z + MILL.deep + 0.12, R + 0.02, 0.6, 'move');
  for (const s of h.slides ?? []) {
    const x = slideAt(s, now);
    push(b, clamp(b.x, x - s.w, x + s.w), clamp(b.z, s.z - s.d, s.z + s.d), R + 0.01, 0.7, 'move', (s.far * TAU * cos((now / s.turn) * TAU)) / s.turn, 0);
    if (Math.abs(b.z - s.z) < s.d + R + 0.02 && Math.abs(b.x - s.x) < s.far + s.w + R) near = true;
  }
  for (const s of h.spins ?? []) {
    const a = spinAt(s, now);
    const [c, i] = [cos(a), sin(a)];
    const along = clamp((b.x - s.x) * c + (b.z - s.z) * i, -s.r, s.r);
    const w = TAU / s.turn;
    push(b, s.x + c * along, s.z + i * along, R + 0.075, 0.7, 'move', -i * along * w, c * along * w);
    if ((b.x - s.x) * (b.x - s.x) + (b.z - s.z) * (b.z - s.z) < (s.r + R) * (s.r + R)) near = true;
  }
  for (const [x, z, w, d] of h.water ?? []) if (Math.abs(b.x - x) < w && Math.abs(b.z - z) < d) { b.out = 'water'; b.bangs.push({ t: b.t, kind: 'water', speed: v }); return false; }
  for (const p of h.pipes ?? []) if ((b.x - p.from[0]) * (b.x - p.from[0]) + (b.z - p.from[1]) * (b.z - p.from[1]) < 0.17 * 0.17) {
    b.bangs.push({ t: b.t, kind: 'pipe', speed: v });
    b.hidden = PIPE; b.x = p.to[0]; b.z = p.to[1]; b.vx = p.out[0] * 1.9; b.vz = p.out[1] * 1.9;
    return true;
  }
  const cx = h.cup[0] - b.x;
  const cz = h.cup[1] - b.z;
  const c = Math.sqrt(cx * cx + cz * cz);
  if (c < CUP) {
    if ((c < CUP * 0.6 && v < 3.6) || v < 1.9) { b.out = 'cup'; b.x = h.cup[0]; b.z = h.cup[1]; b.bangs.push({ t: b.t, kind: 'cup', speed: v }); return false; }
    // Too fast: the edge takes hold of it and lets it go again.
    if (b.bangs.at(-1)?.kind !== 'lip') b.bangs.push({ t: b.t, kind: 'lip', speed: v });
    b.vx += (cx / Math.max(0.02, c)) * 16 * dt; b.vz += (cz / Math.max(0.02, c)) * 16 * dt; b.vx *= 0.985; b.vz *= 0.985;
  }
  const steep = Math.sqrt(gx * gx + gz * gz) * G;
  b.still = v < 0.05 && steep < drag && !near ? b.still + 1 : 0;
  return b.still < 3;
}

const round = (x: number): number => Math.round(x * 1e4) / 1e4;
/** A whole putt at once: where it ends and what happened. */
export function roll(h: Hole, from: P2, putt: Putt): { at: P2; out: Ball['out']; time: number; bangs: Bang[] } {
  const b = setBall(from, putt);
  while (step(h, b, putt.tick));
  return { at: [round(b.x), round(b.z)], out: b.out, time: b.t, bangs: b.bangs };
}

/** Is this point on the grass? */
export function inside(ring: readonly P2[], x: number, z: number): boolean {
  let on = false;
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]!; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) on = !on; });
  return on;
}
/** Nothing solid stands between two points. */
export function sees(h: Hole, a: P2, b: P2): boolean {
  const cross = (o: P2, p: P2, q: P2) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  for (const e of wallsOf(h)) { const [c, d]: [P2, P2] = [[e.ax, e.az], [e.bx, e.bz]]; if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return false; }
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const q = dx * dx + dz * dz || 1e-9;
  const far = (x: number, z: number) => { const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / q, 0, 1); return Math.sqrt((a[0] + dx * t - x) ** 2 + (a[1] + dz * t - z) ** 2); };
  for (const [x, z, r] of h.posts ?? []) if (far(x, z) < r + R) return false;
  for (const [x, z, w, d] of h.water ?? []) for (let i = 0; i <= 12; i += 1) if (Math.abs(a[0] + (dx * i) / 12 - x) < w && Math.abs(a[1] + (dz * i) / 12 - z) < d) return false;
  return true;
}
