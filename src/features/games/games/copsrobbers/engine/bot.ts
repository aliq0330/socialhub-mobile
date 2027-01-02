import type { BotLevel, Input } from '../../../kit/arena/types.ts';
import { length } from '../../../kit/physics/num.ts';

import { LINKS, toward, warmWays, way, type At } from './nav.ts';
import { BAG, BTN, HZ, JEWEL, REACH, TIME, loose, type State } from './sim.ts';
import { LAP, TRUCK, beside, placeOf, type Truck } from './truck.ts';
import { FIZZ, HOLES, JAIL_DOOR, PLACES, ROOF, clear, inDen } from './town.ts';

/**
 * The computer's players. They know what somebody in their place sees or is told: whom no house hides, whose bell rings, whom the whistle showed. The
 * level says how quickly they think, how fast they run and how greedy they are.
 */
const SKILL: Readonly<Record<BotLevel, { think: number; push: number; run: number; dive: number; dodge: number; fear: number; far: number; use: number }>> = {
  //     think: steps  push: share of the speed  run: how much breath they spend  dive: chance a step in reach  dodge: chance a step to slide  fear: metres  far: metres they see  use: chance a step for whistle or smoke
  easy: { think: 24, push: 0.82, run: 0.35, dive: 0.03, dodge: 0.03, fear: 5, far: 15, use: 0.01 },
  medium: { think: 14, push: 0.94, run: 0.7, dive: 0.07, dodge: 0.14, fear: 8, far: 22, use: 0.03 },
  hard: { think: 7, push: 1, run: 1, dive: 0.2, dodge: 0.35, fear: 10, far: 34, use: 0.08 },
};
type Memory = Record<string, number>;
type Rand = () => number;
const NONE: Input = [0, 0, 0];
const ROOFS: readonly At[] = [{ x: -8.8, z: -10, y: ROOF }, { x: 9.4, z: -10, y: ROOF }, { x: -17.4, z: 10, y: ROOF }, { x: -8.6, z: 10, y: ROOF }];
const CORNERS: readonly At[] = [[-25, -16], [-13, -16], [0, -16], [13.6, -16], [25, -16], [25, 0.5], [25, 16], [13.4, 16], [0, 16], [-12.4, 16], [-25, 16], [-13, 0], [13, 0], [0, 2]].map(([x, z]) => ({ x: x!, z: z!, y: 0 }));

/** Posts along the way of the truck: ways are worked out to these, so that a goal that moves does not need a new one all the time. */
const POSTS: readonly At[] = Array.from({ length: 28 }, (_, i) => { const [x, z] = placeOf((i * LAP) / 28); return { x, z, y: 0 }; });
/** Where to meet the truck: with a side of it when it is close, otherwise the post it reaches at about the same time. */
function meet(p: At, v: Truck, ahead = 0): At {
  const [x, z] = placeOf(v.at);
  const d = length(x - p.x, z - p.z);
  if (d < 6 && ahead === 0 && clear(p.x, p.z, p.y, x, z, 0)) return { x, z, y: 0 };
  const m = (v.at + ahead + Math.min(12, d / 5) * TRUCK.speed) / LAP;
  return POSTS[Math.round((m - Math.floor(m)) * 28) % 28]!;
}
/** Everything a phone needs to know before its own computer players begin to think; without it the first step of a match takes a tenth of a second. */
export const warmBots = (): Generator<void> => warmWays([...POSTS, ...CORNERS, ...ROOFS, ...PLACES.map((q) => ({ x: q.x, z: q.z, y: 0 })), { x: JAIL_DOOR.x, z: JAIL_DOOR.z, y: 0 }]);

export function botInput(s: State, seat: number, level: BotLevel, m: Memory, rand: Rand): Input {
  const p = s.men[seat]!;
  if (m.half !== s.half) { for (const k of Object.keys(m)) delete m[k]; m.half = s.half; m.want = 1 + Math.floor(rand() * 3); m.side = rand() < 0.5 ? -1 : 1; m.plan = s.k + (seat % SKILL[level].think); } // not all of them think in the same step
  if (s.ph === 'head' && p.side === 1) return NONE;
  if ((s.ph !== 'play' && s.ph !== 'head') || p.held > 0 || p.hole > 0) return NONE;
  if (p.jail > 0) return s.k % 60 < 20 ? [Math.round(Math.sin(seat + Math.floor(s.k / 60)) * 60), Math.round(Math.cos(seat * 3 + Math.floor(s.k / 60)) * 60), 0] : NONE;
  if (p.wire >= 0) return NONE;
  const i = p.side === 1 ? cop(s, seat, level, m, rand) : thief(s, seat, level, m, rand);
  return unstick(s, seat, m, i, rand);
}

/** Metres on foot, guessed where nothing stands in between: working a way out costs a thousand times more. */
const far = (a: At, b: At): number => (Math.abs(a.y - b.y) < 1 && clear(a.x, a.z, a.y, b.x, b.z, b.y) ? length(a.x - b.x, a.z - b.z) * 1.12 : way(a, b));

/** Metres that `far` has at least (a wire is the cheapest way, `nav.ts`; goals lie on squares of 1.5 m): where this is too much already, nobody works the way out. */
const least = (a: At, b: At): number => Math.max(0, length(a.x - b.x, a.z - b.z) * 0.55 - 4);

/** Over a gap, along a wire or simply on foot to a place. */
function go(s: State, seat: number, to: At, push: number, b: number): Input {
  const p = s.men[seat]!;
  const dx = to.x - p.x;
  const dz = to.z - p.z;
  const near = length(dx, dz);
  const direct = near < 2.2 && Math.abs(to.y - p.y) < 1 && clear(p.x, p.z, p.y, to.x, to.z, to.y);
  if (near < 0.25 && direct) return [0, 0, b];
  // in the air there is only one way: on
  if (!p.g) { const v = length(p.vx, p.vz); return v > 1 ? [Math.round((p.vx / v) * 100), Math.round((p.vz / v) * 100), b & BTN.run] : stick(dx, dz, 1, b & BTN.run); }
  const w = direct ? null : toward(p, to);
  if (!w) return stick(dx, dz, push, b);
  if (w.link >= 0) {
    const l = LINKS[w.link]!;
    if (l.kind !== 'drop' && !(p.b & BTN.jump)) return stick(w.x, w.z, 1, (b & ~BTN.main) | (l.kind === 'wire' || edge(p, l.from, l.to) ? BTN.jump : 0) | (l.kind === 'jump' ? BTN.run : 0));
    return stick(w.x, w.z, 1, b & ~BTN.main);
  }
  return stick(w.x, w.z, push, b);
}
/** Far enough at the edge to jump. */
const edge = (p: At, from: readonly number[], to: readonly number[]): boolean => { const l = length(to[0]! - from[0]!, to[1]! - from[1]!); return ((p.x - from[0]!) * (to[0]! - from[0]!) + (p.z - from[1]!) * (to[1]! - from[1]!)) / l > -0.15; };
const stick = (x: number, z: number, push: number, b: number): Input => { const l = Math.max(1e-6, length(x, z)); return [Math.round((x / l) * push * 100), Math.round((z / l) * push * 100), b]; };

/** At a corner or a bench: a step to the side, a jump. */
function unstick(s: State, seat: number, m: Memory, i: Input, rand: Rand): Input {
  const p = s.men[seat]!;
  if (s.k >= (m.look ?? 0)) {
    const moved = length(p.x - (m.lx ?? 99), p.z - (m.lz ?? 0));
    if ((i[0] !== 0 || i[1] !== 0) && moved < 0.5 && p.down === 0 && p.land === 0) { m.aside = s.k + 10; m.turn = rand() < 0.5 ? 1 : -1; m.stuck = (m.stuck ?? 0) + 1; } else m.stuck = 0;
    m.lx = p.x; m.lz = p.z; m.look = s.k + 12;
  }
  if ((m.aside ?? 0) <= s.k) return i;
  const c = (v: number): number => Math.max(-100, Math.min(100, Math.round(v)));
  const jump = (m.stuck ?? 0) > 1 && !(p.b & BTN.jump) ? BTN.jump : 0;
  return [c(i[0]! * 0.4 - i[1]! * m.turn!), c(i[1]! * 0.4 + i[0]! * m.turn!), i[2]! | jump];
}

function thief(s: State, seat: number, level: BotLevel, m: Memory, rand: Rand): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  // the nearest policeman one can see (or hear)
  let near = 99;
  let foe = -1;
  s.men.forEach((q, i) => { if (q.side !== 1 || q.down > 0) return; const d = length(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 1.2; if (d < near && (d < 4 || clear(p.x, p.z, p.y, q.x, q.z, q.y))) { near = d; foe = i; } });
  let b = 0;
  const safe = inDen(p.x, p.z) && p.hide < TIME.hideWarn;
  if (foe >= 0 && !safe) {
    const q = s.men[foe]!;
    if (p.cm === 0 && near < 3 && rand() < (q.dive > 0 ? k.dodge * 3 : near < 1.9 ? k.dodge * 0.6 : 0)) b |= BTN.main;
    if (near < 5 && p.cs === 0 && rand() < k.use) b |= BTN.use;
  }
  const chased = foe >= 0 && near < k.fear && !safe;
  if (chased || p.bag + p.gem > 0) if (p.wind > TIME.breath * (1 - k.run) * 0.6 && !p.spent) b |= BTN.run;
  const home = meet(p, s.van);
  const loaded = p.bag + (p.gem ? 3 : 0);

  // the truck is watched: smoke, or a moment of patience until its gas comes
  const [vx, vz] = placeOf(s.van.at);
  const gap = length(p.x - vx, p.z - vz);
  if (loaded > 0 && p.g && level !== 'easy') {
    const watch = s.men.reduce((n, q) => n + (q.side === 1 && q.down === 0 && q.choke === 0 && length(q.x - vx, q.z - vz) < 6 ? 1 : 0), 0);
    if (watch > 0 && gap < 9 && near < 6 && p.cs === 0) b |= BTN.use;
    if (gap > 14) m.wait = 0;
    if (watch > 1 && gap > 6 && gap < 13 && near > 6 && (m.wait ?? 0) < 75) { m.wait = (m.wait ?? 0) + 1; return [0, 0, b & ~BTN.run]; }
  }
  if (chased && p.safe < 20 && !(loaded > 0 && far(p, home) < near * 1.1)) {
    // away: of all corners, roofs and the depot the one the policeman reaches last
    if (s.k >= (m.flee ?? 0) || m.fx === undefined || length(m.fx - p.x, m.fz! - p.z) < 1.2) {
      let best = -1e9;
      const cops = s.men.filter((q) => q.side === 1 && q.down === 0);
      const h = holeOf(p);
      const list = [...CORNERS, ...ROOFS, ...ROOFS, ...(loaded > 0 ? [home, home] : [])];
      for (let n = 0; n < 9; n += 1) {
        const g = list[Math.floor(rand() * list.length)]!;
        const mine = far(p, g);
        if (mine > 200 || mine < 3) continue;
        let gap = 99;
        for (const q of cops) gap = Math.min(gap, far(q, g) - mine);
        // the first steps must not lead into their arms
        const w = toward(p, g);
        const f = s.men[foe]!;
        const into = w ? ((f.x - p.x) * w.x + (f.z - p.z) * w.z) / Math.max(1, near) : 0;
        const v = Math.min(gap, 14) - mine * 0.12 - into * 11 + (g === home && loaded ? 7 : 0) + (g.y > 1 ? 4 : 0) + rand();
        if (v > best) { best = v; m.fx = g.x; m.fz = g.z; m.fy = g.y; }
      }
      m.flee = s.k + k.think * 3;
      if (h >= 0 && near < 6 && level !== 'easy') { m.fx = HOLES[h]![0]; m.fz = HOLES[h]![1]; m.fy = 0; }
    }
    if (m.fx !== undefined) {
      if (p.ch === 0 && p.y < 0.4 && HOLES.some(([x, z]) => length(x - p.x, z - p.z) < REACH.hole) && !(p.b & BTN.jump)) return [0, 0, b | BTN.jump];
      return go(s, seat, { x: m.fx, z: m.fz!, y: m.fy! }, k.push, b);
    }
  }
  if (m.kind === 1 && loaded > 0 && s.k % 10 === seat) m.plan = 0; // it does not stand still
  if (s.k >= (m.plan ?? 0)) {
    m.plan = s.k + k.think * 2;
    const left = s.t / HZ;
    let best = -1e9;
    const pick = (v: number, x: number, z: number, y: number, kind: number): void => { if (v > best) { best = v; m.gx = x; m.gz = z; m.gy = y; m.kind = kind; } };
    const others = (x: number, z: number): number => s.men.reduce((n, q, i) => n + (i !== seat && q.side === 0 && !q.jail && length(q.x - x, q.z - z) < 4 ? 1 : 0), 0);
    const risk = (x: number, z: number): number => s.men.reduce((n, q) => n + (q.side === 1 ? Math.max(0, 9 - length(q.x - x, q.z - z)) * 0.8 : 0), 0);
    const homeWay = far(p, home);
    if (loaded > 0) pick(loaded * 6 + (loaded >= m.want! ? 20 : 0) + (homeWay / 4.4 > left - 6 ? 60 : 0) - homeWay * 0.25, home.x, home.z, 0, 1);
    if (p.bag < BAG && left > 9) PLACES.forEach((q, i) => { if (s.empty[i]! > 30 || s.half === 3) return; pick(14 + q.worth * 4 - far(p, { x: q.x, z: q.z, y: 0 }) * 0.45 - others(q.x, q.z) * 7 - risk(q.x, q.z), q.x + (rand() - 0.5) * 1.2, q.z + (rand() - 0.5) * 0.9, 0, 2); });
    for (const d of s.drops) if (d[4] === JEWEL ? p.gem === 0 : p.bag < BAG) pick((d[4] === JEWEL ? 26 : 15) - far(p, { x: d[1], z: d[2], y: d[3] }) * 0.7 - risk(d[1], d[2]) * 0.7 - others(d[1], d[2]) * 4, d[1], d[2], d[3], 3);
    const caged = s.men.filter((q) => q.jail > 0).length;
    if (caged > 0) pick(caged * 11 - far(p, { x: JAIL_DOOR.x, z: JAIL_DOOR.z, y: 0 }) * 0.45 - others(JAIL_DOOR.x, JAIL_DOOR.z) * 9 - risk(JAIL_DOOR.x, JAIL_DOOR.z) - loaded * 5, JAIL_DOOR.x - 0.3, JAIL_DOOR.z + (rand() - 0.5), 0, 4);
    if (s.extras) FIZZ.forEach(([x, z, y], i) => { if (s.fizz[i] === 0) { const w = far(p, { x, z, y }); if (w < 9) pick(9 - w, x, z, y, 5); } });
    if (best < -1e8) { const c = CORNERS[Math.floor(rand() * CORNERS.length)]!; pick(0, c.x, c.z, 0, 0); m.plan = s.k + 90; }
  }
  if (m.gx === undefined) return [0, 0, b];
  const goal: At = { x: m.gx, z: m.gz!, y: m.gy! };
  if (m.kind === 1 && beside(s.van, p.x, p.z) < 0.9) return [0, 0, b & ~BTN.run];
  const there = length(p.x - goal.x, p.z - goal.z) < (m.kind === 3 ? 0.35 : 0.55) && Math.abs(p.y - goal.y) < 1;
  if (there && m.kind !== 1) return [0, 0, b & ~BTN.run];
  return go(s, seat, goal, k.push, b);
}
/** An open end of the drain close by. */
const holeOf = (p: { x: number; z: number; y: number; ch: number }): number => (p.ch > 0 || p.y > 1 ? -1 : HOLES.findIndex(([x, z]) => length(x - p.x, z - p.z) < 7));

function cop(s: State, seat: number, level: BotLevel, m: Memory, rand: Rand): Input {
  const k = SKILL[level];
  const p = s.men[seat]!;
  if (p.down > 0 || p.dive > 0) return NONE;
  let b = 0;
  // the horn: away from the truck
  const [vx, vz] = placeOf(s.van.at);
  const gap = length(p.x - vx, p.z - vz);
  if ((s.van.horn > 0 || s.van.fog > 6) && gap < TRUCK.guard + 1.2) { m.plan = 0; const c = CORNERS.reduce((a, q) => { const v = length(q.x - vx, q.z - vz) * 0.5 - length(q.x - p.x, q.z - p.z) - (((q.x - p.x) * (vx - p.x) + (q.z - p.z) * (vz - p.z)) > 0 ? 20 : 0); return v > a.v ? { v, q } : a; }, { v: -1e9, q: CORNERS[0]! }); return go(s, seat, c.q, 1, BTN.run); }
  if (p.cs === 0 && rand() < k.use * 0.12 && s.men.some((q) => q.side === 0 && loose(q) && length(q.x - p.x, q.z - p.z) < REACH.whistle)) b |= BTN.use;
  // whom to run after: near ones, loaded ones, not everybody the same
  if (s.k >= (m.plan ?? 0)) {
    m.plan = s.k + k.think;
    let best = -1e9;
    let prey = -1;
    s.men.forEach((q, i) => {
      if (q.side !== 0 || !loose(q)) return;
      const flat = length(q.x - p.x, q.z - p.z);
      const bell = s.bell.some((v, n) => v > TIME.alarm - 90 && length(PLACES[n]!.x - q.x, PLACES[n]!.z - q.z) < 6);
      const seen = q.mark > 0 || q.gem === 1 || bell || flat < 5 || (flat < k.far && clear(p.x, p.z, p.y, q.x, q.z, q.y));
      if (!seen) return;
      const w = far(p, q);
      const mates = s.men.reduce((n, o, j) => n + (j !== seat && o.side === 1 && o.down === 0 && least(o, q) < w && far(o, q) < w ? 1 : 0), 0);
      const v = 24 - w + q.bag * 3 + q.gem * 9 - mates * 6 + (m.prey === i ? 3 : 0);
      if (v > best && w < 200) { best = v; prey = i; }
    });
    m.prey = prey;
    if (prey < 0) {
      // nobody in sight: to the gold on the ground, to a bell, or on patrol
      let w = 1e9;
      for (const d of s.drops) if (d[4] !== JEWEL) { const l = far(p, { x: d[1], z: d[2], y: d[3] }); if (l < 22 && l < w) { w = l; m.gx = d[1]; m.gz = d[2]; m.gy = d[3]; m.until = s.k + 60; } }
      const ring = s.bell.findIndex((v) => v > 0);
      if (w === 1e9 && ring >= 0 && rand() < 0.5) { m.gx = PLACES[ring]!.x; m.gz = PLACES[ring]!.z; m.gy = 0; m.until = s.k + 90; }
      if (m.gx === undefined || s.k > (m.until ?? 0) || length(m.gx - p.x, m.gz! - p.z) < 1.5) {
        // everyone has their own quarter: the places, the street the truck comes to next
        const spots = [...PLACES.map((q) => [q.x, q.z] as const), ...[8, 14, 20].map((n) => { const q = meet(p, s.van, n); return [q.x, q.z] as const; })];
        const q = spots[(seat * 3 + Math.floor(rand() * 4)) % spots.length]!;
        m.gx = q[0]; m.gz = q[1]; m.gy = 0; m.until = s.k + 240;
      }
    } else delete m.gx;
  }
  const q = m.prey !== undefined && m.prey >= 0 ? s.men[m.prey]! : null;
  if (q && loose(q)) {
    const d = length(q.x - p.x, q.z - p.z);
    const flat = Math.abs(q.y - p.y) < REACH.tall - 0.2;
    if (d < 3.1 && flat && p.cm === 0 && clear(p.x, p.z, p.y, q.x, q.z, q.y)) {
      const ahead = { x: q.x + q.vx * 0.16, z: q.z + q.vz * 0.16 };
      const good = d < 2.6 || (q.vx === 0 && q.vz === 0);
      if (good && rand() < k.dive * (d < 1.8 ? 1.6 : 1) && !(p.b & BTN.main)) return stick(ahead.x - p.x, ahead.z - p.z, 1, b | BTN.main);
    }
    if (p.wind > TIME.breath * (1 - k.run) * 0.7 && !p.spent && d < 16) b |= BTN.run;
    // cut off the way instead of running after
    const lead = Math.min(1.1, d * 0.09);
    const at: At = { x: q.x + q.vx * lead, z: q.z + q.vz * lead, y: q.y };
    // round a corner of a house the line in between does not help
    return go(s, seat, clear(p.x, p.z, p.y, at.x, at.z, at.y) ? at : q, k.push, b);
  }
  if (m.gx === undefined) return [0, 0, b];
  return go(s, seat, { x: m.gx, z: m.gz!, y: m.gy! }, k.push * 0.92, b);
}
