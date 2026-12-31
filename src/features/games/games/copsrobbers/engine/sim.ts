import type { ArenaSettings, BotLevel, Input } from '../../../kit/arena/types.ts';
import { draw } from '../../../kit/arena/types.ts';
import { hasQuit, isPerson, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';
import { inTeams, openTalk } from '../../../../voice/public.ts';

import { botInput } from './bot.ts';
import { AIRS, DAYS, skyOf } from './sky.ts';
import { TRUCK, beside, park, placeOf, roll, shove, type Truck } from './truck.ts';
import { BODY, FIZZ, GEM, HOLES, JAIL, JAIL_DOOR, PLACES, PLACE_R, START, WIRES, WIRE_UP, clear, floorAt, inDen, keepIn, settle } from './town.ts';
import { crewPlan } from '../../../kit/crew.ts';

/**
 * Hırsız Polis: four thieves carry gold from five places to their truck, which drives around the neighbourhood; four policemen put them behind bars; then the sides change. The computer plays
 * for everybody who is missing. All rules are here; `drive` moves one body and runs on the phone too, everything that concerns two people only on the
 * server (`rules`). Side 0 = thief, 1 = police.
 */
export { AIRS, DAYS };
export type { Air, Day } from './sky.ts';
export const HZ = 30;
const DT = 1 / HZ;
export const SEATS = 8;
export const SIDE = 4;
/** `main`: the police dive, thieves slide; `use` = whistle or smoke. */
export const BTN = { main: 1, jump: 2, run: 4, use: 8 } as const;
const BUTTONS = 15;
const T = (seconds: number): number => Math.round(seconds * HZ);
export const TIME = {
  meet: T(4.5), head: T(5), swap: T(5.5), end: T(6), last: T(30), extra: T(45),
  dive: T(0.27), down: T(1.15), diveAgain: T(2.2), slide: T(0.5), slideAgain: T(2.6), breath: T(4.2), land: T(0.4),
  held: T(1.1), jail: T(12), free: T(2), safe: T(2.4), refill: T(20), alarm: T(7), drop: T(25), rush: T(4), fizz: T(18),
  whistle: T(20), marked: T(3.5), smoke: T(20), cloud: T(5), hole: T(1.2), holeAgain: T(10), camp: T(5), /** So long the depot protects a thief; outside it comes back four times slower. */ hide: T(6), hideWarn: T(3), gem: 0.55, gemSecs: T(3), gemStays: T(40),
} as const;
export const SPEED = { thief: 4.95, cop: 4.85, run: 1.3, chase: 1.25, dive: 9.0, slide: 7.6, jail: 2.6, wire: 9.5, heavy: 0.045, camp: 0.55, smoke: 0.58, rush: 1.12 } as const;
export const JUMP = { up: 6.6, fall: 17.5 } as const;
export const REACH = { dive: 0.78, slide: 0.36, tall: 1.35, whistle: 20, smoke: 3.1, take: 0.85, hole: 1.05, wire: 1.5, jailCamp: 5.2 } as const;
export const BAG = 3;
export const GEM_WORTH = 3;
/** What the police take when the whole gang is behind bars: out of the truck, and what is not there yet from the next gold. */
export const SEIZED = 3;
export const POINTS = { gold: 12, caught: 12, freed: 10, back: 4, win: 40 } as const;

/** What a body does: stands, runs, is in the air, dives, slides, lies on the ground, hangs on a wire, lands hard, is in the drain, was caught, takes gold. */
export const M = { stand: 0, run: 1, air: 2, dive: 3, slide: 4, down: 5, wire: 6, land: 7, hole: 8, held: 9, take: 10 } as const;
export type Move = (typeof M)[keyof typeof M];

/** One body. Everything `drive` needs is in here, so that a phone can move its own ahead of the server. */
export interface Man {
  x: number; z: number; y: number; vx: number; vz: number; vy: number;
  /** 0 = towards +z (south), growing towards +x (east). */
  r: number;
  m: Move; side: 0 | 1;
  /** On the ground; steps since it was left. */
  g: 0 | 1; off: number;
  /** Steps left: breath, dive, on the ground after it, slide, hard landing, faster legs, waiting for the big button. */
  wind: number; dive: number; down: number; slide: number; land: number; rush: number; cm: number;
  /** Out of breath until some of it is back. */
  spent: 0 | 1;
  /** Which wire, how far along it (0..1); in the drain: steps left, where it leads; steps until the drain can be used again. */
  wire: number; at: number; hole: number; to: number; ch: number;
  /** In the hands of the police; behind bars: steps left. */
  held: number; jail: number;
  /** Gold in the sack. */
  bag: number;
  /** 1 in smoke, 2 for too long at the door of the cage: slower; 3 in the gas of the truck: slower, no running, no diving. */
  slow: 0 | 1 | 2 | 3;
  /** Buttons in the last step. */
  b: number;
}
interface Person extends Man {
  /** Steps left of not being caught, of being seen by all policemen, until the whistle or the smoke is there again. */
  safe: number; mark: number; cs: number;
  /** Has the big jewel. */
  gem: 0 | 1;
  /** At which place, for how many steps; opening the cage; waiting at a door. */
  spot: number; busy: number; save: number; camp: number;
  /** Police: steps at the truck, of coughing. Thieves: steps until the next throw, steps in the depot. */
  near: number; choke: number; toss: number; hide: number;
  /** Over the whole match. */
  gold: number; caught: number; freed: number; back: number; jails: number; /** Between people only. */ mancaught: number; manjails: number;
}
export type Happened = readonly [k: number, kind: string, seat: number, x: number, z: number, n: number, y: number];
export type Phase = 'meet' | 'head' | 'play' | 'swap' | 'end' | 'over';
/** Gold on the ground: number, place, height, how much (`GEM_WORTH` with n = 9: the jewel), steps left. */
export type Drop = [id: number, x: number, z: number, y: number, n: number, left: number];
export const JEWEL = 9;

export interface State extends Quits {
  k: number; rng: number;
  ph: Phase; t: number;
  play: number;
  /** 1, 2 and, after a draw, 3 = one piece of gold, 45 seconds. */
  half: number;
  day: number; air: number; extras: 0 | 1;
  men: Person[];
  /** For every place: steps until there is gold again (0 = now); steps the bell still rings. */
  empty: number[]; bell: number[];
  fizz: number[];
  drops: Drop[]; ids: number;
  clouds: [x: number, z: number, y: number, left: number][];
  /** The jewel of this half: 0 not yet, 1 lies there, 2 is over. */
  gem: number;
  /** Gold brought home in each half; the seats that were thieves in it. */
  loot: number[]; thieves: number[][];
  van: Truck; /** Where it stands when a half begins: the same place in both. The last round always begins in the south street, there it is even. */ bay: number;
  /** Gold the police still have to get. */
  debt: number;
  /** How often the whole gang was behind bars, by half. */
  gangs: number[];
  won: number[];
  ev: Happened[];
}
export type ManView = { x: number; z: number; y: number; r: number; m: Move; n: number; /** 1 not to be caught, 2 fast, 4 marked, 8 behind bars, 16 slow, 32 the jewel. */ f: number; /** Seconds behind bars, share of a job done (0..20). */ w: number };
export const FLAG = { safe: 1, rush: 2, marked: 4, jail: 8, slow: 16, gem: 32 } as const;
export interface View {
  k: number; me: number; ph: Phase; t: number; half: number; day: number; air: number;
  men: ManView[]; side: (0 | 1)[];
  own: (Man & { safe: number; cs: number; busy: number; save: number; spot: number; camp: number; gem: 0 | 1; near: number; hide: number }) | null;
  /** 1 = there is gold; 2 = the bell rings. */
  places: number[]; fizz: number[]; drops: Drop[]; clouds: State['clouds']; gem: number;
  van: Truck; debt: number;
  loot: number[]; gangs: number[]; won: number[];
  ev: Happened[];
}

const say = (s: State, kind: string, seat: number, x: number, z: number, n = 0, y = 0): void => {
  const c = (v: number): number => Math.round(v * 100) / 100;
  s.ev.push([s.k, kind, seat, c(x), c(z), n, c(y)]);
  if (s.ev.length > 16) s.ev.splice(0, s.ev.length - 16);
};
const down = (n: number): number => (n > 0 ? n - 1 : 0);
const between = (from: number, to: number): number => {
  const d = (to - from) % 6.283185307179586;
  return d > 3.141592653589793 ? d - 6.283185307179586 : d < -3.141592653589793 ? d + 6.283185307179586 : d;
};

/** The wire a body can reach from here. */
export function wireAt(p: { x: number; z: number; y: number }): number {
  return WIRES.findIndex((w) => Math.abs(p.y - w.a[2]) < 0.7 && length(p.x - w.a[0], p.z - w.a[1]) < REACH.wire);
}
export function holeAt(p: { x: number; z: number; y: number }): number {
  return p.y > 0.5 ? -1 : HOLES.findIndex(([x, z]) => length(p.x - x, p.z - z) < REACH.hole);
}
/** Feet of somebody on a wire. */
export const onWire = (n: number, t: number): [x: number, z: number, y: number] => {
  const { a, b } = WIRES[n]!;
  const [ya, yb] = [a[2] + WIRE_UP.a, b[2] + WIRE_UP.b];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ya + (yb - ya) * t - 1.1 * t * (1 - t)];
};
const wireLong = WIRES.map(({ a, b }) => length(b[0] - a[0], b[1] - a[1]));

/** A dive goes for the nearest thief ahead: a thumb is not that exact. */
function aim(p: Man, prey: readonly (readonly [x: number, z: number, y: number])[]): number {
  let best = p.r;
  let near = 3.4;
  for (const [x, z, y] of prey) {
    const d = length(x - p.x, z - p.z);
    if (d >= near || Math.abs(y - p.y) > REACH.tall) continue;
    const a = heading(x - p.x, z - p.z);
    if (Math.abs(between(p.r, a)) < 0.95) { near = d; best = a; }
  }
  return best;
}

/** Moves one body for one step. `still` = nobody moves now; `wet` = the ground is slippery; `prey` = whom a dive could be meant for. */
export function drive(p: Man, input: Input, still: boolean, wet: boolean, prey: readonly (readonly [number, number, number])[], van?: Truck): void {
  const [ix = 0, iz = 0, b = 0] = input;
  const hit = (n: number): boolean => !still && (b & n) !== 0 && (p.b & n) === 0;
  p.cm = down(p.cm); p.ch = down(p.ch); p.rush = down(p.rush); p.land = down(p.land); p.jail = p.held > 0 ? p.jail : down(p.jail);
  let [wx, wz] = [ix / 100, iz / 100];
  const l = length(wx, wz);
  if (l > 1) { wx /= l; wz /= l; }

  if (p.hole > 0) {
    p.hole -= 1; p.m = M.hole; p.vx = p.vz = p.vy = 0;
    if (p.hole === 0) { const [x, z] = HOLES[p.to]!; p.x = x; p.z = z; p.y = 0; p.g = 1; p.m = M.stand; p.ch = TIME.holeAgain; }
    return;
  }
  if (p.wire >= 0) {
    p.at += (SPEED.wire * DT) / wireLong[p.wire]!;
    const { a, b: e } = WIRES[p.wire]!;
    const [x, z, y] = onWire(p.wire, Math.min(1, p.at));
    p.vx = ((e[0] - a[0]) / wireLong[p.wire]!) * SPEED.wire; p.vz = ((e[1] - a[1]) / wireLong[p.wire]!) * SPEED.wire;
    p.x = x; p.z = z; p.y = y; p.r = heading(p.vx, p.vz); p.m = M.wire; p.g = 0;
    if (p.at >= 1 || hit(BTN.jump)) { p.wire = -1; p.vy = p.at >= 1 ? 0 : 2.4; p.vx *= 0.55; p.vz *= 0.55; p.off = 9; p.m = M.air; }
    return;
  }

  const helpless = still || p.held > 0;
  if (helpless || p.down > 0) { wx = 0; wz = 0; }
  const push = Math.min(1, l);
  if (hit(BTN.jump) && !helpless && p.down === 0 && p.slide === 0 && p.dive === 0 && p.jail === 0) {
    const w = p.g ? wireAt(p) : -1;
    const h = p.g && p.side === 0 && p.ch === 0 ? holeAt(p) : -1;
    if (w >= 0) { p.wire = w; p.at = 0; p.g = 0; p.m = M.wire; return; }
    if (h >= 0) { p.hole = TIME.hole; p.to = 1 - h; p.m = M.hole; p.vx = p.vz = 0; return; }
    if (p.g || p.off < 4) { p.vy = JUMP.up; p.g = 0; p.off = 9; }
  }
  if (hit(BTN.main) && p.slow !== 3 && !helpless && p.down === 0 && p.cm === 0 && p.jail === 0) {
    if (l > 0.2) p.r = heading(wx, wz);
    if (p.side === 1) { p.r = aim(p, prey); p.dive = TIME.dive; p.cm = TIME.diveAgain; } else if (p.g) { p.slide = TIME.slide; p.cm = TIME.slideAgain; }
  }

  // breath: running empties it, everything else fills it
  const runs = (b & BTN.run) !== 0 && p.slow !== 3 && push > 0.3 && p.spent === 0 && !helpless && p.down === 0 && p.jail === 0;
  if (runs && p.rush === 0) { p.wind -= 1; if (p.wind <= 0) { p.wind = 0; p.spent = 1; } } else { p.wind = Math.min(TIME.breath, p.wind + (push > 0.3 ? 0.6 : 1)); if (p.wind > TIME.breath * 0.3) p.spent = 0; }

  let top: number = p.jail > 0 ? SPEED.jail : (p.side === 1 ? SPEED.cop : SPEED.thief) * (1 - SPEED.heavy * p.bag);
  if (runs || (p.rush > 0 && p.jail === 0)) top *= p.side === 1 ? SPEED.chase : SPEED.run;
  if (p.rush > 0 && p.jail === 0) top *= SPEED.rush;
  if (p.slow === 1 || p.slow === 3) top *= SPEED.smoke; else if (p.slow === 2) top *= SPEED.camp;
  if (p.land > 0) top *= 0.45;
  if (p.dive > 0 || p.slide > 0) {
    const v = p.dive > 0 ? SPEED.dive : SPEED.slide;
    p.vx = sin(p.r) * v; p.vz = cos(p.r) * v;
    if (p.dive > 0) { p.dive -= 1; if (p.dive === 0) { p.down = TIME.down; p.vx *= 0.45; p.vz *= 0.45; } } else p.slide -= 1;
  } else {
    const grip = p.down > 0 ? 0.12 : !p.g ? 0.09 : wet ? 0.13 : 0.27;
    p.vx += (wx * top - p.vx) * grip;
    p.vz += (wz * top - p.vz) * grip;
    if (l > 0.08 && !helpless && p.down === 0) p.r += clamp(between(p.r, heading(wx, wz)), -0.4, 0.4);
  }
  p.down = p.dive > 0 ? p.down : down(p.down);
  if (Math.abs(p.vx) + Math.abs(p.vz) < 0.03) { p.vx = 0; p.vz = 0; }

  // over the ground
  p.x += p.vx * DT; p.z += p.vz * DT;
  if (p.jail > 0 && p.held === 0) { p.x = clamp(p.x, JAIL.x0 + 0.4, JAIL.x1 - 0.4); p.z = clamp(p.z, JAIL.z0 + 0.4, JAIL.z1 - 0.4); p.y = 0; p.vy = 0; p.g = 1; } else { if (van) shove(van, p, BODY); settle(p); keepIn(p, true); }
  const ground = p.jail > 0 && p.held === 0 ? 0 : floorAt(p.x, p.z, p.y);
  if (p.g) {
    if (ground < p.y - 0.62) { p.g = 0; p.vy = 0; p.off = 0; } else p.y = ground;
  }
  if (!p.g) {
    p.off += 1;
    p.vy -= JUMP.fall * DT;
    p.y += p.vy * DT;
    if (p.vy <= 0 && p.y <= ground) { if (p.vy < -10.5) p.land = TIME.land; p.y = ground; p.vy = 0; p.g = 1; p.off = 0; }
    // a hand over the edge: whoever just misses the next roof is pulled up
    else if (p.vy <= 0 && ground > p.y - 0.02 && ground - p.y <= 0.46) { p.y = ground; p.vy = 0; p.g = 1; p.off = 0; }
  }
  p.m = p.held > 0 ? M.held : p.dive > 0 ? M.dive : p.down > 0 ? M.down : p.slide > 0 ? M.slide : !p.g ? M.air : p.land > 0 ? M.land : length(p.vx, p.vz) > 0.35 ? M.run : M.stand;
}

/** Can this person be taken now? */
const taken = (p: Person): boolean => away(p) || p.held > 0 || p.jail > 0 || p.hole > 0;
export const loose = (p: Person): boolean => !taken(p) && p.safe === 0 && !(p.hide < TIME.hide && inDen(p.x, p.z));

function scatter(s: State, p: Person): void {
  const n = p.bag;
  for (let i = 0; i < n; i += 1) {
    const a = draw(s) * 6.283;
    const q = { x: p.x + sin(a) * 1.1, z: p.z + cos(a) * 1.1, y: p.y };
    settle(q, 0.2); keepIn(q, false, 0.3);
    lay(s, q.x, q.z, floorAt(q.x, q.z, q.y), 1);
  }
  if (p.gem) lay(s, p.x, p.z, floorAt(p.x, p.z, p.y), JEWEL);
  p.bag = 0; p.gem = 0;
}
function lay(s: State, x: number, z: number, y: number, n: number): void {
  const c = (v: number): number => Math.round(v * 100) / 100;
  s.drops.push([(s.ids += 1), c(x), c(z), c(y), n, n === JEWEL ? TIME.gemStays : TIME.drop]);
}
function catchOne(s: State, by: number, seat: number): void {
  const p = s.men[seat]!;
  const q = s.men[by]!;
  scatter(s, p);
  p.held = TIME.held; p.vx = p.vz = 0; p.vy = Math.min(p.vy, 0); p.slide = p.dive = p.down = 0; p.wire = -1; p.g = 0; p.busy = p.save = 0; p.spot = -1; p.mark = 0; p.rush = 0; p.jails += 1;
  if (isPerson(s, by) && isPerson(s, seat)) { q.mancaught += 1; p.manjails += 1; }
  q.caught += 1; q.dive = 0; q.down = 0; q.cm = T(0.6); q.vx *= 0.3; q.vz *= 0.3;
  say(s, 'caught', seat, p.x, p.z, by, p.y);
}
function release(s: State, p: Person, n: number): void {
  p.jail = 0; p.held = 0; p.x = 27.1; p.z = 3.6 + n * 1.1; p.y = 0; p.vx = -2; p.vz = 0; p.r = -1.5708; p.safe = TIME.safe; p.rush = T(2); p.g = 1;
}

/** Everything between people, places and things. Only the server does this. */
function rules(s: State, inputs: readonly Input[], was: readonly number[]): void {
  const last = s.ph === 'play' && s.half < 3 && s.t <= TIME.last;
  s.empty = s.empty.map((v, i) => { const n = down(v); if (v > 0 && n === 0) say(s, 'full', -1, PLACES[i]!.x, PLACES[i]!.z, i); return n; });
  s.bell = s.bell.map(down); s.fizz = s.fizz.map(down);
  for (const c of s.clouds) c[3] -= 1;
  s.clouds = s.clouds.filter((c) => c[3] > 0);
  for (const d of s.drops) { d[5] -= 1; if (d[5] <= 0 && s.half === 3) d[5] = 1; if (d[5] <= 0 && d[4] === JEWEL) say(s, 'gemgone', -1, d[1], d[2]); }
  s.drops = s.drops.filter((d) => d[5] > 0);

  truck(s);
  s.men.forEach((p, i) => {
    if (away(p)) return;
    const b = inputs[i]?.[2] ?? 0;
    p.safe = down(p.safe); p.mark = down(p.mark); p.cs = down(p.cs);
    if (p.held > 0) {
      p.held -= 1;
      if (p.held === 0) { p.jail = TIME.jail; p.x = 29.6 + (i % 2) * 1.3; p.z = 4.2 + (i % 4) * 0.8; p.y = 0; p.vx = p.vz = p.vy = 0; p.r = -1.5708; p.g = 1; say(s, 'jail', i, p.x, p.z); }
      return;
    }
    if (p.side === 0 && p.jail === 1) { release(s, p, i % 4); say(s, 'self', i, p.x, p.z); return; }
    if (p.jail > 0 || p.hole > 0) return;
    // smoke, the gas of the truck and the door where nobody may wait
    const smoky = p.side === 1 && s.clouds.some(([x, z, y]) => length(p.x - x, p.z - z) < REACH.smoke && Math.abs(p.y - y) < 2.4);
    const waits = p.side === 1 && length(p.x - JAIL_DOOR.x, p.z - JAIL_DOOR.z) < REACH.jailCamp && s.men.some((q) => q.jail > 0);
    p.camp = waits ? Math.min(TIME.camp + 1, p.camp + 1) : Math.max(0, p.camp - 2);
    if (p.camp === TIME.camp) say(s, 'camp', i, p.x, p.z);
    p.slow = p.choke > 0 ? 3 : smoky ? 1 : waits && p.camp >= TIME.camp ? 2 : 0;
    // whistle and smoke
    if (b & BTN.use && !(was[i]! & BTN.use) && p.cs === 0 && p.down === 0) {
      if (p.side === 0) { p.cs = TIME.smoke; s.clouds.push([Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100, Math.round(p.y * 100) / 100, TIME.cloud]); say(s, 'smoke', i, p.x, p.z, 0, p.y); } else {
        p.cs = TIME.whistle;
        let n = 0;
        for (const q of s.men) if (q.side === 0 && !taken(q) && length(q.x - p.x, q.z - p.z) < REACH.whistle) { q.mark = TIME.marked; n += 1; }
        say(s, 'whistle', i, p.x, p.z, n, p.y);
      }
    }
    // a bottle by the way
    FIZZ.forEach(([x, z, y], n) => { if (s.extras && s.fizz[n] === 0 && Math.abs(p.y - y) < 1 && length(p.x - x, p.z - z) < REACH.take) { s.fizz[n] = TIME.fizz; p.rush = TIME.rush; p.wind = TIME.breath; p.spent = 0; say(s, 'fizz', i, x, z, n, y); } });
    // gold on the ground
    for (const d of s.drops) {
      if (d[5] <= 0 || Math.abs(p.y - d[3]) > 1.1 || length(p.x - d[1], p.z - d[2]) > REACH.take) continue;
      // it may lie there for a moment before the same hands take it
      if (p.side === 0 && (d[4] === JEWEL ? p.gem === 0 : p.bag < BAG) && p.safe < TIME.safe - 8) {
        if (d[4] === JEWEL) { p.busy += 1; p.spot = JEWEL; if (p.busy < (s.half === 3 || s.gem === 2 ? 6 : TIME.gemSecs)) continue; p.busy = 0; p.spot = -1; p.gem = 1; s.gem = 2; say(s, 'gem', i, p.x, p.z, 0, p.y); } else { p.bag += 1; say(s, 'pick', i, d[1], d[2], 1, d[3]); }
        d[5] = -1;
      } else if (p.side === 1 && d[4] !== JEWEL) { d[5] = -1; p.back += 1; say(s, 'back', i, d[1], d[2], 1, d[3]); }
    }
    s.drops = s.drops.filter((d) => d[5] > 0);
    if (p.side !== 0) return;
    // the depot is no place to stay
    p.toss = down(p.toss);
    if (inDen(p.x, p.z)) { if (s.ph === 'play' && p.hide < TIME.hide) { p.hide += 1; if (p.hide === TIME.hideWarn) say(s, 'hide', i, p.x, p.z); } } else if (s.k % 4 === 0) p.hide = down(p.hide);
    // at a place
    const at = PLACES.findIndex((q, n) => s.half < 3 && s.empty[n] === 0 && p.g === 1 && p.y < 0.4 && length(p.x - q.x, p.z - q.z) < PLACE_R);
    if (at >= 0 && p.bag < BAG && p.slide === 0) {
      if (p.spot !== at) { p.spot = at; p.busy = 0; }
      p.busy += 1;
      if (p.busy >= T(PLACES[at]!.secs)) {
        const n = Math.min(PLACES[at]!.worth, BAG - p.bag);
        p.bag += n; p.busy = 0; p.spot = -1; s.empty[at] = TIME.refill; s.bell[at] = TIME.alarm;
        say(s, 'alarm', i, PLACES[at]!.x, PLACES[at]!.z, at);
      } else if (p.vx === 0 && p.vz === 0) p.m = M.take;
    } else if (p.spot !== JEWEL || !s.drops.some((d) => d[4] === JEWEL && length(p.x - d[1], p.z - d[2]) < REACH.take)) { p.spot = -1; p.busy = 0; }
    // into the truck, one after the other
    if (p.toss === 0 && (p.bag > 0 || p.gem) && p.y < 0.9 && beside(s.van, p.x, p.z) < TRUCK.throws) {
      const n = (p.gem ? GEM_WORTH : 1) * (last ? 2 : 1);
      if (p.gem) p.gem = 0; else p.bag -= 1;
      const owed = Math.min(n, s.debt);
      s.debt -= owed; s.loot[s.half - 1]! += n - owed; p.gold += n; p.toss = TRUCK.gap;
      say(s, n > owed ? 'home' : 'owed', i, p.x, p.z, n > owed ? n - owed : n, p.y);
    }
    // the cage
    if (s.men.some((q) => q.jail > 0) && length(p.x - JAIL_DOOR.x, p.z - JAIL_DOOR.z) < JAIL_DOOR.r && p.y < 0.5) {
      p.save += 1;
      if (p.save >= TIME.free) {
        let n = 0;
        for (const q of s.men) if (q.jail > 0) { release(s, q, n); n += 1; }
        p.freed += n; p.save = 0;
        say(s, 'free', i, p.x, p.z, n);
      }
    } else p.save = 0;
  });

  // dives
  s.men.forEach((q, by) => {
    if (q.side !== 1 || q.dive === 0) return;
    let near = 9;
    let prey = -1;
    s.men.forEach((p, i) => {
      if (p.side !== 0 || !loose(p) || Math.abs(p.y - q.y) > REACH.tall) return;
      const d = length(p.x - q.x, p.z - q.z);
      if (d < (p.slide > 0 ? REACH.slide : REACH.dive) && d < near && clear(q.x, q.z, q.y, p.x, p.z, p.y)) { near = d; prey = i; }
    });
    if (prey >= 0) catchOne(s, by, prey);
  });
  if (s.ph === 'play' && s.extras && s.half < 3 && s.gem === 0 && s.t <= s.play * (1 - TIME.gem)) { s.gem = 1; lay(s, GEM.x, GEM.z, 0, JEWEL); say(s, 'gemhere', -1, GEM.x, GEM.z); }
  if (s.ph === 'play' && s.half < 3 && s.t === TIME.last) say(s, 'last', -1, 0, 0);
  if (s.half === 3 && s.loot[2]! > 0) { close(s); return; }
  if (!s.men.every((p) => p.side !== 0 || p.jail > 0 || away(p))) return;
  // the whole gang behind bars: the police take back a part of the gold and it begins anew; in the last round that is the end
  if (s.half === 3) { close(s); return; }
  const back = Math.min(SEIZED, s.loot[s.half - 1]!);
  s.loot[s.half - 1]! -= back;
  s.debt += SEIZED - back;
  s.gangs[s.half - 1]! += 1;
  s.men.filter((p) => p.side === 0 && !away(p)).forEach((p, n) => { release(s, p, n); p.rush = 0; });
  say(s, 'gang', -1, JAIL_DOOR.x, JAIL_DOOR.z, back);
}

/** Under the street, where nobody is. */
const GONE = -60;
const away = (p: { y: number }): boolean => p.y === GONE;
/** Somebody leaves the match: the gold in the sack stays on the ground, and neither side has to do with them any more. */
function quit(s: State, seat: number): void {
  const p = s.men[seat]!;
  noteQuit(s, seat);
  if (s.ph === 'play') scatter(s, p);
  vanish(p);
}
const vanish = (p: Person): void => { Object.assign(p, { x: 900, z: 900, y: GONE, vx: 0, vz: 0, vy: 0, m: 0, g: 1, dive: 0, down: 0, slide: 0, rush: 0, wire: -1, hole: 0, held: 0, jail: 0, bag: 0, gem: 0, spot: -1, busy: 0, save: 0, near: 0, choke: 0, mark: 0, slow: 0 }); };

/** The truck drives on; a policeman who stays at it too long hears the horn, then comes the gas. */
function truck(s: State): void {
  const v = s.van;
  roll(v);
  const [x, z] = placeOf(v.at);
  v.fog = down(v.fog); v.rest = down(v.rest);
  let ripe = false;
  const close: Person[] = [];
  for (const p of s.men) {
    p.choke = down(p.choke);
    if (p.side !== 1 || away(p)) continue;
    const at = p.y < TRUCK.tall && length(p.x - x, p.z - z) < TRUCK.guard;
    p.near = at ? Math.min(TRUCK.warn, p.near + 1) : Math.max(0, p.near - 2);
    if (p.near >= TRUCK.warn) ripe = true;
    if (at) close.push(p);
  }
  if (v.horn > 0) {
    v.horn -= 1;
    if (v.horn === 0) { v.fog = TRUCK.fog; v.rest = TRUCK.again; for (const p of close) { p.choke = TRUCK.choke; p.near = 0; } say(s, 'gas', -1, x, z, close.length); }
  } else if (ripe && v.rest === 0) { v.horn = TRUCK.horn; say(s, 'horn', -1, x, z); }
  if (v.fog > 0) for (const p of close) p.choke = Math.max(p.choke, TRUCK.cough);
}

function setOut(s: State): void {
  let [h, c] = [0, 0];
  for (const [i, p] of s.men.entries()) {
    const [x, z] = p.side === 0 ? START.thieves[h++ % 4]! : START.cops[c++ % 4]!;
    Object.assign(p, { x, z, y: 0, vx: 0, vz: 0, vy: 0, r: p.side === 0 ? 1.5708 : -1.5708, m: 0, g: 1, off: 0, wind: TIME.breath, dive: 0, down: 0, slide: 0, land: 0, rush: 0, cm: 0, spent: 0, wire: -1, at: 0, hole: 0, to: 0, ch: 0, held: 0, jail: 0, bag: 0, slow: 0, safe: 0, mark: 0, cs: 0, gem: 0, spot: -1, busy: 0, save: 0, camp: 0, near: 0, choke: 0, toss: 0, hide: 0 });
    if (hasQuit(s, i)) vanish(p);
  }
  s.empty = PLACES.map(() => 0); s.bell = PLACES.map(() => 0); s.fizz = FIZZ.map(() => 0);
  s.drops = []; s.clouds = []; s.gem = 0; s.debt = 0; s.van = park(s.half === 3 ? 0 : s.bay);
  s.thieves[s.half - 1] = s.men.flatMap((p, i) => (p.side === 0 ? [i] : []));
  s.loot[s.half - 1] = 0; s.gangs[s.half - 1] = 0;
  if (s.half === 3) { s.gem = 2; lay(s, GEM.x, GEM.z, 0, JEWEL); }
}
function close(s: State): void {
  for (const p of s.men) { p.dive = p.slide = p.down = 0; if (p.held > 0) { p.held = 0; p.jail = TIME.jail; p.x = 30; p.z = 5.4; p.y = 0; p.g = 1; } }
  const [a = 0, b = 0] = s.loot;
  const ends = s.half === 3 || (s.half === 2 && a !== b);
  s.ph = ends ? 'end' : 'swap';
  s.t = ends ? TIME.end : TIME.swap;
  if (ends) {
    const first = s.thieves[0]!;
    const other = s.men.flatMap((_, i) => (first.includes(i) ? [] : [i]));
    if (s.half === 2) s.won = a > b ? first : other;
    else { const out = s.thieves[2]!; s.won = s.loot[2]! > 0 ? out : s.men.flatMap((_, i) => (out.includes(i) ? [] : [i])); }
  }
  say(s, 'half', -1, 0, 0, s.loot[s.half - 1]!);
}

const REST: Input = [0, 0, 0];
const quiet = (s: { ph: Phase }, side: 0 | 1): boolean => (s.ph === 'head' ? side === 1 : s.ph !== 'play');
/** How long somebody waits by the wall of the cage does not matter once the half is over. */
export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  const was = s.men.map((p) => p.b);
  const wet = AIRS[s.air] === 'rain';
  const prey = s.men.flatMap((p) => (p.side === 0 && loose(p) ? [[p.x, p.z, p.y] as const] : []));
  s.men.forEach((p, i) => {
    if (away(p)) return;
    const input = inputs[i] ?? REST;
    drive(p, input, quiet(s, p.side), wet, prey, s.van);
    p.b = input[2] ?? 0;
  });
  if (s.ph === 'over') return;
  s.t -= 1;
  if (s.ph === 'play' || s.ph === 'head') { rules(s, inputs, was); if (s.ph !== 'play' && s.ph !== 'head') return; }
  if (s.t > 0) return;
  if (s.ph === 'meet') { s.ph = 'head'; s.t = s.half === 3 ? 1 : TIME.head; say(s, 'go', -1, 0, 0); return; }
  if (s.ph === 'head') { s.ph = 'play'; s.t = s.half === 3 ? TIME.extra : s.play; say(s, 'open', -1, 0, 0); return; }
  if (s.ph === 'play') { close(s); return; }
  if (s.ph === 'swap') {
    s.half += 1;
    // the last round is drawn by lot
    const turn = s.half === 2 || draw(s) < 0.5;
    if (turn) for (const p of s.men) p.side = p.side === 0 ? 1 : 0;
    setOut(s);
    s.ph = 'meet'; s.t = TIME.meet;
    return;
  }
  s.ph = 'over';
  say(s, 'over', -1, 0, 0);
}

export function create(settings: ArenaSettings, seats: number, seed: number, people = 1): State {
  const s: State = {
    people, k: 0, rng: seed >>> 0, ph: 'meet', t: TIME.meet, play: T(clamp(Number(settings.minutes) || 3, 1, 6) * 60), half: 1, day: 0, air: 0, extras: settings.extras === 'off' ? 0 : 1,
    men: [], empty: [], bell: [], fizz: [], drops: [], ids: 0, clouds: [], gem: 0, loot: [], thieves: [], gangs: [], won: [], ev: [], van: park(0), bay: 0, debt: 0,
  };
  const from = draw(s);
  Object.assign(s, skyOf(settings, typeof settings.match === 'string' ? settings.match : String(from)));
  // people play against each other (one here, one there) or together; the computer fills up
  const first: 0 | 1 = settings.wish === 'thief' ? 0 : settings.wish === 'cop' ? 1 : draw(s) < 0.5 ? 0 : 1;
  // two groups: each stays together, and chance says who begins as the thieves
  const plan = crewPlan(settings, people);
  const sides: (0 | 1)[] = plan ? plan.map((x) => (x === first ? 0 : 1)) : [];
  const room = [SIDE, SIDE];
  for (let i = sides.length; i < seats; i += 1) {
    let side = (i < people && settings.sides === 'together' ? first : (first + i) % 2) as 0 | 1;
    if (room[side] === 0) side = side === 0 ? 1 : 0;
    room[side]! -= 1;
    sides.push(side);
  }
  for (let i = 0; i < seats; i += 1) s.men.push({ side: sides[i]!, b: 0, gold: 0, caught: 0, freed: 0, back: 0, jails: 0, mancaught: 0, manjails: 0 } as Person);
  s.bay = draw(s) < 0.5 ? 0 : 1;
  setOut(s);
  return s;
}

const share = (p: Person): number => (p.jail > 0 ? Math.ceil(p.jail / HZ) : p.busy > 0 ? Math.min(20, Math.floor((p.busy / (p.spot === JEWEL ? TIME.gemSecs : T(PLACES[Math.max(0, p.spot)]?.secs ?? 2))) * 20)) : p.save > 0 ? Math.min(20, Math.floor((p.save / TIME.free) * 20)) : 0);
export function view(s: State, seat: number): View {
  const me = s.men[seat];
  return {
    k: s.k, me: seat, ph: s.ph, t: s.t, half: s.half, day: s.day, air: s.air,
    men: s.men.map((p) => ({
      x: p.x, z: p.z, y: p.y, r: p.r, m: p.m, n: p.bag + (p.gem ? 1 : 0), w: share(p),
      f: (p.safe > 0 ? FLAG.safe : 0) | (p.rush > 0 ? FLAG.rush : 0) | (p.mark > 0 ? FLAG.marked : 0) | (p.jail > 0 ? FLAG.jail : 0) | (p.slow ? FLAG.slow : 0) | (p.gem ? FLAG.gem : 0),
    })),
    side: s.men.map((p) => p.side),
    own: me ? {
      x: me.x, z: me.z, y: me.y, vx: me.vx, vz: me.vz, vy: me.vy, r: me.r, m: me.m, side: me.side, g: me.g, off: me.off, wind: me.wind, dive: me.dive, down: me.down, slide: me.slide, land: me.land, rush: me.rush, cm: me.cm, spent: me.spent,
      wire: me.wire, at: me.at, hole: me.hole, to: me.to, ch: me.ch, held: me.held, jail: me.jail, bag: me.bag, slow: me.slow, b: me.b, safe: me.safe, cs: me.cs, busy: me.busy, save: me.save, spot: me.spot, camp: me.camp, gem: me.gem, near: me.near, hide: me.hide,
    } : null,
    places: s.empty.map((v, i) => (s.half === 3 || v > 0 ? 0 : 1) + (s.bell[i]! > 0 ? 2 : 0)), fizz: s.extras ? s.fizz.map((v) => (v > 0 ? 0 : 1)) : [],
    drops: s.drops.map((d) => [...d.slice(0, 5), d[5] < 90 ? 1 : 9] as unknown as Drop), clouds: s.clouds.map(([x, z, y, left]) => [x, z, y, left > 20 ? 9 : 1]), gem: s.gem,
    van: { ...s.van, at: Math.round(s.van.at * 1000) / 1000 }, debt: s.debt,
    loot: s.loot, gangs: s.gangs, won: s.won, ev: s.ev,
  };
}

export const copsrobbersSim: PartySim<State, View> = {
  id: 'copsrobbers',
  seats: (settings, people) => crewPlan(settings, people)?.length ?? SEATS,
  create,
  rest: REST,
  rows: ['drops'],
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 3 || !raw.every((v) => Number.isInteger(v))) return null;
    const [x, z, b] = raw as [number, number, number];
    return Math.abs(x) > 100 || Math.abs(z) > 100 || b < 0 || b > BUTTONS ? null : [x, z, b];
  },
  step,
  bot: (s, seat, level: BotLevel, memory, rand) => botInput(s, seat, level, memory, rand),
  view,
  predict(v, input) {
    if (v.own) {
      const prey = v.men.flatMap((m, i) => (v.side[i] === 0 && !(m.f & (FLAG.jail | FLAG.safe)) && m.m !== M.held && m.m !== M.hole ? [[m.x, m.z, m.y] as const] : []));
      drive(v.own, input, quiet(v, v.own.side), AIRS[v.air] === 'rain', prey, v.van);
      v.own.b = input[2] ?? 0;
    }
    if (v.ph === 'play' || v.ph === 'head') roll(v.van);
    v.k += 1;
  },
  places: (v) => v.men.map((m, i) => (i === v.me && v.own ? [v.own.x, v.own.z, v.own.r, v.own.y] : [m.x, m.z, m.r, m.y])),
  jump: 2.2,
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => s.men[seat]!.side,
  award(s, side) { s.ph = 'over'; s.won = s.men.flatMap((p, i) => (p.side === side ? [i] : [])); },
  // only the own side hears what it plans
  talk: (s, players) => (s.ph === 'end' || s.ph === 'over' ? openTalk(players) : inTeams(players, (_, i) => s.men[i]!.side)),
  result(s) {
    const score = s.men.map((p, i) => p.gold * POINTS.gold + p.caught * POINTS.caught + p.freed * POINTS.freed + p.back * POINTS.back + (s.won.includes(i) ? POINTS.win : 0));
    return {
      score, side: s.won, won: s.won.length > 0 ? s.won.reduce((a, b) => (score[b]! > score[a]! ? b : a)) : -1,
      stats: { gold: s.men.map((p) => p.gold), caught: s.men.map((p) => p.caught), freed: s.men.map((p) => p.freed), jails: s.men.map((p) => p.jails), mancaught: s.men.map((p) => p.mancaught), manjails: s.men.map((p) => p.manjails), first: s.men.map((_, i) => (s.thieves[0]?.includes(i) ? 0 : 1)), loot: s.men.map((_, i) => (s.thieves[0]?.includes(i) ? s.loot[0] : s.loot[1]) ?? 0) },
    };
  },
};
