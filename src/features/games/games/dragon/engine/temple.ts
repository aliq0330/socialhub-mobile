import { heading, length, sin, cos } from '../../../kit/physics/num.ts';

import { BODY, COLS, NEST, NOTHING, TILES, floorOf, groundAt, nestMid, rowZ } from './course.ts';
import { HZ } from './drakes.ts';
import { RULES } from './maps.ts';
import { GLASS, TIME, between, say, type State } from './sim.ts';

/**
 * Yılan Tapınağı: two homes, one sun stone in the middle. In every row one stone is false; for a moment it shows, then one has to remember. The stone is
 * carried or thrown to one's own altar; both sides have the same way, mirrored.
 */
const T = (s: number): number => Math.round(s * HZ);
export const SUN = { show: T(2.4), wait: T(3.5), fly: 10.5, far: 9, grab: 0.95, high: 1.25, home: 0.75 } as const;
export interface Sun {
  x: number; z: number; y: number;
  /** Who carries it; -1 = nobody. */
  by: number;
  /** Steps until it is there again. */
  wait: number;
  /** In flight: metres a step, metres left, who threw it. */
  vx: number; vz: number; left: number; from: number;
}
export const NO_SUN: Sun = { x: 0, z: 0, y: 0, by: -1, wait: 0, vx: 0, vz: 0, left: 0, from: -1 };
const middleRow = (rows: number): number => (rows - 1) / 2;
const home = (s: State): void => { Object.assign(s.sun, { ...NO_SUN, z: rowZ(middleRow(s.rows)), wait: SUN.wait }); };

/** After `lay`: the false stones are made the same for both sides, the middle row holds, and all of them show. */
export function beginTemple(s: State, busy: ReadonlySet<number>): void {
  const mid = middleRow(s.rows);
  for (let row = 0; row < mid; row += 1) {
    const far = s.rows - 1 - row;
    const free = [0, 1, 2].filter((c) => !busy.has(row * COLS + c) && !busy.has(far * COLS + 2 - c));
    const c = free.length ? free[between(s, 0, free.length - 1)]! : -1;
    s.fake[row] = c;
    s.fake[far] = c < 0 ? -1 : 2 - c;
  }
  s.fake[mid] = -1;
  s.shown = [...s.fake];
  // at the beginning until everybody may walk
  s.flash = s.k === 0 ? TIME.intro : SUN.show;
  if (s.k === 0) home(s);
}

/** The stone leaves somebody's hands: it rolls away beside them, or is back in the middle when they have fallen. */
export function dropSun(s: State, seat: number, lost: boolean): void {
  const { sun } = s;
  if (sun.by !== seat) return;
  const p = s.men[seat]!;
  p.load = 0;
  if (lost) { home(s); say(s, 'sunLost', seat, p.x, p.z); return; }
  Object.assign(sun, { by: -1, x: p.x, z: p.z, left: 1.6, vx: (sin(p.r) * 5) / HZ, vz: (cos(p.r) * 5) / HZ, from: seat });
  say(s, 'loose', seat, p.x, p.z);
}

/** To whoever of the side stands best in front of the hands; without one, straight ahead. */
export function throwSun(s: State, seat: number): void {
  const p = s.men[seat]!;
  const [fx, fz] = [sin(p.r), cos(p.r)];
  let [dx, dz, top] = [fx * SUN.far * 0.6, fz * SUN.far * 0.6, 0.45];
  s.men.forEach((q, i) => {
    if (i === seat || q.side !== p.side || q.out > 0) return;
    const [x, z] = [q.x + q.vx * 0.3 - p.x, q.z + q.vz * 0.3 - p.z];
    const d = length(x, z);
    if (d < 1 || d > SUN.far) return;
    const ahead = (x * fx + z * fz) / d;
    if (ahead > top) { top = ahead; [dx, dz] = [x, z]; }
  });
  const d = Math.max(0.5, length(dx, dz));
  p.load = 0;
  Object.assign(s.sun, { by: -1, x: p.x, z: p.z, y: SUN.high, left: d + 1, vx: ((dx / d) * SUN.fly) / HZ, vz: ((dz / d) * SUN.fly) / HZ, from: seat });
  p.r = heading(dx, dz);
  say(s, 'pass', seat, p.x, p.z);
}

/** One step of the stone: it waits, lies, flies or is carried home. */
export function carry(s: State): void {
  const { sun } = s;
  if (s.flash > 0) s.flash -= 1;
  if (s.ph !== 'play') return;
  if (sun.wait > 0) { sun.wait -= 1; if (sun.wait === 0) say(s, 'sun', -1, sun.x, sun.z); return; }
  if (sun.by >= 0) {
    const p = s.men[sun.by]!;
    Object.assign(sun, { x: p.x, z: p.z, y: p.y + SUN.high });
    const altar = p.side ? nestMid(s.rows) : NEST.eggZ;
    if (p.g === NOTHING || length(p.x, p.z - altar) > RULES.temple.heart + BODY + SUN.home) return;
    s.team[p.side] = s.team[p.side]! + 1;
    p.won += 1;
    p.load = 0;
    say(s, 'goal', sun.by, p.x, p.z, p.side);
    home(s);
    return;
  }
  const flies = sun.left > 0;
  if (flies) {
    sun.x += sun.vx; sun.z += sun.vz;
    sun.left -= length(sun.vx, sun.vz);
  }
  const under = groundAt(sun.x, sun.z, s.rows, 0.2);
  const holds = under !== NOTHING && (under < TILES || s.glass[under - TILES] !== GLASS.gone);
  sun.y = flies ? Math.max(0.3, sun.y - 0.01) : holds ? floorOf(under, s.rows, 'temple') + 0.3 : sun.y - 0.25;
  let [best, near] = [-1, SUN.grab as number];
  s.men.forEach((p, i) => {
    if (p.out > 0 || p.stun > 0 || (flies && i === sun.from) || p.y < -0.2) return;
    const d = length(p.x - sun.x, p.z - sun.z);
    if (d < near) { near = d; best = i; }
  });
  if (best >= 0) {
    const p = s.men[best]!;
    if (flies && sun.from >= 0 && s.men[sun.from]!.side === p.side) s.men[sun.from]!.deeds += 1;
    Object.assign(sun, { by: best, left: 0, vx: 0, vz: 0, from: -1 });
    p.load = 1;
    say(s, 'take', best, p.x, p.z);
    return;
  }
  if (!flies && !holds && sun.y < -2) { say(s, 'sunLost', -1, sun.x, sun.z); home(s); }
}
