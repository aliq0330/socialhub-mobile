import type { Input } from '../../../kit/arena/types.ts';
import { clamp, cos, heading, length, sin } from '../../../kit/physics/num.ts';

import { DRAFTS, FALL, HZ, ISLES, STONES, T, above, isleAt, isles, rock, windAt } from './isles.ts';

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
  fire: T(0.45), ammo: T(1.7), push: T(1.1), dash: 6, bomb: T(9), super: T(11), pop: T(1.8), shove: 17, hit: 12, blast: 20, safe: T(1.2), save: T(0.9), lift: 18, intro: T(4.2), count: T(3), won: T(3.4), end: T(1.2), storm: T(25), gift: T(12), aim: 14,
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
}
/** What a body meets. */
export interface World { c: number; long: number; seed: number; wind: number }
export type Told = (kind: string, x: number, y: number, z: number, n: number) => void;

export const newBody = (x: number, y: number, z: number, r: number, on: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, r, g: 1, on, co: 0, b: 0, n: MOST, air: FLY.flaps[MOST], fl: 0, am: AMMO, fc: 0, ac: 0, pc: 0, bc: T(3), sc: 0, ds: 0, dx: 0, dz: 0, st: 0, safe: 0, aim: 0, gl: 0, fall: 0, sv: -1, out: 0 });
const down = (v: number): number => (v > 0 ? v - 1 : 0);
export const near = (a: number): number => { let d = a % 6.283185307179586; if (d > 3.141592653589793) d -= 6.283185307179586; if (d < -3.141592653589793) d += 6.283185307179586; return d; };

/** Thrown along (vx, vy, vz): no steering for a moment. */
export function knock(p: Body, vx: number, vy: number, vz: number, steps: number): void {
  p.vx = vx; p.vy = vy; p.vz = vz; p.st = steps; p.g = 0; p.on = -1; p.ds = 0; p.sv = -1; p.gl = 0; p.co = 99;
}

/** One step of one body. The gun, the push and the bomb of others are the server's (`sim.ts`); the times until the next one run here. */
export function move(p: Body, i: Input, w: World, tell: Told): void {
  const buttons = i[4]! & ALL;
  const pressed = buttons & ~p.b;
  p.b = buttons;
  p.fc = down(p.fc); p.pc = down(p.pc); p.bc = down(p.bc); p.sc = down(p.sc); p.fl = down(p.fl); p.safe = down(p.safe); p.aim = down(p.aim);
  if (p.am < AMMO) { p.ac += 1; if (p.ac >= TIME.ammo) { p.ac = 0; p.am += 1; } } else p.ac = 0;
  p.gl = 0;
  if (p.out === 1 || p.fall === 2) return;
  const look = i[2]! / 100;
  let [mx, mz] = [i[0]! / 100, i[1]! / 100];
  const push = Math.sqrt(mx * mx + mz * mz);
  if (push > 1) { mx /= push; mz /= push; }
  if (p.st > 0) { p.st -= 1; mx *= 0.2; mz *= 0.2; }
  // whoever holds the rope stands where they are
  if (p.sv >= 0) { mx = 0; mz = 0; }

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
    const k = p.st > 0 ? 0.08 : push > 0.1 ? 0.3 : 0.38;
    p.vx += (mx * RUN - p.vx) * k; p.vz += (mz * RUN - p.vz) * k;
  } else {
    const before = length(p.vx, p.vz);
    const steer = p.fall ? 5 : FLY.steer[p.n]!;
    p.vx += mx * steer * DT; p.vz += mz * steer * DT;
    const after = length(p.vx, p.vz);
    const most = Math.max(FLY.speed[p.n]!, before);
    if (after > most) { p.vx *= most / after; p.vz *= most / after; }
    // balloons brake: the more, the sooner a throw is over
    const drag = 1 - (0.15 + 0.22 * p.n) * DT * (push > 0.1 ? 1 : 1.8);
    p.vx *= drag; p.vz *= drag;
  }
  if (p.aim > 0 || p.sv >= 0) p.r = near(p.r + near(look - p.r) * 0.5);
  else if (push > 0.12 && p.st === 0) p.r = near(p.r + near(heading(mx, mz) - p.r) * (p.g ? 0.38 : 0.24));

  /* ---- up and down */
  p.vy -= FLY.gravity[p.n]! * DT;
  let fastest: number = p.fall ? 4.2 : FLY.fastest[p.n]!;
  if (!p.g && buttons & BTN.jump && p.n > 0 && p.vy < 0 && p.fall === 0) { p.gl = 1; fastest *= 0.55; }
  if (p.vy < -fastest) p.vy += (-fastest - p.vy) * (p.fall ? 0.16 : 0.24);

  /* ---- the wind, and the columns of air */
  const wind = windAt(w.c, w.long, w.seed, w.wind);
  if (wind.power > 0 && p.fall === 0) { const k = (p.g ? 2.6 : 9.5) * FLY.wind[p.n]! * wind.power * DT; p.vx += wind.x * k; p.vz += wind.z * k; }
  for (const d of DRAFTS) if (p.y < d.top && p.y > GROUND && (p.x - d.x) ** 2 + (p.z - d.z) ** 2 < d.r * d.r) {
    p.vy += (11 - p.vy) * 0.16; p.air = FLY.flaps[p.n]!; p.g = 0;
    if (p.fall) { p.fall = 0; }
  }

  const y0 = p.y;
  p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
  stand(p, w, y0, mx, mz, tell);
  if (p.y < FALL && p.fall === 0 && p.vy < 0) { p.fall = 1; p.sv = -1; tell('fall', p.x, p.y, p.z, 0); }
}
const GROUND = -12;

/** Onto and out of the isles. `y0`: the feet before this step. */
function stand(p: Body, w: World, y0: number, mx: number, mz: number, tell: Told): void {
  const was = p.g;
  const old = p.on;
  p.g = 0; p.on = -1; p.co = Math.min(99, p.co + 1);
  const at = isles(w.c, w.long);
  // carried along by what one stands on
  if (was && old >= 0) { const [a, b] = [at[old]!, before(w, old)]; p.x += a.x - b.x; p.z += a.z - b.z; }
  for (let i = 0; i < at.length; i += 1) {
    const [q, o] = [ISLES[i]!, at[i]!];
    if (o.gone || p.y > o.y + 0.4 || p.y + 1.8 < o.y - q.deep) continue;
    const [dx, dz] = [p.x - o.x, p.z - o.z];
    if (q.hx) {
      if (above(i, o, p.x, p.z, 0.25) && y0 >= o.y - 0.45 && p.vy <= 0.5 && p.y <= o.y + (was && old === i ? 0.4 : 0)) land(p, o.y, i, tell);
      continue;
    }
    const d = length(dx, dz);
    if (d <= q.r + 0.2 && y0 >= o.y - 0.5 && p.vy <= 0.5) { if (p.y <= o.y + (was && old === i ? 0.4 : 0)) land(p, o.y, i, tell); continue; }
    if (q.kind === 'lift') continue;
    const deep = o.y - p.y;
    if (deep <= 0) continue;
    const wide = rock(q, Math.max(0, deep - 1.2)) + 0.4;
    if (d >= wide) continue;
    const [nx, nz] = d > 0.01 ? [dx / d, dz / d] : [1, 0];
    // a hand on the edge: whoever still wants to get there climbs up
    if (deep < 1.7 && d > q.r - 0.9 && p.vy < 4 && p.fall === 0 && p.st === 0 && mx * -nx + mz * -nz > 0.25) { p.vy = 7.6; p.vx = -nx * 2.5; p.vz = -nz * 2.5; tell('climb', p.x, p.y, p.z, 0); }
    else {
      const out = Math.min(0.5, wide - d);
      p.x += nx * out; p.z += nz * out;
      const into = p.vx * nx + p.vz * nz;
      if (into < 0) { p.vx -= nx * into; p.vz -= nz * into; }
      if (p.vy > 0 && d < wide - 0.9) p.vy *= 0.4;
    }
  }
  for (const s of STONES) {
    const o = at[s.on]!;
    if (o.gone) continue;
    const [dx, dz] = [p.x - o.x - s.x, p.z - o.z - s.z];
    const d = length(dx, dz);
    const top = o.y + s.h;
    if (d > s.r + 0.36 || p.y > top + 0.05 || p.y + 1.7 < o.y) continue;
    if (d < s.r + 0.2 && y0 >= top - 0.4 && p.vy <= 0.5) { if (p.y <= top) land(p, top, s.on, tell); continue; }
    const k = d > 0.01 ? (s.r + 0.36 - d) / d : 0;
    p.x += dx * k; p.z += dz * k;
  }
}
const before = (w: World, i: number) => isleAt(i, w.c - 1, w.long);
function land(p: Body, y: number, on: number, tell: Told): void {
  if (p.vy < -4) tell('land', p.x, y, p.z, -p.vy);
  p.y = y; p.vy = 0; p.g = 1; p.on = on; p.co = 0; p.fall = 0;
  p.air = FLY.flaps[p.n]!;
}

/** The direction one looks to. */
export function facing(yaw: number, pitch: number): [number, number, number] { const c = cos(pitch); return [sin(yaw) * c, sin(pitch), cos(yaw) * c]; }
