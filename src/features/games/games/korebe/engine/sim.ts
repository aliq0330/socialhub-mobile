import type { ArenaSettings, BotLevel, Input } from '../../../kit/arena/types.ts';
import { draw } from '../../../kit/arena/types.ts';
import { hasQuit, isPerson, noteQuit, type Quits } from '../../../kit/arena/party.ts';
import type { PartySim } from '../../../kit/arena/party.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { botInput } from './bot.ts';
import { FLOOR, atWater, onCarpet, settle } from './hall.ts';

/**
 * Körebe: one of seven is blindfolded (the "ebe") and must catch somebody and say who it is; then that one is blindfolded. The blindfolded player is never
 * told where the others are: only what can be heard (with an error that grows with the distance) and who is within an arm's length.
 */
export const HZ = 30;
const DT = 1 / HZ;
export const SEATS = 7;
export const BTN = { run: 1, sneak: 2, dash: 4, main: 8, listen: 16 } as const;
const BUTTONS = 31;

export const PACE: Readonly<Record<string, number>> = { calm: 0.88, normal: 1, fast: 1.13 };
export const EARS: Readonly<Record<string, number>> = { faint: 0.78, normal: 1, sharp: 1.28 };
export const SPEED = { sneak: 1.25, walk: 2.25, run: 3.75, dash: 6.6, blindWalk: 2.3, blindRun: 3.25, lunge: 5.6 } as const;
const T = (seconds: number): number => Math.round(seconds * HZ);
export const TIME = {
  intro: T(4), turn: T(3), guess: T(9), clue2: T(2.2), clue3: T(4.6), reveal: T(3.4), dash: T(0.27), dashAgain: T(6), clapAgain: T(2.4), touchAgain: T(5), lunge: T(0.3), lungeAgain: T(1.5), stun: T(0.75),
  listen: T(2.6), listenAgain: T(7), safe: T(3.5), gong: T(24), gongLate: T(9), late: T(65), pass: T(100), giggle: T(7), sweet: T(8), sweetLife: T(22),
} as const;
/** How far a sound carries on bare wood, metres. */
export const CARRY = { walk: 4.2, run: 7.4, dash: 6.5, clap: 16, touch: 4, giggle: 7, sweet: 6, gong: 40 } as const;
export const REACH = { touch: 1.3, feel: 1.45, catch: 0.86, bump: 0.5, dare: 2.5, sweet: 0.55 } as const;
export const POINTS = { free: 1, dare: 4, clapFar: 10, clapNear: 40, touch: 80, sweet: 40, catch: 60, right: 120, quick: 60, fooled: 70 } as const;

/** One body. Everything `drive` needs is in here, so that a phone can move its own ahead of the server. */
export interface Man {
  x: number; z: number; vx: number; vz: number;
  /** Direction: 0 = towards +z, growing towards +x. */
  r: number;
  /** 0 stands, 1 walks, 2 runs, 3 sneaks, 4 dashes or lunges. */
  m: 0 | 1 | 2 | 3 | 4;
  /** Breath 0..1; empty = out of breath until a quarter is back. */
  st: number; puff: 0 | 1;
  /** Steps left of the dash or lunge, of standing still after a miss, of listening. */
  dash: number; stun: number; lis: number;
  /** Steps until dash, clap or catch, touch, listening work again. */
  cd: number; cm: number; ct: number; cl: number;
  /** Buttons in the last step. */
  b: number;
  /** Cannot be caught for so many steps. */
  safe: number;
}
interface Person extends Man {
  score: number; frac: number;
  /** Metres since the last heard step; steps without moving. */
  way: number; still: number;
  girl: boolean; tall: boolean;
  /** Steps spent blindfolded; how often: caught, caught somebody, touched, clapped. */
  blind: number; got: number; hits: number; /** Between people only. */ mancaught: number; manheld: number; touch: number; claps: number; sweets: number;
}
export type Kind = 'step' | 'clap' | 'touch' | 'giggle' | 'gong' | 'sweet' | 'dash';
/** A sound the blindfolded player heard: step, kind, about where, how far off that may be (metres). */
export type Heard = readonly [k: number, kind: Kind, x: number, z: number, err: number];
/** What happened: step, what, whose seat, where, a number. */
export type Happened = readonly [k: number, kind: string, seat: number, x: number, z: number, n: number];
export type Phase = 'intro' | 'play' | 'guess' | 'reveal' | 'over';
interface Grab { seat: number; options: number[]; at: number; pick: number; right: boolean; swap: boolean }

export interface State extends Quits {
  k: number; rng: number;
  ph: Phase;
  /** Steps left in the phase (intro, guess, reveal). */
  t: number;
  left: number;
  ebe: number;
  /** Everybody's points when the blindfold went on. */
  then: number[];
  /** Steps this blindfold has been worn; until the next gong. */
  worn: number; gong: number;
  pace: number; ears: number;
  men: Person[];
  sweets: [number, number, number][];
  sweetIn: number;
  grab: Grab | null;
  heard: Heard[];
  ev: Happened[];
}

export interface SeenMan { x: number; z: number; r: number; m: Man['m']; /** FLAG bits. */ f: number }
export const FLAG = { safe: 1, dash: 2, stun: 4, listen: 8 } as const;
/** Bits of `View.who`. */
export const WHO = { girl: 1, tall: 2 } as const;
export interface View {
  k: number; me: number;
  ph: Phase; t: number; left: number; ebe: number;
  /** Steps until the blindfold goes on by itself. */
  pass: number;
  men: (SeenMan | null)[];
  /** WHO bits by seat. */
  who: number[];
  /** The blindfolded player sees the others' points as they were when the blindfold went on. */
  score: number[];
  /** My own body, with everything needed to move it here. */
  own: Man | null;
  pace: number;
  sweets: [number, number, number][];
  /** For the blindfolded: what was heard, and bodies within an arm's length (without a name). */
  heard: Heard[];
  near: [number, number][];
  ev: Happened[];
  /** Somebody is held. `seat` is -1 while I do not know it. Clues come one after the other. */
  grab: { seat: number; options: number[]; x: number; z: number; pick: number; right: boolean; swap: boolean; girl: boolean | null; tall: boolean | null; /** One of the three it is not, -1 = not said yet. */ not: number } | null;
}

const man = (x: number, z: number): Person => ({
  x, z, vx: 0, vz: 0, r: 0, m: 0, st: 1, puff: 0, dash: 0, stun: 0, lis: 0, cd: 0, cm: 0, ct: 0, cl: 0, b: 0, safe: 0,
  score: 0, frac: 0, way: 0, still: 0, girl: false, tall: false, blind: 0, got: 0, hits: 0, mancaught: 0, manheld: 0, touch: 0, claps: 0, sweets: 0,
});
const down = (v: number): number => (v > 0 ? v - 1 : 0);
const wrap = (a: number): number => { let v = a; while (v > 3.141592653589793) v -= 6.283185307179586; while (v < -3.141592653589793) v += 6.283185307179586; return v; };

/** One step of one body: the same on the server and, ahead of it, on its own phone. */
export function drive(p: Man, i: Input, blind: boolean, held: boolean, pace: number): void {
  const buttons = i[2]! & BUTTONS;
  const pressed = buttons & ~p.b;
  p.b = buttons;
  p.cd = down(p.cd); p.cm = down(p.cm); p.ct = down(p.ct); p.cl = down(p.cl); p.safe = down(p.safe);
  p.stun = down(p.stun);
  let dx = i[0]! / 100;
  let dz = i[1]! / 100;
  const len = length(dx, dz);
  if (len > 1) { dx /= len; dz /= len; }
  const push = Math.min(1, len);
  if (held) { p.vx = 0; p.vz = 0; p.m = 0; p.dash = 0; p.lis = 0; return; }
  const frozen = p.stun > 0;
  if (!frozen && p.dash === 0) {
    if (blind ? pressed & BTN.main && p.cm === 0 : pressed & BTN.dash && p.cd === 0) {
      p.dash = blind ? TIME.lunge : TIME.dash;
      if (blind) { p.cm = TIME.lungeAgain; p.lis = 0; } else p.cd = TIME.dashAgain;
      if (push > 0.2 && !blind) p.r = heading(dx, dz);
    } else if (blind && pressed & BTN.listen && p.cl === 0) { p.lis = TIME.listen; p.cl = TIME.listenAgain; }
  }
  let speed = 0;
  let [tx, tz] = [dx, dz];
  if (p.dash > 0) {
    p.dash -= 1;
    speed = blind ? SPEED.lunge : SPEED.dash;
    [tx, tz] = [sin(p.r), cos(p.r)];
    p.m = 4;
    p.vx = tx * speed * pace;
    p.vz = tz * speed * pace;
  } else {
    if (p.lis > 0) p.lis = push > 0.25 ? 0 : p.lis - 1;
    const wants = (buttons & BTN.run) !== 0 && push > 0.35 && p.puff === 0;
    const run = wants && p.st > 0;
    const sneak = !blind && ((buttons & BTN.sneak) !== 0 || push < 0.5);
    p.m = push < 0.08 || frozen ? 0 : run ? 2 : sneak ? 3 : 1;
    speed = frozen ? 0 : p.m === 2 ? (blind ? SPEED.blindRun : SPEED.run) : p.m === 3 ? SPEED.sneak * Math.max(0.55, Math.min(1, push * 1.6)) : p.m === 1 ? (blind ? SPEED.blindWalk * Math.max(0.35, push) : SPEED.walk * Math.max(0.75, push)) : 0;
    const k = blind ? 0.24 : 0.36;
    const n = push > 1e-6 ? 1 / push : 0;
    p.vx += (tx * n * speed * pace - p.vx) * k;
    p.vz += (tz * n * speed * pace - p.vz) * k;
    if (p.m === 0 && length(p.vx, p.vz) < 0.05) { p.vx = 0; p.vz = 0; }
    if (p.m !== 0) p.r = wrap(p.r + clamp(wrap(heading(dx, dz) - p.r), -0.42, 0.42));
  }
  if (p.m === 2) { p.st = Math.max(0, p.st - DT / (blind ? 3.2 : 5)); if (p.st === 0) p.puff = 1; } else p.st = Math.min(1, p.st + DT / (p.m === 0 || p.m === 3 ? 4.5 : 7));
  if (p.puff && p.st > 0.25) p.puff = 0;
  p.x += p.vx * DT;
  p.z += p.vz * DT;
  settle(p);
}

const say = (s: State, kind: string, seat: number, x: number, z: number, n = 0): void => {
  s.ev.push([s.k, kind, seat, Math.round(x * 100) / 100, Math.round(z * 100) / 100, Math.round(n * 100) / 100]);
  if (s.ev.length > 12) s.ev.splice(0, s.ev.length - 12);
};
const give = (p: Person, points: number): void => { p.score += points; };
const apart = (a: Man, b: Man): number => length(a.x - b.x, a.z - b.z);

/** How far this runner's steps carry right now: what the ring on the floor shows, too. */
export function noise(p: Pick<Man, 'x' | 'z' | 'm'>): number {
  const base = p.m === 2 ? CARRY.run : p.m === 1 ? CARRY.walk : p.m === 4 ? CARRY.dash : 0;
  return base * (onCarpet(p.x, p.z) ? 0.55 : 1) * (atWater(p.x, p.z) ? 0.6 : 1);
}

/** Does the blindfolded player hear this, and where does it seem to come from? */
function sound(s: State, kind: Kind, x: number, z: number, carry: number): void {
  const e = s.men[s.ebe]!;
  const d = length(x - e.x, z - e.z);
  const focus = e.lis > 0 ? 1.7 : e.m === 2 || e.m === 4 ? 0.5 : e.m === 1 ? 0.88 : 1.1;
  const range = carry * s.ears * focus * (atWater(e.x, e.z) ? 0.65 : 1);
  if (d > range) return;
  const err = kind === 'touch' ? 0.1 : Math.min(3, (0.18 + d * 0.13 + (kind === 'gong' ? 0.9 : 0)) * (e.lis > 0 ? 0.35 : 1) / s.ears);
  const a = draw(s) * 6.283185307179586;
  const o = err * Math.sqrt(draw(s));
  s.heard.push([s.k, kind, clamp(x + sin(a) * o, -6.6, 6.6), clamp(z + cos(a) * o, -4.6, 4.8), Math.round(err * 100) / 100]);
  if (s.heard.length > 16) s.heard.splice(0, s.heard.length - 16);
}

/** The blindfold goes round somebody's eyes: they turn in circles by the fountain while the others spread. */
function blindfold(s: State, seat: number, steps: number): void {
  s.ebe = seat;
  s.ph = 'intro';
  s.t = steps;
  s.worn = 0;
  s.gong = TIME.gong;
  s.heard = [];
  s.grab = null;
  s.then = s.men.map((p) => p.score);
  const e = s.men[seat]!;
  Object.assign(e, { lis: 0, dash: 0, stun: 0, cm: 0, cl: 0, vx: 0, vz: 0, m: 0, st: 1, puff: 0, safe: 0 });
}

function clap(s: State, p: Person, seat: number): void {
  const e = s.men[s.ebe]!;
  const d = apart(p, e);
  const n = Math.round(POINTS.clapFar + (POINTS.clapNear - POINTS.clapFar) * clamp((7 - d) / 5.5, 0, 1));
  p.cm = TIME.clapAgain;
  p.claps += 1;
  give(p, n);
  say(s, 'clap', seat, p.x, p.z, n);
  sound(s, 'clap', p.x, p.z, CARRY.clap);
}

function grab(s: State, seat: number): void {
  const p = s.men[seat]!;
  // The three names: the caught one, one who feels the same at first touch, and one more; mixed.
  const rest = s.men.map((_, i) => i).filter((i) => i !== s.ebe && i !== seat && !hasQuit(s, i));
  for (let i = rest.length - 1; i > 0; i -= 1) { const j = Math.floor(draw(s) * (i + 1)); [rest[i], rest[j]] = [rest[j]!, rest[i]!]; }
  rest.sort((a, b) => Number(s.men[b]!.girl === p.girl) - Number(s.men[a]!.girl === p.girl));
  const options = [seat, ...rest.slice(0, 2)];
  for (let i = options.length - 1; i > 0; i -= 1) { const j = Math.floor(draw(s) * (i + 1)); [options[i], options[j]] = [options[j]!, options[i]!]; }
  s.ph = 'guess';
  s.t = TIME.guess;
  s.grab = { seat, options, at: s.k, pick: -1, right: false, swap: false };
  s.heard = [];
  if (isPerson(s, s.ebe) && isPerson(s, seat)) { s.men[s.ebe]!.mancaught += 1; p.manheld += 1; }
  s.men[s.ebe]!.got += 1;
  p.hits += 1;
  give(s.men[s.ebe]!, POINTS.catch);
  say(s, 'caught', seat, p.x, p.z, POINTS.catch);
}

/** Whoever wore the blindfold least takes it next. */
function next(s: State): number {
  let to = -1;
  for (let i = 0; i < s.men.length; i += 1) if (i !== s.ebe && !hasQuit(s, i) && (to === -1 || s.men[i]!.blind < s.men[to]!.blind)) to = i;
  return to;
}
/** Somebody leaves the match. A blindfold goes to the next one, a held person's place is empty and it goes on. */
function quit(s: State, seat: number): void {
  noteQuit(s, seat);
  Object.assign(s.men[seat]!, { score: 0, vx: 0, vz: 0, m: 0 });
  s.then[seat] = 0;
  if (s.ph === 'over') return;
  const to = next(s);
  if (seat === s.ebe && to >= 0) {
    const e = s.men[to]!;
    say(s, 'pass', to, e.x, e.z);
    blindfold(s, to, TIME.turn);
  } else if (s.grab?.seat === seat) { s.grab = null; s.ph = s.left <= 0 ? 'over' : 'play'; }
}

function answer(s: State, pick: number): void {
  const g = s.grab!;
  const e = s.men[s.ebe]!;
  g.pick = pick;
  g.right = pick === g.seat;
  g.swap = g.right;
  if (g.right) { const n = POINTS.right + Math.round((POINTS.quick * s.t) / TIME.guess); give(e, n); say(s, 'right', s.ebe, e.x, e.z, n); } else { give(s.men[g.seat]!, POINTS.fooled); say(s, 'wrong', g.seat, e.x, e.z, POINTS.fooled); }
  s.ph = 'reveal';
  s.t = TIME.reveal;
}

export function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  s.left -= 1;
  const held = s.ph === 'guess' || s.ph === 'reveal';
  const n = s.men.length;
  const was = s.men.map((p) => p.b);
  for (let i = 0; i < n; i += 1) if (!hasQuit(s, i)) drive(s.men[i]!, inputs[i]!, i === s.ebe, held || (i === s.ebe && s.ph === 'intro'), s.pace);
  const e = s.men[s.ebe]!;

  if (s.ph === 'intro') {
    e.r = wrap(e.r + (s.t / TIME.intro) * 0.34);
    if ((s.t -= 1) <= 0) { s.ph = 'play'; say(s, 'go', s.ebe, e.x, e.z); }
  } else if (s.ph === 'guess') {
    s.t -= 1;
    // the pick travels with the buttons: 1, 2 or 3 above the five of them
    const pick = (inputs[s.ebe]![2]! >> 5) - 1;
    if (pick >= 0 && s.k - s.grab!.at > 12) answer(s, s.grab!.options[pick] ?? -1);
    else if (s.t <= 0) answer(s, -1);
    return;
  } else if (s.ph === 'reveal') {
    if ((s.t -= 1) > 0) return;
    const g = s.grab!;
    if (s.left <= 0) { s.ph = 'over'; return; }
    if (g.swap) { const old = s.ebe; blindfold(s, g.seat, TIME.turn); s.men[old]!.safe = TIME.safe; } else {
      const c = s.men[g.seat]!;
      c.safe = TIME.safe + TIME.stun;
      e.stun = TIME.stun * 2;
      s.ph = 'play';
      s.grab = null;
    }
    return;
  }

  // ---- everybody else: sounds, claps, touches, sweets, points
  for (let i = 0; i < n; i += 1) {
    if (hasQuit(s, i)) continue;
    if (i === s.ebe) { s.men[i]!.blind += 1; continue; }
    const p = s.men[i]!;
    const pressed = p.b & ~was[i]!;
    const d = apart(p, e);
    const far = length(p.vx, p.vz) * DT;
    p.way += far;
    p.still = far > 0.004 ? 0 : p.still + 1;
    if (p.m === 4 && p.dash === TIME.dash - 1) { say(s, 'dash', i, p.x, p.z); sound(s, 'dash', p.x, p.z, noise(p)); }
    if (p.way > (p.m === 2 ? 0.95 : 0.72)) { p.way = 0; if (p.m !== 3) sound(s, 'step', p.x, p.z, noise(p)); }
    if (s.ph === 'play' && pressed & BTN.main) {
      if (d < REACH.touch && p.ct === 0 && p.safe === 0) {
        p.ct = TIME.touchAgain;
        p.cm = Math.max(p.cm, TIME.clapAgain >> 1);
        p.touch += 1;
        give(p, POINTS.touch);
        say(s, 'touch', i, p.x, p.z, POINTS.touch);
        sound(s, 'touch', p.x, p.z, CARRY.touch * 3);
      } else if (p.cm === 0) clap(s, p, i);
    }
    // who stands still for long starts to giggle
    if (p.still > TIME.giggle) { p.still = T(2); say(s, 'giggle', i, p.x, p.z); sound(s, 'giggle', p.x, p.z, CARRY.giggle); }
    if (s.ph === 'play') {
      p.frac += (POINTS.free + (d < REACH.dare && p.safe === 0 ? POINTS.dare : 0)) * DT;
      if (p.frac >= 1) { p.frac -= 1; give(p, 1); }
    }
    for (let j = s.sweets.length - 1; j >= 0; j -= 1) {
      const w = s.sweets[j]!;
      if (length(p.x - w[0], p.z - w[1]) > REACH.sweet) continue;
      s.sweets.splice(j, 1);
      p.sweets += 1;
      give(p, POINTS.sweet);
      say(s, 'sweet', i, w[0], w[1], POINTS.sweet);
      sound(s, 'sweet', p.x, p.z, CARRY.sweet);
    }
  }
  // friends do not stand inside each other
  for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
    if (i === s.ebe || j === s.ebe || hasQuit(s, i) || hasQuit(s, j)) continue;
    const [a, b] = [s.men[i]!, s.men[j]!];
    const d = apart(a, b);
    if (d > 0.5) continue;
    const k = d > 1e-6 ? ((0.5 - d) / d) * 0.18 : 0.05;
    const [ox, oz] = d > 1e-6 ? [(a.x - b.x) * k, (a.z - b.z) * k] : [k, 0];
    a.x += ox; a.z += oz; b.x -= ox; b.z -= oz;
    settle(a);
    settle(b);
  }

  if ((s.sweetIn -= 1) <= 0) {
    s.sweetIn = TIME.sweet;
    s.sweets = s.sweets.filter((w) => s.k - w[2] < TIME.sweetLife);
    if (s.sweets.length < 3) {
      const spot = { x: (draw(s) * 2 - 1) * (FLOOR.x - 0.4), z: FLOOR.back + 0.4 + draw(s) * (FLOOR.front - FLOOR.back - 0.8) };
      settle(spot);
      s.sweets.push([Math.round(spot.x * 100) / 100, Math.round(spot.z * 100) / 100, s.k]);
    }
  }

  if (s.ph === 'play') {
    s.worn += 1;
    const lunged = e.b & BTN.main && !(was[s.ebe]! & BTN.main) && e.dash === TIME.lunge - 1;
    if (lunged) say(s, 'lunge', s.ebe, e.x, e.z);
    // ---- a catch: in a lunge whoever is in front of the hands; walking, only who is run into
    let caught = -1;
    let best = 9;
    for (let i = 0; i < n; i += 1) {
      const p = s.men[i]!;
      if (i === s.ebe || p.safe > 0 || hasQuit(s, i)) continue;
      const d = apart(p, e);
      const ahead = d > 1e-6 ? ((p.x - e.x) * sin(e.r) + (p.z - e.z) * cos(e.r)) / d : 1;
      if ((d < REACH.bump || (e.m === 4 && d < REACH.catch && ahead > 0.35)) && d < best) { best = d; caught = i; }
    }
    if (caught !== -1) grab(s, caught);
    else {
      if (e.m === 4 && e.dash === 0) { e.stun = TIME.stun; say(s, 'miss', s.ebe, e.x, e.z); }
      if ((s.gong -= 1) <= 0) {
        s.gong = s.worn > TIME.late ? TIME.gongLate : TIME.gong;
        say(s, 'gong', -1, 0, 0);
        for (let i = 0; i < n; i += 1) if (i !== s.ebe && !hasQuit(s, i) && s.men[i]!.safe === 0) sound(s, 'gong', s.men[i]!.x, s.men[i]!.z, CARRY.gong);
      }
      if (s.worn > TIME.pass) {
        // nobody caught for long: whoever wore it least takes the blindfold
        const to = next(s);
        const old = s.ebe;
        say(s, 'pass', to, e.x, e.z);
        blindfold(s, to, TIME.turn);
        s.men[old]!.safe = TIME.safe;
      }
    }
  }
  if (s.left <= 0 && (s.ph === 'play' || s.ph === 'intro')) { s.ph = 'over'; say(s, 'over', -1, 0, 0); }
}

const FIGURES = [true, false, true, false, true, false, true];
const TALL = [false, true, true, false, false, true, false];

export function create(settings: ArenaSettings, seats: number, seed: number, people = 1): State {
  const minutes = Number(settings.minutes);
  const s: State = {
    people, k: 0, rng: seed >>> 0, ph: 'intro', t: TIME.intro, left: T((minutes >= 1 && minutes <= 10 ? minutes : 4) * 60), ebe: 0, worn: 0, gong: TIME.gong,
    pace: PACE[String(settings.pace)] ?? 1, ears: EARS[String(settings.ears)] ?? 1, men: [], sweets: [], sweetIn: TIME.sweet >> 1, grab: null, then: Array.from({ length: seats }, () => 0), heard: [], ev: [],
  };
  const turn = draw(s) * 6.283185307179586;
  for (let i = 0; i < seats; i += 1) {
    const a = turn + (i / seats) * 6.283185307179586;
    const p = man(sin(a) * 4.3, cos(a) * 2.9 + 0.2);
    settle(p);
    p.r = wrap(a + 3.141592653589793);
    p.girl = FIGURES[i % 7]!;
    p.tall = TALL[i % 7]!;
    s.men.push(p);
  }
  // somebody is drawn; they stand by the fountain, in front of everybody
  s.ebe = Math.floor(draw(s) * seats);
  Object.assign(s.men[s.ebe]!, { x: 0, z: 1.75, r: 0 });
  return s;
}

/** Sees everything: runners, spectators. The blindfolded player only sees what is said here. */
export function view(s: State, seat: number): View {
  const blind = seat === s.ebe && s.ph !== 'over';
  const e = s.men[s.ebe]!;
  const g = s.grab;
  const open = !blind || (s.ph === 'reveal' && g!.swap);
  const knows = !blind || s.ph === 'reveal';
  const seen = (i: number): SeenMan | null => {
    if (hasQuit(s, i) && s.ph !== 'over') return null;
    if (!open && i !== seat && !(knows && g?.seat === i)) return null;
    const p = s.men[i]!;
    return { x: p.x, z: p.z, r: p.r, m: p.m, f: (p.safe > 0 ? 1 : 0) + (p.dash > 0 ? 2 : 0) + (p.stun > 0 ? 4 : 0) + (p.lis > 0 ? 8 : 0) };
  };
  const c = g ? s.men[g.seat]! : null;
  const since = g ? s.k - g.at : 0;
  const me = s.men[seat];
  return {
    k: s.k, me: seat, ph: s.ph, t: s.t, left: s.left, ebe: s.ebe, pass: Math.max(0, TIME.pass - s.worn),
    men: s.men.map((_, i) => seen(i)),
    who: s.men.map((p) => (p.girl ? 1 : 0) + (p.tall ? 2 : 0)),
    score: s.men.map((p, i) => (blind && i !== seat ? s.then[i]! : p.score)),
    own: me ? { x: me.x, z: me.z, vx: me.vx, vz: me.vz, r: me.r, m: me.m, st: me.st, puff: me.puff, dash: me.dash, stun: me.stun, lis: me.lis, cd: me.cd, cm: me.cm, ct: me.ct, cl: me.cl, b: me.b, safe: me.safe } : null,
    pace: s.pace,
    sweets: open ? s.sweets : [],
    heard: blind && s.ph === 'play' ? s.heard : [],
    near: blind && s.ph === 'play' ? s.men.filter((p, i) => i !== s.ebe && !hasQuit(s, i) && apart(p, e) < REACH.feel).sort((a, b) => apart(a, e) - apart(b, e)).map((p) => [Math.round(p.x * 20) / 20, Math.round(p.z * 20) / 20]) : [],
    // what the others do reaches the blindfolded player as sounds only
    ev: open ? s.ev : s.ev.filter((x) => x[2] === seat || x[2] === -1 || (knows && x[1] === 'wrong') || x[1] === 'go' || x[1] === 'pass' || x[1] === 'right').map((x) => x),
    grab: g && c ? { seat: knows ? g.seat : -1, options: g.options, x: c.x, z: c.z, pick: g.pick, right: g.right, swap: g.swap, girl: knows || since > 6 ? c.girl : null, tall: knows || since > TIME.clue2 ? c.tall : null, not: since > TIME.clue3 ? g.options.find((o) => o !== g.seat)! : -1 } : null,
  };
}

export const korebeSim: PartySim<State, View> = {
  id: 'korebe',
  seats: (settings, people) => clamp(Math.max(people, Number(settings.company) || SEATS), 4, SEATS),
  create,
  look(s, seat, look) {
    const p = s.men[seat];
    if (!p) return;
    if (look.startsWith('girl')) p.girl = true; else if (look.startsWith('boy')) p.girl = false;
  },
  rest: [0, 0, 0],
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 3) return null;
    const [x, z, b] = raw as unknown[];
    if (!Number.isInteger(x) || !Number.isInteger(z) || !Number.isInteger(b)) return null;
    if (Math.abs(x as number) > 100 || Math.abs(z as number) > 100 || (b as number) < 0 || (b as number) > 127) return null;
    return [x as number, z as number, b as number];
  },
  step,
  bot: (s, seat, level: BotLevel, memory, rand) => botInput(s, seat, level, memory, rand),
  view,
  predict(v, input) {
    if (!v.own) return;
    const blind = v.me === v.ebe;
    drive(v.own, input, blind, v.ph === 'guess' || v.ph === 'reveal' || v.ph === 'over' || (blind && v.ph === 'intro'), v.pace);
  },
  places: (v) => v.men.map((m, i) => (i === v.me && v.own && v.ph !== 'over' ? [v.own.x, v.own.z, v.own.r] : m ? [m.x, m.z, m.r] : null)),
  over: (s) => s.ph === 'over',
  quit,
  result(s) {
    const score = s.men.map((p) => p.score);
    const best = Math.max(...score);
    const first = score.indexOf(best);
    return {
      score, won: score.lastIndexOf(best) === first ? first : -1,
      stats: { caught: s.men.map((p) => p.got), held: s.men.map((p) => p.hits), touches: s.men.map((p) => p.touch), claps: s.men.map((p) => p.claps), sweets: s.men.map((p) => p.sweets), blind: s.men.map((p) => Math.round(p.blind / HZ)), mancaught: s.men.map((p) => p.mancaught), manheld: s.men.map((p) => p.manheld) },
    };
  },
};
