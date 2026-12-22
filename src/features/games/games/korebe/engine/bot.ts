import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { cos, length, sin } from '../../../kit/physics/num.ts';

import { BLOCKS, BODY, FLOOR } from './hall.ts';
import { BTN, REACH, TIME, heading, type State } from './sim.ts';

/**
 * The computer's players. The blindfolded one uses only what a blindfolded person has: the sounds it heard and who is within an arm's length. The others
 * see the hall like a person does; the level says how early they notice danger, how quietly they move and how much they dare.
 */
const SKILL: Readonly<Record<BotLevel, { notice: number; think: number; quiet: number; dare: number; clap: number; dash: number; hunt: number; lunge: number; name: number }>> = {
  //      notice: metres   think: steps  quiet: share sneaked  dare/clap: chance a second        hunt: speed  lunge: metres  name: chance to know the held one
  easy: { notice: 1.9, think: 16, quiet: 0.25, dare: 0.02, clap: 0.13, dash: 0.25, hunt: 0.72, lunge: 0.8, name: 0.3 },
  medium: { notice: 2.6, think: 9, quiet: 0.5, dare: 0.045, clap: 0.1, dash: 0.6, hunt: 0.9, lunge: 0.95, name: 0.55 },
  hard: { notice: 3.2, think: 5, quiet: 0.7, dare: 0.08, clap: 0.085, dash: 0.95, hunt: 1, lunge: 1.0, name: 0.8 },
};
const DIRS = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 6.283185307179586; return [sin(a), cos(a)] as const; });

/** How bad a place is to stand in: inside something, at a wall, in a corner. */
function crowded(x: number, z: number): number {
  let bad = 0;
  for (const b of BLOCKS) { const d = length(x - b.x, z - b.z) - b.r - BODY; if (d < 0.25) bad += (0.25 - d) * 6; }
  const wall = Math.min(FLOOR.x - Math.abs(x), z - FLOOR.back, FLOOR.front - z);
  if (wall < 0.5) bad += (0.5 - wall) * 2.4;
  return bad;
}
/** The free direction that fits the wish best. */
function steer(x: number, z: number, wx: number, wz: number): readonly [number, number] {
  let best: readonly [number, number] = [0, 0];
  let top = -1e9;
  for (const d of DIRS) {
    const v = d[0] * wx + d[1] * wz - crowded(x + d[0] * 0.55, z + d[1] * 0.55) - crowded(x + d[0] * 1.1, z + d[1] * 1.1) * 0.5;
    if (v > top) { top = v; best = d; }
  }
  return best;
}
const stick = (d: readonly [number, number], push: number, buttons: number): Input => [Math.round(d[0] * push * 100), Math.round(d[1] * push * 100), buttons];
const free = (rand: () => number): [number, number] => [(rand() * 2 - 1) * (FLOOR.x - 0.6), FLOOR.back + 0.6 + rand() * (FLOOR.front - FLOOR.back - 1.2)];

type Memory = Record<string, number>;

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  return seat === s.ebe ? blind(s, level, m, rand) : runner(s, seat, level, m, rand);
}

function runner(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  const e = s.men[s.ebe]!;
  if (s.ph === 'guess' || s.ph === 'reveal') return [0, 0, 0];
  const [dx, dz] = [p.x - e.x, p.z - e.z];
  const d = length(dx, dz);
  const ahead = d > 1e-6 ? (dx * sin(e.r) + dz * cos(e.r)) / d : 1;
  const chased = d < k.notice * (ahead > 0.3 ? 1.15 : 0.7) && p.safe < 20;
  if (m.at === undefined || s.k >= m.at || (chased && m.flee !== 1)) {
    m.at = s.k + k.think + Math.floor(rand() * 6);
    m.flee = chased ? 1 : 0;
    if (chased) {
      // away from the hands, rather to the side than straight ahead of them, never into a corner
      const n = d > 1e-6 ? 1 / d : 1;
      const side = m.side ?? (m.side = rand() < 0.5 ? 1 : -1);
      if (rand() < 0.12) m.side = -side;
      const [w0, w1] = steer(p.x, p.z, dx * n + dz * n * side * 0.45 - p.x * 0.03, dz * n - dx * n * side * 0.45 - p.z * 0.04);
      m.dx = w0; m.dz = w1;
      m.mode = d < 1.7 || (ahead > 0.5 && (e.m === 2 || e.m === 4)) ? 2 : rand() < k.quiet ? 3 : 1;
    } else {
      if (m.gx === undefined || length(m.gx - p.x, m.gz! - p.z) < 0.5 || s.k > (m.until ?? 0)) {
        [m.gx, m.gz] = free(rand);
        const w = s.sweets[Math.floor(rand() * s.sweets.length)];
        if (w && rand() < 0.75 && length(w[0] - e.x, w[1] - e.z) > k.notice * 0.8) { m.gx = w[0]; m.gz = w[1]; }
        m.dare = s.ph === 'play' && rand() < k.dare * 5 && p.ct === 0 ? 1 : 0;
        m.until = s.k + 90 + Math.floor(rand() * 120);
        m.pause = rand() < 0.3 ? s.k + 20 + Math.floor(rand() * 60) : 0;
      }
      if (m.dare === 1) { const n = d > 1e-6 ? 1 / d : 1; m.gx = e.x - sin(e.r) * 0.9 + dx * n * 0.2; m.gz = e.z - cos(e.r) * 0.9 + dz * n * 0.2; }
      const [tx, tz] = [m.gx - p.x, m.gz! - p.z];
      const n = 1 / Math.max(1e-6, length(tx, tz));
      // a wide way round the blindfolded one
      const shy = m.dare === 1 ? 0 : Math.max(0, 1 - d / (k.notice + 0.8)) * 1.6;
      const [w0, w1] = steer(p.x, p.z, tx * n + (dx / Math.max(d, 0.1)) * shy, tz * n + (dz / Math.max(d, 0.1)) * shy);
      m.dx = w0; m.dz = w1;
      m.mode = m.dare === 1 || rand() < k.quiet * (d < 5 ? 1 : 0.4) ? 3 : rand() < 0.14 ? 2 : 1;
    }
  }
  let b = m.mode === 2 ? BTN.run : m.mode === 3 ? BTN.sneak : 0;
  if (chased && d < 1.25 && ahead > 0.2 && p.cd === 0 && !(p.b & BTN.dash) && rand() < k.dash * 0.2) b |= BTN.dash;
  if (s.ph === 'play' && !(p.b & BTN.main)) {
    if (m.dare === 1 && d < REACH.touch - 0.1 && p.ct === 0) { b |= BTN.main; m.dare = 0; m.at = 0; } else if (p.cm === 0 && d > 1.5 && rand() < k.clap / 30) b |= BTN.main;
  }
  const still = !chased && (m.pause ?? 0) > s.k && p.still < TIME.giggle - 40;
  return still ? [0, 0, b] : stick([m.dx!, m.dz!], 1, b);
}

function blind(s: State, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[s.ebe]!;
  if (s.ph === 'guess') {
    const g = s.grab!;
    if (m.held !== g.at) { m.held = g.at; m.say = g.at + 45 + Math.floor(rand() * 100); }
    if (s.k < m.say!) return [0, 0, 0];
    const held = s.men[g.seat]!;
    const like = g.options.map((o, i) => [o, i] as const).filter(([o]) => s.men[o]!.girl === held.girl);
    const right = g.options.indexOf(g.seat);
    const pick = rand() < k.name ? right : like[Math.floor(rand() * like.length)]![1];
    return [0, 0, (pick + 1) << 5];
  }
  if (s.ph !== 'play') return [0, 0, 0];
  // a body at the fingertips
  let touch = -1;
  let near = 9;
  for (let i = 0; i < s.men.length; i += 1) {
    if (i === s.ebe) continue;
    const q = s.men[i]!;
    const d = length(q.x - p.x, q.z - p.z);
    if (d < REACH.feel && q.safe === 0 && d < near) { near = d; touch = i; }
  }
  const last = s.heard.at(-1);
  if (touch !== -1) {
    const q = s.men[touch]!;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const facing = (dx * sin(p.r) + dz * cos(p.r)) / Math.max(near, 1e-6);
    const go = near < k.lunge && facing > 0.72 && p.cm === 0 && !(p.b & BTN.main) && rand() < 0.16 * k.hunt;
    const n = 1 / Math.max(near, 1e-6);
    return stick([dx * n, dz * n], k.hunt, go ? BTN.main : 0);
  }
  if (last && last[0] !== m.heard && s.k - last[0] < 45) {
    // a clearer or a newer sound changes the way; a far one now and then
    const old = (m.err ?? 9) + (s.k - (m.heard ?? -999)) * 0.02;
    if (last[4] < old || rand() < 0.02) { m.heard = last[0]; m.err = last[4]; m.gx = last[2]; m.gz = last[3]; m.until = s.k + 75; m.hot = 1; }
  }
  if (m.gx === undefined || s.k > (m.until ?? 0) || length(m.gx - p.x, m.gz! - p.z) < 0.4) {
    if (m.hot === 1 && p.cl === 0 && rand() < 0.6 * k.hunt) { m.hot = 0; m.quiet = s.k + TIME.listen - 25; m.err = 9; m.until = s.k + TIME.listen; return [0, 0, BTN.listen]; }
    m.hot = 0; m.err = 9;
    [m.gx, m.gz] = free(rand);
    m.until = s.k + 80 + Math.floor(rand() * 60);
  }
  if ((m.quiet ?? 0) > s.k && m.hot !== 1) return [0, 0, 0];
  const [tx, tz] = [m.gx - p.x, m.gz! - p.z];
  const n = 1 / Math.max(1e-6, length(tx, tz));
  const go = steer(p.x, p.z, tx * n, tz * n);
  return stick(go, m.hot === 1 ? k.hunt : 0.7 * k.hunt, m.hot === 1 && level !== 'easy' && length(tx, tz) > 1.5 ? BTN.run : 0);
}
