import { hasQuit, isPerson, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import type { ArenaSettings, BotLevel, Input } from '../../../kit/arena/types.ts';
import { length } from '../../../kit/physics/num.ts';

import { DT, HZ, MID, T, TIME, inside, knock, meet, move, newBody, roll, sizeOf, type Ball, type Body, type Car, type Rope, type World } from './body.ts';
import { botInput } from './bot.ts';
import { CARS, GOAL, ORBS, Z, keep } from './field.ts';
import { CRANE, HOOKS, craneIn, placeIn } from './places.ts';
import { inTeams, openTalk } from '../../../../voice/public.ts';
import { crewPlan } from '../../../kit/crew.ts';

/**
 * Dev Top: four against four in a closed street, with a ball as high as a house. Hooks pull the ball and swing the players from the houses. Nobody is
 * ever out: whoever the ball runs over is on their feet again a moment later. The computer plays the empty seats.
 */
export const SEATS = 8;
export const POINTS = { goal: 100, assist: 50, save: 40, tackle: 10, orb: 5, shot: 3 } as const;

/** What happened: step, what, whose seat (-1 = nobody), where, a number. */
export type Happened = readonly [k: number, kind: string, seat: number, x: number, y: number, z: number, n: number];
export type Phase = 'intro' | 'count' | 'play' | 'goal' | 'end' | 'over';
interface Player extends Body {
  team: 0 | 1;
  points: number; goals: number; assists: number; saves: number; tackles: number; /** Of people only. */ mantackles: number;
  /** Steps until a save or a bump counts again. */
  wait: number;
}
export interface State extends Quits {
  k: number;
  ph: Phase;
  t: number;
  /** Steps left; 0 = the next goal wins. */
  left: number;
  /** Steps of the golden goal so far. */
  gold: number;
  score: [number, number];
  /** This many goals end the match. */
  most: number;
  ease: number;
  /** Number of the place. */
  map: number;
  orbsOn: boolean;
  ball: Ball;
  cars: Car[];
  /** Steps until each burning sphere is back. */
  orbs: number[];
  men: Player[];
  /** Who touched the ball: seat, step. The latest is the last. */
  touch: [number, number][];
  ev: Happened[];
  /** All three of a side pull the ball right now. */
  giant: [boolean, boolean];
}

/** FLAG bits of a body that is seen. */
export const FLAG = { ground: 1, glide: 2, swing: 4, pull: 8, charge: 16, down: 32, power: 64, safe: 128, fast: 256, double: 512 } as const;
/** x, y, z, direction, speed (3), FLAG bits, end of the rope on a house (3). */
export type Seen = [number, number, number, number, number, number, number, number, number, number, number];
export interface View {
  k: number; me: number;
  ph: Phase; t: number; left: number; gold: number;
  score: [number, number];
  most: number; ease: number; map: number;
  ball: Ball;
  cars: Car[];
  /** 1 = the burning sphere is there. */
  orbs: number[];
  men: Seen[];
  team: number[];
  points: number[]; goals: number[];
  own: Body | null;
  ev: Happened[];
}

/** Side of the own goal: team 0 defends -z and shoots at +z. */
export const homeOf = (team: number): number => (team === 0 ? -1 : 1);
export const goalOf = (team: number): number => -homeOf(team) * (Z + 4);
export const heatOf = (gold: number): number => Math.min(1, gold / T(60));

const PLACES: readonly (readonly [number, number])[] = [[0, 15], [-15, 24], [15, 24], [0, 54]];
function place(s: State): void {
  const n = [0, 0];
  for (const p of s.men) {
    if (away(p)) continue;
    const [x, z] = PLACES[n[p.team]! % 4]!;
    n[p.team]! += 1;
    const h = homeOf(p.team);
    const fresh = newBody(x * -h, 0, z * h, h < 0 ? 0 : 3.141592653589793);
    Object.assign(p, fresh, { b: p.b, pow: p.pow, hk: p.hk });
  }
  Object.assign(s.ball, { x: 0, y: 13, z: 0, vx: 0, vy: 0, vz: 0, hot: 0, big: 0, held: 0, to: 0 });
  s.cars = CARS.map(([x, z, r]) => [x, 0, z, r, 0, 0, 0, 0]);
  s.touch = [];
}
const tell = (s: State, kind: string, seat: number, x: number, y: number, z: number, n: number): void => {
  const r = (v: number): number => Math.round(v * 10) / 10;
  s.ev.push([s.k, kind, seat, r(x), r(y), r(z), r(n)]);
  if (s.ev.length > 14) s.ev.splice(0, s.ev.length - 14);
};

/** Which team every seat plays for. `together`: the people of the room against the computer, as long as there are at most four. */
export function teamsFor(settings: ArenaSettings, people: number): (0 | 1)[] {
  const plan = crewPlan(settings, people);
  if (plan) return plan;
  const together = settings.sides === 'together' && people <= 4;
  if (!together) return Array.from({ length: SEATS }, (_, i) => (i % 2) as 0 | 1);
  let own = 4;
  return Array.from({ length: SEATS }, (_, i) => { if (i < people) { own -= 1; return 0; } if (own > 0) { own -= 1; return 0; } return 1; });
}

function create(settings: ArenaSettings, seats: number, _seed: number, people = 1): State {
  const teams = teamsFor(settings, people);
  const s: State = {
    people, k: 0, ph: 'intro', t: TIME.intro, left: T((Number(settings.minutes) || 4) * 60), gold: 0, score: [0, 0],
    most: Number(settings.goals) || 99, ease: settings.ball === 'light' ? 1.25 : settings.ball === 'heavy' ? 0.8 : 1, map: Math.max(0, placeIn(settings)), orbsOn: settings.orbs !== 'off',
    ball: { x: 0, y: 13, z: 0, vx: 0, vy: 0, vz: 0, hot: 0, big: 0, held: 0, to: 0 }, cars: [], orbs: ORBS.map(() => 0),
    men: Array.from({ length: seats }, (_, i) => ({ ...newBody(0, 0, 0, 0), team: teams[i % SEATS]!, points: 0, goals: 0, assists: 0, saves: 0, tackles: 0, mantackles: 0, wait: 0 })),
    touch: [], ev: [], giant: [false, false],
  };
  place(s);
  return s;
}

const world = (s: Pick<State, 'ball' | 'cars' | 'ease' | 'gold' | 'ph' | 'map'>): World => ({ ball: s.ball, cars: s.cars, ease: s.ease, heat: heatOf(s.gold), wait: s.ph === 'intro' || s.ph === 'count', map: s.map });
/** The hook somebody picked comes with their buttons; it is taken while nobody plays. */
const pickHook = (p: Body, buttons: number): void => { const n = buttons >> 4; if (n < HOOKS.length) p.hk = n; };
const rope = (p: Body): readonly [number, number, number] => [p.x, p.y + 1.5, p.z];

function touched(s: State, seat: number): void {
  s.touch = s.touch.filter((x) => x[0] !== seat);
  s.touch.push([seat, s.k]);
  if (s.touch.length > 5) s.touch.shift();
}

function cars(s: State): void {
  const b = s.ball;
  for (const c of s.cars) {
    const o = { x: c[0], y: c[1] + 0.8, z: c[2] };
    const [dx, dy, dz] = [o.x - b.x, o.y - b.y, o.z - b.z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const near = sizeOf(b) + 1.3;
    if (d < near && s.ph !== 'goal') {
      const [nx, ny, nz] = [dx / d, Math.max(-0.2, dy / d), dz / d];
      const rel = (b.vx - c[4]) * nx + (b.vy - c[5]) * ny + (b.vz - c[6]) * nz;
      if (rel > 0) {
        c[4] += nx * rel * 1.35; c[6] += nz * rel * 1.35; c[5] = Math.max(c[5], rel * 0.42);
        c[7] = (c[0] * 7 + c[2] * 3) % 2 > 0 ? rel * 0.3 : -rel * 0.3;
        b.vx *= 0.975; b.vz *= 0.975;
        if (rel > 6) tell(s, 'crash', -1, c[0], c[1], c[2], rel);
      }
      o.x += (dx / d) * (near - d) * 0.6; o.z += (dz / d) * (near - d) * 0.6;
    }
    if (c[1] === 0 && c[4] * c[4] + c[6] * c[6] < 0.05 && c[5] <= 0) { c[4] = c[5] = c[6] = c[7] = 0; c[0] = o.x; c[2] = o.z; if (d >= near) continue; }
    c[5] -= 24 * DT;
    o.x += c[4] * DT; o.y += c[5] * DT; o.z += c[6] * DT;
    keep(o, 0.8, (nx, ny, nz) => {
      const into = c[4] * nx + c[5] * ny + c[6] * nz;
      if (into >= 0) return;
      const spring = ny > 0.5 && into > -3 ? 0 : 0.35;
      c[4] -= nx * into * (1 + spring); c[5] -= ny * into * (1 + spring); c[6] -= nz * into * (1 + spring);
    });
    const low = o.y <= 0.81;
    c[0] = o.x; c[1] = low ? 0 : o.y - 0.8; c[2] = o.z;
    c[3] += c[7] * DT;
    if (low) { c[4] *= 0.93; c[6] *= 0.93; c[7] *= 0.9; }
    // a car that slides takes people off their feet
    const v = length(c[4], c[6]);
    if (v > 9) s.men.forEach((p, i) => { if (p.down === 0 && p.safe === 0 && Math.abs(p.x - c[0]) < 2.2 && Math.abs(p.z - c[2]) < 2.2 && p.y < c[1] + 1.6 && p.y + 1.8 > c[1]) { knock(p, c[4] * 0.8, 7, c[6] * 0.8, TIME.tackled); tell(s, 'down', i, p.x, p.y + 1, p.z, v); } });
  }
}

/** Below the street, where nobody is. */
const GONE = -60;
const away = (p: Body): boolean => p.y === GONE;
/** Somebody leaves the match: no body, no rope, no touch of the ball any more. */
function quit(s: State, seat: number): void {
  const p = s.men[seat]!;
  noteQuit(s, seat);
  Object.assign(p, newBody(900, GONE, 900, 0), { y: GONE, b: 0, pow: 0 });
  s.touch = s.touch.filter((x) => x[0] !== seat);
}
const award = (s: State, side: number): void => { s.score[side as 0 | 1] = Math.max(s.score[side as 0 | 1], s.score[1 - side]! + 1); s.ph = 'over'; };

function goal(s: State, team: 0 | 1): void {
  s.score[team] += 1;
  const last = [...s.touch].reverse();
  const by = last.find(([i, k]) => s.men[i]!.team === team && s.k - k < T(9));
  let scorer = -1;
  if (by) {
    scorer = by[0];
    const p = s.men[scorer]!;
    p.goals += 1; p.points += POINTS.goal;
    const help = last.find(([i, k]) => i !== scorer && s.men[i]!.team === team && s.k - k < T(8));
    if (help) { const q = s.men[help[0]]!; q.assists += 1; q.points += POINTS.assist; }
  }
  const b = s.ball;
  tell(s, 'goal', scorer, b.x, b.y, b.z, team);
  // the ball bursts: everybody near the goal is blown away
  for (const p of s.men) {
    if (away(p)) continue;
    const [dx, dy, dz] = [p.x - b.x, p.y + 1 - b.y, p.z - b.z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d < 34) { const f = 34 * (1 - d / 42); knock(p, (dx / d) * f, 9 + f * 0.3, (dz / d) * f, T(1.5)); }
  }
  s.ph = 'goal';
  s.t = TIME.goal;
}

function play(s: State, inputs: readonly Input[], w: World): void {
  const live = s.ph === 'play';
  s.men.forEach((p, i) => {
    if (away(p)) return;
    p.wait = p.wait > 0 ? p.wait - 1 : 0;
    move(p, inputs[i]!, w, (kind, x, y, z, n) => tell(s, kind, i, x, y, z, n));
  });
  /* ---- charging into a rival */
  if (live) s.men.forEach((p, i) => {
    if (p.ch === 0) return;
    s.men.forEach((q, j) => {
      if (q.team === p.team || q.down > 0 || q.safe > 0 || p.ch === 0) return;
      const [dx, dy, dz] = [q.x - p.x, q.y - p.y, q.z - p.z];
      if (dx * dx + dy * dy + dz * dz > 4.4) return;
      knock(q, p.cx * 15, 8, p.cz * 15, TIME.tackled);
      p.ch = 0; p.vx *= 0.3; p.vy = 5; p.vz *= 0.3;
      p.tackles += 1; p.points += POINTS.tackle;
      if (isPerson(s, i) && isPerson(s, j)) p.mantackles += 1;
      tell(s, 'tackle', i, q.x, q.y + 1, q.z, j);
    });
  });
  if (s.ph === 'goal') { cars(s); return; }

  /* ---- the ball */
  const b = s.ball;
  const ropes: Rope[] = live ? s.men.flatMap((p) => (p.rope === 2 && p.down === 0 ? [[...rope(p), p.team, p.hk] as const] : [])) : [];
  for (const t of [0, 1] as const) {
    // three hands of a side on the ball: the giant pull is told once
    const all = ropes.filter((r) => r[3] === t).length > 2;
    if (all && !s.giant[t]) tell(s, 'giant', -1, b.x, b.y, b.z, t);
    s.giant[t] = all;
  }
  if (s.map === 2 && live) {
    const soon = craneIn(s.k);
    if (soon === CRANE.warn) tell(s, 'crane', -1, b.x, b.y, b.z, 0);
    if (soon === 0 && Math.abs(b.z) < CRANE.edge && b.held === 0) { b.held = CRANE.lasts; b.to = (s.k / CRANE.every) % 2 < 1 ? 11 : -11; b.hot = 0; tell(s, 'grab', -1, b.x, b.y, b.z, 0); }
  }
  s.men.forEach((p, i) => { if (p.rope === 2 && (s.k + i) % 8 === 0) touched(s, i); });
  roll(w, ropes, (kind, x, y, z, n) => tell(s, kind, -1, x, y, z, n));
  if (live) s.men.forEach((p, i) => {
    if (away(p)) return;
    // was it on its way into this team's goal?
    const home = homeOf(p.team);
    const danger = b.vz * home > 9 && (Z - b.z * home) < 46 && Math.abs(b.x + (b.vx / (b.vz || 1)) * (home * Z - b.z)) < GOAL.half + 3;
    const did = meet(p, inputs[i]!, w, goalOf(p.team), (kind, x, y, z, n) => tell(s, kind, i, x, y, z, n));
    inside(p);
    if (did === 'shot' || did === 'push') touched(s, i);
    if (did === 'shot' && p.wait === 0) { p.points += POINTS.shot; p.wait = T(1); }
    if (danger && did && b.vz * home < 4 && p.wait <= T(1)) { p.saves += 1; p.points += POINTS.save; p.wait = T(2); tell(s, 'save', i, p.x, p.y + 1, p.z, 0); }
  });
  else s.men.forEach((p, i) => { if (away(p)) return; meet(p, inputs[i]!, w, 0, () => undefined); inside(p); });
  cars(s);

  /* ---- burning spheres */
  if (s.orbsOn && live) s.orbs.forEach((t, n) => {
    if (t > 0) { s.orbs[n] = t - 1; return; }
    const [x, y, z] = ORBS[n]!;
    const who = s.men.findIndex((p) => p.down === 0 && (p.x - x) ** 2 + (p.y + 1 - y) ** 2 + (p.z - z) ** 2 < 5.5);
    if (who < 0) return;
    s.orbs[n] = TIME.orb;
    s.men[who]!.pow = TIME.power; s.men[who]!.points += POINTS.orb;
    tell(s, 'orb', who, x, y, z, n);
  });
  if (live && Math.abs(b.z) > Z + 1.5) goal(s, b.z > 0 ? 0 : 1);
}

const leads = (s: State): boolean => s.score[0] !== s.score[1];
const finish = (s: State): void => { s.ph = 'end'; s.t = TIME.end; tell(s, 'end', -1, 0, 0, 0, s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1); };

function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  if (s.ph === 'over') return;
  if (s.ph === 'intro' || s.ph === 'count') {
    // everybody stands and may look around
    s.men.forEach((p, i) => { p.b = inputs[i]![4]! & 15; pickHook(p, inputs[i]![4]!); });
    s.t -= 1;
    if (s.t > 0) return;
    if (s.ph === 'intro') { s.ph = 'count'; s.t = TIME.count; } else { s.ph = 'play'; tell(s, 'go', -1, 0, 13, 0, 0); }
    return;
  }
  play(s, inputs, world(s));
  if (s.ph === 'play') {
    if (s.left > 0) {
      s.left -= 1;
      if (s.left === 0) { if (leads(s)) finish(s); else tell(s, 'golden', -1, 0, 0, 0, 0); }
    } else { s.gold += 1; if (s.gold >= TIME.golden) finish(s); }
  } else if (s.ph === 'goal') {
    s.t -= 1;
    if (s.t > 0) return;
    if (s.left <= 0 || Math.max(...s.score) >= s.most) finish(s);
    else { place(s); s.ph = 'count'; s.t = TIME.count; }
  } else if (s.ph === 'end') { s.t -= 1; if (s.t <= 0) s.ph = 'over'; }
}

const c2 = (v: number): number => Math.round(v * 100) / 100;
const c1 = (v: number): number => Math.round(v * 10) / 10;
function view(s: State, seat: number): View {
  const me = s.men[seat];
  let own: Body | null = null;
  if (me) { const { x, y, z, vx, vy, vz, r, g, rope: line, hx, hy, hz, len, b, glide, air, w, wx, wz, ch, cx, cy, cz, cd, down, safe, pow, hk } = me; own = { x, y, z, vx, vy, vz, r, g, rope: line, hx, hy, hz, len, b, glide, air, w, wx, wz, ch, cx, cy, cz, cd, down, safe, pow, hk }; }
  return {
    k: s.k, me: me ? seat : -1, ph: s.ph, t: s.t, left: s.left, gold: s.gold, score: [...s.score], most: s.most, ease: s.ease, map: s.map,
    ball: { ...s.ball }, cars: s.cars.map((c) => c.map(c2) as Car), orbs: s.orbs.map((t) => (s.orbsOn && t === 0 ? 1 : 0)),
    men: s.men.map((p) => [c2(p.x), c2(p.y), c2(p.z), c2(p.r), c1(p.vx), c1(p.vy), c1(p.vz),
      (p.g ? FLAG.ground : 0) | (p.glide ? FLAG.glide : 0) | (p.rope === 1 ? FLAG.swing : 0) | (p.rope === 2 ? FLAG.pull : 0) | (p.ch > 0 ? FLAG.charge : 0) | (p.down > 0 ? FLAG.down : 0) | (p.pow > 0 ? FLAG.power : 0) | (p.safe > 0 ? FLAG.safe : 0) | (p.hk === 1 ? FLAG.fast : p.hk === 2 ? FLAG.double : 0),
      p.rope === 1 ? c1(p.hx) : 0, p.rope === 1 ? c1(p.hy) : 0, p.rope === 1 ? c1(p.hz) : 0]),
    team: s.men.map((p) => p.team), points: s.men.map((p) => p.points), goals: s.men.map((p) => p.goals), own, ev: s.ev.map((e) => e),
  };
}

/** The hook of a body that is seen. */
export const hookOf = (flags: number): number => (flags & FLAG.fast ? 1 : flags & FLAG.double ? 2 : 0);
const quiet = (): void => undefined;
/** The own body and the ball, one step ahead of the server. */
function predict(v: View, input: Input): void {
  const p = v.own;
  if (!p || v.ph === 'over') return;
  if (v.ph === 'intro' || v.ph === 'count') { p.b = input[4]! & 15; pickHook(p, input[4]!); return; }
  const w = world(v);
  move(p, input, w, quiet);
  if (v.ph !== 'play') return;
  const ropes: Rope[] = v.men.flatMap((m, i): Rope[] => (i === v.me ? (p.rope === 2 && p.down === 0 ? [[...rope(p), v.team[i]!, p.hk]] : []) : m[7] & FLAG.pull ? [[m[0], m[1] + 1.5, m[2], v.team[i]!, hookOf(m[7])]] : []));
  roll(w, ropes, quiet);
  meet(p, input, w, goalOf(v.team[v.me]!), quiet);
  inside(p);
}

export const giantballSim: PartySim<State, View> = {
  id: 'giantball',
  seats: (settings, people) => crewPlan(settings, people)?.length ?? SEATS,
  create,
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 5 || !raw.every((x) => Number.isInteger(x))) return null;
    const [x, z, r, up, b] = raw as [number, number, number, number, number];
    if (Math.abs(x) > 100 || Math.abs(z) > 100 || Math.abs(r) > 700 || Math.abs(up) > 157 || b < 0 || b > 63) return null;
    return [x, z, r, up, b];
  },
  rest: [0, 0, 0, 0, 0],
  step,
  bot: (s: State, seat: number, level: BotLevel, memory: Record<string, number>, rand: () => number) => botInput(s, seat, level, memory, rand),
  view,
  predict,
  places: (v) => v.men.map((m, i) => (i === v.me && v.own ? [v.own.x, v.own.z, v.own.r, v.own.y] : [m[0], m[2], m[3], m[1]])),
  things: (v) => [[v.ball.x, v.ball.y, v.ball.z]],
  jump: 9,
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => s.men[seat]!.team,
  award,
  // Only the own team hears what it plans.
  talk: (s, players) => (s.ph === 'over' ? openTalk(players) : inTeams(players, (_, i) => s.men[i]!.team)),
  result(s) {
    const won = s.score[0] === s.score[1] ? -1 : s.score[0] > s.score[1] ? 0 : 1;
    const seats = s.men.map((_, i) => i);
    const side = won === -1 ? [] : seats.filter((i) => s.men[i]!.team === won);
    const best = [...side].sort((a, b) => s.men[b]!.points - s.men[a]!.points || a - b)[0] ?? -1;
    const of = (f: (p: Player) => number): number[] => s.men.map(f);
    return {
      score: of((p) => p.points), won: best, side,
      stats: { goals: of((p) => p.goals), assists: of((p) => p.assists), saves: of((p) => p.saves), tackles: of((p) => p.tackles), mantackles: of((p) => p.mantackles), team: of((p) => p.team), total: of((p) => s.score[p.team]) },
    };
  },
};
export { HZ, MID };
