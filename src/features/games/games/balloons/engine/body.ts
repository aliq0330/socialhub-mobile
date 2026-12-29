import type { Input } from '../../../kit/arena/types.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { FALL, HZ, PULSE, T, above, arenaOf, hull, isleAt, isles, rock, sweepAt, wall, windAt, type Field } from './isles.ts';
import type { Isle, Rope } from './maps.ts';

/**
 * One body with its balloons: running, jumping, flapping up, floating down, being blown about. The same code moves everybody on the arena server and,
 * ahead of it, the own body on each phone (`sim.ts`). The fewer balloons, the heavier: lower flights, a harder fall, less steering in the air.
 */
export const DT = 1 / HZ;
export const BTN = { jump: 1, fire: 2, push: 4, bomb: 8, super: 16 } as const;
const ALL = 31;
export const MOST = 3;
/** By number of balloons (0..3). */
export const FLY = {
  gravity: [27, 22, 19, 17], fastest: [30, 9.5, 7, 5], flap: [0, 7.4, 8.4, 9.2], flaps: [0, 2, 4, 6], high: [0, 6, 8.5, 11.5], steer: [11, 17, 22, 27], speed: [7.4, 7.8, 8.2, 8.6], wind: [0.28, 0.5, 0.75, 1],
} as const;
export const RUN = 8.4;
export const JUMP = 12.4;
export const TIME = {
  fire: T(0.45), ammo: T(1.7), push: T(1.1), dash: 6, bomb: T(9), super: T(11), pop: T(1.8), shove: 17, hit: 12, blast: 20, safe: T(1.2), save: T(0.9), lift: 18, intro: T(4.2), count: T(3), won: T(3.4), end: T(1.2), storm: T(25), gift: T(12), aim: 14, back: T(3.6), fresh: T(2),
} as const;
export const AMMO = 4;

export interface Body {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  /** Where it looks. */
  r: number;
  g: 0 | 1;
  /** The isle it stands on, -1 = none; steps since it stood. */
  on: number; co: number;
  /** Buttons held in the last step. */
  b: number;
  /** Balloons; flaps left; steps until the next flap. */
  n: number; air: number; fl: number;
  /** Shots in the gun; steps until: next shot, next refill, next push, bomb, super jump. */
  am: number; fc: number; ac: number; pc: number; bc: number; sc: number;
  /** Steps left of a dash with its direction; of being thrown; of not being touchable; of looking where it shot. */
  ds: number; dx: number; dz: number; st: number; safe: number; aim: number;
  /** It floats down because the jump button is held. */
  gl: 0 | 1;
  /** 1 = falling into the clouds, 2 = on a friend's rope. */
  fall: 0 | 1 | 2;
  /** Holds a rope for this seat, or -1. */
  sv: number;
  out: 0 | 1;
  /** The rope it glides along (-1 = none), metres along it; steps until it can take hold of the next one, or use the next ring. */
  ln: number; la: number; lw: number;
  /** It carries a stolen balloon home. */
  ld: 0 | 1;
}
/** What a body meets. */
export interface World extends Field { c: number; seed: number; wind: number }
export type Told = (kind: string, x: number, y: number, z: number, n: number) => void;

export const newBody = (x: number, y: number, z: number, r: number, on: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, r, g: 1, on, co: 0, b: 0, n: MOST, air: FLY.flaps[MOST], fl: 0, am: AMMO, fc: 0, ac: 0, pc: 0, bc: T(3), sc: 0, ds: 0, dx: 0, dz: 0, st: 0, safe: 0, aim: 0, gl: 0, fall: 0, sv: -1, out: 0, ln: -1, la: 0, lw: 0, ld: 0 });
const down = (v: number): number => (v > 0 ? v - 1 : 0);
export const near = (a: number): number => { let d = a % 6.283185307179586; if (d > 3.141592653589793) d -= 6.283185307179586; if (d < -3.141592653589793) d += 6.283185307179586; return d; };

/** Thrown along (vx, vy, vz): no steering for a moment. */
export function knock(p: Body, vx: number, vy: number, vz: number, steps: number): void {
  p.vx = vx; p.vy = vy; p.vz = vz; p.st = steps; p.g = 0; p.on = -1; p.ds = 0; p.sv = -1; p.gl = 0; p.co = 99; if (p.ln >= 0) { p.ln = -1; p.lw = T(0.8); }
}
/** Gliding along a rope: metres a second. */
const GLIDE = 14;
/** How much of the usual speed is left with a stolen balloon in the arms. */
export const LOADED = 0.94;
export const ropeAt = (q: Rope, along: number): [number, number, number] => { const l = Math.sqrt((q.bx - q.ax) ** 2 + (q.by - q.ay) ** 2 + (q.bz - q.az) ** 2); const k = clamp(along / l, 0, 1); return [q.ax + (q.bx - q.ax) * k, q.ay + (q.by - q.ay) * k, q.az + (q.bz - q.az) * k]; };
/** The hands are so far over the feet. */
export const HANDS = 2.05;

/** One step of one body. The gun, the push and the bomb of others are the server's (`sim.ts`); the times until the next one run here. */
export function move(p: Body, i: Input, w: World, tell: Told): void {
  const buttons = i[4]! & ALL;
  const pressed = buttons & ~p.b;
  p.b = buttons;
  p.fc = down(p.fc); p.pc = down(p.pc); p.bc = down(p.bc); p.sc = down(p.sc); p.fl = down(p.fl); p.safe = down(p.safe); p.aim = down(p.aim); p.lw = down(p.lw);
  if (p.am < AMMO) { p.ac += 1; if (p.ac >= TIME.ammo) { p.ac = 0; p.am += 1; } } else p.ac = 0;
  p.gl = 0;
  if (p.out === 1 || p.fall === 2) return;
  const arena = arenaOf(w);
  const isle = p.on >= 0 ? arena.isles[p.on] : undefined;
  const look = i[2]! / 100;
  let [mx, mz] = [i[0]! / 100, i[1]! / 100];
  const push = Math.sqrt(mx * mx + mz * mz);
  if (push > 1) { mx /= push; mz /= push; }
  if (p.st > 0) { p.st -= 1; mx *= 0.2; mz *= 0.2; }
  // whoever holds the rope stands where they are
  if (p.sv >= 0) { mx = 0; mz = 0; }

  /* ---- along a rope: off it at the end, or with the jump button */
  if (p.ln >= 0) {
    const q = arena.ropes[p.ln]!;
    const all = Math.sqrt((q.bx - q.ax) ** 2 + (q.by - q.ay) ** 2 + (q.bz - q.az) ** 2);
    const [ux, uy, uz] = [(q.bx - q.ax) / all, (q.by - q.ay) / all, (q.bz - q.az) / all];
    p.la += GLIDE * DT;
    const [x, y, z] = ropeAt(q, p.la);
    p.x = x; p.y = y - HANDS; p.z = z; p.vx = ux * GLIDE; p.vy = uy * GLIDE; p.vz = uz * GLIDE; p.r = near(p.r + near(heading(ux, uz) - p.r) * 0.3);
    p.g = 0; p.on = -1; p.co = 99; p.air = FLY.flaps[p.n]!;
    if (p.la >= all || pressed & (BTN.jump | BTN.super)) { p.ln = -1; p.lw = T(1); p.vx *= 0.75; p.vz *= 0.75; p.vy = pressed & BTN.jump ? 8.5 : 3; p.fl = 6; tell('jump', p.x, p.y, p.z, 0); }
    return;
  }

  /* ---- jumps */
  if (pressed & BTN.super && p.sc === 0 && p.sv < 0) {
    p.sc = TIME.super; p.vy = p.fall ? 27 : 22; p.g = 0; p.on = -1; p.co = 99; p.fall = 0; p.st = 0;
    p.air = FLY.flaps[p.n]!;
    p.vx += mx * 3; p.vz += mz * 3;
    tell('super', p.x, p.y, p.z, 0);
  } else if (pressed & BTN.jump && p.sv < 0 && p.st < 8 && p.fall === 0) {
    if (p.g || p.co < 5) { p.vy = JUMP; p.g = 0; p.on = -1; p.co = 99; p.fl = 4; tell('jump', p.x, p.y, p.z, 0); }
    else if (p.air > 0 && p.n > 0 && p.fl === 0) {
      const over = clamp((p.y - FLY.high[p.n]! + 2) / 2, 0, 1);
      p.vy = Math.max(p.vy, 0) * 0.35 + FLY.flap[p.n]! * (1 - over * 0.75);
      p.air -= 1; p.fl = 6;
      p.vx += mx * 1.4; p.vz += mz * 1.4;
      tell('flap', p.x, p.y, p.z, p.air);
    }
  }

  /* ---- a dash: a short push forwards */
  if (p.ds > 0) { p.ds -= 1; const v = 15; p.vx = p.dx * v; p.vz = p.dz * v; if (p.vy < 0) p.vy *= 0.5; if (p.ds === 0) { p.vx *= 0.45; p.vz *= 0.45; } }
  else if (p.g) {
    const k = (p.st > 0 ? 0.08 : push > 0.1 ? 0.3 : 0.38) * (isle?.slip ?? 1);
    const run = p.ld ? RUN * LOADED : RUN;
    p.vx += (mx * run - p.vx) * k; p.vz += (mz * run - p.vz) * k;
  } else {
    const before = length(p.vx, p.vz);
    const steer = p.fall ? 5 : FLY.steer[p.n]!;
    p.vx += mx * steer * DT; p.vz += mz * steer * DT;
    const after = length(p.vx, p.vz);
    const most = Math.max(FLY.speed[p.n]! * (p.ld ? LOADED : 1), before);
    if (after > most) { p.vx *= most / after; p.vz *= most / after; }
    // balloons brake: the more, the sooner a throw is over
    const drag = 1 - (0.15 + 0.22 * p.n) * DT * (push > 0.1 ? 1 : 1.8);
    p.vx *= drag; p.vz *= drag;
  }
  if (p.aim > 0 || p.sv >= 0) p.r = near(p.r + near(look - p.r) * 0.5);
  else if (push > 0.12 && p.st === 0) p.r = near(p.r + near(heading(mx, mz) - p.r) * (p.g ? 0.38 : 0.24));

  /* ---- up and down */
  p.vy -= FLY.gravity[p.n]! * arena.gravity * DT;
  let fastest: number = p.fall ? 4.2 : FLY.fastest[p.n]! * (0.4 + 0.6 * arena.gravity);
  if (!p.g && buttons & BTN.jump && p.n > 0 && p.vy < 0 && p.fall === 0) { p.gl = 1; fastest *= 0.55; }
  if (p.vy < -fastest) p.vy += (-fastest - p.vy) * (p.fall ? 0.16 : 0.24);

  /* ---- the wind, and the columns of air */
  const wind = windAt(w, w.c, w.seed, w.wind);
  if (wind.power > 0 && p.fall === 0) { const k = (p.g ? 2.6 : 9.5) * FLY.wind[p.n]! * wind.power * DT; p.vx += wind.x * k; p.vz += wind.z * k; }
  for (const d of arena.drafts) if (p.y < d.top && p.y > GROUND && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 < d.r * d.r) {
    p.vy += (11 - p.vy) * 0.16; p.air = FLY.flaps[p.n]!; p.g = 0;
    if (p.fall) { p.fall = 0; }
  }

  const [x0, y0, z0] = [p.x, p.y, p.z];
  p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
  stand(p, w, y0, mx, mz, tell);
  meet(p, w, x0, z0, tell);
  if (p.y < FALL && p.fall === 0 && p.vy < 0) { p.fall = 1; p.sv = -1; tell('fall', p.x, p.y, p.z, 0); }
}
const GROUND = -12;

/** What the arenas do with whoever is there: the turning lollipop, the core, the rings, the ropes. It follows from the clock, so a phone knows it as well. */
function meet(p: Body, w: World, x0: number, z0: number, tell: Told): void {
  const arena = arenaOf(w);
  if (arena.sweeper && p.y > -0.6 && p.y < arena.sweeper.y + 0.3 && p.st === 0 && p.fall === 0) {
    const d = length(p.x, p.z);
    const a = sweepAt(w, w.c);
    // sideways distance to the line of both arms
    const off = p.x * cos(a) - p.z * sin(a);
    const along = p.x * sin(a) + p.z * cos(a);
    if (d < arena.sweeper.r + 0.5 && d > 0.6 && Math.abs(off) < 0.75) {
      const way = along >= 0 ? 1 : -1;
      knock(p, cos(a) * way * 11 + sin(a) * way * 5, 7.5, -sin(a) * way * 11 + cos(a) * way * 5, TIME.hit);
      tell('swept', p.x, p.y + 1, p.z, 0);
    }
  }
  if (arena.pulse && w.c > 0 && w.c % T(arena.pulse) === 0 && p.fall === 0) {
    const d = length(p.x, p.z);
    if (d < PULSE.far && p.y > -1 && p.y < PULSE.high) { const k = d > 0.1 ? 1 / d : 0; knock(p, p.x * k * 6.5, 12, p.z * k * 6.5, 8); tell('pulse', p.x, p.y, p.z, 0); }
  }
  if (p.lw > 0 || p.fall) return;
  for (const q of arena.rings) {
    const [was, is] = q.axis === 'z' ? [z0 - q.z, p.z - q.z] : [x0 - q.x, p.x - q.x];
    const [a, b] = [q.axis === 'z' ? p.x - q.x : p.z - q.z, p.y + 1 - q.y];
    if (was * is > 0 || was === is || a * a + b * b > q.r * q.r) continue;
    const way = is > was ? 1 : -1;
    p.st = 0; p.lw = T(0.8); p.air = FLY.flaps[p.n]!; p.vy = Math.max(p.vy, 4.5);
    if (q.axis === 'z') p.vz = way * 20; else p.vx = way * 20;
    tell('ring', q.x, q.y, q.z, 0);
    return;
  }
  // a hand for the rope: whoever holds the jump button
  if (p.g || p.st || p.sv >= 0 || p.ds || !(p.b & BTN.jump)) return;
  for (let i = 0; i < arena.ropes.length; i += 1) {
    const q = arena.ropes[i]!;
    const [ax, ay, az] = [q.bx - q.ax, q.by - q.ay, q.bz - q.az];
    const all = Math.sqrt(ax * ax + ay * ay + az * az);
    const along = ((p.x - q.ax) * ax + (p.y + HANDS - q.ay) * ay + (p.z - q.az) * az) / all;
    // the last metres are no ride
    if (along < 0 || along > all - 4) continue;
    const [x, y, z] = ropeAt(q, along);
    if ((p.x - x) ** 2 + (p.z - z) ** 2 > 0.9 || Math.abs(p.y + HANDS - y) > 0.55) continue;
    p.ln = i; p.la = along; p.lw = 0; p.st = 0;
    tell('ride', x, y, z, i);
    return;
  }
}

/** Onto and out of the isles. `y0`: the feet before this step. */
function stand(p: Body, w: World, y0: number, mx: number, mz: number, tell: Told): void {
  const was = p.g;
  const old = p.on;
  const arena = arenaOf(w);
  p.g = 0; p.on = -1; p.co = Math.min(99, p.co + 1);
  const at = isles(w, w.c);
  // carried along by what one stands on
  if (was && old >= 0) {
    const [a, b, turns] = [at[old]!, before(w, old), arena.isles[old]!.turns];
    p.x += a.x - b.x; p.z += a.z - b.z;
    if (turns) { const t = turns * DT; const [dx, dz] = [p.x - a.x, p.z - a.z]; p.x = a.x + dx * cos(t) + dz * sin(t); p.z = a.z - dx * sin(t) + dz * cos(t); p.r = near(p.r + t); }
  }
  for (let i = 0; i < at.length; i += 1) {
    const [q, o] = [arena.isles[i]!, at[i]!];
    if (o.gone || p.y > o.y + 0.4 || p.y + 1.8 < o.y - q.deep) continue;
    const [dx, dz] = [p.x - o.x, p.z - o.z];
    if (above(q, o, p.x, p.z, q.hx ? 0.25 : 0.2) && y0 >= o.y - (q.hx ? 0.45 : 0.5) && p.vy <= 0.5) { if (p.y <= o.y + (was && old === i ? 0.4 : 0)) land(p, o.y, i, q, tell); continue; }
    if (!wall(q)) continue;
    const deep = o.y - p.y;
    if (deep <= 0) continue;
    // the way out: along the radius of a round one, through the nearest side of a hull
    let [nx, nz, out, edge] = [1, 0, 0, false];
    if (q.hx) {
      const k = hull(q, Math.max(0, deep - 1.2));
      const [ox, oz] = [q.hx * (0.5 + 0.5 * k) + 0.4 - Math.abs(dx), q.hz! * k + 0.4 - Math.abs(dz)];
      if (ox <= 0 || oz <= 0) continue;
      [nx, nz, out] = ox < oz ? [dx < 0 ? -1 : 1, 0, ox] : [0, dz < 0 ? -1 : 1, oz];
      edge = out < 1.3;
    } else {
      const d = length(dx, dz);
      const wide = rock(q, Math.max(0, deep - 1.2)) + 0.4;
      if (d >= wide) continue;
      if (d > 0.01) [nx, nz] = [dx / d, dz / d];
      out = wide - d;
      edge = d > q.r - 0.9;
    }
    // a hand on the edge: whoever still wants to get there climbs up
    if (deep < 1.7 && edge && p.vy < 4 && p.fall === 0 && p.st === 0 && mx * -nx + mz * -nz > 0.25) { p.vy = 7.6 * (0.55 + 0.45 * arena.gravity); p.vx = -nx * 2.5; p.vz = -nz * 2.5; tell('climb', p.x, p.y, p.z, 0); }
    else {
      const by = Math.min(0.5, out);
      p.x += nx * by; p.z += nz * by;
      const into = p.vx * nx + p.vz * nz;
      if (into < 0) { p.vx -= nx * into; p.vz -= nz * into; }
      if (p.vy > 0 && out > 0.9) p.vy *= 0.4;
    }
  }
  for (const s of arena.stones) {
    const o = at[s.on]!;
    if (o.gone) continue;
    const [dx, dz] = [p.x - o.x - s.x, p.z - o.z - s.z];
    const d = length(dx, dz);
    const top = o.y + s.h;
    if (d > s.r + 0.36 || p.y > top + 0.05 || p.y + 1.7 < o.y) continue;
    if (d < s.r + 0.2 && y0 >= top - 0.4 && p.vy <= 0.5) { if (p.y <= top) land(p, top, s.on, undefined, tell); continue; }
    const k = d > 0.01 ? (s.r + 0.36 - d) / d : 0;
    p.x += dx * k; p.z += dz * k;
  }
}
const before = (w: World, i: number) => isleAt(w, i, w.c - 1);
function land(p: Body, y: number, on: number, q: Isle | undefined, tell: Told): void {
  if (q?.bounce) { p.y = y; p.vy = q.bounce; p.g = 0; p.on = -1; p.co = 99; p.fall = 0; p.st = Math.min(p.st, 4); p.air = FLY.flaps[p.n]!; p.fl = 6; tell('bounce', p.x, y, p.z, on); return; }
  if (p.vy < -4) tell('land', p.x, y, p.z, -p.vy);
  p.y = y; p.vy = 0; p.g = 1; p.on = on; p.co = 0; p.fall = 0;
  p.air = FLY.flaps[p.n]!;
}

/** The direction one looks to. */
export function facing(yaw: number, pitch: number): [number, number, number] { const c = cos(pitch); return [sin(yaw) * c, sin(pitch), cos(yaw) * c]; }
