import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { length } from '../../../kit/physics/num.ts';

import { COLS, EYRIE, LEDGE, NEST, NOTHING, TILES, groundAt, nestEdge, nestMid, rowZ, tileX, tileZ } from './course.ts';
import { EYE, FLY, LANE, REST, TAIL, aims, frontZ, lasts, type Drake } from './drakes.ts';
import { BTN, GLASS, type Man, type State } from './sim.ts';
import { walk } from './walkers.ts';

/**
 * The computer's players. They know what a person sees: broken glass, glass that has held, where a dragon will strike. Never which glass is false
 * (`State.fake` is not read here; a test plays the same match with other false glasses and expects the same choices).
 */
export interface Skill { /** Steps until a danger is noticed. */ notice: number; /** Longest wait before unknown glass, in steps. */ doubt: number; /** Chance to jump the tail in time. */ hop: number; /** Chance a second to push somebody in reach. */ push: number; /** Remembers which glass has held. */ recall: number; pace: number }
const SKILL: Readonly<Record<BotLevel, Skill>> = {
  easy: { notice: 34, doubt: 260, hop: 0.45, push: 0.14, recall: 0.45, pace: 0.7 },
  medium: { notice: 20, doubt: 170, hop: 0.7, push: 0.16, recall: 0.74, pace: 0.84 },
  hard: { notice: 10, doubt: 90, hop: 0.9, push: 0.4, recall: 0.95, pace: 1 },
};
export type Memory = Record<string, number>;

/** Still dangerous here? Fire along a column is over behind its tail. */
export function danger(d: Drake, x: number, z: number, rows: number, notice: number): boolean {
  if (d.kind === REST || d.kind === TAIL || d.t < notice || !aims(d, x, z, rows)) return false;
  return !(d.kind === LANE && d.t > d.warn && frontZ(LANE, d.t - d.warn, rows) - FLY.lane > z);
}
export const go = (dx: number, dz: number, push: number, buttons: number): Input => { const l = length(dx, dz); return l < 1e-6 ? [0, 0, buttons] : [Math.round((dx / l) * push * 100), Math.round((dz / l) * push * 100), buttons]; };

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  if (s.ph !== 'play' || p.out > 0 || p.stun > 0) { m.to = -1; return [0, 0, 0]; }
  if (s.map !== 'dragon') return walk(s, seat, k, m, rand);
  if (p.g === EYRIE || (p.g === NOTHING && m.to === 999)) return nest(s, p, seat, k, m, rand);

  // the tail: stand still, then jump over it
  for (const d of s.drakes) {
    if (d.kind !== TAIL) continue;
    const at = d.t - d.warn;
    if (at > lasts(TAIL, s.rows) || p.g < TILES) continue;
    const time = (p.z - frontZ(TAIL, at, s.rows)) / FLY.tail;
    if (time > 0 && time < 0.75) {
      if (m.tail !== s.k - d.t) { m.tail = s.k - d.t; m.hop = rand() < k.hop ? 1 : 0; }
      const n = p.g - TILES;
      return go(tileX(n) - p.x, tileZ(n) - p.z, length(tileX(n) - p.x, tileZ(n) - p.z) > 0.3 ? 0.6 : 0, m.hop && time < 0.24 ? BTN.jump : 0);
    }
  }

  const row = p.g >= TILES ? Math.floor((p.g - TILES) / COLS) : -1;
  const col = p.g >= TILES ? (p.g - TILES) % COLS : -1;
  const burning = s.drakes.some((d) => danger(d, p.x, p.z, s.rows, k.notice));
  if (p.g !== NOTHING && (m.to === undefined || m.to < 0 || s.k >= (m.think ?? 0) || (burning && m.flee !== 1) || (m.to < 999 && s.glass[m.to]! >= GLASS.cracking))) {
    m.think = s.k + 14 + Math.floor(rand() * 10);
    m.flee = burning ? 1 : 0;
    m.to = choose(s, row, col, k, m, burning, rand);
  }
  const to = m.to ?? -1;
  // pushing on the way, if somebody is right there
  let buttons = 0;
  if (p.cp === 0 && p.g !== LEDGE && rand() < k.push / 30) { const q = victim(s, p, seat, 1.15); if (q) return go(q.x - p.x, q.z - p.z, 0.5, BTN.push); }
  if (to < 0) {
    // waiting: on the ledge behind the glass one wants, on glass in its middle
    const [wx, wz] = row < 0 ? [tileX(m.want ?? 1), 1.1 + (seat % 3) * 0.5] : [tileX(p.g - TILES), rowZ(row)];
    const d = length(wx - p.x, wz - p.z);
    return go(wx - p.x, wz - p.z, d > 0.35 ? 0.7 : 0, 0);
  }
  const [tx, tz] = to === 999 ? [p.x * 0.7, nestEdge(s.rows) - 1.3] : [tileX(to), tileZ(to)];
  if (row < 0 && p.g === LEDGE && Math.abs(p.x - tx) > 0.6) return go(tx - p.x, 1 - p.z, k.pace, 0);
  const [dx, dz] = [tx - p.x, tz - p.z];
  const d = length(dx, dz);
  if (d < 0.22) return [0, 0, 0];
  if (p.g !== NOTHING) {
    const next = groundAt(p.x + (dx / d) * 0.36, p.z + (dz / d) * 0.36, s.rows, 0);
    if (next === NOTHING || (next >= TILES && s.glass[next - TILES] === GLASS.gone)) buttons |= BTN.jump;
  }
  return go(dx, dz, p.g === NOTHING ? Math.min(1, d * 1.6) : k.pace, p.b & BTN.jump ? 0 : buttons);
}

/** The next glass, 999 = the nest, -1 = wait here. */
function choose(s: State, row: number, col: number, k: Skill, m: Memory, burning: boolean, rand: () => number): number {
  const bad = (n: number) => s.drakes.some((d) => danger(d, tileX(n), tileZ(n), s.rows, k.notice));
  const sound = (n: number) => s.glass[n]! < GLASS.cracking;
  if (row === s.rows - 1 && !burning) { const eye = s.drakes.find((d) => d.kind === EYE && d.t > k.notice); return eye && Math.sign(tileX(col)) === eye.a ? -1 : 999; }
  const near = (c: number) => row < 0 || Math.abs(c - col) <= 1;
  const ahead = [0, 1, 2].filter((c) => near(c) && row + 1 < s.rows && sound((row + 1) * COLS + c));
  let best = -1;
  let top = -1e9;
  for (const c of ahead) {
    const n = (row + 1) * COLS + c;
    const known = s.glass[n] === GLASS.proven && rand() < k.recall;
    const crowd = s.men.filter((q) => q.g === TILES + n).length;
    const v = (known ? 4 : 0) - (bad(n) ? 7 : 0) - crowd * 0.8 + (c === col ? 0.4 : 0) + rand() * 1.4;
    if (v > top) { top = v; best = n; }
  }
  if (burning) {
    if (best >= 0 && top > -3) return best;
    // sideways or back, out of the fire
    const out = [[row, col - 1], [row, col + 1], [row - 1, col], [row - 1, col - 1], [row - 1, col + 1]].filter(([r, c]) => c! >= 0 && c! < COLS && r! >= 0).map(([r, c]) => r! * COLS + c!).filter((n) => sound(n) && !bad(n));
    return out[0] ?? (row === s.rows - 1 ? 999 : best);
  }
  if (best < 0) {
    // nothing left to reach from here: along the row first
    const side = [col - 1, col + 1].filter((c) => row >= 0 && c >= 0 && c < COLS && sound(row * COLS + c) && !bad(row * COLS + c));
    return side.length ? row * COLS + side[Math.floor(rand() * side.length)]! : -1;
  }
  m.want = best % COLS;
  if (top < -3) return -1;
  if (s.glass[best] === GLASS.whole) {
    // unknown glass: who dares first?
    if (m.row !== row || m.since === undefined || m.since > s.k) { m.row = row; m.since = s.k; m.wait = Math.floor(rand() * rand() * k.doubt * (row < 0 ? 1.6 : 1)); }
    if (s.k - m.since < (m.wait ?? 0)) return -1;
  }
  return best;
}

export function victim(s: State, p: Man, seat: number, reach: number): Man | null {
  let best: Man | null = null;
  let near = reach;
  s.men.forEach((q, i) => { const d = length(q.x - p.x, q.z - p.z); if (i !== seat && q.out === 0 && q.safe === 0 && (s.map !== 'temple' || q.side !== s.men[seat]!.side) && Math.abs(q.y - p.y) < 0.6 && d < near) { near = d; best = q; } });
  return best;
}

/** In the nest: out of the fire, away from the rim, and at the others. */
function nest(s: State, p: Man, seat: number, k: Skill, m: Memory, rand: () => number): Input {
  const mid = nestMid(s.rows);
  if (p.g === NOTHING) return go(-p.x, mid - p.z, 0.5, 0);
  m.to = -1;
  const eye = s.drakes.find((d) => d.kind === EYE && d.t > k.notice);
  if (eye) {
    const x = -eye.a * 1.9;
    // round the egg, not through it
    const z = Math.abs(p.z - mid) < 1.3 && Math.abs(p.x) < 1.3 ? p.z + (p.z >= mid ? 1 : -1) * 0.8 : p.z;
    if (p.x * eye.a > -0.9) return go(x - p.x, z - p.z, 1, 0);
  }
  if (p.cp === 0) {
    const q = victim(s, p, seat, 3.2);
    if (q && rand() < k.push / 12) m.hunt = s.k + 36;
    if (q && s.k < (m.hunt ?? 0)) {
      const d = length(q.x - p.x, q.z - p.z);
      // from the inside outwards
      const out = length(q.x, q.z - mid) >= length(p.x, p.z - mid) - 0.4;
      if (d < 1.1 && out) return go(q.x - p.x, q.z - p.z, 0.5, BTN.push);
      if (out || d > 1.6) return go(q.x - p.x, q.z - p.z, 0.8, 0);
    }
  }
  if (m.home === undefined || s.k > (m.move ?? 0)) { m.move = s.k + 60 + Math.floor(rand() * 90); m.home = rand() * 6.283; }
  const a = m.home;
  const [hx, hz] = [Math.sin(a) * (NEST.half * 0.42), mid + Math.cos(a) * (NEST.half * 0.42)];
  const d = length(hx - p.x, hz - p.z);
  return go(hx - p.x, hz - p.z, d > 0.4 ? 0.55 : 0, 0);
}
