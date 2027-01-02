import type { ArenaSettings, BotLevel, Input } from '../../../kit/arena/types.ts';
import { draw } from '../../../kit/arena/types.ts';
import { hasQuit, isPerson, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { botInput } from './bot.ts';
import { BODY, HIDE_FROM, ROOMS, SEEK_FROM, SPOTS, THINGS, WALLS, away, clear, reach, roomAt, settle, thing } from './school.ts';
import { inTeams, openTalk } from '../../../../voice/public.ts';
import { crewPlan } from '../../../kit/crew.ts';

/**
 * Hangisi Sahte (Saklambaç): four hide, four seek. Who hides copies the nearest thing and may walk about as that thing; touched by a seeker they are a
 * person again and must run; caught, they are out and watch their friends. A seeker's phone is never told which thing is a person: real and false
 * things come in one list, only those in sight, under numbers that say nothing.
 * One plays from behind the figure's shoulder: where the player LOOKS travels with every input (`a`); the hand and the torch follow it.
 */
export const HZ = 30;
const DT = 1 / HZ;
export const SEATS = 8;
export const SIDE = 4;
/** `left`, `right`: a thing turns while they are held. */
export const BTN = { main: 1, strike: 2, radar: 4, left: 8, right: 16 } as const;
const BUTTONS = 31;
const T = (seconds: number): number => Math.round(seconds * HZ);
/** `turn`, `strike`: the wait grows by this much with every use. */
export const TIME = {
  meet: T(4), swap: T(5), end: T(6), turn: T(3), strike: T(10), radar: T(60), look: T(3), stun: T(3), awake: T(1.4), flee: T(2.8), safe: T(1.4), lock: T(2.5), swing: T(0.42), swingFor: T(0.22), burst: T(0.35), idle: T(0.2), rattle: T(9),
} as const;
export const SPEED = { hide: 3.5, flee: 4.5, seek: 3.75, thing: 1.75, lunge: 5.2 } as const;
/** How fast a thing turns (radians a second). */
const SPIN = 2.6;
export const REACH = { copy: 1.75, touch: 0.62, catch: 1.0, strike: 2.6, near: 1.5 } as const;
export const POINTS = { found: 15, caught: 60, stun: 15, alive: 40, tenth: 4, win: 50 } as const;
/** While the others hide, every seeker is shown four rooms as they really are; together the four of them see every one of these twice. */
export const TOUR = ['classa', 'gym', 'library', 'canteen', 'classb', 'music', 'corridor', 'lab'] as const;
export const TOUR_STOPS = 4;
/** How many of the places have something standing on them. */
export const FULL: Readonly<Record<string, number>> = { few: 0.5, normal: 0.7, many: 0.9 };

/** One body. Everything `drive` needs is in here, so that a phone can move its own ahead of the server. */
export interface Man {
  x: number; z: number; vx: number; vz: number;
  /** Direction: 0 = towards +z, growing towards +x. */
  r: number;
  /** Where the player looks, in the same measure. */
  a: number;
  /** 0 stands, 1 runs, 2 reaches out, 3 is dazed, 4 strikes back. */
  m: 0 | 1 | 2 | 3 | 4;
  /** The thing this person is, -1 = themselves. */
  form: number;
  side: 0 | 1;
  /** Steps left: dazed, running for their life, reaching out. */
  stun: number; flee: number; swing: number;
  /** Steps until the button works again. */
  cm: number; cs: number; cr: number;
  /** Buttons in the last step. */
  b: number;
}
interface Person extends Man {
  /** The number under which this false thing stands in the list. */
  id: number;
  dead: 0 | 1;
  /** How often the button was used: the next wait is longer. */
  turns: number; strikes: number;
  /** Steps left of seeing through walls; of not being caught; of not being dazed again. */
  look: number; safe: number; awake: number;
  girl: 0 | 1;
  /** Over the whole match. */
  found: number; caught: number; /** Between people only. */ manfound: number; mancaught: number; stuns: number; life: number; lived: number; was: number;
}
/** A thing somebody may see: number, kind, place and direction. */
export type Seen = readonly [id: number, kind: number, x: number, z: number, r: number];
/** What happened: step, what, whose seat, where, a number. */
export type Happened = readonly [k: number, kind: string, seat: number, x: number, z: number, n: number];
export type Phase = 'meet' | 'hide' | 'seek' | 'swap' | 'end' | 'over';

export interface State extends Quits {
  k: number; rng: number;
  ph: Phase;
  /** Steps left of the phase. */
  t: number;
  hide: number; seek: number;
  /** Which half is played, how many there are. */
  half: number; halves: number;
  full: number; radar: 0 | 1;
  men: Person[];
  /** The real things of this half. */
  things: [id: number, kind: number, x: number, z: number, r: number][];
  /** On which spot each of them stands. */
  spots: number[];
  /** Numbers nobody has had yet in this half. */
  ids: number[];
  /** Halves: who won (0 hiders, 1 seekers), how many were left, for how long they hid altogether. */
  sheet: { won: 0 | 1; left: number; life: number; hid: number[] }[];
  /** The seats that won together. */
  won: number[];
  ev: { e: Happened; to: number }[];
}
export interface View {
  k: number; me: number;
  ph: Phase; t: number; half: number; halves: number; radar: 0 | 1;
  /** Where a person can be seen; who hides as a thing is only told to their own side. */
  men: ({ x: number; z: number; r: number; a: number; m: Man['m']; form: number } | null)[];
  side: (0 | 1)[]; dead: (0 | 1)[]; girl: (0 | 1)[];
  own: (Man & { look: number; safe: number }) | null;
  things: Seen[];
  /** The room a counting seeker is shown (its number in `ROOMS`), else -1. */
  tour: number;
  /** Steps until somebody who is out may rattle a thing again. */
  prank: number;
  /** The other side as my radar shows it. */
  red: (readonly [seat: number, x: number, z: number, r: number])[];
  won: 0 | 1 | -1;
  sheet: State['sheet'];
  ev: Happened[];
}

export const radiusOf = (form: number): number => (form < 0 ? BODY : THINGS[form]!.r);
const say = (s: State, kind: string, seat: number, x: number, z: number, n = 0, to = -1): void => {
  s.ev.push({ e: [s.k, kind, seat, Math.round(x * 100) / 100, Math.round(z * 100) / 100, n], to });
  if (s.ev.length > 14) s.ev.splice(0, s.ev.length - 14);
};
const down = (n: number): number => (n > 0 ? n - 1 : 0);
/** The short way from one direction to another. */
const between = (from: number, to: number): number => {
  const d = (to - from) % 6.283185307179586;
  return d > 3.141592653589793 ? d - 6.283185307179586 : d < -3.141592653589793 ? d + 6.283185307179586 : d;
};

/** Walks one body for one step. `things` = what stands around (a phone knows only those in sight). */
export function drive(p: Man, input: Input, things: readonly Seen[], still: boolean): void {
  const [ix = 0, iz = 0, b = 0] = input;
  p.cm = down(p.cm); p.cs = down(p.cs); p.cr = down(p.cr);
  p.stun = down(p.stun); p.flee = down(p.flee); p.swing = down(p.swing);
  let wx = ix / 100;
  let wz = iz / 100;
  const l = length(wx, wz);
  if (l > 1) { wx /= l; wz /= l; }
  if (still || p.stun > 0) { wx = 0; wz = 0; }
  const top = p.form >= 0 ? SPEED.thing : p.side === 1 ? SPEED.seek : p.flee > 0 ? SPEED.flee : SPEED.hide;
  if (p.side === 1 && p.swing > 0) { wx = sin(p.r) * (SPEED.lunge / top); wz = cos(p.r) * (SPEED.lunge / top); }
  const grip = p.stun > 0 ? 0.16 : 0.3;
  p.vx += (wx * top - p.vx) * grip;
  p.vz += (wz * top - p.vz) * grip;
  if (Math.abs(p.vx) + Math.abs(p.vz) < 0.02) { p.vx = 0; p.vz = 0; }
  const look = input[3];
  if (look !== undefined && !still) p.a = (look / 180) * 3.141592653589793;
  // a thing keeps the side it shows; a person faces where they go, a seeker who stands still where they look
  if (p.form < 0 && !still && p.stun === 0 && p.swing === 0 && (l > 0.08 || p.side === 1)) p.r += clamp(between(p.r, l > 0.08 ? heading(wx, wz) : p.a), -0.42, 0.42);
  p.x += p.vx * DT;
  p.z += p.vz * DT;
  const r = radiusOf(p.form);
  for (const t of things) away(p, t[2], t[3], (r + THINGS[t[1]]!.r) * 0.94);
  settle(p, r);
  p.m = p.stun > 0 ? 3 : p.swing > 0 ? (p.side === 1 ? 2 : 4) : length(p.vx, p.vz) > 0.35 ? 1 : 0;
  // turning a thing on the spot is the same on the phone and on the server
  if (p.form >= 0 && !still && b & (BTN.left | BTN.right)) p.r = (p.r + (b & BTN.left ? -SPIN : SPIN) * DT + 6.283185307179586) % 6.283185307179586;
}

/** The thing the button would copy: of another kind, near, and rather one that the player looks at. */
export function copyable(p: { x: number; z: number; a: number; form: number }, things: readonly Seen[]): Seen | null {
  let best: Seen | null = null;
  let near = 1e9;
  const mine = radiusOf(p.form);
  for (const t of things) {
    if (t[1] === p.form) continue;
    const l = length(t[2] - p.x, t[3] - p.z);
    const d = l - THINGS[t[1]]!.r - mine;
    if (d >= REACH.copy - BODY) continue;
    const v = d - (l < 1e-6 ? 1 : ((t[2] - p.x) * sin(p.a) + (t[3] - p.z) * cos(p.a)) / l) * 0.7;
    if (v < near) { near = v; best = t; }
  }
  return best;
}
/** What a seeker's hand reaches: a person before a thing, what is ahead before what is beside. */
export function reachable(p: Man, things: readonly Seen[], people: readonly (readonly [seat: number, x: number, z: number])[]): { seat: number; at: Seen | null } | null {
  const ahead = (x: number, z: number, d: number) => (d < 1e-6 ? 1 : ((x - p.x) * sin(p.a) + (z - p.z) * cos(p.a)) / d);
  let seat = -1;
  let near: number = REACH.catch;
  for (const [i, x, z] of people) { const d = length(x - p.x, z - p.z); if (d < near && (d < 0.6 || ahead(x, z, d) > 0.1)) { near = d; seat = i; } }
  if (seat >= 0) return { seat, at: null };
  let at: Seen | null = null;
  let best = 1e9;
  for (const t of things) {
    const d = length(t[2] - p.x, t[3] - p.z);
    const gap = d - THINGS[t[1]]!.r - BODY;
    const a = ahead(t[2], t[3], d);
    if (gap > REACH.touch || (a < 0.25 && gap > 0.12)) continue;
    const v = gap - a * 0.5;
    if (v < best) { best = v; at = t; }
  }
  return at ? { seat: -1, at } : null;
}

const alive = (s: State): Person[] => s.men.filter((p) => p.side === 0 && p.dead === 0);
/** Through whose eyes a seat looks: their own, or once they are out all of their side. */
function eyes(s: State, seat: number): readonly Person[] {
  const me = s.men[seat]!;
  return me.dead ? alive(s) : [me];
}
/** Something wide at a place: is one of its sides in sight from there? */
function open(ax: number, az: number, x: number, z: number, wide: number): boolean {
  if (clear(ax, az, x, z)) return true;
  if (wide === 0) return false;
  const [dx, dz] = [x - ax, z - az];
  const d = length(dx, dz);
  if (d < 1e-6) return true;
  const [ox, oz] = [(-dz / d) * wide, (dx / d) * wide];
  return clear(ax, az, x + ox, z + oz) || clear(ax, az, x - ox, z - oz);
}
/** The camera hangs behind the shoulder and swings round the figure: whatever is in sight from one of these places may be in the picture. */
const LENS = 2.3;
const ROUND = Array.from({ length: 8 }, (_, i) => [sin((i * 3.141592653589793) / 4), cos((i * 3.141592653589793) / 4)] as const);
/** The places a camera can have around somebody, on a grid of half a metre: they hardly ever change, so they and what is seen from them are kept. */
const CELL = 0.5;
interface Eye { at: readonly (readonly [number, number])[]; /** For every spot of the school: 0 = not looked yet, 1 = hidden, 2 = in sight. */ spots: Uint8Array }
const EYES = new Map<number, Eye>();
function eyeOf(x: number, z: number): Eye {
  const [cx, cz] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  const key = cz * 512 + cx;
  let e = EYES.get(key);
  if (!e) {
    // the middle of the cell may lie in a wall: then from the place itself
    const p = { x: (cx + 0.5) * CELL, z: (cz + 0.5) * CELL };
    settle(p, BODY);
    e = { at: [[p.x, p.z], ...ROUND.map(([dx, dz]) => { const l = Math.max(0, reach(p.x, p.z, dx, dz, LENS, WALLS, 0.12)); return [p.x + dx * l, p.z + dz * l] as const; })], spots: new Uint8Array(SPOTS.length) };
    EYES.set(key, e);
  }
  return e;
}
/** Can this seat's picture show that place? */
export function sees(s: State, seat: number, x: number, z: number, wide = 0): boolean {
  return eyes(s, seat).some((p) => length(x - p.x, z - p.z) < REACH.near || clear(p.x, p.z, x, z) || eyeOf(p.x, p.z).at.some(([ax, az]) => open(ax, az, x, z, wide)));
}
/** The same for a real thing, which stands on its spot. */
function seesSpot(s: State, seat: number, i: number): boolean {
  const spot = SPOTS[i]!;
  return eyes(s, seat).some((p) => {
    if (length(spot.x - p.x, spot.z - p.z) < REACH.near) return true;
    const e = eyeOf(p.x, p.z);
    if (!e.spots[i]) e.spots[i] = clear(p.x, p.z, spot.x, spot.z) || e.at.some(([ax, az]) => open(ax, az, spot.x, spot.z, 0.3)) ? 2 : 1;
    return e.spots[i] === 2;
  });
}
/** Looks a part of the things up before `listed` is asked: the answers are kept, and the steps share the work. */
export function glance(s: State, seat: number, part: number, of: number): void { for (let i = part; i < s.things.length; i += of) seesSpot(s, seat, s.spots[i]!); }
/** Somebody's own eyes, without the camera: the computer's players use nothing else. */
export const looksAt = (p: { x: number; z: number }, x: number, z: number): boolean => length(x - p.x, z - p.z) < REACH.near || clear(p.x, p.z, x, z);
/** Every thing that stands about, false ones too, in no order that says anything. */
export function listed(s: State, seat: number): Seen[] {
  const out: Seen[] = [];
  s.things.forEach((t, i) => { if (seesSpot(s, seat, s.spots[i]!)) out.push(t); });
  for (const p of s.men) if (p.form >= 0 && p.dead === 0 && sees(s, seat, p.x, p.z, 0.3)) out.push([p.id, p.form, p.x, p.z, p.r]);
  return out.sort((a, b) => a[0] - b[0]);
}

function shuffle<A>(s: State, list: A[]): A[] {
  for (let i = list.length - 1; i > 0; i -= 1) { const j = Math.floor(draw(s) * (i + 1)); [list[i], list[j]] = [list[j]!, list[i]!]; }
  return list;
}
const freshId = (s: State): number => {
  if (s.ids.length === 0) { const used = new Set([...s.things.map((t) => t[0]), ...s.men.map((p) => p.id)]); s.ids = shuffle(s, Array.from({ length: 900 }, (_, i) => i + 1).filter((i) => !used.has(i))); }
  return s.ids.pop()!;
};

/** Another choice of things, everybody at their start. */
function setOut(s: State): void {
  s.ids = shuffle(s, Array.from({ length: 900 }, (_, i) => i + 1));
  s.things = [];
  s.spots = [];
  for (const [i, spot] of SPOTS.entries()) {
    if (draw(s) >= s.full) continue;
    const kind = thing(spot.k[Math.floor(draw(s) * spot.k.length)]!);
    const p = { x: spot.x, z: spot.z };
    settle(p, THINGS[kind]!.r);
    if (s.things.some((t) => length(t[2] - p.x, t[3] - p.z) < (THINGS[t[1]]!.r + THINGS[kind]!.r) * 0.95)) continue;
    s.spots.push(i);
    s.things.push([freshId(s), kind, Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000, Math.round(((spot.r + (draw(s) - 0.5) * 16) / 180) * 3141.59) / 1000]);
  }
  let [h, q] = [0, 0];
  for (const [i, p] of s.men.entries()) {
    const [x, z] = p.side === 1 ? SEEK_FROM[q++]! : [HIDE_FROM.x + (h % 2 === 0 ? -0.6 : 0.6), HIDE_FROM.z + (h++ < 2 ? -0.45 : 0.6)];
    Object.assign(p, { x, z, vx: 0, vz: 0, r: p.side === 1 ? 0 : 3.1416, a: p.side === 1 ? 0 : 3.1416, m: 0, form: -1, id: 0, dead: hasQuit(s, i) ? 1 : 0, stun: 0, flee: 0, swing: 0, cm: 0, cs: 0, cr: 0, turns: 0, strikes: 0, look: 0, safe: 0, awake: 0, life: 0 });
    settle(p, BODY);
  }
}

/** Who is out helps the friends: a real thing near a seeker, and near no friend, makes a noise. */
function rattle(s: State, i: number): void {
  const p = s.men[i]!;
  const hunters = s.men.filter((q) => q.side === 1 && q.dead === 0);
  const free = s.things.filter((t) => alive(s).every((q) => length(q.x - t[2], q.z - t[3]) > 4) && hunters.some((q) => { const d = length(q.x - t[2], q.z - t[3]); return d > 2 && d < 9; }));
  if (free.length === 0) return;
  const t = free[Math.floor(draw(s) * free.length)]!;
  p.cm = TIME.rattle;
  say(s, 'rattle', i, t[2], t[3], t[0]);
}

/** Which room a counting seeker is shown now. */
function tourOf(s: State, seat: number): number {
  if (s.ph !== 'hide' || s.men[seat]?.side !== 1) return -1;
  const rank = s.men.slice(0, seat).filter((p) => p.side === 1).length;
  const n = Math.min(TOUR_STOPS - 1, Math.floor(((s.hide - s.t) / s.hide) * TOUR_STOPS));
  const id = TOUR[(rank * 2 + n) % TOUR.length];
  return ROOMS.findIndex((r) => r.id === id);
}

function press(s: State, i: number, was: number, b: number): void {
  const p = s.men[i]!;
  const hit = (n: number): boolean => (b & n) !== 0 && (was & n) === 0;
  if (hasQuit(s, i)) return;
  if (p.dead) { if (p.side === 0 && s.ph === 'seek' && p.cm === 0 && hit(BTN.main)) rattle(s, i); return; }
  if (p.stun > 0) return;
  if (hit(BTN.radar) && s.radar && s.ph === 'seek' && p.cr === 0) { p.cr = TIME.radar; p.look = TIME.look; say(s, 'radar', i, p.x, p.z, 0, i); }
  if (p.side === 0) {
    if (hit(BTN.main) && p.cm === 0) {
      const t = copyable(p, s.things) ?? copyable(p, s.men.flatMap((q, n): Seen[] => (n !== i && q.form >= 0 && !q.dead ? [[q.id, q.form, q.x, q.z, q.r]] : [])));
      if (t) {
        p.form = t[1]; p.r = t[4]; p.id = freshId(s); p.flee = 0; p.vx = 0; p.vz = 0;
        p.turns += 1; p.cm = p.turns * TIME.turn;
        for (const q of s.things) away(p, q[2], q[3], (radiusOf(p.form) + THINGS[q[1]]!.r) * 0.94);
        settle(p, radiusOf(p.form));
        say(s, 'turn', i, p.x, p.z, p.form);
      }
    }
    if (hit(BTN.strike) && p.cs === 0 && s.ph === 'seek') {
      const near = s.men.filter((q) => q.side === 1 && q.dead === 0 && q.awake === 0 && q.stun === 0 && length(q.x - p.x, q.z - p.z) < REACH.strike && clear(p.x, p.z, q.x, q.z));
      if (near.length > 0) {
        p.strikes += 1; p.cs = p.strikes * TIME.strike; p.stuns += near.length;
        if (p.form >= 0) { p.form = -1; p.id = 0; }
        p.swing = TIME.burst; p.flee = TIME.flee; p.safe = Math.max(p.safe, TIME.safe);
        for (const q of near) { q.stun = TIME.stun; q.awake = TIME.stun + TIME.awake; q.swing = 0; say(s, 'stun', s.men.indexOf(q), q.x, q.z, i); }
        say(s, 'strike', i, p.x, p.z);
      }
    }
    return;
  }
  if (s.ph !== 'seek' || !hit(BTN.main) || p.cm > 0) return;
  p.cm = TIME.swing; p.swing = TIME.swingFor;
  const people = s.men.flatMap((q, n) => (q.side === 0 && !q.dead && q.form < 0 && q.safe === 0 && clear(p.x, p.z, q.x, q.z) ? [[n, q.x, q.z] as const] : []));
  const all: Seen[] = [...s.things, ...s.men.flatMap((q): Seen[] => (q.form >= 0 && !q.dead ? [[q.id, q.form, q.x, q.z, q.r]] : []))].filter((t) => length(t[2] - p.x, t[3] - p.z) < 2.2 && clear(p.x, p.z, t[2], t[3]));
  const at = reachable(p, all, people);
  p.r = p.a;
  if (!at) { say(s, 'swing', i, p.x, p.z); return; }
  if (at.seat >= 0) {
    const q = s.men[at.seat]!;
    q.dead = 1; q.vx = 0; q.vz = 0; q.m = 0; q.look = 0;
    p.caught += 1;
    if (isPerson(s, i) && isPerson(s, at.seat)) p.mancaught += 1;
    say(s, 'caught', at.seat, q.x, q.z, i);
    return;
  }
  const n = s.men.findIndex((q) => q.form >= 0 && !q.dead && q.id === at.at![0]);
  p.r = heading(at.at![2] - p.x, at.at![3] - p.z);
  if (n < 0) { say(s, 'tap', i, at.at![2], at.at![3], at.at![0]); return; }
  const q = s.men[n]!;
  q.form = -1; q.id = 0; q.flee = TIME.flee; q.safe = TIME.safe; q.cm = Math.max(q.cm, TIME.lock);
  // away from the hand that touched
  q.r = heading(q.x - p.x, q.z - p.z);
  p.found += 1;
  if (isPerson(s, i) && isPerson(s, n)) p.manfound += 1;
  say(s, 'found', n, q.x, q.z, i);
}

/** Somebody leaves the match: out for this half and the next. */
function quit(s: State, seat: number): void {
  noteQuit(s, seat);
  Object.assign(s.men[seat]!, { dead: 1, form: -1, id: 0, vx: 0, vz: 0, m: 0, look: 0, swing: 0 });
}

function close(s: State, won: 0 | 1): void {
  const left = alive(s).length;
  s.sheet.push({ won, left, life: s.men.reduce((n, p) => n + (p.side === 0 ? p.life : 0), 0), hid: s.men.flatMap((p, i) => (p.side === 0 ? [i] : [])) });
  for (const p of s.men) { p.look = 0; if (p.side === 0 && !p.dead) p.lived += 1; }
  s.ph = s.half < s.halves ? 'swap' : 'end';
  s.t = s.ph === 'swap' ? TIME.swap : TIME.end;
  if (s.ph === 'end') {
    // two halves: who won more, then who had more left, then who hid longer
    const seats = s.sheet[0]!.hid;
    const other = s.men.flatMap((_, i) => (seats.includes(i) ? [] : [i]));
    const [a, b] = s.sheet;
    const v = a!.won === 0 ? 1 : -1;
    const lead = b ? v + (b.won === 1 ? 1 : -1) || a!.left - b.left || a!.life - b.life : v;
    s.won = lead > 0 ? seats : lead < 0 ? other : [];
  }
  say(s, 'end', -1, 0, 0, won);
}

export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  const still = s.ph === 'meet' || s.ph === 'swap' || s.ph === 'end' || s.ph === 'over';
  for (let i = 0; i < s.men.length; i += 1) {
    const p = s.men[i]!;
    const input = inputs[i] ?? REST;
    const b = input[2] ?? 0;
    const was = p.b;
    p.look = down(p.look); p.safe = down(p.safe); p.awake = down(p.awake);
    // the radar of the seekers waits: its minute starts with the search
    drive(p, p.dead ? REST : input, s.things, still || (s.ph === 'hide' && p.side === 1) || p.dead === 1);
    if (!still && !(s.ph === 'hide' && p.side === 1)) press(s, i, was, b);
    p.b = b;
  }
  if (s.ph === 'over') return;
  s.t -= 1;
  if (s.ph === 'seek') {
    for (const p of s.men) if (p.side === 0 && !p.dead) p.life += 1;
    if (alive(s).length === 0) { close(s, 1); return; }
    if (s.t <= 0) close(s, 0);
    return;
  }
  if (s.t > 0) return;
  if (s.ph === 'meet') { s.ph = 'hide'; s.t = s.hide; say(s, 'hide', -1, 0, 0); return; }
  if (s.ph === 'hide') { s.ph = 'seek'; s.t = s.seek; for (const p of s.men) p.cr = p.side === 1 ? TIME.radar : 0; say(s, 'seek', -1, 0, 0); return; }
  if (s.ph === 'swap') {
    s.half += 1;
    for (const p of s.men) { p.was += p.life; p.side = p.side === 0 ? 1 : 0; }
    setOut(s);
    s.ph = 'meet';
    s.t = TIME.meet;
    return;
  }
  s.ph = 'over';
  say(s, 'over', -1, 0, 0);
}
/** Nobody's hand: the look stays where it was. */
const REST: Input = [0, 0, 0];

export function create(settings: ArenaSettings, seats: number, seed: number, people = 1): State {
  const s: State = {
    people, k: 0, rng: seed >>> 0, ph: 'meet', t: TIME.meet, hide: T(clamp(Number(settings.hide) || 25, 10, 60)), seek: T(clamp(Number(settings.minutes) || 3, 1, 6) * 60), half: 1, halves: Number(settings.halves) === 2 ? 2 : 1,
    full: FULL[String(settings.things)] ?? FULL.normal!, radar: settings.radar === 'off' ? 0 : 1, men: [], things: [], spots: [], ids: [], sheet: [], won: [], ev: [],
  };
  // two groups: each stays together, and chance says who hides first
  const plan = crewPlan(settings, people);
  const turned = plan && draw(s) < 0.5 ? 1 : 0;
  const sides = plan ? plan.map((x): 0 | 1 => (x === turned ? 0 : 1)) : shuffle(s, Array.from({ length: seats }, (_, i): 0 | 1 => (i < SIDE ? 0 : 1)));
  // against the computer one may wish for a side; the server's rules have no such word
  const wish = settings.wish === 'hide' ? 0 : settings.wish === 'seek' ? 1 : -1;
  if (wish >= 0 && sides[0] !== wish) { const n = sides.lastIndexOf(wish as 0 | 1); [sides[0], sides[n]] = [sides[n]!, sides[0]!]; }
  for (let i = 0; i < seats; i += 1) {
    s.men.push({ x: 0, z: 0, vx: 0, vz: 0, r: 0, a: 0, m: 0, form: -1, side: sides[i]!, stun: 0, flee: 0, swing: 0, cm: 0, cs: 0, cr: 0, b: 0, id: 0, dead: 0, turns: 0, strikes: 0, look: 0, safe: 0, awake: 0, girl: draw(s) < 0.5 ? 1 : 0, found: 0, caught: 0, manfound: 0, mancaught: 0, stuns: 0, life: 0, lived: 0, was: 0 });
  }
  setOut(s);
  return s;
}

/** A spectator can whisper to a player: until the end they are told what the seekers know together, and nothing while people hide. */
const watched = (s: State): Seen[] => (s.ph !== 'seek' ? [] : [...s.things, ...s.men.flatMap((p): Seen[] => (p.form >= 0 && p.dead === 0 ? [[p.id, p.form, p.x, p.z, p.r]] : []))].sort((a, b) => a[0] - b[0]));
const spotted = (s: State, p: { x: number; z: number }): boolean => s.ph === 'seek' && s.men.some((q, i) => q.side === 1 && q.dead === 0 && sees(s, i, p.x, p.z, BODY));

export function view(s: State, seat: number): View {
  const me = s.men[seat];
  const open = s.ph === 'swap' || s.ph === 'end' || s.ph === 'over';
  const blind = me?.side === 1 && (s.ph === 'hide' || s.ph === 'meet');
  // friends know each other's disguise; a seeker finds a disguised person only in the list of things
  const men = s.men.map((p, i) => {
    if (p.dead || (blind && i !== seat && p.side === 0)) return null;
    if (!me && !open && p.side === 0 && (p.form >= 0 || !spotted(s, p))) return null;
    const told = open || !me || i === seat || p.side === me.side;
    if (!told && (p.form >= 0 || !sees(s, seat, p.x, p.z, BODY))) return null;
    return { x: p.x, z: p.z, r: p.r, a: p.a, m: p.m, form: p.form };
  });
  const tour = blind ? tourOf(s, seat) : -1;
  // the numbers of this walk say nothing later on, and a thing that somebody became is not among them
  const things = blind ? s.things.flatMap((t, n): Seen[] => (tour >= 0 && roomAt(t[2], t[3]) === ROOMS[tour]!.id ? [[-1 - n, t[1], t[2], t[3], t[4]]] : [])) : open || me?.side === 0 ? s.things : me ? listed(s, seat) : watched(s);
  const red = me && me.look > 0 ? s.men.flatMap((p, i) => (p.side !== me.side && !p.dead ? [[i, p.x, p.z, p.r] as const] : [])) : [];
  const last = s.sheet.at(-1);
  return {
    k: s.k, me: seat, ph: s.ph, t: s.t, half: s.half, halves: s.halves, radar: s.radar,
    men, side: s.men.map((p) => p.side), dead: s.men.map((p) => p.dead), girl: s.men.map((p) => p.girl),
    own: me && !me.dead ? { x: me.x, z: me.z, vx: me.vx, vz: me.vz, r: me.r, a: me.a, m: me.m, form: me.form, side: me.side, stun: me.stun, flee: me.flee, swing: me.swing, cm: me.cm, cs: me.cs, cr: me.cr, b: me.b, look: me.look, safe: me.safe } : null,
    things, red, tour, prank: me?.dead ? me.cm : 0,
    won: (s.ph === 'swap' || s.ph === 'end' || s.ph === 'over') && last ? last.won : -1,
    sheet: s.sheet,
    ev: s.ev.flatMap(({ e, to }) => {
      const [, kind, who, x, z] = e;
      if (to >= 0 && to !== seat && (me || !open)) return [];
      if (open || who < 0 || kind === 'caught' || kind === 'rattle' || who === seat) return [e];
      if (blind) return [];
      if (!me) return s.men[who]!.side === 1 ? [e] : [];
      // somebody becoming a thing is told to their friends, and to a seeker only who looks on
      return s.men[who]!.side === me.side || sees(s, seat, x, z) ? [e] : [];
    }),
  };
}

export const hideseekSim: PartySim<State, View> = {
  id: 'hideseek',
  seats: (settings, people) => crewPlan(settings, people)?.length ?? SEATS,
  create,
  look(s, seat, look) { const p = s.men[seat]; if (p && (look === 'girl' || look === 'boy')) p.girl = look === 'girl' ? 1 : 0; },
  rest: REST,
  rows: ['things'],
  clean(raw) {
    if (!Array.isArray(raw) || raw.length < 3 || raw.length > 4 || !raw.every((v) => Number.isInteger(v))) return null;
    const [x, z, b, a] = raw as [number, number, number, number?];
    if (Math.abs(x) > 100 || Math.abs(z) > 100 || b < 0 || b > BUTTONS || (a !== undefined && (a < 0 || a > 359))) return null;
    return a === undefined ? [x, z, b] : [x, z, b, a];
  },
  step,
  bot: (s, seat, level: BotLevel, memory, rand) => botInput(s, seat, level, memory, rand),
  view,
  predict(v, input) {
    if (v.own) { const still = v.ph !== 'seek' && !(v.ph === 'hide' && v.own.side === 0); drive(v.own, input, v.things, still); v.own.b = input[2] ?? 0; }
    v.k += 1;
  },
  places: (v) => v.men.map((m, i) => (i === v.me && v.own ? [v.own.x, v.own.z, v.own.r] : m ? [m.x, m.z, m.r] : null)),
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => s.men[seat]!.side,
  award(s, side) { s.ph = 'over'; s.won = s.men.flatMap((p, i) => (p.side === side ? [i] : [])); },
  // Only the own team hears what it plans.
  talk: (s, players) => (s.ph === 'end' || s.ph === 'over' ? openTalk(players) : inTeams(players, (_, i) => s.men[i]!.side)),
  result(s) {
    const life = (p: Person): number => (p.life + p.was) / HZ;
    const score = s.men.map((p, i) => p.found * POINTS.found + p.caught * POINTS.caught + p.stuns * POINTS.stun + p.lived * POINTS.alive + Math.floor(life(p) / 10) * POINTS.tenth + (s.won.includes(i) ? POINTS.win : 0));
    return {
      score, side: s.won, won: s.won.length > 0 ? s.won.reduce((a, b) => (score[b]! > score[a]! ? b : a)) : -1,
      stats: { seeker: s.men.map((_, i) => (s.sheet[0] ? (s.sheet[0].hid.includes(i) ? 0 : 1) : s.men[i]!.side)), found: s.men.map((p) => p.found), caught: s.men.map((p) => p.caught), stuns: s.men.map((p) => p.stuns), lived: s.men.map((p) => p.lived), life: s.men.map((p) => Math.round(life(p))), manfound: s.men.map((p) => p.manfound), mancaught: s.men.map((p) => p.mancaught) },
    };
  },
};
