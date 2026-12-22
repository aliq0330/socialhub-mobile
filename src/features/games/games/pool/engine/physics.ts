import { cos, sin, TAU } from '../../../kit/physics/num.ts';

/**
 * A pool table in metres, seen from above: x along the table (-1.27..1.27), z across (-0.635..0.635). Balls slide first and roll later, so follow,
 * draw and side come out of the numbers by themselves. The same steps run on the referee, on every phone (to show the shot) and in the
 * computer player's head.
 */
export const HALF_X = 1.27;
export const HALF_Z = 0.635;
export const R = 0.028575;
export const HEAD_X = -0.635;
export const FOOT_X = 0.635;
const G = 9.81;
const SLIDE = 0.2 * G;
const ROLL = 0.0145 * G;
const SPIN = 0.9;
const BALLS_E = 0.955;
/** Directions are whole numbers: this many to a full turn. */
export const TURN = 360_000;

const CORNER = 0.083;
const SIDE = 0.067;
export const POCKETS: readonly { x: number; z: number; r: number }[] = [-1, 1].flatMap((sz) => [-1, 0, 1].map((sx) => (sx === 0 ? { x: 0, z: sz * (HALF_Z + 0.047), r: 0.05 } : { x: sx * (HALF_X + 0.03), z: sz * (HALF_Z + 0.03), r: 0.06 })));
/** The middle of each pocket's mouth: where one aims. Same order as POCKETS. */
export const MOUTHS: readonly { x: number; z: number }[] = POCKETS.map((p) => (p.x === 0 ? { x: 0, z: p.z > 0 ? HALF_Z : -HALF_Z } : { x: Math.sign(p.x) * (HALF_X - CORNER / 2), z: Math.sign(p.z) * (HALF_Z - CORNER / 2) }));

export interface Segment { ax: number; az: number; bx: number; bz: number }
/** Cushion noses and the slanted jaws of the pockets. */
export const CUSHIONS: readonly Segment[] = (() => {
  const out: Segment[] = [];
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const z = sz * HALF_Z;
    const x = sx * HALF_X;
    out.push({ ax: sx * SIDE, az: z, bx: sx * (HALF_X - CORNER), bz: z });
    out.push({ ax: sx * SIDE, az: z, bx: sx * (SIDE - 0.013), bz: z + sz * 0.05 });
    out.push({ ax: sx * (HALF_X - CORNER), az: z, bx: sx * (HALF_X - CORNER + 0.055), bz: z + sz * 0.043 });
    out.push({ ax: x, az: sz * (HALF_Z - CORNER), bx: x + sx * 0.043, bz: sz * (HALF_Z - CORNER + 0.055) });
  }
  for (const sx of [-1, 1]) out.push({ ax: sx * HALF_X, az: -(HALF_Z - CORNER), bx: sx * HALF_X, bz: HALF_Z - CORNER });
  return out;
})();

export interface Ball {
  id: number;
  x: number; z: number;
  vx: number; vz: number;
  /** Speed the cloth would feel from the rolling spin; rolling cleanly when it equals v. */
  rx: number; rz: number;
  /** Side spin, as speed at the equator. */
  s: number;
  on: boolean;
}
export interface Shot { /** 0..TURN-1, 0 = +x, a quarter = +z. */ angle: number; /** 1..100. */ power: number; /** Where the tip meets the ball, -100..100: right and up. */ side: number; top: number }
export interface Hit { t: number; kind: 'ball' | 'cushion' | 'pocket'; a: number; /** Other ball or pocket. */ b: number; speed: number }
/** Positions by ball id (0 = cue ball); null = not on the table. */
export type Layout = ([number, number] | null)[];

export const speedOf = (power: number): number => { const q = power / 100; return 0.3 + 1.5 * q + 5.4 * q * q; };

export interface Table { balls: Ball[]; t: number; hits: Hit[]; /** Moves on by its own small step; false = everything lies still. */ step(): boolean }

export function setTable(layout: Layout): Table {
  const balls: Ball[] = layout.map((p, id) => ({ id, x: p?.[0] ?? 0, z: p?.[1] ?? 0, vx: 0, vz: 0, rx: 0, rz: 0, s: 0, on: p !== null }));
  const table: Table = { balls, t: 0, hits: [], step: () => step(table) };
  return table;
}

export function strike(table: Table, shot: Shot): void {
  const c = table.balls[0]!;
  const a = (shot.angle / TURN) * TAU;
  const [dx, dz] = [cos(a), sin(a)];
  const v = speedOf(shot.power);
  c.vx = dx * v; c.vz = dz * v;
  c.rx = dx * v * 1.25 * (shot.top / 100); c.rz = dz * v * 1.25 * (shot.top / 100);
  c.s = v * 1.25 * (shot.side / 100);
}

const moving = (b: Ball): boolean => b.on && (b.vx !== 0 || b.vz !== 0 || b.rx !== 0 || b.rz !== 0);

function step(table: Table): boolean {
  const { balls } = table;
  let fast = 0;
  for (const b of balls) if (b.on) { const q = b.vx * b.vx + b.vz * b.vz; if (q > fast) fast = q; }
  let any = false;
  for (const b of balls) if (moving(b)) any = true;
  if (!any) return false;
  // Fast balls need short steps: never more than a third of a ball at once.
  const dt = Math.min(0.01, (R * 0.32) / Math.max(0.05, Math.sqrt(fast)));
  table.t += dt;
  for (const b of balls) if (moving(b)) {
    const ux = b.vx - b.rx;
    const uz = b.vz - b.rz;
    const u = Math.sqrt(ux * ux + uz * uz);
    const lose = SLIDE * dt * 3.5;
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (u > lose) {
      const k = (SLIDE * dt) / u;
      b.vx -= ux * k; b.vz -= uz * k;
      b.rx += ux * k * 2.5; b.rz += uz * k * 2.5;
    } else {
      // The slip ends within this step: what is left is shared as the friction would share it.
      const k = u === 0 ? 0 : 2 / 7;
      b.vx -= ux * k; b.vz -= uz * k;
      const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
      const f = v <= ROLL * dt + 0.003 ? 0 : (v - ROLL * dt) / v;
      b.vx *= f; b.vz *= f;
      b.rx = b.vx; b.rz = b.vz;
    }
    const down = SPIN * dt;
    b.s = b.s > down ? b.s - down : b.s < -down ? b.s + down : 0;
  }
  collide(table);
  for (const b of balls) if (moving(b)) { cushions(table, b); pockets(table, b); }
  return table.t < 40;
}

function collide(table: Table): void {
  const { balls } = table;
  for (let i = 0; i < balls.length; i += 1) for (let j = i + 1; j < balls.length; j += 1) {
    const a = balls[i]!;
    const b = balls[j]!;
    if (!a.on || !b.on || !(moving(a) || moving(b))) continue;
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    let q = dx * dx + dz * dz;
    if (q >= 4 * R * R) continue;
    const wx = b.vx - a.vx;
    const wz = b.vz - a.vz;
    const c = dx * wx + dz * wz;
    if (c >= 0) {
      // Already parting (or lying in one another after a placement): only pushed apart.
      const d = Math.sqrt(q) || 1e-6;
      const out = (2 * R - d) / 2 / d;
      a.x -= dx * out; a.z -= dz * out; b.x += dx * out; b.z += dz * out;
      continue;
    }
    // Back to the very moment of the contact, so the angle is right.
    const w = wx * wx + wz * wz;
    const back = Math.min(0.02, (c + Math.sqrt(Math.max(0, c * c + w * (4 * R * R - q)))) / w);
    a.x -= a.vx * back; a.z -= a.vz * back; b.x -= b.vx * back; b.z -= b.vz * back;
    dx = b.x - a.x; dz = b.z - a.z;
    q = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    dx /= q; dz /= q;
    const vn = wx * dx + wz * dz;
    const push = (vn * (1 + BALLS_E)) / 2;
    a.vx += dx * push; a.vz += dz * push; b.vx -= dx * push; b.vz -= dz * push;
    a.x += a.vx * back; a.z += a.vz * back; b.x += b.vx * back; b.z += b.vz * back;
    table.hits.push({ t: table.t, kind: 'ball', a: a.id, b: b.id, speed: -vn });
  }
}

function cushions(table: Table, b: Ball): void {
  if (b.x < HALF_X - R && b.x > -HALF_X + R && b.z < HALF_Z - R && b.z > -HALF_Z + R) return;
  for (const c of CUSHIONS) {
    const ex = c.bx - c.ax;
    const ez = c.bz - c.az;
    let k = ((b.x - c.ax) * ex + (b.z - c.az) * ez) / (ex * ex + ez * ez);
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    let nx = b.x - (c.ax + ex * k);
    let nz = b.z - (c.az + ez * k);
    const d = Math.sqrt(nx * nx + nz * nz);
    if (d >= R || d === 0) continue;
    nx /= d; nz /= d;
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= 0) { b.x += nx * (R - d); b.z += nz * (R - d); continue; }
    const e = Math.max(0.62, 0.86 - 0.035 * -vn);
    const tx = -nz;
    const tz = nx;
    let vt = b.vx * tx + b.vz * tz;
    // Side spin grips the rubber.
    const slip = vt + b.s;
    const grip = Math.min(0.17 * (1 + e) * -vn, Math.abs(slip) * (2 / 7));
    const g = slip > 0 ? grip : -grip;
    vt -= g;
    b.s -= g * 2.5;
    const out = -vn * e;
    b.vx = nx * out + tx * vt; b.vz = nz * out + tz * vt;
    const rt = b.rx * tx + b.rz * tz;
    b.rx = nx * out * 0.25 + tx * rt; b.rz = nz * out * 0.25 + tz * rt;
    b.x += nx * (R - d) * 2; b.z += nz * (R - d) * 2;
    table.hits.push({ t: table.t, kind: 'cushion', a: b.id, b: -1, speed: -vn });
  }
}

function pockets(table: Table, b: Ball): void {
  if (b.x < HALF_X - 0.06 && b.x > -HALF_X + 0.06 && b.z < HALF_Z - 0.005 && b.z > -HALF_Z + 0.005) return;
  let near = 0;
  let best = 1e9;
  POCKETS.forEach((p, i) => { const q = (b.x - p.x) * (b.x - p.x) + (b.z - p.z) * (b.z - p.z); if (q < best) { best = q; near = i; } });
  const p = POCKETS[near]!;
  const gone = Math.abs(b.x) > HALF_X + 0.09 || Math.abs(b.z) > HALF_Z + 0.09;
  if (best > p.r * p.r && !gone) return;
  table.hits.push({ t: table.t, kind: 'pocket', a: b.id, b: near, speed: Math.sqrt(b.vx * b.vx + b.vz * b.vz) });
  b.on = false;
  b.vx = 0; b.vz = 0; b.rx = 0; b.rz = 0; b.s = 0;
}

const round = (x: number): number => Math.round(x * 1e5) / 1e5;
export const layoutOf = (table: Table): Layout => table.balls.map((b) => (b.on ? [round(b.x), round(b.z)] : null));

/** Plays a whole shot at once. */
export function play(layout: Layout, shot: Shot): { layout: Layout; hits: Hit[]; time: number } {
  const table = setTable(layout);
  strike(table, shot);
  while (table.step());
  return { layout: layoutOf(table), hits: table.hits, time: table.t };
}

/** Is this a free place for a ball? */
export const isFree = (layout: Layout, x: number, z: number, self = -1): boolean =>
  Math.abs(x) <= HALF_X - R && Math.abs(z) <= HALF_Z - R && layout.every((p, i) => !p || i === self || (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z) >= 4 * R * R * 1.0001);

/** The free place nearest to a spot, along the line to the foot of the table. */
export function spotFor(layout: Layout, x0: number, self: number): [number, number] {
  for (let i = 0; i < 80; i += 1) for (const s of [1, -1]) { const x = x0 + s * i * R * 0.5; if (isFree(layout, x, 0, self)) return [round(x), 0]; }
  return [x0, 0];
}
