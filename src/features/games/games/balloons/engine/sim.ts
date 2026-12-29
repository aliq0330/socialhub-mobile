import type { PartySim } from '../../../kit/arena/party.ts';
import { draw, type ArenaSettings, type BotLevel, type Input } from '../../../kit/arena/types.ts';
import { clamp, cos, length, sin } from '../../../kit/physics/num.ts';
import { crewPlan } from '../../../kit/crew.ts';
import { inTeams, openTalk } from '../../../../voice/public.ts';

import { BTN, DT, FLY, MOST, TIME, facing, knock, move, near, newBody, type Body, type World } from './body.ts';
import { botInput } from './bot.ts';
import { GIFTS, GONE, ISLES, T, WARN, above, breaks, hidden, inRock, isles } from './isles.ts';

/**
 * Balon Savaşı: four against four on isles in the sky, three balloons on every back. Balloons are no lives: with each one that bursts one flies lower and
 * falls harder. Out is only who falls into the clouds, and a friend who holds the rope for a moment can still save them. The last team in the sky takes
 * the round. The computer plays the empty seats.
 */
export const SEATS = 8;
export const POINTS = { pop: 10, out: 30, save: 25, last: 20, gift: 5 } as const;

/** What happened: step, what, whose seat (-1 = nobody), where, a number. */
export type Happened = readonly [k: number, kind: string, seat: number, x: number, y: number, z: number, n: number];
export type Phase = 'intro' | 'count' | 'play' | 'won' | 'end' | 'over';
interface Player extends Body {
  team: 0 | 1;
  points: number; pops: number; outs: number; saves: number; lost: number;
  /** Who touched them last, and when. */
  by: number; at: number;
  /** Saved once without a balloon: not a second time in this round. */
  spent: 0 | 1;
  /** On a rope: whose, steps so far, and where from. */
  rope: number; rt: number; hx: number; hy: number; hz: number;
}
/** A dart (0) or a bomb (1): number, kind, seat, step of the round it left, place and speed then. Where it is now follows from that. */
export type Shot = [id: number, kind: 0 | 1, by: number, c0: number, x: number, y: number, z: number, vx: number, vy: number, vz: number];
export interface State {
  k: number; rng: number; seed: number;
  ph: Phase; t: number;
  /** Steps of this round, and how long it is. */
  c: number; long: number;
  round: number; need: number; wins: [number, number];
  /** Who won the last round: 0, 1, -1 = nobody. */
  last: number;
  wind: number; gifts: boolean;
  men: Player[];
  shots: Shot[]; next: number;
  /** The gift that is there now (its place in `GIFTS`), or -1; steps until the next. */
  gift: number; gt: number;
  ev: Happened[];
}

/** FLAG bits of a body that is seen. */
export const FLAG = { ground: 1, glide: 2, fall: 4, rope: 8, stun: 16, safe: 32, dash: 64, out: 128, save: 256, aim: 512 } as const;
/** x, y, z, direction, speed (3), FLAG bits, balloons, the seat at the other end of the rope (or -1), the isle under the feet, shots left. */
export type Seen = [number, number, number, number, number, number, number, number, number, number, number];
export interface View {
  k: number; me: number;
  ph: Phase; t: number; c: number; long: number; seed: number; wind: number;
  round: number; need: number; wins: [number, number]; last: number;
  gift: number;
  men: Seen[]; team: number[];
  points: number[]; pops: number[];
  shots: Shot[];
  own: Body | null;
  ev: Happened[];
}

export const GRAVITY = [2.5, 19] as const;
export const REACH = { save: 13, push: 2.3, blast: 5.6, dart: 1.0 } as const;
const LIVES = [T(1.05), T(1.7)] as const;
export const shotAt = (s: Shot, c: number): [number, number, number] => { const t = (c - s[3]) * DT; return [s[4] + s[7] * t, s[5] + s[8] * t - 0.5 * GRAVITY[s[1]] * t * t, s[6] + s[9] * t]; };

/** Places of a team: side by side, so that nobody stands before somebody else's camera, looking to the other side. */
const PLACES: readonly (readonly [number, number])[] = [[-1.3, 4.2], [1.3, 4.2], [-3.9, 3.4], [3.9, 3.4]];
function place(s: State): void {
  const n = [0, 0];
  for (const p of s.men) {
    const [x, z] = PLACES[n[p.team]! % 4]!;
    n[p.team]! += 1;
    const side = p.team === 0 ? 1 : -1;
    const home = ISLES[p.team === 0 ? 1 : 2]!;
    Object.assign(p, newBody(home.x + x * side, home.y, home.z + z * side, side > 0 ? 0 : 3.141592653589793, p.team === 0 ? 1 : 2), { b: p.b, by: -1, at: 0, spent: 0, rope: -1, rt: 0, hx: 0, hy: 0, hz: 0 });
  }
  s.shots = []; s.c = 0; s.gift = -1; s.gt = T(8);
}
const tell = (s: State, kind: string, seat: number, x: number, y: number, z: number, n: number): void => {
  const r = (v: number): number => Math.round(v * 10) / 10;
  s.ev.push([s.k, kind, seat, r(x), r(y), r(z), r(n)]);
  if (s.ev.length > 18) s.ev.splice(0, s.ev.length - 18);
};

/** Which team every seat plays for. `together`: the people of the room against the computer, as long as there are at most four. */
export function teamsFor(settings: ArenaSettings, people: number): (0 | 1)[] {
  const plan = crewPlan(settings, people);
  if (plan) return plan;
  if (settings.sides !== 'together' || people > 4) return Array.from({ length: SEATS }, (_, i) => (i % 2) as 0 | 1);
  return Array.from({ length: SEATS }, (_, i) => (i < 4 ? 0 : 1));
}

function create(settings: ArenaSettings, seats: number, seed: number, people = 1): State {
  const teams = teamsFor(settings, people);
  const s: State = {
    k: 0, rng: seed >>> 0, seed: (seed >>> 0) % 100_000, ph: 'intro', t: TIME.intro, c: 0, long: T(Number(settings.time) || 75), round: 1, need: Number(settings.rounds) || 3, wins: [0, 0], last: -1,
    wind: settings.wind === 'off' ? 0 : settings.wind === 'strong' ? 1.6 : 1, gifts: settings.gifts !== 'off',
    men: Array.from({ length: seats }, (_, i) => ({ ...newBody(0, 0, 0, 0, -1), team: teams[i % SEATS]!, points: 0, pops: 0, outs: 0, saves: 0, lost: 0, by: -1, at: 0, spent: 0, rope: -1, rt: 0, hx: 0, hy: 0, hz: 0 })),
    shots: [], next: 1, gift: -1, gt: 0, ev: [],
  };
  place(s);
  return s;
}
const world = (s: Pick<State, 'c' | 'long' | 'seed' | 'wind'>): World => ({ c: s.c, long: s.long, seed: s.seed, wind: s.wind });
export const standing = (s: Pick<State, 'men'>, team: number): number => s.men.filter((p) => p.team === team && p.out === 0).length;

/** A balloon of `q` bursts, or, without one, they are thrown a little. */
function struck(s: State, seat: number, by: number, vx: number, vz: number): void {
  const q = s.men[seat]!;
  if (q.safe > 0 || q.out) return;
  if (by >= 0) { q.by = by; q.at = s.k; }
  if (q.n > 0) {
    q.n -= 1; q.safe = TIME.pop; q.air = Math.min(q.air, FLY.flaps[q.n]!); q.lost += 1;
    if (q.fall === 0) { q.vy = Math.max(q.vy, 2.5); q.vx += vx * 0.1; q.vz += vz * 0.1; }
    if (by >= 0) { const p = s.men[by]!; p.pops += 1; p.points += POINTS.pop; }
    tell(s, 'pop', by, q.x, q.y + 2.5, q.z, seat);
  } else {
    const l = length(vx, vz) || 1;
    free(s, seat);
    knock(q, (vx / l) * 9, 5, (vz / l) * 9, TIME.hit);
    q.safe = T(1);
    tell(s, 'hit', by, q.x, q.y + 1, q.z, seat);
  }
}
/** Lets go of a rope, whichever end `seat` holds. */
function free(s: State, seat: number): void {
  const p = s.men[seat]!;
  if (p.sv >= 0) { const q = s.men[p.sv]!; if (q.rope === seat && q.rt < TIME.save) { q.rope = -1; q.rt = 0; q.fall = 1; } p.sv = -1; }
  if (p.rope >= 0 && p.rt < TIME.save) { const q = s.men[p.rope]!; if (q.sv === seat) q.sv = -1; p.rope = -1; p.rt = 0; p.fall = 1; }
}

/** Darts fly where one looks; close to a rival's line they are drawn to them, so that a thumb is enough. */
export function aimAt(men: readonly { x: number; y: number; z: number; vx: number; vy: number; vz: number; n: number; team: number; out: number; safe: number }[], me: { x: number; y: number; z: number; team: number }, yaw: number, pitch: number, reach: number): { dir: [number, number, number]; seat: number } {
  const [fx, fy, fz] = facing(yaw, pitch);
  const o = { x: me.x, y: me.y + 1.45, z: me.z };
  let best = -1; let most = 0.9; let to: [number, number, number] = [fx, fy, fz];
  men.forEach((q, i) => {
    if (q.team === me.team || q.out) return;
    const [bx, by, bz] = [q.x - o.x, q.y + (q.n > 0 ? 1.9 : 1) - o.y, q.z - o.z];
    const far = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
    if (far > reach) return;
    const lead = far / 38;
    const [dx, dy, dz] = [bx + q.vx * lead * 0.8, by + q.vy * lead * 0.4 + 0.5 * GRAVITY[0] * lead * lead, bz + q.vz * lead * 0.8];
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    // up and down counts half: a thumb turns, it seldom tilts
    const flat = length(dx, dz) || 1; const f = length(fx, fz) || 1;
    const turn = (dx * fx + dz * fz) / (flat * f);
    const tilt = Math.abs(dy / l - fy);
    const good = turn - tilt * 0.12 - (q.safe > 0 ? 0.02 : 0) - far * 0.0008;
    if (turn < 0.965 && !(far < 5 && turn > 0.85)) return;
    if (good > most) { most = good; best = i; to = [dx / l, dy / l, dz / l]; }
  });
  return { dir: to, seat: best };
}

function acts(s: State, inputs: readonly Input[], was: readonly number[]): void {
  s.men.forEach((p, i) => {
    if (p.out || p.fall === 2) return;
    const input = inputs[i]!;
    const buttons = input[4]!;
    const pressed = buttons & ~was[i]!;
    const [yaw, pitch] = [input[2]! / 100, input[3]! / 100];

    /* ---- the rope for a friend: hold the push button */
    if (p.sv >= 0) {
      const q = s.men[p.sv]!;
      if (q.rope !== i || q.out) p.sv = -1;
      else if (!(buttons & BTN.push) || p.st > 0 || p.fall) { free(s, i); tell(s, 'let', i, q.x, q.y, q.z, 0); }
      return;
    }
    if (buttons & BTN.push && p.st === 0) {
      const j = helpFor(s.men, i);
      if (j >= 0) {
        const q = s.men[j]!;
        p.sv = j; p.ds = 0;
        Object.assign(q, { rope: i, rt: 0, fall: 2, vx: 0, vy: 0, vz: 0, hx: q.x, hy: q.y, hz: q.z });
        tell(s, 'rope', i, q.x, q.y, q.z, j);
        return;
      }
    }
    if (p.fall || p.st > 6) return;

    /* ---- darts */
    if (buttons & BTN.fire && p.fc === 0 && p.am > 0) {
      p.fc = TIME.fire; p.am -= 1; p.aim = TIME.aim;
      const { dir } = aimAt(s.men, p, yaw, pitch, 36);
      s.shots.push([s.next, 0, i, s.c, p.x + dir[0] * 0.7, p.y + 1.45 + dir[1] * 0.5, p.z + dir[2] * 0.7, dir[0] * 38, dir[1] * 38, dir[2] * 38]);
      s.next += 1;
      p.vx -= dir[0] * (p.g ? 0.6 : 1.4); p.vz -= dir[2] * (p.g ? 0.6 : 1.4);
      tell(s, 'fire', i, p.x + dir[0], p.y + 1.45 + dir[1], p.z + dir[2], 0);
    }
    /* ---- the bomb: in a bow */
    if (pressed & BTN.bomb && p.bc === 0) {
      p.bc = TIME.bomb; p.aim = TIME.aim;
      const c = clamp(pitch, -0.6, 0.7);
      const [fx, fz] = [sin(yaw), cos(yaw)];
      const v = 14.5 * cos(c);
      s.shots.push([s.next, 1, i, s.c, p.x + fx * 0.6, p.y + 1.7, p.z + fz * 0.6, fx * v + p.vx * 0.4, 7 + 13 * sin(c) + Math.max(0, p.vy) * 0.3, fz * v + p.vz * 0.4]);
      s.next += 1;
      tell(s, 'lob', i, p.x, p.y + 1.7, p.z, 0);
    }
    /* ---- the push */
    if (pressed & BTN.push && p.pc === 0) {
      const [mx, mz] = [input[0]! / 100, input[1]! / 100];
      const l = length(mx, mz);
      let [dx, dz] = l > 0.3 ? [mx / l, mz / l] : [sin(yaw), cos(yaw)];
      // the nearest rival in front is meant
      let best = 4.2;
      for (const q of s.men) {
        if (q.team === p.team || q.out || Math.abs(q.y - p.y) > 2.4) continue;
        const d = length(q.x - p.x, q.z - p.z);
        if (d < best && d > 0.01 && ((q.x - p.x) * dx + (q.z - p.z) * dz) / d > 0.35) { best = d; [dx, dz] = [(q.x - p.x) / d, (q.z - p.z) / d]; }
      }
      p.pc = TIME.push; p.ds = TIME.dash; p.dx = dx; p.dz = dz; p.r = Math.abs(dx) + Math.abs(dz) > 0 ? turnTo(dx, dz) : p.r; p.aim = 0;
      tell(s, 'dash', i, p.x, p.y + 1, p.z, 0);
    }
  });
  /* ---- whom a dash meets */
  s.men.forEach((p, i) => {
    if (p.ds === 0 || p.out) return;
    s.men.forEach((q, j) => {
      if (q.team === p.team || q.out || q.fall || p.ds === 0 || q.safe > T(1.0)) return;
      const [dx, dz] = [q.x - p.x, q.z - p.z];
      if (Math.abs(q.y - p.y) > 2.1 || dx * dx + dz * dz > REACH.push * REACH.push || dx * p.dx + dz * p.dz < -0.3) return;
      const k = 1 + 0.09 * q.n;
      free(s, j);
      knock(q, p.dx * 15.5 * k, 7.4, p.dz * 15.5 * k, TIME.shove);
      q.by = i; q.at = s.k; q.safe = Math.max(q.safe, 4);
      p.ds = 0; p.vx *= 0.15; p.vz *= 0.15;
      tell(s, 'shove', i, q.x, q.y + 1.1, q.z, j);
    });
  });
}
const turnTo = (x: number, z: number): number => { const a = Math.abs(x) + Math.abs(z); const t = x / a; const q = 1.5707963267948966; return near(z >= 0 ? q * t : 2 * q - q * t); };

/** A friend who falls near enough for the rope of `seat`, or -1. Also asked by the display and by the computer. */
export function helpFor(men: readonly Pick<Player, 'x' | 'y' | 'z' | 'team' | 'out' | 'fall' | 'g' | 'n' | 'spent'>[], seat: number): number {
  const p = men[seat]!;
  if (p.out || p.fall || p.g === 0) return -1;
  let best = -1; let near_: number = REACH.save;
  men.forEach((q, j) => {
    if (j === seat || q.team !== p.team || q.out || q.fall !== 1 || (q.n === 0 && q.spent)) return;
    const d = length(q.x - p.x, q.z - p.z);
    if (d < near_ && p.y > q.y) { near_ = d; best = j; }
  });
  return best;
}

function ropes(s: State): void {
  s.men.forEach((q, j) => {
    if (q.rope < 0) return;
    const p = s.men[q.rope]!;
    q.rt += 1;
    if (q.rt < TIME.save) {
      // hangs and swings; slowly up already
      const t = q.rt * DT;
      q.x = q.hx + sin(t * 5) * 0.5; q.y = q.hy + t * 1.2; q.z = q.hz; q.vx = q.vy = q.vz = 0;
      q.r = near(q.r + 0.05);
      return;
    }
    if (q.rt === TIME.save) {
      if (q.n > 0) { q.n -= 1; q.lost += 1; tell(s, 'pop', -1, q.x, q.y + 2.5, q.z, j); } else q.spent = 1;
      p.saves += 1; p.points += POINTS.save;
      q.hx = q.x; q.hy = q.y; q.hz = q.z;
      p.sv = -1;
      tell(s, 'saved', q.rope, p.x, p.y + 1, p.z, j);
    }
    /* swung up to the friend in a bow */
    const u = (q.rt - TIME.save) / TIME.lift;
    const [tx, tz] = [p.x - sin(p.r) * 1.1, p.z - cos(p.r) * 1.1];
    const e = u * u * (3 - 2 * u);
    q.x = q.hx + (tx - q.hx) * e; q.z = q.hz + (tz - q.hz) * e;
    q.y = q.hy + (Math.max(p.y, q.hy) + 0.4 - q.hy) * e + 3.4 * 4 * u * (1 - u) * (0.4 + 0.6 * u);
    if (u >= 1) { q.rope = -1; q.rt = 0; q.fall = 0; q.vx = q.vz = 0; q.vy = 0; q.safe = TIME.safe; q.air = FLY.flaps[q.n]!; q.st = 0; }
  });
}

function blast(s: State, shot: Shot, x: number, y: number, z: number): void {
  const by = shot[2];
  const mine = s.men[by]!.team;
  tell(s, 'boom', by, x, y, z, 0);
  s.men.forEach((q, i) => {
    if (q.out || (q.team === mine && i !== by) || q.fall === 2 && q.rt >= TIME.save) return;
    const [dx, dy, dz] = [q.x - x, q.y + 1 - y, q.z - z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.01;
    if (d > REACH.blast) return;
    const k = 1 - (d / REACH.blast) * 0.55;
    const flat = length(dx, dz) || 1;
    if (i === by) { knock(q, (dx / flat) * 9 * k, 13 * k, (dz / flat) * 9 * k, 6); return; }
    if (q.safe > T(0.9)) return;
    free(s, i);
    if (q.fall === 0) knock(q, (dx / flat) * 17 * k, 9.5 * k, (dz / flat) * 17 * k, TIME.blast);
    q.by = by; q.at = s.k;
    if (d < 2.4 && q.n > 0) struck(s, i, by, 0, 0);
    tell(s, 'thrown', by, q.x, q.y + 1, q.z, i);
  });
}

function shots(s: State): void {
  const at = isles(s.c, s.long);
  s.shots = s.shots.filter((shot) => {
    const age = s.c - shot[3];
    if (age <= 0) return true;
    const kind = shot[1];
    const team = s.men[shot[2]]!.team;
    const [ax, ay, az] = shotAt(shot, s.c - 1);
    const [bx, by, bz] = shotAt(shot, s.c);
    const n = kind === 0 ? 4 : 2;
    for (let j = 1; j <= n; j += 1) {
      const t = j / n;
      const [x, y, z] = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t];
      for (let i = 0; i < s.men.length; i += 1) {
        const q = s.men[i]!;
        if (q.team === team || q.out) continue;
        const [dx, dz] = [x - q.x, z - q.z];
        const flat = dx * dx + dz * dz;
        const over = y - q.y;
        const wide = over > 1.9 ? (q.n > 0 ? REACH.dart + 0.1 : 0) : 0.75;
        if (over < -0.2 || over > 3.5 || flat > wide * wide) continue;
        if (kind === 1) { blast(s, shot, x, y, z); return false; }
        if (q.safe > 0) { tell(s, 'block', shot[2], x, y, z, i); return false; }
        struck(s, i, shot[2], shot[7], shot[9]);
        return false;
      }
      if (inRock(at, x, y, z)) { if (kind === 1) blast(s, shot, x, y + 0.2, z); else tell(s, 'miss', shot[2], x, y, z, 0); return false; }
    }
    if (age >= LIVES[kind]) { if (kind === 1) blast(s, shot, bx, by, bz); return false; }
    return by > GONE;
  });
}

function gifts(s: State): void {
  if (!s.gifts) return;
  if (s.gift < 0) {
    s.gt -= 1;
    if (s.gt > 0) return;
    const good = GIFTS.flatMap((g, i) => (s.c + T(10) < breaks(g.on, s.long) ? [i] : []));
    s.gift = good[Math.floor(draw(s) * good.length)] ?? 0;
    const g = GIFTS[s.gift]!; const o = isles(s.c, s.long)[g.on]!;
    tell(s, 'gift', -1, o.x + g.x, o.y + 1.4, o.z + g.z, 0);
    return;
  }
  const g = GIFTS[s.gift]!;
  const o = isles(s.c, s.long)[g.on]!;
  const [x, y, z] = [o.x + g.x, o.y + 1.4, o.z + g.z];
  // who could use a balloon more takes it, when two are there at once
  let who = -1;
  s.men.forEach((p, i) => { if (!p.out && !p.fall && (p.x - x) ** 2 + (p.y + 1 - y) ** 2 + (p.z - z) ** 2 < 3.2 && (who < 0 || p.n < s.men[who]!.n)) who = i; });
  if (who < 0) return;
  const p = s.men[who]!;
  if (p.n < MOST) { p.n += 1; p.air = FLY.flaps[p.n]!; }
  p.am = 4; p.bc = 0; p.points += POINTS.gift;
  s.gift = -1; s.gt = TIME.gift;
  tell(s, 'got', who, x, y, z, p.n);
}

function play(s: State, inputs: readonly Input[]): void {
  s.c += 1;
  const w = world(s);
  const was = s.men.map((p) => p.b);
  s.men.forEach((p, i) => {
    if (p.out) return;
    if (p.fall === 2) { move(p, inputs[i]!, w, () => undefined); return; }
    move(p, inputs[i]!, w, (kind, x, y, z, n) => tell(s, kind, i, x, y, z, n));
  });
  acts(s, inputs, was);
  ropes(s);
  shots(s);
  gifts(s);
  /* ---- bodies do not stand in each other */
  for (let i = 0; i < s.men.length; i += 1) for (let j = i + 1; j < s.men.length; j += 1) {
    const [p, q] = [s.men[i]!, s.men[j]!];
    if (p.out || q.out || p.fall || q.fall || Math.abs(p.y - q.y) > 1.5) continue;
    const [dx, dz] = [q.x - p.x, q.z - p.z];
    const d2 = dx * dx + dz * dz;
    if (d2 > 0.64 || d2 < 1e-6) continue;
    const d = Math.sqrt(d2); const k = ((0.8 - d) / d) * 0.25;
    p.x -= dx * k; p.z -= dz * k; q.x += dx * k; q.z += dz * k;
  }
  /* ---- into the clouds */
  s.men.forEach((p, i) => {
    if (p.out || p.y > GONE) return;
    free(s, i);
    p.out = 1; p.n = 0; p.fall = 0; p.vx = p.vy = p.vz = 0;
    const by = p.by >= 0 && s.k - p.at < T(8) ? p.by : -1;
    if (by >= 0) { const q = s.men[by]!; q.outs += 1; q.points += POINTS.out; }
    tell(s, 'out', by, p.x, p.y, p.z, i);
  });
  ISLES.forEach((_, i) => { const at = breaks(i, s.long); if (s.c === at - WARN) { const o = isles(s.c, s.long)[i]!; tell(s, 'crack', -1, o.x, o.y, o.z, i); } });
  if (s.c === s.long) { tell(s, 'storm', -1, 0, 0, 0, 0); for (const p of s.men) if (!p.out && p.n > 1) { p.n = 1; p.air = Math.min(p.air, FLY.flaps[1]); p.lost += 1; } }
  const [a, b] = [standing(s, 0), standing(s, 1)];
  if (a > 0 && b > 0 && s.c < s.long + TIME.storm) return;
  let won = a === b ? -1 : a > b ? 0 : 1;
  if (won < 0 && a > 0) { const sum = (t: number) => s.men.reduce((n, p) => n + (p.team === t && !p.out ? p.n : 0), 0); const d = sum(0) - sum(1); won = d === 0 ? -1 : d > 0 ? 0 : 1; }
  s.last = won;
  if (won >= 0) { s.wins[won as 0 | 1] += 1; for (const p of s.men) if (p.team === won && !p.out) p.points += POINTS.last; }
  s.ph = 'won'; s.t = TIME.won; s.shots = [];
  tell(s, 'round', -1, 0, 0, 0, won);
}

function step(s: State, inputs: readonly Input[]): void {
  s.k += 1;
  if (s.ph === 'over') return;
  if (s.ph === 'play') { play(s, inputs); return; }
  s.t -= 1;
  s.men.forEach((p, i) => { p.b = inputs[i]![4]! & 31; });
  if (s.ph === 'won') {
    // the winners may jump for joy, nobody can fall any more
    s.men.forEach((p) => { if (!p.out) { p.fall = 0; p.rope = -1; p.sv = -1; } });
  }
  if (s.t > 0) return;
  if (s.ph === 'intro') { s.ph = 'count'; s.t = TIME.count; }
  else if (s.ph === 'count') { s.ph = 'play'; tell(s, 'go', -1, 0, 0, 0, s.round); }
  else if (s.ph === 'won') {
    if (Math.max(...s.wins) >= s.need || s.round >= s.need * 2 + 1) { s.ph = 'end'; s.t = TIME.end; tell(s, 'end', -1, 0, 0, 0, winner(s)); } else { s.round += 1; place(s); s.ph = 'count'; s.t = TIME.count; }
  } else if (s.ph === 'end') s.ph = 'over';
}
export const winner = (s: Pick<State, 'wins'>): number => (s.wins[0] === s.wins[1] ? -1 : s.wins[0] > s.wins[1] ? 0 : 1);

const c2 = (v: number): number => Math.round(v * 100) / 100;
const c1 = (v: number): number => Math.round(v * 10) / 10;
export const flagsOf = (p: Body): number => (p.g ? FLAG.ground : 0) | (p.gl ? FLAG.glide : 0) | (p.fall === 1 ? FLAG.fall : 0) | (p.fall === 2 ? FLAG.rope : 0) | (p.st > 0 ? FLAG.stun : 0) | (p.safe > 4 ? FLAG.safe : 0) | (p.ds > 0 ? FLAG.dash : 0) | (p.out ? FLAG.out : 0) | (p.sv >= 0 ? FLAG.save : 0) | (p.aim > 0 ? FLAG.aim : 0);
const OWN = Object.keys(newBody(0, 0, 0, 0, 0)) as (keyof Body)[];
function view(s: State, seat: number): View {
  const me = s.men[seat];
  return {
    k: s.k, me: me ? seat : -1, ph: s.ph, t: s.t, c: s.c, long: s.long, seed: s.seed, wind: s.wind, round: s.round, need: s.need, wins: [...s.wins], last: s.last, gift: s.gift,
    men: s.men.map((p) => [c2(p.x), c2(p.y), c2(p.z), c2(p.r), c1(p.vx), c1(p.vy), c1(p.vz), flagsOf(p), p.n, p.sv >= 0 ? p.sv : p.rope, p.on]),
    team: s.men.map((p) => p.team), points: s.men.map((p) => p.points), pops: s.men.map((p) => p.pops),
    shots: s.shots.map((x) => x.map((v, i) => (i < 4 ? v : c2(v))) as Shot),
    own: me ? (Object.fromEntries(OWN.map((k) => [k, me[k]])) as unknown as Body) : null, ev: s.ev.map((e) => e),
  };
}

const quiet = (): void => undefined;
/** The own body one step ahead of the server, and with it the clock by which isles, wind and darts move. */
function predict(v: View, input: Input): void {
  const p = v.own;
  if (!p || v.ph === 'over') return;
  if (v.ph !== 'play') { p.b = input[4]! & 31; return; }
  v.c += 1;
  if (p.out) return;
  const before = p.b;
  move(p, input, world(v), quiet);
  // the dash begins at once; whom it meets is the server's word
  if (input[4]! & BTN.push && !(before & BTN.push) && p.pc === 0 && p.fall === 0 && p.st <= 6 && p.sv < 0) {
    const [mx, mz] = [input[0]! / 100, input[1]! / 100];
    const l = length(mx, mz);
    const yaw = input[2]! / 100;
    p.pc = TIME.push; p.ds = TIME.dash; [p.dx, p.dz] = l > 0.3 ? [mx / l, mz / l] : [sin(yaw), cos(yaw)];
  }
  if (input[4]! & BTN.fire && p.fc === 0 && p.am > 0 && p.fall === 0 && p.sv < 0) { p.fc = TIME.fire; p.am -= 1; p.aim = TIME.aim; }
}

export const balloonsSim: PartySim<State, View> = {
  id: 'balloons',
  seats: (settings, people) => crewPlan(settings, people)?.length ?? SEATS,
  create,
  clean(raw) {
    if (!Array.isArray(raw) || raw.length !== 5 || !raw.every((x) => Number.isInteger(x))) return null;
    const [x, z, r, up, b] = raw as [number, number, number, number, number];
    if (Math.abs(x) > 100 || Math.abs(z) > 100 || Math.abs(r) > 700 || Math.abs(up) > 157 || b < 0 || b > 31) return null;
    return [x, z, r, up, b];
  },
  rest: [0, 0, 0, 0, 0],
  step,
  bot: (s: State, seat: number, level: BotLevel, memory: Record<string, number>, rand: () => number) => botInput(s, seat, level, memory, rand),
  view,
  rows: ['shots'],
  predict,
  places: (v) => v.men.map((m, i) => (i === v.me && v.own ? [v.own.x, v.own.z, v.own.r, v.own.y] : [m[0], m[2], m[3], m[1]])),
  jump: 7,
  over: (s) => s.ph === 'over',
  // Only the own team hears what it plans.
  talk: (s, players) => (s.ph === 'over' ? openTalk(players) : inTeams(players, (_, i) => s.men[i]!.team)),
  result(s) {
    const won = winner(s);
    const side = won === -1 ? [] : s.men.flatMap((p, i) => (p.team === won ? [i] : []));
    const best = [...side].sort((a, b) => s.men[b]!.points - s.men[a]!.points || a - b)[0] ?? -1;
    const of = (f: (p: Player) => number): number[] => s.men.map(f);
    return { score: of((p) => p.points), won: best, side, stats: { pops: of((p) => p.pops), outs: of((p) => p.outs), saves: of((p) => p.saves), lost: of((p) => p.lost), team: of((p) => p.team), total: of((p) => s.wins[p.team]) } };
  },
};
export { above, hidden };
