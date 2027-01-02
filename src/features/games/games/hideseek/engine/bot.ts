import { createWays } from '../../../kit/arena/ways.ts';
import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { BTN, REACH, copyable, listed, looksAt, type State } from './sim.ts';
import { worldAt } from './places.ts';
import { THINGS, thing } from './things.ts';
import { BODY } from './world.ts';

/**
 * The computer's players. They know what a person in their place knows: a seeker the things in sight (without knowing which is false) and what moved since
 * the last look; who hides hears nothing either, only sees who comes. The level says how quickly and how carefully they think.
 */
const SKILL: Readonly<Record<BotLevel, { think: number; doubt: number; eye: number; speed: number; nerve: number; strike: number; hold: number }>> = {
  //     think: steps  doubt: share of things checked  eye: metres a small move is noticed at  speed  nerve: metres until one runs  strike: chance a second  hold: chance a second to change the place
  easy: { think: 22, doubt: 0.26, eye: 2.5, speed: 0.8, nerve: 1.2, strike: 0.8, hold: 0.05 },
  medium: { think: 13, doubt: 0.37, eye: 4.5, speed: 0.93, nerve: 1.0, strike: 2.4, hold: 0.035 },
  hard: { think: 6, doubt: 0.58, eye: 9, speed: 1, nerve: 0.8, strike: 6, hold: 0.025 },
};
/** One grid for every half: wherever something may stand counts as taken. */
type Ways = ReturnType<typeof createWays>;
const made = new Map<number, Ways>();
export function waysAt(at: number): Ways {
  let g = made.get(at);
  if (!g) {
    const w = worldAt(at);
    const wide = w.spots.map((p) => Math.max(...p.k.map((k) => THINGS[thing(k)]!.r)));
    g = createWays({ w: w.w, h: w.h, cell: 0.4, from: [w.hideFrom.x, w.hideFrom.z], standable: (x, z) => w.free(x, z, BODY) && w.spots.every((p, i) => length(p.x - x, p.z - z) > wide[i]! + BODY * 0.75) });
    made.set(at, g);
  }
  return g;
}
/** The ways to every place where something may stand (a step at a time, behind the loading screen). */
export const warmBots = (at: number): Generator<void> => waysAt(at).warm(worldAt(at).spots);

type Memory = Record<string, number>;
const NONE: Input = [0, 0, 0];
const facing = (dx: number, dz: number): number => ((Math.round((heading(dx, dz) / 3.141592653589793) * 180) % 360) + 360) % 360;
const stick = (dx: number, dz: number, push: number, b: number): Input => { const l = Math.max(1e-6, length(dx, dz)); return [Math.round((dx / l) * push * 100), Math.round((dz / l) * push * 100), b, facing(dx, dz)]; };
function go(ways: Ways, p: { x: number; z: number }, gx: number, gz: number, push: number, b: number, straight = 0.9): Input {
  const d = length(gx - p.x, gz - p.z);
  if (d < 0.12) return [0, 0, b];
  const w = d < straight ? null : ways.to(p.x, p.z, gx, gz);
  return w ? stick(w[0], w[1], push, b) : stick(gx - p.x, gz - p.z, push, b);
}
/** Stuck at something round: a step to the side now and then. */
function unstick(s: State, seat: number, m: Memory, i: Input, rand: () => number): Input {
  const p = s.men[seat]!;
  if (s.k >= (m.lookAt ?? 0)) {
    const moved = length(p.x - (m.lx ?? p.x + 9), p.z - (m.lz ?? 0));
    if ((i[0] !== 0 || i[1] !== 0) && moved < 0.12 && p.stun === 0) { m.aside = s.k + 12; m.way = rand() < 0.5 ? 1 : -1; m.stuck = (m.stuck ?? 0) + 1; } else m.stuck = 0;
    m.lx = p.x; m.lz = p.z; m.lookAt = s.k + 12;
  }
  if ((m.aside ?? 0) > s.k) return [Math.max(-100, Math.min(100, Math.round(i[0]! * 0.3 - i[1]! * m.way!))), Math.max(-100, Math.min(100, Math.round(i[1]! * 0.3 + i[0]! * m.way!))), i[2]!, ...i.slice(3)];
  return i;
}

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const p = s.men[seat]!;
  if (p.dead && p.side === 0 && s.ph === 'seek') return p.cm === 0 && !(p.b & BTN.main) && rand() < 0.01 ? [0, 0, BTN.main] : NONE;
  if (p.dead || (s.ph !== 'seek' && s.ph !== 'hide')) return NONE;
  if (m.half !== s.half) { for (const k of Object.keys(m)) delete m[k]; m.half = s.half; }
  if (p.side === 1) return s.ph === 'seek' ? unstick(s, seat, m, seeker(s, seat, level, m, rand), rand) : NONE;
  return unstick(s, seat, m, hider(s, seat, level, m, rand), rand);
}

function hider(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  const w = worldAt(s.at);
  const ways = waysAt(s.at);
  // the seekers in sight
  let near = 1e9;
  let foe = -1;
  let seen = false;
  for (let i = 0; i < s.men.length; i += 1) {
    const q = s.men[i]!;
    if (q.side !== 1 || !looksAt(w, p, q.x, q.z)) continue;
    seen = true;
    const d = length(q.x - p.x, q.z - p.z);
    if (d < near) { near = d; foe = i; }
  }
  const pressable = (b: number): number => (p.b & b ? 0 : b);
  let b = 0;
  if (s.ph === 'seek' && p.cs === 0 && near < REACH.strike - 0.3 && p.form < 0 && p.safe < 8 && s.men[foe]!.stun === 0 && rand() < k.strike / 30) b |= pressable(BTN.strike);
  if (s.ph === 'seek' && s.radar && p.cr === 0 && !seen && rand() < 0.01) b |= pressable(BTN.radar);
  // a trick when somebody comes near: the copy and the voice while there is time, standing stiff at the last moment
  if (s.ph === 'seek' && p.ct === 0 && p.form >= 0 && seen && near < (p.tr === 1 ? 1.5 : 5) && rand() < k.strike / 60) b |= pressable(BTN.trick);

  if (p.form < 0) {
    const t = copyable(p, s.things);
    const calm = s.ph === 'hide' || !seen || (near > 6 && level !== 'hard');
    // on the way to the place, then the disguise
    if (t && p.cm === 0 && calm && (s.ph === 'seek' || (m.there ?? 0) === 1 || s.t < 100)) { m.gx = undefined as never; m.set = s.k; return [0, 0, b | pressable(BTN.main)]; }
    if (seen && s.ph === 'seek' && near < 7) {
      // away: of a few places the one far from the seekers and near to me, never past the nearest one
      if (m.gx === undefined || m.until === undefined || s.k > m.until || length(m.gx - p.x, m.gz! - p.z) < 0.7) {
        let best = -1e9;
        for (let n = 0; n < 10; n += 1) {
          const q = w.spots[Math.floor(rand() * w.spots.length)]!;
          const mine = ways.length(p.x, p.z, q.x, q.z);
          const f = s.men[foe]!;
          const theirs = ways.length(f.x, f.z, q.x, q.z);
          const v = Math.min(theirs, 16) - mine * 0.6 + (theirs < mine + 0.6 ? -14 : 0) + rand() * 2;
          if (v > best) { best = v; m.gx = q.x; m.gz = q.z; }
        }
        m.until = s.k + 40 + Math.floor(rand() * 30);
      }
      return go(ways, p, m.gx!, m.gz!, 1, b);
    }
    if (m.gx === undefined || m.gz === undefined || Number.isNaN(m.gx) || (s.k > (m.until ?? 1e9) && s.ph === 'seek')) {
      const q = w.spots[Math.floor(rand() * w.spots.length)]!;
      const far = s.ph === 'hide' ? 40 : 9;
      if (ways.length(p.x, p.z, q.x, q.z) < far) { m.gx = q.x; m.gz = q.z; m.there = 0; m.until = s.k + 400; } else return [0, 0, b];
    }
    if (length(m.gx - p.x, m.gz - p.z) < 1.25) { m.there = 1; if (!t) m.gx = undefined as never; }
    return m.gx === undefined ? [0, 0, b] : go(ways, p, m.gx, m.gz!, k.speed, b);
  }

  // a thing: a little beside what was copied, then as still as a chair
  if (s.k < (m.set ?? 0) + 25) { if (m.nudge !== m.set) { m.nudge = m.set!; m.ang = rand() * 6.283; } return stick(sin(m.ang!), cos(m.ang!), 0.9, b); }
  if (seen && near < 5) return [0, 0, b];
  // nobody looks: another disguise, another corner
  if (!seen && s.ph === 'seek') {
    if (m.move === undefined && rand() < k.hold / 30) { const a = rand() * 6.283; m.move = s.k + 20 + Math.floor(rand() * 40); m.ang = a; }
    if (m.move !== undefined && m.move === m.move) {
      if (s.k > m.move) { delete m.move; if (p.cm === 0 && copyable(p, s.things) && rand() < 0.6) { m.set = s.k; b |= pressable(BTN.main); } return [0, 0, b]; }
      return stick(sin(m.ang!), cos(m.ang!), 1, b);
    }
  } else delete m.move;
  return [0, 0, b];
}

function seeker(s: State, seat: number, level: BotLevel, m: Memory, rand: () => number): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  const w = worldAt(s.at);
  const ways = waysAt(s.at);
  if (p.stun > 0) return NONE;
  const pressable = (b: number): number => (p.b & b ? 0 : b);
  let b = 0;
  if (s.radar && p.cr === 0 && rand() < 0.02) b |= pressable(BTN.radar);
  // a trick in the middle of a room with things in it
  if (p.ct === 0 && rand() < k.strike / 240 && listed(s, seat).filter((t) => length(t[2] - p.x, t[3] - p.z) < 4).length > 4) b |= pressable(BTN.trick);
  // somebody runs: after them
  let near = 1e9;
  let prey = -1;
  for (let i = 0; i < s.men.length; i += 1) {
    const q = s.men[i]!;
    if (q.side === 1 || q.dead || q.form >= 0 || !looksAt(w, p, q.x, q.z)) continue;
    const d = length(q.x - p.x, q.z - p.z) + (m.prey === i ? -1.5 : 0);
    if (d < near) { near = d; prey = i; }
  }
  if (prey >= 0) {
    const q = s.men[prey]!;
    m.prey = prey; m.px = q.x + q.vx * 0.25; m.pz = q.z + q.vz * 0.25; m.lost = s.k + 75;
    delete m.goal;
    const d = length(q.x - p.x, q.z - p.z);
    if (d < REACH.catch - 0.08 && q.safe === 0 && p.cm === 0 && rand() < 6 / k.think) b |= pressable(BTN.main);
    return go(ways, p, d < 1.4 ? q.x : m.px, d < 1.4 ? q.z : m.pz, k.speed, b, 1.4);
  }
  if ((m.lost ?? 0) > s.k) { if (length(m.px! - p.x, m.pz! - p.z) > 0.5) return go(ways, p, m.px!, m.pz!, k.speed, b); m.lost = 0; }
  delete m.prey;
  // the radar shows them for a moment: the nearest one is remembered
  if (p.look > 0) {
    let d0 = 1e9;
    for (const q of s.men) if (q.side === 0 && !q.dead) { const d = ways.length(p.x, p.z, q.x, q.z); if (d < d0) { d0 = d; m.rx = q.x; m.rz = q.z; } }
    m.rt = s.k + 500;
    delete m.goal;
  }
  if (s.k >= (m.scan ?? 0)) {
    m.scan = s.k + k.think;
    let best = -1e9;
    let goal = -1;
    const before = m.goal;
    // a noise nearby is worth a look, whoever made it
    const heard = m.ear ?? 0;
    const prints: (readonly [x: number, z: number])[] = [];
    for (const { e } of s.ev) {
      if (e[0] <= heard) continue;
      m.ear = Math.max(m.ear ?? 0, e[0]);
      const d = length(e[3] - p.x, e[4] - p.z);
      if (e[1] === 'rattle' && d < 7 && rand() < 0.9) m[`w${e[5]}`] = s.k;
      // a thing that shivered may be a real one
      if (e[1] === 'shiver' && d < 8 && looksAt(w, p, e[3], e[4]) && rand() < k.doubt + 0.25) m[`w${e[5]}`] = s.k;
      if (e[1] === 'print' && d < 10) prints.push([e[3], e[4]]);
      if (e[1] === 'alarm' && d < 14) { const a = (e[5] / 180) * 3.141592653589793; const q = { x: e[3] + sin(a) * 2.5, z: e[4] + cos(a) * 2.5 }; w.settle(q, BODY); m.rx = q.x; m.rz = q.z; m.rt = s.k + 240; }
    }
    for (const t of listed(s, seat)) {
      const [id, kind, x, z] = t;
      const d = length(x - p.x, z - p.z);
      // did it move since I last saw it?
      const [ox, oz] = [m[`x${id}`], m[`z${id}`]];
      if ((ox !== undefined && length(ox - x, oz! - z) > 0.12 && d < k.eye) || prints.some(([a, c]) => length(a - x, c - z) < 0.7)) m[`w${id}`] = s.k;
      m[`x${id}`] = x; m[`z${id}`] = z;
      const touched = m[`t${id}`];
      const odd = m[`w${id}`] !== undefined && m[`w${id}`]! > (touched ?? -1);
      if (touched !== undefined && !odd && s.k - touched < 1500) continue;
      if (m[`d${id}`] === undefined) m[`d${id}`] = rand();
      const told = (m.rt ?? 0) > s.k && length(m.rx! - x, m.rz! - z) < 1.6;
      if (!odd && !told && m[`d${id}`]! > k.doubt) continue;
      const v = (odd ? 12 : 0) + (told ? 9 : 0) - d - (looksAt(w, p, x, z) ? 0 : 4) + (before === id ? 1.5 : 0) - THINGS[kind]!.r;
      if (v > best) { best = v; goal = id; m.gx = x; m.gz = z; m.gr = THINGS[kind]!.r; }
    }
    if (goal >= 0) m.goal = goal; else delete m.goal;
  }
  if (m.goal !== undefined) {
    if ((m.stuck ?? 0) > 4) { m[`t${m.goal}`] = s.k; delete m.goal; m.stuck = 0; return [0, 0, b]; }
    const d = length(m.gx! - p.x, m.gz! - p.z);
    const gap = d - m.gr! - BODY;
    if (gap < REACH.touch * 0.7) {
      const at = facing(m.gx! - p.x, m.gz! - p.z);
      const ahead = ((m.gx! - p.x) * sin(p.a) + (m.gz! - p.z) * cos(p.a)) / Math.max(d, 1e-6);
      if (ahead < 0.7) return [0, 0, b, at];
      if (p.cm === 0 && rand() < 5 / k.think) { m[`t${m.goal}`] = s.k; delete m.goal; m.scan = s.k + Math.floor(k.think * (0.6 + rand())); return [0, 0, b | pressable(BTN.main), at]; }
      return [0, 0, b, at];
    }
    return go(ways, p, m.gx!, m.gz!, k.speed, b, 1.2);
  }
  // nothing to check here: to another part of the place
  if ((m.rt ?? 0) > s.k && length(m.rx! - p.x, m.rz! - p.z) > 1.2) return go(ways, p, m.rx!, m.rz!, k.speed, b);
  if (m.walkX === undefined || length(m.walkX - p.x, m.walkZ! - p.z) < 1.4 || s.k > (m.walkT ?? 0)) {
    const q = w.spots[Math.floor(rand() * w.spots.length)]!;
    m.walkX = q.x; m.walkZ = q.z; m.walkT = s.k + 360;
  }
  return go(ways, p, m.walkX, m.walkZ!, k.speed, b);
}
