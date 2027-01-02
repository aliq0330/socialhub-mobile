import { hasQuit, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import { draw, type ArenaSettings, type BotLevel, type Input } from '../../../kit/arena/types.ts';
import { clamp, heading, length } from '../../../kit/physics/num.ts';

import { botInput } from './bot.ts';
import { newGame, run, touch, type Game } from './jobs.ts';
import { placeIn, worldAt } from './places.ts';
import type { Spot, World } from './world.ts';
import { ALL, OPEN, SILENT, talkOf } from '../../../../voice/public.ts';

/**
 * Gemideki Hain: the crew keeps a ship flying, one or two of them freeze the others. Whoever finds somebody frozen calls everybody to the table; there the
 * crew decides who leaves in an escape pod. Three of the crew have a trade of their own, and the traitor knows a few tricks besides breaking things. A phone is only told who its player can see, and never who the traitor is.
 */
export const HZ = 30;
const DT = 1 / HZ;
export const MOST = 8;
const T = (seconds: number): number => Math.round(seconds * HZ);
/** `use` holds a valve or fills the tank; everything else is said with a word (the fourth number of an input). */
export const BTN = { use: 1 } as const;
export const SPEED = { walk: 3.1, ghost: 4.4, /** Parts of the usual speed. */ cold: 0.66, wet: 0.5 } as const;
export const REACH = { use: 1.0, table: 2.4, freeze: 1.5, report: 2.6, vent: 0.75, seal: 1.2, eye: 1.9 } as const;
export const SIGHT: Readonly<Record<string, number>> = { near: 5, normal: 6.5, far: 8.5 };
export const SIGHT_DARK = 2.4;
const SNOW = 0.78;
export const COLD: Readonly<Record<string, number>> = { fast: 16, normal: 25, slow: 34 };
export const TIME = {
  intro: T(6), first: T(15), vote: T(25), count: T(4.5), eject: T(7), end: T(4), melt: T(42), doors: T(9), drift: T(14), sabotage: T(24), sabotageFirst: T(16), call: T(16), freeze: T(0.5), valves: T(1.2), lateVote: T(4),
  /** Tricks of the traitor: an alarm that is none, a moment without light; the wait after one of them. */
  cry: T(2.5), fake: T(14), blink: T(6), trick: T(15),
  /** A shaft stays locked; the mechanic's and the watcher's wait. */
  seal: T(30), sealWait: T(22), eyeWait: T(10),
  /** Cold sets in after this, and is gone three times as fast inside; how long a footprint stays. */
  chill: T(12), print: T(45),
  /** A crossing of the submarine: how long all are dry, how long the warning is, how long the water stays. */
  dry: T(26), warn: T(5), flood: T(14),
  /** Everything together never takes longer than the playing time and this. */
  spare: T(720),
} as const;
export const POINTS = { job: 20, vote: 40, stay: 60, find: 30, freeze: 60, win: 500 } as const;

/** The wait between two freezings, by how many of the crew there are for each traitor (measured: `docs/STARSHIP.md`, balance). */
export const pace = (crew: number, bad: number): number => clamp(3.8 - (crew / Math.max(1, bad)) * 0.54, 0.56, 2.1);

/** Words of an input. */
export const SAY = {
  none: 0, alarm: 1, close: 2, open: 3, freeze: 4, report: 5, vent: 6, skip: 7,
  vote: 10, lights: 20, melt: 21, drift: 22, doors: 24, crawl: 40, mimic: 60, seal: 81, eye: 82, fake: 83, blink: 84, touch: 100, talk: 512,
} as const;
/** What can be said at the table. `talk` + kind * 128 + seat * 16 + room. */
export const TALK = ['suspect', 'trust', 'was', 'saw', 'together', 'unsure', 'skip', 'traitorSeen', 'cold'] as const;
/** One number of `cold` is this many seconds. */
export const COLD_STEP = 5;
/** The trades of the crew; the order is the number sent over the line (0 = none). */
export const SKILLS = ['none', 'mechanic', 'nurse', 'watcher'] as const;
export type Talk = (typeof TALK)[number];
export const talkWord = (kind: Talk, seat = 0, room = 0): number => SAY.talk + TALK.indexOf(kind) * 128 + seat * 16 + room;
const MOST_WORD = SAY.talk + TALK.length * 128;
/** A word is sent with a number that changes, so that the same word can be said twice. */
export const wordOf = (word: number, turn: number): number => word * 4 + (turn & 3);

export interface Man {
  x: number; z: number; vx: number; vz: number; r: number;
  m: 0 | 1;
  /** Frozen or gone: flies through everything, seen by nobody alive. */
  ghost: 0 | 1;
  /** In the air shaft with this number, -1 = not. */
  vent: number;
  /** Steps without moving: just froze somebody. */
  stiff: number;
  /** Steps in the open without a roof: who is cold walks slowly. */
  chill: number;
  b: number;
}
interface Person extends Man {
  role: 0 | 1;
  /** 0 = on board, 1 = frozen, 2 = left in a pod. */
  out: 0 | 1 | 2;
  /** The figure of ice that is left, until the next meeting. */
  ice: { x: number; z: number; r: number; k: number } | null;
  jobs: { at: number; done: 0 | 1 }[];
  /** The job, panel or monitor in use: index of `JOBS`, 100 = lights, 101 / 102 = valves, 110 = monitor; -1 = none. */
  at: number;
  game: Game | null;
  cold: number; sab: number;
  /** The trade, steps until it can be used again; the door the watcher looks at (-1 = none) and who went through: step, seat. */
  skill: 0 | 1 | 2 | 3; tool: number;
  eye: number; passed: [number, number][];
  /** When and where everybody else was seen last: step, room. */
  saw: ([number, number] | null)[];
  calls: number;
  /** -2 = has not voted, -1 = nobody. */
  vote: number;
  word: number;
  froze: number; good: number; bad: number; found: number;
}
export type Phase = 'intro' | 'play' | 'talk' | 'vote' | 'count' | 'eject' | 'end' | 'over';
export type Happened = readonly [k: number, kind: string, seat: number, x: number, z: number, n: number];
/** Said at the table: step, by, what, about whom, where. */
export type Said = readonly [k: number, by: number, kind: number, seat: number, room: number];

export interface State extends Quits {
  k: number; rng: number;
  /** Number of the place (`places.ts`). */
  at: number;
  ph: Phase; t: number; left: number; hard: number;
  men: Person[];
  sight: number; cold: number; talk: number; reveal: 0 | 1; perJob: number;
  /** Bits of the locked doors, and when they open. */
  shut: number; shutTill: number;
  /** Switches of the lights still off, as bits; 0 = light. */
  dark: number;
  /** Steps until the reactor melts; 0 = all is well. How long both valves have been held. */
  melt: number; held: number;
  drift: number;
  /** The alarm is a trick; steps without light; until when each shaft is locked. */
  cry: { k: number; room: number } | null;
  fake: 0 | 1; blink: number; sealed: number[];
  /** The crossing that is flooded (1..), 0 = none, and the steps left of water, warning (negative number: not shut yet) or dry floor. */
  flood: number; floodT: number; wet: 0 | 1;
  /** Footprints in the snow: where, which way, when. */
  prints: [number, number, number, number][];
  callIn: number;
  /** Step at which everybody was called last. */
  metAt: number;
  /** Why everybody was called: who called, who was found (-1 = the alarm). */
  meet: { by: number; found: number; room: number; /** Seconds since it happened; only the nurse is told. */ ago: number } | null;
  said: Said[];
  /** Who leaves: -1 = nobody. */
  leaves: number;
  tally: number[];
  won: 0 | 1 | -1; why: string;
  /** With who saw it, as bits of the seats. */
  ev: { e: Happened; by: number }[];
}

export interface SeenMan { x: number; z: number; r: number; m: 0 | 1; /** FLAG bits. */ f: number }
export const FLAG = { ghost: 1, busy: 2, scan: 4, vent: 8 } as const;
export interface View {
  k: number; at: number; me: number; ph: Phase; t: number; left: number;
  men: (SeenMan | null)[];
  /** 0 = as far as I know on board, 1 = known to be frozen, 2 = gone. */
  out: number[];
  ice: { seat: number; x: number; z: number; r: number }[];
  own: (Man & { role: 0 | 1; out: 0 | 1 | 2; at: number; cold: number; sab: number; calls: number; vote: number; skill: number; tool: number; eye: number; passed: [number, number][] }) | null;
  /** The other traitors, for a traitor; everybody's side at the end. */
  mates: number[];
  sides: number[] | null;
  jobs: { at: number; done: 0 | 1 }[];
  game: Game | null;
  /** All jobs of the crew, 0..100. */
  bar: number;
  sight: number; shut: number; dark: number; melt: number; drift: number; callIn: number;
  valves: number;
  /** People by room, for who stands at the monitor. */
  crowd: number[] | null;
  blink: number;
  /** Bits of the locked shafts. */
  sealed: number;
  flood: number; wet: number;
  prints: (readonly [number, number, number, number])[];
  /** At the table: how many seconds ago I saw everybody last, and where. */
  saw: ([number, number] | null)[] | null;
  /** Only for the traitor: the alarm is a trick. */
  fake: number;
  meet: State['meet']; said: Said[]; voted: number; votes: number[] | null; leaves: number; tally: number[]; reveal: number;
  won: 0 | 1 | -1; why: string;
  ev: Happened[];
}

const down = (v: number): number => (v > 0 ? v - 1 : 0);
const apart = (a: { x: number; z: number }, b: { x: number; z: number }): number => length(a.x - b.x, a.z - b.z);
const wrap = (a: number): number => { let v = a; while (v > 3.141592653589793) v -= 6.283185307179586; while (v < -3.141592653589793) v += 6.283185307179586; return v; };

/** One step of one body: the same on the server and, ahead of it, on its own phone. */
export function drive(w: World, p: Man, i: Input, held: boolean, drift: boolean, shut: number, flood = 0): void {
  p.b = i[2]! & 1;
  p.stiff = down(p.stiff);
  if (!held && w.open && !p.ghost) p.chill = p.vent < 0 && w.inOpen(p.x, p.z) ? Math.min(TIME.chill * 2, p.chill + 1) : Math.max(0, p.chill - 3);
  if (held || p.vent >= 0 || p.stiff > 0) { p.vx = 0; p.vz = 0; p.m = 0; return; }
  let dx = i[0]! / 100;
  let dz = i[1]! / 100;
  const len = length(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  const push = Math.min(1, len);
  const speed = p.ghost ? SPEED.ghost : SPEED.walk * (p.chill > TIME.chill ? SPEED.cold : 1) * (flood > 0 && w.inFlood(flood, p.x, p.z) ? SPEED.wet : 1);
  // without gravity one starts and stops slowly
  const k = drift && !p.ghost ? 0.045 : 0.36;
  p.vx += (dx * speed - p.vx) * k;
  p.vz += (dz * speed - p.vz) * k;
  p.m = push < 0.08 ? 0 : 1;
  if (p.m === 0 && length(p.vx, p.vz) < 0.05) { p.vx = 0; p.vz = 0; }
  if (p.m === 1) p.r = wrap(p.r + clamp(wrap(heading(dx, dz) - p.r), -0.4, 0.4));
  p.x += p.vx * DT;
  p.z += p.vz * DT;
  if (p.ghost) { p.x = clamp(p.x, 0.5, 35.5); p.z = clamp(p.z, 0.5, 22.5); } else w.settle(p, shut);
}

/** Doors nobody gets through: locked by the traitor, or a crossing under water. */
export const shutOf = (s: State): number => { const f = s.wet ? worldAt(s.at).floods?.[s.flood - 1] : undefined; return f ? f.doors.reduce((n, d) => n | (1 << d), s.shut) : s.shut; };

const say = (s: State, kind: string, seat: number, x: number, z: number, n = 0): void => {
  // what somebody does with their own hands only they are told; the rest also those who see it
  const own = kind === 'job' || kind === 'seal' || kind === 'eye';
  const hidden = own || kind === 'freeze' || kind === 'vent';
  let by = -1;
  if (hidden) { by = 0; s.men.forEach((p, i) => { if (i === seat || (kind === 'freeze' && i === n) || p.out !== 0 || (!own && canSee(s, p, x, z))) by |= 1 << i; }); }
  s.ev.push({ e: [s.k, kind, seat, Math.round(x * 100) / 100, Math.round(z * 100) / 100, n], by });
  if (s.ev.length > 14) s.ev.splice(0, s.ev.length - 14);
};
const alive = (s: State): Person[] => s.men.filter((p) => p.out === 0);
const nearSpot = (p: Man, a: Spot, reach: number = REACH.use): boolean => length(p.x - a.x, p.z - a.z) <= reach;

export const PANEL = { lights: 100, valve: 101, monitor: 110 } as const;
export const spotOf = (w: World, at: number): Spot | null => (at === PANEL.lights ? w.light : at === PANEL.valve || at === PANEL.valve + 1 ? w.valves[at - PANEL.valve]! : at === PANEL.monitor ? w.monitor : (w.jobs[at] ?? null));

/** What this player could use from here, the nearest first; what the round button on the screen does. */
export function usable(w: World, p: Man, jobs: readonly { at: number; done: 0 | 1 }[], world: { dark: number; melt: number }, role: number, out: number): number {
  let best = -1;
  let far = 1e9;
  const see = (at: number) => { const a = spotOf(w, at)!; const d = length(p.x - a.x, p.z - a.z); if (d <= REACH.use && d < far) { far = d; best = at; } };
  if (out === 0) {
    if (world.melt > 0) { see(PANEL.valve); see(PANEL.valve + 1); if (best >= 0) return best; }
    if (world.dark > 0) { see(PANEL.lights); if (best >= 0) return best; }
    see(PANEL.monitor);
  }
  // a traitor only pretends: the same places, and nothing gets done
  for (const j of jobs) if (!j.done || role === 1) see(j.at);
  return best;
}
export const ventNear = (w: World, p: { x: number; z: number }, reach: number = REACH.vent): number => w.vents.findIndex((v) => length(p.x - v.x, p.z - v.z) <= reach);
export const ventsFrom = (w: World, at: number): number[] => { const v = w.vents[at]; return v ? w.vents.map((_, i) => i).filter((i) => i !== at && w.vents[i]!.net === v.net) : []; };
/** The door the watcher could look at from here. */
export function doorNear(w: World, p: { x: number; z: number }): number {
  let best = -1;
  let far: number = REACH.eye;
  w.doors.forEach((d, i) => { const m = (d.from + d.to) / 2; const l = d.across ? length(p.x - m, p.z - d.at) : length(p.x - d.at, p.z - m); if (l < far) { far = l; best = i; } });
  return best;
}
const sealedNow = (s: State, vent: number): boolean => (s.sealed[vent] ?? 0) > s.k;

/** Snow in the air takes some of the sight from everybody. */
const sightOf = (s: State, p: Person): number => (p.role === 1 ? Math.max(s.sight, 7.5) : s.dark > 0 || s.blink > 0 ? SIGHT_DARK : s.sight) * (worldAt(s.at).inOpen(p.x, p.z) ? SNOW : 1);
export function canSee(s: State, p: Person, x: number, z: number): boolean {
  return length(p.x - x, p.z - z) <= sightOf(s, p) && worldAt(s.at).clearLine(p.x, p.z, x, z, shutOf(s));
}

function toTable(s: State, by: number, found: number): void {
  const w = worldAt(s.at);
  const here = found >= 0 ? s.men[found]!.ice : null;
  s.meet = { by, found, room: here ? w.roomAt(here.x, here.z) : -1, ago: here ? Math.round((s.k - here.k) / HZ) : 0 };
  const n = s.men.length;
  s.men.forEach((p, i) => {
    Object.assign(p, w.seatAt(i, n), { vx: 0, vz: 0, m: 0, vent: -1, at: -1, game: null, stiff: 0, vote: -2 });
      p.ice = null;
  });
  s.metAt = s.k;
  Object.assign(s, { ph: 'talk', t: s.talk, said: [], shut: 0, shutTill: 0, melt: 0, held: 0, drift: 0, dark: 0, fake: 0, blink: 0, prints: [], flood: 0, wet: 0, floodT: TIME.dry, leaves: -1, tally: [] });
  say(s, found >= 0 ? 'found' : 'alarm', by, w.table.x, w.table.z, found);
}

function back(s: State): void {
  s.ph = 'play';
  s.t = 0;
  s.meet = null;
  s.callIn = TIME.call;
  for (const p of s.men) { p.cold = Math.max(TIME.first >> 1, Math.round(s.cold * 0.6)); p.sab = TIME.sabotageFirst; p.vote = -2; p.chill = 0; }
  const { table } = worldAt(s.at);
  say(s, 'back', -1, table.x, table.z);
}

function end(s: State, won: 0 | 1, why: string): void {
  s.ph = 'end';
  s.t = TIME.end;
  s.won = won;
  s.why = why;
  say(s, 'won', -1, 0, 0, won);
}

function judge(s: State): boolean {
  const crew = alive(s).filter((p) => p.role === 0).length;
  const bad = alive(s).length - crew;
  if (bad === 0) { end(s, 0, 'found'); return true; }
  if (bad >= crew) { end(s, 1, 'frozen'); return true; }
  if (progress(s) >= 100) { end(s, 0, 'jobs'); return true; }
  return false;
}
/** Somebody leaves the match: gone like in a pod, without a block of ice, and their jobs are nobody's any more. */
function quit(s: State, seat: number): void {
  const p = s.men[seat]!;
  noteQuit(s, seat);
  Object.assign(p, { out: 2, ghost: 1, ice: null, jobs: [], at: -1, game: null, vent: -1, vote: -2, vx: 0, vz: 0, m: 0, b: 0 });
  // a vote against them is a vote for nobody
  for (const q of s.men) if (q.vote === seat) q.vote = -1;
  if (s.ph === 'end' || s.ph === 'over') return;
  judge(s);
  // the last traitor was not found: they went
  if (p.role === 1 && s.won === 0) s.why = 'left';
}
function progress(s: State): number {
  let all = 0;
  let done = 0;
  for (const p of s.men) if (p.role === 0) for (const j of p.jobs) { all += 1; done += j.done; }
  return all > 0 ? Math.floor((done / all) * 100) : 0;
}

/** A word: a button that was tapped once. */
function hear(s: State, n: number, word: number): void {
  const p = s.men[n]!;
  const w = worldAt(s.at);
  const shut = shutOf(s);
  const playing = s.ph === 'play';
  if (s.ph === 'talk' || s.ph === 'vote') {
    if (p.out !== 0) return;
    if (word >= SAY.talk) {
      const t = word - SAY.talk;
      const [kind, seat, room] = [t >> 7, (t >> 4) & 7, t & 15];
      // no more than one sentence a second and a half
      if (seat < s.men.length && (room < w.ids.length || TALK[kind] === 'cold') && !s.said.some((q) => q[1] === n && s.k - q[0] < 45)) { s.said.push([s.k, n, kind, seat, room]); if (s.said.length > 40) s.said.shift(); }
    } else if (s.ph === 'vote' && p.vote === -2 && s.t > 0) {
      const to = word === SAY.skip ? -1 : word >= SAY.vote && word < SAY.vote + s.men.length ? word - SAY.vote : -9;
      if (to === -9 || (to >= 0 && s.men[to]!.out !== 0)) return;
      p.vote = to;
      say(s, 'voted', n, 0, 0);
    }
    return;
  }
  if (!playing) return;
  if (word === SAY.close) { p.at = -1; p.game = null; return; }
  if (word >= SAY.touch && word < SAY.talk) {
    if (p.at === PANEL.lights && s.dark > 0) {
      const bit = 1 << (word - SAY.touch);
      if (bit < 32) s.dark ^= bit;
      if (s.dark === 0) { say(s, 'lit', n, p.x, p.z); for (const q of s.men) if (q.at === PANEL.lights) q.at = -1; }
    } else if (p.game) touch(p.game, word - SAY.touch, s.k);
    return;
  }
  if (word === SAY.open) {
    const at = usable(w, p, p.jobs, s, p.role, p.out);
    if (at < 0 || p.at === at || p.vent >= 0) return;
    p.at = at;
    p.game = p.role === 0 && w.jobs[at] ? newGame(w.jobs[at]!.kind, s.k, () => draw(s)) : null;
    p.vx = 0; p.vz = 0;
    return;
  }
  if (p.out !== 0) return;
  if (word === SAY.alarm) {
    if (p.calls > 0 && s.callIn === 0 && s.melt === 0 && s.dark === 0 && length(p.x - w.table.x, p.z - w.table.z) <= REACH.table) { p.calls -= 1; toTable(s, n, -1); }
  } else if (word === SAY.report) {
    let best = -1;
    let far: number = REACH.report;
    s.men.forEach((q, i) => { if (q.ice) { const d = apart(p, q.ice); if (d < far && w.clearLine(p.x, p.z, q.ice.x, q.ice.z, shut)) { far = d; best = i; } } });
    if (best >= 0 && p.vent < 0) { p.found += 1; toTable(s, n, best); }
  } else if (p.role === 1) {
    if (word === SAY.freeze && p.cold === 0 && p.vent < 0) {
      let best = -1;
      let far: number = REACH.freeze;
      s.men.forEach((q, i) => { if (q.role === 0 && q.out === 0) { const d = apart(p, q); if (d < far && w.clearLine(p.x, p.z, q.x, q.z, shut)) { far = d; best = i; } } });
      if (best < 0) return;
      const q = s.men[best]!;
      q.out = 1;
      q.ice = { x: q.x, z: q.z, r: q.r, k: s.k };
      Object.assign(q, { ghost: 1, at: -1, game: null, vent: -1 });
      p.r = heading(q.x - p.x, q.z - p.z);
      p.stiff = TIME.freeze;
      p.cold = s.cold;
      p.froze += 1;
      p.at = -1;
      say(s, 'freeze', n, q.x, q.z, best);
      // now and then a cry is heard: a cry alone proves nothing, and neither does silence
      if (draw(s) < 0.3) s.cry = { k: s.k + TIME.cry, room: w.roomAt(q.x, q.z) };
      judge(s);
    } else if (word === SAY.vent) {
      if (p.vent >= 0) { if (sealedNow(s, p.vent)) return; const v = w.vents[p.vent]!; p.x = v.x; p.z = v.z; p.vent = -1; say(s, 'vent', n, p.x, p.z); } else {
        const v = ventNear(w, p);
        if (v >= 0 && !sealedNow(s, v)) { say(s, 'vent', n, p.x, p.z); p.vent = v; p.at = -1; p.x = w.vents[v]!.x; p.z = w.vents[v]!.z; p.vx = 0; p.vz = 0; }
      }
    } else if (word >= SAY.crawl && word < SAY.crawl + w.vents.length) {
      const to = word - SAY.crawl;
      if (p.vent >= 0 && ventsFrom(w, p.vent).includes(to)) { p.vent = to; p.x = w.vents[to]!.x; p.z = w.vents[to]!.z; }
    } else if (word >= SAY.lights && word < SAY.crawl && p.sab === 0 && s.melt === 0 && s.dark === 0 && s.blink === 0) {
      if (word === SAY.lights) s.dark = 1 + Math.floor(draw(s) * 31);
      else if (word === SAY.melt) { s.melt = TIME.melt; s.held = 0; } else if (word === SAY.drift) s.drift = TIME.drift;
      else if (word >= SAY.doors && w.doorsOf(word - SAY.doors) !== 0) { s.shut = w.doorsOf(word - SAY.doors); s.shutTill = s.k + TIME.doors; } else return;
      for (const q of s.men) if (q.role === 1) q.sab = TIME.sabotage;
      say(s, 'sabotage', n, p.x, p.z, word);
    } else if ((word === SAY.fake || word === SAY.blink || (word >= SAY.mimic && word < SAY.mimic + w.ids.length)) && p.sab === 0 && s.melt === 0 && s.dark === 0 && s.blink === 0) {
      // the small tricks: an alarm nobody needs to answer, a moment of darkness, a cry from another room
      if (word === SAY.fake) { s.melt = TIME.fake; s.held = 0; s.fake = 1; say(s, 'sabotage', n, p.x, p.z, SAY.melt); }
      else if (word === SAY.blink) { s.blink = TIME.blink; say(s, 'blink', -1, 0, 0); }
      else say(s, 'cry', -1, 0, 0, word - SAY.mimic);
      for (const q of s.men) if (q.role === 1) q.sab = TIME.trick;
    }
  } else if (p.tool === 0) {
    if (word === SAY.seal && p.skill === 1) {
      const v = ventNear(w, p, REACH.seal);
      if (v >= 0 && !sealedNow(s, v)) { s.sealed[v] = s.k + TIME.seal; p.tool = TIME.sealWait; say(s, 'seal', n, w.vents[v]!.x, w.vents[v]!.z, v); }
    } else if (word === SAY.eye && p.skill === 3) {
      const d = doorNear(w, p);
      if (d >= 0) { p.eye = d; p.passed = []; p.tool = TIME.eyeWait; say(s, 'eye', n, p.x, p.z, d); }
    }
  }
}

/** Snow, water and what people notice without thinking about it. */
function around(s: State, before: readonly { x: number; z: number }[]): void {
  const w = worldAt(s.at);
  if (w.open) {
    if (s.prints.length && s.k - s.prints[0]![3] > TIME.print) s.prints.shift();
    if (s.k % 7 === 0) for (const p of s.men) if (!p.ghost && p.vent < 0 && p.m === 1 && w.inOpen(p.x, p.z)) { s.prints.push([Math.round(p.x * 100) / 100, Math.round(p.z * 100) / 100, Math.round(p.r * 100) / 100, s.k]); if (s.prints.length > 90) s.prints.shift(); }
  }
  if (w.floods) {
    s.floodT -= 1;
    if (s.floodT <= 0) {
      if (s.flood === 0) { s.flood = 1 + Math.floor(draw(s) * w.floods.length); s.floodT = TIME.warn; say(s, 'leak', -1, w.floods[s.flood - 1]!.x0 + 1, 11.5, s.flood); }
      else if (s.wet === 0) { s.wet = 1; s.floodT = TIME.flood; say(s, 'flood', -1, w.floods[s.flood - 1]!.x0 + 1, 11.5, s.flood); }
      else { say(s, 'drained', -1, w.floods[s.flood - 1]!.x0 + 1, 11.5, s.flood); s.wet = 0; s.flood = 0; s.floodT = TIME.dry; }
    }
  }
  s.men.forEach((p, i) => {
    p.tool = down(p.tool);
    if (p.out !== 0) return;
    if (p.eye >= 0) {
      const d = w.doors[p.eye]!;
      s.men.forEach((q, j) => {
        const b = before[j]!;
        if (j === i || q.out !== 0 || q.vent >= 0) return;
        const [a, c, along] = d.across ? [b.z - d.at, q.z - d.at, q.x] : [b.x - d.at, q.x - d.at, q.z];
        if (a * c <= 0 && a !== c && along > d.from && along < d.to) { p.passed.push([s.k, j]); if (p.passed.length > 5) p.passed.shift(); }
      });
    }
    if ((s.k + i * 2) % 15 === 0) s.men.forEach((q, j) => { if (j !== i && q.out === 0 && q.vent < 0 && canSee(s, p, q.x, q.z)) p.saw[j] = [s.k, w.roomAt(q.x, q.z)]; });
  });
  if (s.cry && s.k >= s.cry.k) { say(s, 'cry', -1, 0, 0, s.cry.room); s.cry = null; }
}

export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  const stop = s.ph !== 'play';
  const n = s.men.length;
  const w = worldAt(s.at);
  const before = s.men.map((p) => ({ x: p.x, z: p.z }));
  const shut = shutOf(s);
  for (let i = 0; i < n; i += 1) drive(w, s.men[i]!, inputs[i]!, stop, s.drift > 0, shut, s.wet ? s.flood : 0);
  if (s.ph === 'over') return;
  for (let i = 0; i < n; i += 1) {
    const word = inputs[i]![3]!;
    if (word === s.men[i]!.word) continue;
    s.men[i]!.word = word;
    if (word >> 2 > 0) hear(s, i, word >> 2);
  }
  if (s.k > s.hard && s.ph !== 'end') { end(s, 0, 'time'); return; }

  if (s.ph === 'intro') {
    if ((s.t -= 1) <= 0) { s.ph = 'play'; say(s, 'go', -1, w.table.x, w.table.z); }
    return;
  }
  if (s.ph === 'talk') { if ((s.t -= 1) <= 0) { s.ph = 'vote'; s.t = TIME.vote; say(s, 'vote', -1, 0, 0); } return; }
  if (s.ph === 'vote') {
    s.t -= 1;
    // everybody has voted: a moment, then the count
    if (s.t > 0 && alive(s).every((p) => p.vote !== -2)) s.t = Math.min(s.t, 12);
    if (s.t > 0) return;
    const tally = Array.from({ length: n + 1 }, () => 0);
    for (const p of alive(s)) if (p.vote !== -2) tally[p.vote < 0 ? n : p.vote]! += 1;
    const best = Math.max(...tally);
    const first = tally.indexOf(best);
    s.leaves = best > 0 && first !== n && tally.lastIndexOf(best) === first ? first : -1;
    s.tally = tally;
    for (const p of alive(s)) if (p.role === 0 && p.vote >= 0) { if (s.men[p.vote]!.role === 1) p.good += 1; else p.bad += 1; }
    s.ph = 'count';
    s.t = TIME.count;
    say(s, 'count', s.leaves, 0, 0);
    return;
  }
  if (s.ph === 'count') {
    if ((s.t -= 1) > 0) return;
    if (s.leaves < 0) { back(s); return; }
    const p = s.men[s.leaves]!;
    p.out = 2;
    p.ghost = 1;
    s.ph = 'eject';
    s.t = TIME.eject;
    say(s, 'eject', s.leaves, 0, 0, p.role);
    return;
  }
  if (s.ph === 'eject') { if ((s.t -= 1) <= 0 && !judge(s)) back(s); return; }
  if (s.ph === 'end') { if ((s.t -= 1) <= 0) { s.ph = 'over'; say(s, 'over', -1, 0, 0); } return; }

  // ---- playing
  s.left -= 1;
  s.callIn = down(s.callIn);
  s.drift = down(s.drift);
  s.blink = down(s.blink);
  around(s, before);
  if (s.shut && s.k >= s.shutTill) { s.shut = 0; s.shutTill = 0; say(s, 'unlock', -1, 0, 0); }
  const valves = [false, false];
  for (let i = 0; i < n; i += 1) {
    const p = s.men[i]!;
    p.cold = down(p.cold);
    p.sab = down(p.sab);
    if (p.at < 0) continue;
    const spot = spotOf(w, p.at);
    // who walks away puts the tool down
    if (!spot || p.m === 1 || !nearSpot(p, spot, REACH.use + 0.25) || (p.at === PANEL.lights && s.dark === 0) || (p.at >= PANEL.valve && p.at < PANEL.monitor && s.melt === 0)) { p.at = -1; p.game = null; continue; }
    if (p.at === PANEL.valve || p.at === PANEL.valve + 1) { if (p.b & BTN.use && p.out === 0) valves[p.at - PANEL.valve] = true; continue; }
    if (!p.game) continue;
    run(p.game, s.k, (p.b & BTN.use) !== 0);
    if (p.game.done) {
      const j = p.jobs.find((q) => q.at === p.at);
      if (j && !j.done) { j.done = 1; say(s, 'job', i, p.x, p.z, p.at); }
      p.at = -1;
      p.game = null;
    }
  }
  if (s.melt > 0) {
    s.held = valves[0] && valves[1] ? s.held + 1 : 0;
    if (s.held >= TIME.valves) { s.melt = 0; s.held = 0; s.fake = 0; say(s, 'cooled', -1, w.valves[0].x, w.valves[0].z); for (const p of s.men) if (p.at >= PANEL.valve && p.at < PANEL.monitor) p.at = -1; } else if ((s.melt -= 1) === 0) { if (s.fake === 0) { end(s, 1, 'melt'); return; } s.fake = 0; say(s, 'nothing', -1, 0, 0); }
  }
  if (judge(s)) return;
  if (s.left <= 0) end(s, 0, 'time');
}

export function create(settings: ArenaSettings, seats: number, seed: number): State {
  const at = placeIn(settings);
  const w = worldAt(at);
  const minutes = Number(settings.minutes);
  const left = T((minutes >= 4 && minutes <= 20 ? minutes : 8) * 60);
  const s: State = {
    k: 0, rng: seed >>> 0, at, ph: 'intro', t: TIME.intro, left, hard: left + TIME.spare, men: [],
    sight: SIGHT[String(settings.sight)] ?? SIGHT.normal!, cold: T(COLD[String(settings.cold)] ?? COLD.normal!), talk: T(clamp(Number(settings.talk) || 25, 10, 90)), reveal: settings.reveal === 'off' ? 0 : 1, perJob: clamp(Number(settings.jobs) || 6, 2, 9),
    shut: 0, shutTill: 0, dark: 0, melt: 0, held: 0, drift: 0, cry: null, fake: 0, blink: 0, sealed: w.vents.map(() => 0), flood: 0, floodT: TIME.dry, wet: 0, prints: [], callIn: TIME.call, metAt: 0, meet: null, said: [], leaves: -1, tally: [], won: -1, why: '', ev: [],
  };
  for (let i = 0; i < seats; i += 1) {
    const all = w.jobs.map((_, n) => n);
    for (let a = all.length - 1; a > 0; a -= 1) { const b = Math.floor(draw(s) * (a + 1)); [all[a], all[b]] = [all[b]!, all[a]!]; }
    // not twice the same kind while there are others
    const kinds = new Set<string>();
    const mine: number[] = [];
    for (const again of [false, true]) for (const a of all) if (mine.length < s.perJob && !mine.includes(a) && (again || !kinds.has(w.jobs[a]!.kind))) { kinds.add(w.jobs[a]!.kind); mine.push(a); }
    s.men.push({
      ...w.seatAt(i, seats), vx: 0, vz: 0, m: 0, ghost: 0, vent: -1, stiff: 0, chill: 0, b: 0, role: 0, out: 0, ice: null, jobs: mine.map((at) => ({ at, done: 0 as const })), at: -1, game: null, cold: TIME.first, sab: TIME.sabotageFirst, skill: 0, tool: 0, eye: -1, passed: [], saw: Array.from({ length: seats }, () => null), calls: 1, vote: -2, word: 0, froze: 0, good: 0, bad: 0, found: 0,
    });
  }
  const bad = Math.min(Number(settings.traitors) === 2 ? 2 : 1, seats >= 7 ? 2 : 1);
  // one alone against six has to be quicker than two who share the work
  s.cold = Math.round(s.cold * pace(seats - bad, bad));
  // against the computer one may wish for a side; the server's rules have no such word
  if (settings.wish === 'traitor') s.men[0]!.role = 1;
  while (s.men.filter((p) => p.role === 1).length < bad) { const i = Math.floor(draw(s) * seats); if (!(settings.wish === 'crew' && i === 0)) s.men[i]!.role = 1; }
  // one of every trade, as far as the crew goes
  const crew = s.men.filter((p) => p.role === 0);
  for (const skill of [1, 2, 3] as const) if (crew.length > 0) crew.splice(Math.floor(draw(s) * crew.length), 1)[0]!.skill = skill;
  return s;
}

export function view(s: State, seat: number): View {
  const me = s.men[seat];
  const w = worldAt(s.at);
  const over = s.ph === 'over' || s.ph === 'end';
  const round = s.ph !== 'play';
  // a spectator can whisper to a player: they are told what everybody knows, and nobody's way through the ship
  const flies = me !== undefined && me.out !== 0;
  const seen = (i: number): SeenMan | null => {
    const p = s.men[i]!;
    const mine = i === seat;
    if (hasQuit(s, i)) return null;
    if (!mine && !over) {
      if (p.out !== 0 && !flies && !(s.ph === 'eject' && s.leaves === i)) return null;
      if (p.vent >= 0 && !(me && me.role === 1)) return null;
      if (!round && !flies && (!me || !canSee(s, me, p.x, p.z))) return null;
    }
    // a lamp over who is scanned: the crew's only proof
    const scan = p.at >= 0 && w.jobs[p.at]?.kind === 'scan' && p.game !== null;
    return { x: p.x, z: p.z, r: p.r, m: p.m, f: (p.ghost ? FLAG.ghost : 0) + (p.at >= 0 ? FLAG.busy : 0) + (scan ? FLAG.scan : 0) + (p.vent >= 0 ? FLAG.vent : 0) };
  };
  const ice = s.men.flatMap((p, i) => (p.ice && (over || flies || (me && canSee(s, me, p.ice.x, p.ice.z))) ? [{ seat: i, x: p.ice.x, z: p.ice.z, r: p.ice.r }] : []));
  const knows = (p: Person, i: number): number => (p.out === 0 ? 0 : flies || p.out === 2 || i === seat || over ? p.out : p.ice ? 0 : 1);
  const mate = me?.role === 1;
  const votes = s.ph === 'count' || s.ph === 'eject' ? s.men.map((p) => p.vote) : null;
  return {
    k: s.k, at: s.at, me: seat, ph: s.ph, t: s.t, left: s.left,
    men: s.men.map((_, i) => seen(i)),
    out: s.men.map(knows),
    ice,
    own: me ? { x: me.x, z: me.z, vx: me.vx, vz: me.vz, r: me.r, m: me.m, ghost: me.ghost, vent: me.vent, stiff: me.stiff, chill: me.chill, b: me.b, role: me.role, out: me.out, at: me.at, cold: me.cold, sab: me.sab, calls: me.calls, vote: me.vote, skill: me.skill, tool: me.tool, eye: me.eye, passed: me.passed } : null,
    mates: mate ? s.men.flatMap((p, i) => (p.role === 1 && i !== seat ? [i] : [])) : [],
    sides: over ? s.men.map((p) => p.role) : null,
    jobs: me?.jobs ?? [],
    game: me?.game ?? null,
    bar: progress(s),
    sight: me && !flies ? sightOf(s, me) : 99, shut: shutOf(s), dark: me?.at === PANEL.lights || !s.dark ? s.dark : 32, // a trick must not give itself away by its clock
    melt: s.fake && !(mate && me.out === 0) ? s.melt + TIME.melt - TIME.fake : s.melt, drift: s.drift, callIn: s.callIn,
    valves: s.melt > 0 ? s.men.reduce((v, p) => (p.b & BTN.use && p.at >= PANEL.valve && p.at < PANEL.monitor ? v | (1 << (p.at - PANEL.valve)) : v), 0) : 0,
    crowd: me && me.at === PANEL.monitor ? w.ids.map((_, r) => s.men.filter((p) => (p.out === 0 && p.vent < 0 && w.roomAt(p.x, p.z) === r) || (p.ice !== null && w.roomAt(p.ice.x, p.ice.z) === r)).length) : null,
    blink: s.blink, sealed: s.sealed.reduce((n, till, i) => (till > s.k ? n | (1 << i) : n), 0),
    flood: s.flood, wet: s.wet,
    prints: s.prints.filter((p) => over || flies || (me && canSee(s, me, p[0], p[1]))),
    saw: me && (s.ph === 'talk' || s.ph === 'vote' || s.ph === 'count') ? me.saw.map((q) => (q ? [Math.round((s.metAt - q[0]) / HZ), q[1]] : null)) : null,
    fake: mate && me.out === 0 ? s.fake : 0,
    // how long the ice has been there, only the nurse can tell
    meet: s.meet && (me?.skill === 2 && me.out === 0 ? s.meet : { ...s.meet, ago: -1 }), said: s.said, voted: s.men.reduce((v, p, i) => (p.vote !== -2 ? v | (1 << i) : v), 0), votes,
    leaves: s.ph === 'count' || s.ph === 'eject' ? s.leaves : -1, tally: s.ph === 'count' || s.ph === 'eject' ? s.tally : [], reveal: s.reveal && s.ph === 'eject' && s.leaves >= 0 ? s.men[s.leaves]!.role : -1,
    won: over ? s.won : -1, why: over ? s.why : '',
    // what happened where I did not look stays there
    ev: s.ev.flatMap(({ e, by }) => {
      const [k, kind, , , , m] = e;
      if (kind === 'sabotage') return [[k, kind, -1, 0, 0, m] as const];
      if (kind === 'eject') return [[k, kind, e[2], 0, 0, s.reveal ? m : -1] as const];
      return over || by === -1 || (me && by & (1 << seat)) ? [e] : [];
    }),
  };
}

export const starshipSim: PartySim<State, View> = {
  id: 'starship',
  seats: (settings, people) => clamp(Math.max(people, Number(settings.company) || 7), 5, MOST),
  create,
  rest: [0, 0, 0, 0],
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((v) => Number.isInteger(v))) return null;
    const [x, z, b, w] = raw as [number, number, number, number];
    if (Math.abs(x) > 100 || Math.abs(z) > 100 || b < 0 || b > 1 || w < 0 || w >= MOST_WORD * 4) return null;
    return [x, z, b, w];
  },
  step,
  bot: (s, seat, level: BotLevel, memory, rand) => botInput(s, seat, level, memory, rand),
  view,
  predict(v, input) {
    if (v.own) { drive(worldAt(v.at), v.own, input, v.ph !== 'play', v.drift > 0, v.shut, v.wet ? v.flood : 0); }
    // the clocks of my own screen go on between two pictures
    v.k += 1;
  },
  places: (v) => v.men.map((m, i) => (i === v.me && v.own ? [v.own.x, v.own.z, v.own.r] : m ? [m.x, m.z, m.r] : null)),
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => s.men[seat]!.role,
  award(s, side) { if (s.won < 0) Object.assign(s, { won: side, why: 'left' }); s.ph = 'over'; },
  // Talking is for the meetings; whoever is out hears them and talks only to the others who are out.
  talk: (s, players) => talkOf(players, (_, i) => {
    if (s.ph === 'end' || s.ph === 'over') return OPEN;
    if (s.men[i]!.out !== 0) return { say: 'd', hear: [ALL, 'd'], note: 'out' };
    return s.ph === 'intro' || s.ph === 'play' ? SILENT : OPEN;
  }),
  result(s) {
    const won = (p: Person): boolean => s.won >= 0 && p.role === s.won;
    const score = s.men.map((p) => p.jobs.reduce((n, j) => n + (p.role === 0 ? j.done * POINTS.job : 0), 0) + p.good * POINTS.vote + p.found * POINTS.find + p.froze * POINTS.freeze + (p.out === 0 ? POINTS.stay : 0) + (won(p) ? POINTS.win : 0));
    const side = s.men.flatMap((p, i) => (won(p) ? [i] : []));
    return {
      score, won: side.length > 0 ? side.reduce((a, b) => (score[b]! > score[a]! ? b : a)) : -1, side,
      stats: { traitor: s.men.map((p) => p.role), jobs: s.men.map((p) => (p.role === 0 ? p.jobs.filter((j) => j.done).length : 0)), froze: s.men.map((p) => p.froze), good: s.men.map((p) => p.good), out: s.men.map((p) => p.out) },
    };
  },
};
