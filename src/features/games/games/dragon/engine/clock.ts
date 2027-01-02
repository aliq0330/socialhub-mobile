import { cos, length, sin } from '../../../kit/physics/num.ts';

import { BODY, COLS, EYRIE, LEDGE, NOTHING, TILES, floorOf, isLanding, levelAt, nestMid, rowZ, startOf } from './course.ts';
import { HZ } from './drakes.ts';
import { RULES } from './maps.ts';
import { GLASS, TIME, between, say, type Person, type State } from './sim.ts';

/**
 * Saat Kulesi: gears lead up to the bell. On every beat half the rows change which gear is missing, announced a moment before; a pendulum swings through the
 * tower. Who rings the bell slides down the rope and climbs again: most bells by midnight.
 */
const T = (s: number): number => Math.round(s * HZ);
export const BEAT = { calm: T(5), normal: T(4), wild: T(3.2), warn: T(1.15), ring: T(1.7) } as const;
export const PENDULUM = { far: 5.4, every: T(4.6), r: 0.72, rows: [2, 7, 12] } as const;

export function beginClock(s: State): void {
  for (let row = 0; row < s.rows; row += 1) {
    const gap = isLanding('clock', row) ? -1 : between(s, 0, COLS - 1);
    s.fake[row] = gap;
    if (gap >= 0) s.glass[row * COLS + gap] = GLASS.gone;
  }
}

/** One step of the clockwork. `fake` is the column without a gear, seen by everybody. */
export function beat(s: State): void {
  const every = BEAT[s.temper as 'calm' | 'normal' | 'wild'] ?? BEAT.normal;
  const at = s.k - TIME.intro;
  for (const odd of [0, 1]) {
    const c = (at + (odd * every) / 2) % every;
    if (c !== every - BEAT.warn && c !== 0) continue;
    if (c === 0 && at < every) continue;
    let some = false;
    for (let row = odd; row < s.rows; row += 2) {
      const gap = s.fake[row]!;
      if (gap < 0) continue;
      const base = row * COLS;
      if (c !== 0) { s.glass[base + ((gap + s.spin + COLS) % COLS)] = GLASS.cracking; continue; }
      const next = [0, 1, 2].find((q) => s.glass[base + q] === GLASS.cracking);
      if (next === undefined) continue;
      s.glass[base + gap] = GLASS.whole;
      s.glass[base + next] = GLASS.gone;
      s.fake[row] = next;
      some = true;
    }
    if (some) say(s, 'beat', -1, odd, 0);
  }
}

/** Where the pendulum of a row is, and how fast it goes, metres a second. */
export function swing(k: number, row: number): readonly [number, number] {
  const w = 6.283185307179586 / PENDULUM.every;
  return [sin(k * w + row) * PENDULUM.far, cos(k * w + row) * PENDULUM.far * w * HZ];
}
export function pendulum(s: State): void {
  for (const row of PENDULUM.rows) {
    if (row >= s.rows) continue;
    const [x, v] = swing(s.k, row);
    s.men.forEach((p, i) => {
      if (p.out > 0 || p.safe > 0 || Math.abs(p.x - x) > PENDULUM.r || Math.abs(p.z - rowZ(row)) > PENDULUM.r || p.y - levelAt(p.z, s.rows, 'clock') > 1.7) return;
      Object.assign(p, { vx: v >= 0 ? 6.6 : -6.6, vz: p.vz * 0.2, vy: 3, g: NOTHING, off: TIME.late, stun: TIME.stun, safe: T(1), want: 0 });
      say(s, 'clang', i, p.x, p.z);
    });
  }
}

/** Landings are kept: who falls comes back there. */
export function climb(s: State, p: Person, seat: number): void {
  const row = Math.floor((p.g - TILES) / COLS);
  p.best = Math.max(p.best, Math.floor(((row + 1) * 99) / (s.rows + 1)));
  if (!isLanding('clock', row) || row + 1 <= p.home) return;
  p.home = row + 1;
  say(s, 'landing', seat, p.x, p.z, p.home);
}

/** At the bell. `there` counts the steps of the cheer; then down the rope, and up again. */
export function ring(s: State, p: Person, seat: number): void {
  if (p.g === LEDGE) { p.there = 0; return; }
  if (p.g !== EYRIE) return;
  if (p.there === 0) {
    if (length(p.x, p.z - nestMid(s.rows)) > RULES.clock.heart + BODY + 0.55) return;
    p.won += 1;
    p.best = 0;
    if (p.secs === 0) p.secs = Math.max(1, Math.round((s.k - TIME.intro) / HZ));
    say(s, 'ring', seat, p.x, p.z, p.won);
  }
  p.there += 1;
  p.safe = Math.max(p.safe, 2);
  if (p.there < BEAT.ring) return;
  const [x, z] = startOf(seat, s.men.length);
  Object.assign(p, { x, z, y: floorOf(LEDGE, s.rows, 'clock'), vx: 0, vz: 0, vy: 0, r: 3.141592653589793, g: LEDGE, m: 0, off: 0, there: 0, home: 0, safe: TIME.safe });
  say(s, 'down', seat, x, z);
}
