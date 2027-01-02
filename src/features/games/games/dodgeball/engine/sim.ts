import type { ArenaSettings, Input } from '../../../kit/arena/types.ts';
import { draw } from '../../../kit/arena/types.ts';
import { hasQuit, isPerson, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { botInput } from './bot.ts';
import { ATTACK, BALL, BOARDS, BODY, COURT, bench, half, settle } from './court.ts';
import { GROUNDS, VENTS, WAVE, placeIn, ventAt, water } from './places.ts';
import { inTeams, openTalk } from '../../../../voice/public.ts';
import { crewPlan } from '../../../kit/crew.ts';

/**
 * Yakan Top: two teams of two to four on a court with balls. Who is hit is out; who catches the ball in time stays in and sends the thrower out; a round
 * is over when a whole team is out. Balls fly by real physics here on the server; every phone flies them ahead by itself (`predict`), so that everybody
 * sees a ball where it is at the moment their own button reaches the server.
 */
export const HZ = 30;
const DT = 1 / HZ;
/** A flying ball moves in so many small steps, so that none goes through anybody. */
const SUB = 3;
export const BTN = { main: 1, pass: 2, jump: 4, slide: 8, drop: 16 } as const;
const BUTTONS = 31;
export const T = (seconds: number): number => Math.round(seconds * HZ);

export const SPEED = { run: 4.5, back: 3.9, carry: 4.1, charge: 2.9, brace: 1.9, slide: 7.4, jump: 6.4, fall: 17, pass: 8.6 } as const;
export const THROW = { slow: 11.5, fast: 20, gravity: 9.81, from: 1.5, at: 0.88, tap: 0.3 } as const;
export const TIME = {
  meet: T(5.2), count: T(3.6), point: T(4.2), wind: 5, windPass: 4, charge: T(0.75), slide: T(0.52), rise: T(0.16), slideAgain: T(2.2), jumpAgain: T(0.25), braceAgain: T(0.7), hold: T(9), down: T(2.5), safe: T(2),
  call: T(2.2), assist: T(6), extra: T(35), perfect: 4,
  /** The last one standing of a team runs faster for a while; whoever a heavy ball shakes lies for a moment. */
  breath: T(7), shaken: T(0.7),
} as const;
/** The catching window, steps after the press. */
export const WINDOW: Readonly<Record<string, number>> = { easy: 15, normal: 11, hard: 8 };
/** What the balls with a trick do: how fast they are thrown, how far a twin goes to each side (radians), how near the heavy one shakes people, how often the bouncer touches something before it is harmless. */
export const TRICK = { boomerang: 1, twin: 2, heavy: 3, bouncer: 4, slow: 0.8, apart: 0.1, shake: 1.5, touches: 2 } as const;
const BREATH = 1.22;
export const REACH = { pick: 0.68, catch: 0.85, pass: 1.05, near: 0.95 } as const;
export const POINTS = { hit: 100, catch: 150, perfect: 50, near: 10, assist: 25, stand: 40, round: 60 } as const;
/** Heights of a body the ball can touch. */
const TALL = { up: 1.74, slide: 0.6, tuck: 0.36 } as const;

/** What a body is doing: stands, runs, is in the air, slides, is out (flying, lying), is out and watches. */
export type Move = 0 | 1 | 2 | 3 | 4 | 5;

/** One body. Everything `drive` needs is in here, so that a phone can move its own ahead of the server. */
export interface Man {
  team: number;
  x: number; z: number; y: number; vx: number; vz: number; vy: number;
  /** Direction: 0 = towards +z, growing towards +x. */
  r: number;
  m: Move;
  /** The ball in the hands, -1 = none; steps it has been held. */
  h: number; ho: number;
  /** Steps the throw has been charged; steps until the ball leaves the hand; how hard; what leaves (0 throw, 1 pass). */
  ch: number; wi: number; pw: number; wk: 0 | 1;
  /** Aim of the throw under way; 0, 0 = by itself. */
  ax: number; az: number;
  /** Steps left of the catching window, of the slide, until catching, sliding, jumping work again; still calling for a ball. */
  cc: number; sl: number; cb: number; cs: number; cj: number; call: number;
  b: number;
  safe: number;
  /** Steps left of the last one's second wind. */
  br: number;
}
interface Person extends Man {
  score: number;
  /** Steps since it was hit; place on the bench. */
  gone: number; seat: number;
  /** Steps until it may pick up a ball again (after one was taken away for being kept too long). */
  no: number;
  hits: number; catches: number; dodges: number; passes: number; stood: number; outs: number; /** Between people only. */ manhits: number; manouts: number; mancatches: number;
  /** Who passed the ball it holds, and when. */
  from: number; at: number;
}
/** 0 lies or rolls, 1 in somebody's hands, 2 thrown and dangerous, 3 a pass. */
export type BallMode = 0 | 1 | 2 | 3;
export interface Ball {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  s: BallMode;
  /** Who holds or threw it; for whom a pass is. */
  by: number; to: number;
  /** How hard it was thrown, 0..1. */
  p: number;
  /** From the opening rush and not carried back yet: it cannot be thrown. */
  c: 0 | 1;
  /** Counts its throws. */
  n: number;
  /** Its trick (`BALL_KINDS`), and how often the bouncer may still touch something. */
  a: number; q: number;
}
interface Flying extends Ball { /** Bits of the seats it has just missed. */ missed: number; /** The second ball of a twin: gone as soon as it has touched something. */ extra?: boolean }
/** What happened: step, what, whose seat, where, a number, another seat (-1 none). */
export type Happened = readonly [k: number, kind: string, seat: number, x: number, y: number, z: number, n: number, other: number];
export type Phase = 'count' | 'play' | 'point' | 'over';

export interface State extends Quits {
  k: number; rng: number;
  /** The place (`PLACE_IDS`), and whether a ball with a trick comes into play. */
  map: number; special: boolean;
  ph: Phase;
  /** Steps left of the phase (count, point). */
  t: number;
  /** Steps left of the round; below zero = extra time. */
  left: number;
  length: number;
  round: number;
  wins: [number, number];
  need: number;
  /** Who got the round just played: 0, 1, -1 nobody. */
  last: number;
  /** How far back the halves reach. */
  back: number;
  window: number;
  rescue: boolean;
  /** Whose last one has had the second wind. */
  last1: [boolean, boolean];
  men: Person[];
  balls: Flying[];
  ev: Happened[];
}

export interface SeenMan { x: number; z: number; y: number; vx: number; vz: number; r: number; m: Move; h: number; /** FLAG bits. */ f: number }
export const FLAG = { safe: 1, charge: 2, wind: 4, brace: 8, call: 16, pass: 32, breath: 64 } as const;
export interface View {
  k: number; me: number; map: number;
  ph: Phase; t: number; left: number; round: number; wins: [number, number]; need: number; last: number; back: number; window: number;
  team: number[];
  men: SeenMan[];
  score: number[];
  own: Man | null;
  balls: Ball[];
  ev: Happened[];
}

const down = (v: number): number => (v > 0 ? v - 1 : 0);
export const wrap = (a: number): number => { let v = a; while (v > 3.141592653589793) v -= 6.283185307179586; while (v < -3.141592653589793) v += 6.283185307179586; return v; };
const near = (v: number): number => Math.round(v * 100) / 100;

export const teamOf = (seat: number, seats: number, together: boolean): number => (together ? (seat < seats / 2 ? 0 : 1) : seat % 2);
/** The team of every seat by the settings of the room. */
export const teamsFor = (settings: ArenaSettings, seats: number, people: number): number[] => crewPlan(settings, people) ?? Array.from({ length: seats }, (_, i) => teamOf(i, seats, settings.sides === 'together'));
/** Still in the round. */
export const standing = (m: { m: Move }): boolean => m.m < 4;

/** One step of one body: the same on the server and, ahead of it, on its own phone. Answers 1 when a throw leaves the hand now, 2 when a pass does. */
export function drive(p: Man, i: Input, frozen: boolean, back: number, window: number, map = 0, now = 0): 0 | 1 | 2 {
  const ground = GROUNDS[map] ?? GROUNDS[0]!;
  const wet = map === 1 && p.x > WAVE.edge - water(now) && p.y < 0.2;
  const buttons = i[2]! & BUTTONS;
  const pressed = buttons & ~p.b;
  const freed = p.b & ~buttons;
  p.b = buttons;
  p.cb = down(p.cb); p.cs = down(p.cs); p.cj = down(p.cj); p.safe = down(p.safe); p.cc = down(p.cc); p.call = down(p.call); p.br = down(p.br);
  if (p.m >= 4) return 0;
  if (frozen) { p.vx = 0; p.vz = 0; p.y = 0; p.vy = 0; p.m = 0; p.sl = 0; p.ch = 0; p.cc = 0; p.wi = 0; return 0; }
  let dx = i[0]! / 100;
  let dz = i[1]! / 100;
  const len = length(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  const push = Math.min(1, len);
  const aimed = i[3] !== 0 || i[4] !== 0;
  let out: 0 | 1 | 2 = 0;

  // ---- hands
  if (p.wi > 0) { if ((p.wi -= 1) === 0) out = p.wk === 1 ? 2 : 1; } else if (p.h >= 0) {
    if (buttons & BTN.drop) p.ch = 0;
    else if (p.ch > 0 && freed & BTN.main) { p.wi = TIME.wind; p.wk = 0; p.pw = THROW.tap + (1 - THROW.tap) * Math.min(1, p.ch / TIME.charge); p.ax = i[3]!; p.az = i[4]!; p.ch = 0; }
    else if (p.ch > 0 && buttons & BTN.main) p.ch += 1;
    else if (pressed & BTN.main) p.ch = 1;
    else if (pressed & BTN.pass) { p.wi = TIME.windPass; p.wk = 1; p.pw = 0; p.ax = aimed ? i[3]! : i[0]!; p.az = aimed ? i[4]! : i[1]!; p.ch = 0; }
  } else {
    p.ch = 0;
    if (pressed & BTN.main && p.cb === 0 && p.sl === 0) { p.cc = window; p.cb = window + TIME.braceAgain; }
    if (pressed & BTN.pass) p.call = TIME.call;
  }

  // ---- feet
  if (p.m === 2) {
    p.vy -= SPEED.fall * DT;
    p.y += p.vy * DT;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.m = 0; p.cj = TIME.jumpAgain; }
  } else if (p.sl > 0) {
    p.sl -= 1;
    const k = p.sl > TIME.rise ? ground.glide : 0.72;
    p.vx *= k; p.vz *= k;
    if (p.sl === 0) p.m = 0;
  } else if (pressed & BTN.slide && p.cs === 0 && p.wi === 0) {
    p.sl = TIME.slide + TIME.rise; p.cs = TIME.slideAgain + p.sl; p.m = 3; p.cc = 0; p.ch = 0;
    if (push > 0.2) p.r = heading(dx, dz);
    p.vx = sin(p.r) * SPEED.slide * ground.slide; p.vz = cos(p.r) * SPEED.slide * ground.slide;
  } else if (pressed & BTN.jump && p.cj === 0) { p.m = 2; p.vy = SPEED.jump * (map === 2 && ventAt(now, p.x, p.z) >= 0 ? VENTS.jump : 1); }
  if (p.m !== 3) {
    const h = half(p.team);
    // everybody keeps the eyes on the other half: running back or sideways is a little slower
    const top = ground.run * (wet ? WAVE.slow : 1) * (p.br > 0 ? BREATH : 1) * (p.cc > 0 ? SPEED.brace : p.ch > 0 || p.wi > 0 ? SPEED.charge : p.h >= 0 ? SPEED.carry : dz * h > 0.25 * push ? SPEED.back : SPEED.run);
    const k = p.m === 2 ? 0.05 : ground.grip;
    p.vx += (dx * top - p.vx) * k;
    p.vz += (dz * top - p.vz) * k;
    if (p.m !== 2) { p.m = push < 0.08 ? 0 : 1; if (p.m === 0 && length(p.vx, p.vz) < 0.06) { p.vx = 0; p.vz = 0; } }
    const [lx, lz] = p.wi > 0 && (p.ax !== 0 || p.az !== 0) ? [p.ax, p.az] : aimed ? [i[3]!, i[4]!] : [-p.x * 0.35 + dx * 1.6, -h * 5];
    p.r = wrap(p.r + clamp(wrap(heading(lx, lz) - p.r), -0.34, 0.34));
  }
  p.x += p.vx * DT;
  p.z += p.vz * DT;
  settle(p, p.team, back);
  return out;
}

interface Body { x: number; z: number; vx: number; vz: number; m: Move }
/** Whom a throw is meant for: with an aim, who stands in that direction; without, who is close and in front. -1 = nobody. */
export function target(men: readonly Body[], team: readonly number[], seat: number, ax: number, az: number): number {
  const p = men[seat]!;
  const h = half(team[seat]!);
  const [ux, uz] = ax !== 0 || az !== 0 ? [ax / length(ax, az), az / length(ax, az)] : [0, -h];
  const aimed = ax !== 0 || az !== 0;
  let best = -1;
  let top = -1e9;
  for (let i = 0; i < men.length; i += 1) {
    const q = men[i]!;
    if (team[i] === team[seat] || !standing(q)) continue;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const d = Math.max(0.1, length(dx, dz));
    const facing = (dx * ux + dz * uz) / d;
    if (aimed && facing < 0.965) continue;
    const v = aimed ? facing * 40 - d * 0.05 : facing * 3 - d * 0.32 - (q.m === 3 || q.m === 2 ? 1.5 : 0);
    if (v > top) { top = v; best = i; }
  }
  return best;
}
/** The teammate a pass goes to: who stands where the stick points, else a free one close by. */
export function mate(men: readonly (Body & { h: number })[], team: readonly number[], seat: number, ax: number, az: number, calling: (i: number) => boolean): number {
  const p = men[seat]!;
  const n = length(ax, az);
  let best = -1;
  let top = -1e9;
  for (let i = 0; i < men.length; i += 1) {
    const q = men[i]!;
    if (i === seat || team[i] !== team[seat] || !standing(q)) continue;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const d = Math.max(0.1, length(dx, dz));
    const v = (n > 25 ? ((dx * ax + dz * az) / (d * n)) * 4 : 0) - d * 0.2 - (q.h >= 0 ? 6 : 0) + (calling(i) ? 5 : 0);
    if (v > top) { top = v; best = i; }
  }
  return best;
}

/** The ball leaves the hand: a direction, a height to arrive at, and gravity in between. */
/** Turns the way of a ball by a small angle. */
function bend(b: Ball, a: number): void { const [c, f] = [cos(a), sin(a)]; const [x, z] = [b.vx, b.vz]; b.vx = x * c + z * f; b.vz = z * c - x * f; }
function launch(b: Ball, p: Man, seat: number, men: readonly (Body & { h: number })[], team: readonly number[], kind: 1 | 2, faster: number, calling: (i: number) => boolean): boolean {
  const from = { x: p.x + sin(p.r) * 0.3, y: p.y + THROW.from, z: p.z + cos(p.r) * 0.3 };
  const go = (x: number, z: number, at: number, speed: number): void => {
    const [dx, dz] = [x - from.x, z - from.z];
    const d = Math.max(0.4, length(dx, dz));
    const t = d / speed;
    Object.assign(b, from, { vx: (dx / d) * speed, vz: (dz / d) * speed, vy: (at - from.y) / t + 0.5 * THROW.gravity * t });
  };
  if (kind === 2) {
    const to = mate(men, team, seat, p.ax, p.az, calling);
    if (to === -1) return false;
    const q = men[to]!;
    const t = length(q.x - from.x, q.z - from.z) / SPEED.pass;
    go(q.x + q.vx * t * 0.9, q.z + q.vz * t * 0.9, 1.25, SPEED.pass);
    Object.assign(b, { s: 3, to, p: 0 });
  } else {
    const speed = (THROW.slow + (THROW.fast - THROW.slow) * p.pw) * faster * (b.a === TRICK.heavy ? TRICK.slow : 1);
    const to = target(men, team, seat, p.ax, p.az);
    const q = men[to];
    const n = length(p.ax, p.az);
    if (q) {
      const t = length(q.x - from.x, q.z - from.z) / speed;
      let [x, z] = [q.x + q.vx * t * 0.8, q.z + q.vz * t * 0.8];
      if (n > 0) {
        // The aim is the player's own; a finger is not that exact, so a little of it is put right.
        const d = length(x - from.x, z - from.z);
        const [ox, oz] = [from.x + (p.ax / n) * d, from.z + (p.az / n) * d];
        const off = length(ox - x, oz - z);
        const help = off < 1.1 ? 0.55 : 0.1;
        x = ox + (x - ox) * help; z = oz + (z - oz) * help;
      }
      go(x, z, THROW.at, speed);
    } else go(from.x + (n > 0 ? p.ax / n : 0) * 9, from.z + (n > 0 ? p.az / n : -half(p.team)) * 9, THROW.at, speed);
    Object.assign(b, { s: 2, to, p: p.pw, q: b.a === TRICK.bouncer ? TRICK.touches : 0 });
    if (b.a === TRICK.twin) bend(b, -TRICK.apart);
  }
  b.by = seat;
  b.n += 1;
  return true;
}

/** The ball as it would leave the hand now: for the dotted way of the throw on the own phone. `null` = nobody holds one. */
export function flight(v: View, seat: number, power: number, ax: number, az: number): Ball | null {
  const p = v.own;
  const held = p && p.h >= 0 ? v.balls[p.h] : undefined;
  if (!p || !held) return null;
  const b: Ball = { ...held };
  launch(b, { ...p, pw: power, ax, az }, seat, v.men, v.team, 1, v.left < 0 ? 1.12 : 1, () => false);
  return b;
}

/** A small step of a ball. Answers what it touched: 1 floor, 2 boards. */
export function roll(b: Ball, dt: number, map = 0, now = 0): number {
  const ground = GROUNDS[map] ?? GROUNDS[0]!;
  let hit = 0;
  b.vy -= THROW.gravity * dt;
  if (map === 2 && b.y < VENTS.high && ventAt(now, b.x, b.z) >= 0) b.vy = Math.min(VENTS.top, b.vy + VENTS.lift * dt);
  // a wave carries what floats back into the field
  if (map === 1 && b.s === 0 && b.y < 0.4 && b.x > WAVE.edge - water(now)) b.vx += (-WAVE.push - b.vx) * Math.min(1, dt * 6);
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (b.y < BALL) {
    b.y = BALL;
    if (b.vy < -0.9) { b.vy *= -ground.floor; b.vx *= 0.8; b.vz *= 0.8; hit |= 1; } else {
      b.vy = 0;
      const k = 1 - ground.roll * dt;
      b.vx *= k; b.vz *= k;
      if (length(b.vx, b.vz) < 0.12) { b.vx = 0; b.vz = 0; }
    }
  }
  if (Math.abs(b.x) > BOARDS.x - BALL) { b.x = clamp(b.x, BALL - BOARDS.x, BOARDS.x - BALL); b.vx *= -ground.wall; b.vz *= 0.8; hit |= 2; }
  if (Math.abs(b.z) > BOARDS.z - BALL) { b.z = clamp(b.z, BALL - BOARDS.z, BOARDS.z - BALL); b.vz *= -ground.wall; b.vx *= 0.8; hit |= 2; }
  if (hit && b.s === 2 && b.q > 0) {
    // the bouncer: it loses little, and comes off everything at the height of a chest
    b.q -= 1;
    if (hit & 2) { const k = 0.9 / ground.wall; if (Math.abs(b.x) > BOARDS.x - BALL - 0.001) b.vx *= k; else b.vz *= k; }
    b.vy = hit & 1 ? 3.2 : 2;
    return hit | 4;
  }
  return hit;
}
/** Would this ball touch that body? */
function touches(b: Ball, q: { x: number; z: number; y: number; m: Move }): boolean {
  if (length(b.x - q.x, b.z - q.z) > BODY + BALL) return false;
  return b.y + BALL > q.y + (q.m === 2 ? TALL.tuck : 0) && b.y - BALL < q.y + (q.m === 3 ? TALL.slide : TALL.up);
}

const say = (s: State, kind: string, seat: number, p: { x: number; z: number; y?: number }, n = 0, other = -1): void => {
  s.ev.push([s.k, kind, seat, near(p.x), near(p.y ?? 0), near(p.z), near(n), other]);
  if (s.ev.length > 14) s.ev.splice(0, s.ev.length - 14);
};
export const alive = (s: { men: readonly { m: Move }[] }, team: readonly number[] | ((i: number) => number), t: number): number => s.men.reduce((n, p, i) => n + ((typeof team === 'function' ? team(i) : team[i]) === t && standing(p) ? 1 : 0), 0);
const count = (s: State, t: number): number => alive(s, (i) => s.men[i]!.team, t);

function hold(s: State, seat: number, n: number): void {
  const p = s.men[seat]!;
  Object.assign(p, { h: n, ho: 0, ch: 0, cc: 0 });
  Object.assign(s.balls[n]!, { s: 1, by: seat, to: -1, p: 0, vx: 0, vy: 0, vz: 0, missed: 0 });
}
/** The hands open: the ball falls. */
function lose(s: State, p: Person, vx = 0, vz = 0): void {
  if (p.h < 0) return;
  const b = s.balls[p.h]!;
  Object.assign(b, { s: 0, to: -1, c: 0, x: p.x + sin(p.r) * 0.3, y: p.y + 1, z: p.z + cos(p.r) * 0.3, vx, vy: 1.4, vz });
  Object.assign(p, { h: -1, ho: 0, ch: 0, wi: 0 });
}
function sendOut(s: State, seat: number, vx: number, vz: number, vy: number): void {
  const p = s.men[seat]!;
  lose(s, p, -vx * 0.2, -vz * 0.2);
  Object.assign(p, { m: 4, gone: 0, vx, vz, vy, cc: 0, sl: 0, ch: 0, wi: 0, call: 0, seat: s.men.filter((q) => q.team === p.team && !standing(q)).length });
  p.outs += 1;
}

function hit(s: State, b: Flying, seat: number): void {
  const p = s.men[seat]!;
  const by = s.men[b.by]!;
  const speed = Math.max(0.1, length(b.vx, b.vz));
  const [ux, uz] = [b.vx / speed, b.vz / speed];
  say(s, 'hit', seat, b, b.p, b.by);
  p.r = heading(-ux, -uz);
  sendOut(s, seat, ux * (2.6 + 3 * b.p), uz * (2.6 + 3 * b.p), 3.2 + 1.6 * b.p);
  by.hits += 1;
  if (isPerson(s, b.by) && isPerson(s, seat)) { by.manhits += 1; p.manouts += 1; }
  by.score += POINTS.hit;
  if (by.from >= 0 && s.k - by.at < TIME.assist) { const m = s.men[by.from]!; m.score += POINTS.assist; m.passes += 1; }
  const heavy = b.a === TRICK.heavy;
  Object.assign(b, { s: 0, to: -1, vx: -b.vx * 0.22 + (draw(s) - 0.5) * 2.4, vz: -b.vz * 0.22, vy: 2.6 + draw(s) * 1.6 });
  if (!heavy) return;
  // the ground shakes: teammates close by lose their feet
  say(s, 'shake', seat, p);
  for (const [i, q] of s.men.entries()) {
    if (i === seat || q.team !== p.team || !standing(q) || q.y > 0.3 || length(q.x - p.x, q.z - p.z) > TRICK.shake) continue;
    Object.assign(q, { m: 3, sl: TIME.shaken, cs: TIME.slideAgain, cc: 0, ch: 0, vx: q.vx * 0.3, vz: q.vz * 0.3 });
    say(s, 'tumble', i, q);
  }
}
function caught(s: State, n: number, seat: number): void {
  const b = s.balls[n]!;
  const p = s.men[seat]!;
  const by = b.by;
  const t = s.men[by]!;
  const perfect = s.window - p.cc <= TIME.perfect;
  p.catches += 1;
  if (isPerson(s, by) && isPerson(s, seat)) p.mancatches += 1;
  p.score += POINTS.catch + (perfect ? POINTS.perfect : 0);
  say(s, perfect ? 'perfect' : 'catch', seat, b, b.p, by);
  if (b.extra) { b.s = 0; b.x = 0; } else hold(s, seat, n);
  p.cb = 0;
  p.from = -1;
  if (standing(t)) {
    if (isPerson(s, by) && isPerson(s, seat)) t.manouts += 1;
    const h = half(t.team);
    say(s, 'back', by, t, 0, seat);
    sendOut(s, by, 0, h * 2.2, 3);
  }
  if (!s.rescue) return;
  // a catch brings a teammate back: who has been out the longest
  let to = -1;
  for (let i = 0; i < s.men.length; i += 1) { const q = s.men[i]!; if (q.team === p.team && !standing(q) && !hasQuit(s, i) && q.gone > T(1) && (to === -1 || q.gone > s.men[to]!.gone)) to = i; }
  if (to === -1) return;
  const q = s.men[to]!;
  Object.assign(q, { x: clamp(q.x, -COURT.x, COURT.x), y: 0, vx: 0, vz: 0, vy: 0, m: 0, safe: TIME.safe, h: -1 });
  settle(q, q.team, s.back);
  say(s, 'return', to, q, 0, seat);
}

/** The ball that somebody threw or passed, one small step at a time. */
function fly(s: State, n: number): void {
  const b = s.balls[n]!;
  for (let j = 0; j < SUB; j += 1) {
    const touched = roll(b, DT / SUB, s.map, s.k);
    if (touched & 4) { say(s, 'spring', b.by, b, b.p); b.missed = 0; continue; }
    if (b.s < 2) { if (touched && j === 0 && length(b.vx, b.vz) + Math.abs(b.vy) > 2.4) say(s, 'bounce', -1, b, b.vy); continue; }
    if (touched) {
      say(s, 'dead', b.by, b, b.p);
      // the boomerang flies back to whoever threw it, if they still stand there with empty hands
      const t = s.men[b.by]!;
      if (b.s === 2 && b.a === TRICK.boomerang && standing(t) && t.h < 0) {
        const d = Math.max(0.5, length(t.x - b.x, t.z - b.z));
        const u = d / (SPEED.pass * 1.15);
        Object.assign(b, { s: 3, to: b.by, by: b.by, p: 0, vx: (t.x - b.x) / u, vz: (t.z - b.z) / u, vy: (1.25 - b.y) / u + 0.5 * THROW.gravity * u });
        say(s, 'return', -1, b, 1, b.by);
        continue;
      }
      b.s = 0; b.to = -1;
      continue;
    }
    const team = s.men[b.by]!.team;
    if (b.s === 3) {
      for (let i = 0; i < s.men.length; i += 1) {
        const q = s.men[i]!;
        if ((i === b.by && b.to !== b.by) || q.team !== team || !standing(q) || q.h >= 0 || b.y > q.y + 2.2 || length(b.x - q.x, b.z - q.z) > REACH.pass * (i === b.to ? 1 : 0.6)) continue;
        const from = b.by;
        hold(s, i, n);
        q.from = from === i ? -1 : from; q.at = s.k;
        say(s, 'got', i, q, 0, from);
        return;
      }
      continue;
    }
    for (let i = 0; i < s.men.length; i += 1) {
      const q = s.men[i]!;
      if (q.team === team || !standing(q) || q.safe > 0) continue;
      const [dx, dz] = [q.x - b.x, q.z - b.z];
      const d = length(dx, dz);
      if (q.cc > 0 && q.h < 0 && d < REACH.catch && b.y < q.y + 2.15) { caught(s, n, i); return; }
      if (touches(b, q)) { hit(s, b, i); break; }
      if (d < REACH.near && !(b.missed & (1 << i)) && dx * b.vx + dz * b.vz < 0) {
        b.missed |= 1 << i;
        q.dodges += 1;
        q.score += POINTS.near;
        say(s, 'near', i, q, b.p, b.by);
      }
    }
  }
}

function lineUp(s: State): void {
  const sizes = [0, 1].map((t) => s.men.filter((p, i) => p.team === t && !hasQuit(s, i)).length);
  const at = [0, 0];
  for (const [i, p] of s.men.entries()) {
    if (hasQuit(s, i)) continue;
    const h = half(p.team);
    const n = at[p.team]!++;
    const size = sizes[p.team]!;
    Object.assign(p, {
      x: size === 1 ? 0 : (-1 + (2 * n) / (size - 1)) * (size === 2 ? 1.6 : size === 3 ? 2.8 : 3.6) * h, z: h * 8, y: 0, vx: 0, vz: 0, vy: 0, r: h > 0 ? 3.141592653589793 : 0,
      m: 0, h: -1, ho: 0, ch: 0, wi: 0, pw: 0, wk: 0, ax: 0, az: 0, cc: 0, sl: 0, cb: 0, cs: 0, cj: 0, call: 0, safe: 0, br: 0, gone: 0, seat: 0, no: 0, from: -1, at: 0,
    } satisfies Partial<Person>);
  }
  s.balls = s.balls.filter((b) => !b.extra);
  const n = s.balls.length;
  // every round one ball with a trick, in the middle of the line; never the same trick twice in a row
  const old = s.balls[n >> 1]!.a;
  const trick = s.special ? (old > 0 ? 1 + ((old - 1 + 1 + Math.floor(draw(s) * 3)) % 4) : 1 + Math.floor(draw(s) * 4)) : 0;
  s.balls.forEach((b, i) => Object.assign(b, { a: i === n >> 1 ? trick : 0, q: 0, x: (i - (n - 1) / 2) * (n > 5 ? 1.75 : 2), y: BALL, z: 0, vx: 0, vy: 0, vz: 0, s: 0, by: -1, to: -1, p: 0, c: 1, missed: 0 }));
  s.back = COURT.z;
  s.left = s.length;
  s.last1 = [false, false];
}

/** The round is over: `team` got it (-1 = nobody). */
function point(s: State, team: number): void {
  s.last = team;
  if (team >= 0) {
    s.wins[team === 1 ? 1 : 0] += 1;
    for (const p of s.men) if (p.team === team) { p.score += POINTS.round; if (standing(p)) { p.stood += 1; p.score += POINTS.stand; } }
  }
  s.ph = 'point';
  s.t = TIME.point;
  say(s, 'point', -1, { x: 0, z: 0 }, team);
}
const sum = (s: State, team: number): number => s.men.reduce((n, p) => n + (p.team === team ? p.score : 0), 0);
/** Nobody can play for ever: after so many rounds the count decides. */
const most = (s: State): number => s.need * 2 + 1;

export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  const team = s.men.map((p) => p.team);
  const frozen = s.ph === 'count' || s.ph === 'point' || s.ph === 'over';
  const calling = (i: number): boolean => s.men[i]!.call > 0;
  for (let i = 0; i < s.men.length; i += 1) {
    const p = s.men[i]!;
    const was = { m: p.m, cc: p.cc, call: p.call };
    // after the last hit everybody still stands in the round until the next one is lined up; the bodies come to rest
    const act = drive(p, inputs[i]!, frozen, s.back, s.window, s.map, s.k);
    if (hasQuit(s, i)) continue;
    if (p.m >= 4) { fallen(s, p); continue; }
    if (p.m === 2 && was.m !== 2) say(s, 'jump', i, p);
    if (p.m === 3 && was.m !== 3) say(s, 'slide', i, p);
    if (p.cc > was.cc) say(s, 'brace', i, p);
    if (p.call > was.call) say(s, 'call', i, p);
    if (p.h < 0) continue;
    const b = s.balls[p.h]!;
    if (b.c && Math.abs(p.z) >= ATTACK) { b.c = 0; say(s, 'ready', i, p); }
    if (act > 0) {
      if (act === 1 && b.c) say(s, 'cold', i, p);
      else if (launch(b, p, i, s.men, team, act as 1 | 2, s.left < 0 ? 1.12 : 1, calling)) {
        (b as Flying).missed = 0;
        if (act === 2) b.c = 0;
        else if (b.a === TRICK.twin) {
          const twin: Flying = { ...(b as Flying), extra: true, n: b.n };
          bend(twin, 2 * TRICK.apart);
          s.balls.push(twin);
        }
        say(s, act === 1 ? 'throw' : 'pass', i, b, b.p, b.to);
        p.h = -1; p.ho = 0;
        continue;
      }
    }
    Object.assign(b, { x: p.x + sin(p.r) * 0.3, y: p.y + 1.1, z: p.z + cos(p.r) * 0.3 });
    if (!frozen && (p.ho += 1) > TIME.hold) { say(s, 'late', i, p); p.no = T(1); lose(s, p, 0, -half(p.team) * 4); }
  }
  for (let n = 0; n < s.balls.length; n += 1) if (s.balls[n]!.s !== 1) fly(s, n);
  if (s.balls.some((b) => b.extra && b.s === 0)) s.balls = s.balls.filter((b) => !b.extra || b.s !== 0);

  if (s.ph === 'count') {
    if ((s.t -= 1) <= 0) { s.ph = 'play'; say(s, 'go', -1, { x: 0, z: 0 }, s.round); }
    return;
  }
  if (s.ph === 'point') {
    if ((s.t -= 1) > 0) return;
    if (s.wins[0] >= s.need || s.wins[1] >= s.need || s.round >= most(s)) { s.ph = 'over'; return; }
    s.round += 1;
    s.ph = 'count';
    s.t = TIME.count;
    lineUp(s);
    return;
  }
  if (s.ph === 'over') return;

  // ---- picking up, and room for everybody; nobody is always asked first
  for (let o = 0; o < s.men.length; o += 1) {
    const i = s.k % 2 ? o : s.men.length - 1 - o;
    const p = s.men[i]!;
    if (!standing(p)) continue;
    p.no = down(p.no);
    if (p.h < 0 && p.no === 0 && p.cc === 0 && p.y < 0.5) {
      let best = -1;
      let top: number = REACH.pick;
      for (let n = 0; n < s.balls.length; n += 1) {
        const b = s.balls[n]!;
        const d = length(b.x - p.x, b.z - p.z);
        if (b.s === 0 && b.y < 1.3 && length(b.vx, b.vz) < 7 && d < top) { top = d; best = n; }
      }
      if (best >= 0) { hold(s, i, best); p.from = -1; say(s, 'pick', i, p); }
    }
    for (let j = i + 1; j < s.men.length; j += 1) {
      const q = s.men[j]!;
      if (q.team !== p.team || !standing(q)) continue;
      const d = length(p.x - q.x, p.z - q.z);
      if (d > 0.7) continue;
      const k = d > 1e-6 ? ((0.7 - d) / d) * 0.2 : 0;
      const [ox, oz] = d > 1e-6 ? [(p.x - q.x) * k, (p.z - q.z) * k] : [0.05, 0];
      p.x += ox; p.z += oz; q.x -= ox; q.z -= oz;
      settle(p, p.team, s.back);
      settle(q, q.team, s.back);
    }
  }

  // ---- the round
  const [a, b] = [count(s, 0), count(s, 1)];
  // the last one of a team that was more takes a deep breath, once a round
  for (const t of [0, 1]) if ((t ? b : a) === 1 && !s.last1[t] && s.special) {
    s.last1[t] = true;
    const i = s.men.findIndex((p) => p.team === t && standing(p));
    if (s.men.filter((p, j) => p.team === t && !hasQuit(s, j)).length > 1) { s.men[i]!.br = TIME.breath; say(s, 'breath', i, s.men[i]!); }
  }
  s.left -= 1;
  if (a === 0 || b === 0) point(s, a > 0 ? 0 : b > 0 ? 1 : -1);
  else if (s.left <= 0) {
    if (a !== b) point(s, a > b ? 0 : 1);
    else if (s.left === 0) say(s, 'extra', -1, { x: 0, z: 0 });
    else {
      // extra time: the back lines come closer and the balls are faster, until somebody is hit
      s.back = Math.max(3.6, COURT.z + (s.left / TIME.extra) * 7);
      if (s.left < -TIME.extra) point(s, -1);
    }
  }
}

/** Somebody leaves the match: the ball falls out of the hands, and no catch and no new round brings them back. */
function quit(s: State, seat: number): void {
  const p = s.men[seat]!;
  noteQuit(s, seat);
  lose(s, p);
  Object.assign(p, { m: 5, gone: 0, vx: 0, vz: 0, vy: 0, y: 0, cc: 0, sl: 0, ch: 0, wi: 0, call: 0, safe: 0 });
}
const award = (s: State, side: number): void => { s.wins[side as 0 | 1] = Math.max(s.wins[side as 0 | 1], s.wins[1 - side]! + 1); s.ph = 'over'; };

/** Somebody who is out: flung back, down on the floor, up again and over to the side to watch. */
function fallen(s: State, p: Person): void {
  p.gone += 1;
  if (p.m === 4) {
    p.vy -= 13 * DT;
    p.y = Math.max(0, p.y + p.vy * DT);
    if (p.y === 0) { p.vy = 0; p.vx *= 0.9; p.vz *= 0.9; }
    p.x = clamp(p.x + p.vx * DT, -BOARDS.x + 0.3, BOARDS.x - 0.3);
    p.z = clamp(p.z + p.vz * DT, -BOARDS.z + 0.3, BOARDS.z - 0.3);
    if (p.gone >= TIME.down) p.m = 5;
    return;
  }
  const [x, z] = bench(p.team, p.seat - 1);
  const [dx, dz] = [x - p.x, z - p.z];
  const d = length(dx, dz);
  if (d < 0.12) { p.vx = 0; p.vz = 0; p.r = wrap(p.r + clamp(wrap(heading(-p.x, -p.z * 0.4) - p.r), -0.2, 0.2)); return; }
  const v = Math.min(3.6, d * 4);
  p.vx = (dx / d) * v; p.vz = (dz / d) * v;
  p.x += p.vx * DT; p.z += p.vz * DT;
  p.r = wrap(p.r + clamp(wrap(heading(dx, dz) - p.r), -0.3, 0.3));
}

const pickOf = (raw: unknown, list: readonly number[], other: number): number => (list.includes(Number(raw)) ? Number(raw) : other);

export function create(settings: ArenaSettings, seats: number, seed: number, people = 1): State {
  const teams = teamsFor(settings, seats, people);
  const s: State = {
    people, k: 0, rng: seed >>> 0, map: Math.max(0, placeIn(settings)), special: settings.special === 'on', last1: [false, false], ph: 'count', t: TIME.meet, left: 0, length: T(pickOf(settings.seconds, [60, 90, 120], 90)), round: 1, wins: [0, 0], need: pickOf(settings.wins, [1, 2, 3], 2), last: -1, back: COURT.z,
    window: WINDOW[String(settings.catch)] ?? WINDOW.normal!, rescue: settings.rescue === true || settings.rescue === 'on',
    men: Array.from({ length: seats }, (_, i) => ({ team: teams[i]!, b: 0, score: 0, hits: 0, catches: 0, dodges: 0, passes: 0, stood: 0, outs: 0, manhits: 0, manouts: 0, mancatches: 0 }) as Person),
    balls: Array.from({ length: pickOf(settings.balls, [3, 5, 6], 5) }, () => ({ n: 0, a: 0, q: 0 }) as Flying),
    ev: [],
  };
  lineUp(s);
  return s;
}

const flags = (p: Man): number => (p.safe > 0 ? FLAG.safe : 0) + (p.ch > 0 ? FLAG.charge : 0) + (p.wi > 0 ? FLAG.wind : 0) + (p.cc > 0 ? FLAG.brace : 0) + (p.call > 0 ? FLAG.call : 0) + (p.wi > 0 && p.wk === 1 ? FLAG.pass : 0) + (p.br > 0 ? FLAG.breath : 0);

export function view(s: State, seat: number): View {
  const me = s.men[seat];
  return {
    k: s.k, me: seat, map: s.map, ph: s.ph, t: s.t, left: s.left, round: s.round, wins: [s.wins[0], s.wins[1]], need: s.need, last: s.last, back: s.back, window: s.window,
    team: s.men.map((p) => p.team),
    men: s.men.map((p) => ({ x: p.x, z: p.z, y: p.y, vx: p.vx, vz: p.vz, r: p.r, m: p.m, h: p.h, f: flags(p) })),
    score: s.men.map((p) => p.score),
    own: me ? { team: me.team, x: me.x, z: me.z, y: me.y, vx: me.vx, vz: me.vz, vy: me.vy, r: me.r, m: me.m, h: me.h, ho: me.ho, ch: me.ch, wi: me.wi, pw: me.pw, wk: me.wk, ax: me.ax, az: me.az, cc: me.cc, sl: me.sl, cb: me.cb, cs: me.cs, cj: me.cj, call: me.call, b: me.b, safe: me.safe, br: me.br } : null,
    balls: s.balls.map((b) => ({ x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, s: b.s, by: b.by, to: b.to, p: b.p, c: b.c, n: b.n, a: b.a, q: b.q })),
    ev: s.ev,
  };
}

/** Ahead of the server, on the phone: my own body, and every ball in the air. What a ball does to somebody else is only ever said by the server. */
export function predict(v: View, input: Input): void {
  v.k += 1;
  const p = v.own;
  if (p) {
    const act = drive(p, input, v.ph !== 'play', v.back, v.window, v.map, v.k);
    const mine = v.men[v.me]!;
    if (p.m < 4) Object.assign(mine, { x: p.x, z: p.z, y: p.y, vx: p.vx, vz: p.vz, r: p.r, m: p.m, f: flags(p) });
    const b = v.balls[p.h];
    if (b) {
      if (act > 0 && !(act === 1 && b.c)) { if (launch(b, p, v.me, v.men, v.team, act as 1 | 2, v.left < 0 ? 1.12 : 1, (i) => (v.men[i]!.f & FLAG.call) !== 0)) { p.h = -1; mine.h = -1; } } else Object.assign(b, { x: p.x + sin(p.r) * 0.3, y: p.y + 1.1, z: p.z + cos(p.r) * 0.3 });
    }
  }
  for (const b of v.balls) {
    if (b.s === 1) continue;
    for (let j = 0; j < SUB; j += 1) {
      // It waits at a body it reached until the server says what became of it.
      if (b.s === 2 && v.men.some((q, i) => v.team[i] !== v.team[b.by] && standing(q) && !(q.f & FLAG.safe) && touches(b, q))) break;
      const t = roll(b, DT / SUB, v.map, v.k);
      if (t && !(t & 4) && b.s > 1) { b.s = 0; b.to = -1; }
    }
  }
}

export const dodgeballSim: PartySim<State, View> = {
  id: 'dodgeball',
  seats: (settings, people) => crewPlan(settings, people)?.length ?? Math.max(pickOf(settings.size, [2, 3, 4], 4) * 2, Math.min(8, people + (people % 2))),
  create,
  rest: [0, 0, 0, 0, 0],
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 5 || !raw.every((x) => Number.isInteger(x))) return null;
    const [x, z, b, ax, az] = raw as [number, number, number, number, number];
    if (Math.abs(x) > 100 || Math.abs(z) > 100 || b < 0 || b > BUTTONS || Math.abs(ax) > 100 || Math.abs(az) > 100) return null;
    return [x, z, b, ax, az];
  },
  step,
  bot: botInput,
  view,
  predict,
  places: (v) => v.men.map((m, i) => (i === v.me && v.own && m.m < 4 ? [v.own.x, v.own.z, v.own.r] : [m.x, m.z, m.r])),
  over: (s) => s.ph === 'over',
  quit,
  sideOf: (s, seat) => s.men[seat]!.team,
  award,
  // Only the own team hears what it plans.
  talk: (s, players) => (s.ph === 'over' ? openTalk(players) : inTeams(players, (_, i) => s.men[i]!.team)),
  result(s) {
    const score = s.men.map((p) => p.score);
    const winner = s.wins[0] !== s.wins[1] ? (s.wins[0] > s.wins[1] ? 0 : 1) : sum(s, 0) !== sum(s, 1) ? (sum(s, 0) > sum(s, 1) ? 0 : 1) : -1;
    let won = -1;
    s.men.forEach((p, i) => { if (p.team === winner && (won === -1 || p.score > score[won]!)) won = i; });
    return {
      score, won, side: s.men.flatMap((p, i) => (p.team === winner ? [i] : [])),
      stats: { hits: s.men.map((p) => p.hits), catches: s.men.map((p) => p.catches), dodges: s.men.map((p) => p.dodges), passes: s.men.map((p) => p.passes), stood: s.men.map((p) => p.stood), outs: s.men.map((p) => p.outs), rounds: s.men.map((p) => s.wins[p.team === 1 ? 1 : 0]), manhits: s.men.map((p) => p.manhits), manouts: s.men.map((p) => p.manouts), mancatches: s.men.map((p) => p.mancatches) },
    };
  },
};
