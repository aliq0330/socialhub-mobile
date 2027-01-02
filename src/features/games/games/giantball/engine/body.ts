import type { Input } from '../../../kit/arena/types.ts';
import { clamp, cos, heading, sin } from '../../../kit/physics/num.ts';

import { BALL_R, aim, anchor, keep, type Moving } from './field.ts';
import { CRANE, GROUNDS, GROW, HOOKS, TOGETHER } from './places.ts';

/**
 * One body and the giant ball: running, jumping, gliding, swinging on the hook, pulling the ball and charging into it. The same code moves everybody on
 * the arena server and, ahead of it, the own body and the ball on each phone (`sim.ts`).
 */
export const HZ = 30;
export const DT = 1 / HZ;
export const T = (seconds: number): number => Math.round(seconds * HZ);
export const BTN = { jump: 1, swing: 2, pull: 4, kick: 8 } as const;
const ALL = 15;
export const MOVE = { gravity: 26, run: 12, jump: 13.5, fastest: 46, charge: 32, ball: 18, ballFastest: 48 } as const;
export const TIME = { charge: 9, chargeAgain: T(1.35), down: T(1.6), tackled: T(1.1), safe: T(1.4), power: T(14), hot: T(2.6), intro: T(4.5), count: T(3), goal: T(4), end: T(1.2), golden: T(90), orb: T(16) } as const;
/** Middle of the body over its feet, and its half width. */
export const MID = 0.95;
const FAT = 0.55;

export interface Body extends Moving {
  /** Where it looks. */
  r: number;
  g: 0 | 1;
  /** 0 = no rope, 1 = on a house, 2 = on the ball. */
  rope: 0 | 1 | 2;
  hx: number; hy: number; hz: number; len: number;
  /** Buttons held in the last step. */
  b: number;
  glide: 0 | 1;
  /** One more jump in the air. */
  air: 0 | 1;
  /** Steps since a wall was touched, and the way away from it. */
  w: number; wx: number; wz: number;
  /** Steps left of a charge, its direction, steps until the next. */
  ch: number; cx: number; cy: number; cz: number; cd: number;
  /** Steps left on the floor after being knocked over; steps nobody can knock it over. */
  down: number; safe: number;
  /** Steps left with a burning shot. */
  pow: number;
  /** Which hook it carries (`HOOKS`). */
  hk: number;
}
export interface Ball extends Moving {
  /** Steps it burns. */
  hot: number;
  /** Snow on it, 0..1. */
  big: number;
  /** Steps the crane still holds it, and over which side of the street it will let go. */
  held: number; to: number;
}
/** How big the ball is now. */
export const sizeOf = (b: { big: number }): number => BALL_R + b.big * GROW.size;
/** x, y, z, direction, and how fast it moves. */
export type Car = [number, number, number, number, number, number, number, number];
/** What a body meets. */
export interface World {
  ball: Ball;
  cars: Car[];
  /** 0..1: the golden goal makes the ball hotter and hotter. */
  heat: number;
  /** How easily the ball moves (light 1.25, heavy 0.8). */
  ease: number;
  /** The ball hangs in the air and waits. */
  wait: boolean;
  /** Number of the place (`PLACE_IDS`). */
  map: number;
}
/** What a step tells: a shot, a bump, a fall. */
export type Told = (kind: string, x: number, y: number, z: number, n: number) => void;

export const newBody = (x: number, y: number, z: number, r: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, r, g: 1, rope: 0, hx: 0, hy: 0, hz: 0, len: 0, b: 0, glide: 0, air: 1, w: 99, wx: 0, wz: 0, ch: 0, cx: 0, cy: 0, cz: 0, cd: 0, down: 0, safe: 0, pow: 0, hk: 0 });
const down = (v: number): number => (v > 0 ? v - 1 : 0);
const cap = (o: Moving, most: number): void => { const l = Math.sqrt(o.vx * o.vx + o.vy * o.vy + o.vz * o.vz); if (l > most) { const k = most / l; o.vx *= k; o.vy *= k; o.vz *= k; } };

/** Falls over: thrown along (vx, vy, vz). */
export function knock(p: Body, vx: number, vy: number, vz: number, steps: number): void {
  p.down = steps; p.rope = 0; p.ch = 0; p.glide = 0; p.g = 0; p.pow = 0;
  p.vx = vx; p.vy = vy; p.vz = vz;
}

/** One step of one body. */
export function move(p: Body, i: Input, w: World, tell: Told): void {
  const buttons = i[4]! & ALL;
  const pressed = buttons & ~p.b;
  const let_ = p.b & ~buttons;
  p.b = buttons;
  p.cd = down(p.cd); p.pow = down(p.pow); p.w = Math.min(99, p.w + 1);
  if (p.down === 0) p.safe = down(p.safe);
  const look = i[2]! / 100;
  const pitch = i[3]! / 100;
  const [fx, fz] = [sin(look), cos(look)];
  let mx = i[0]! / 100;
  let mz = i[1]! / 100;
  const push = Math.sqrt(mx * mx + mz * mz);
  if (push > 1) { mx /= push; mz /= push; }
  const ball = w.ball;
  const size = sizeOf(ball);
  const ground = GROUNDS[w.map]!;
  const gravity = MOVE.gravity * ground.fall;
  const tool = HOOKS[p.hk]!;

  if (p.down > 0) {
    p.down -= 1;
    if (p.down === 0) p.safe = TIME.safe;
    const k = p.g ? 0.86 : 0.99;
    p.vx *= k; p.vz *= k; p.vy -= gravity * DT;
    travel(p, w, tell);
    return;
  }

  /* ---- charge: a short flight forwards; near the ball it goes for the ball */
  if (pressed & BTN.kick && p.cd === 0) {
    let [dx, dy, dz] = [fx * cos(pitch), clamp(sin(pitch), -0.5, 0.75), fz * cos(pitch)];
    if (push > 0.3 && p.rope !== 1) { [dx, dz] = [dx * 0.4 + mx, dz * 0.4 + mz]; }
    const [bx, by, bz] = [ball.x - p.x, ball.y - p.y - MID, ball.z - p.z];
    const far = Math.sqrt(bx * bx + by * by + bz * bz);
    const flat = Math.sqrt(dx * dx + dz * dz) || 1;
    if (far < size + 17 && far > 0.1 && ((dx * bx + dz * bz) / flat > far * 0.35 || far < size + 3)) { dx = bx / far; dy = by / far; dz = bz / far; }
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    p.ch = TIME.charge; p.cd = TIME.chargeAgain;
    p.cx = dx / l; p.cy = dy / l; p.cz = dz / l;
    p.rope = 0; p.g = 0;
    if (dx * dx + dz * dz > 0.01) p.r = heading(dx, dz);
    tell('charge', p.x, p.y + MID, p.z, 0);
  }

  /* ---- ropes */
  if (pressed & BTN.swing && p.ch === 0) {
    const [sx, sz] = push > 0.3 ? [mx / Math.min(1, push), mz / Math.min(1, push)] : [fx, fz];
    const o = { x: p.x, y: p.y + 1.5, z: p.z };
    // looking steeply up means that very place
    const h = (pitch > 0.5 ? aim(o, fx * cos(pitch), sin(pitch), fz * cos(pitch), tool.swing) : null) ?? anchor(o, sx, sz, tool.swing);
    if (h) {
      const far = Math.sqrt((h.x - o.x) ** 2 + (h.y - o.y) ** 2 + (h.z - o.z) ** 2);
      p.rope = 1; p.hx = h.x; p.hy = h.y; p.hz = h.z; p.glide = 0;
      p.len = Math.max(7, far);
      if (p.g) { p.vy = 9; p.g = 0; }
      p.air = 1;
      tell('hook', h.x, h.y, h.z, 1);
    }
  }
  if (pressed & BTN.pull && p.ch === 0) {
    const d = Math.sqrt((ball.x - p.x) ** 2 + (ball.y - p.y - 1.5) ** 2 + (ball.z - p.z) ** 2);
    if (d < tool.ball + size) { p.rope = 2; p.len = d; tell('hook', ball.x, ball.y, ball.z, 2); }
  }
  if (p.rope === 1 && !(buttons & BTN.swing)) {
    p.rope = 0;
    if (let_ & BTN.swing) { p.vx *= tool.keep; p.vz *= tool.keep; p.vy = p.vy * (p.vy > 0 ? 1.05 : 0.5) + tool.lift; tell('free', p.x, p.y + MID, p.z, 0); }
  }
  if (p.rope === 2 && !(buttons & BTN.pull)) p.rope = 0;

  /* ---- moving */
  if (p.ch > 0) {
    p.ch -= 1;
    const v = MOVE.charge + (p.pow > 0 ? 6 : 0);
    p.vx = p.cx * v; p.vy = p.cy * v; p.vz = p.cz * v;
    if (p.ch === 0) { p.vx *= 0.6; p.vy *= 0.45; p.vz *= 0.6; }
    travel(p, w, tell);
    return;
  }
  if (push > 0.12) { const want = heading(mx, mz); let d = want - p.r; while (d > 3.141592653589793) d -= 6.283185307179586; while (d < -3.141592653589793) d += 6.283185307179586; p.r += d * (p.g ? 0.35 : 0.2); if (p.r > 3.141592653589793) p.r -= 6.283185307179586; if (p.r < -3.141592653589793) p.r += 6.283185307179586; }
  p.glide = 0;
  if (p.g) {
    const slow = p.rope === 2 ? 0.86 : 1;
    const k = push > 0.12 ? ground.grip : ground.stop;
    p.vx += (mx * MOVE.run * slow - p.vx) * k; p.vz += (mz * MOVE.run * slow - p.vz) * k;
    p.air = 1;
    if (pressed & BTN.jump) { p.vy = MOVE.jump; p.g = 0; tell('jump', p.x, p.y, p.z, 0); }
  } else {
    if (pressed & BTN.jump) {
      if (p.w < 6) { p.vx = p.wx * 11 + mx * 4; p.vz = p.wz * 11 + mz * 4; p.vy = 13; p.w = 99; tell('jump', p.x, p.y, p.z, 1); }
      else if (p.air && p.rope !== 1) { p.air = 0; p.vy = Math.max(p.vy, 0) * 0.4 + 11.5; tell('jump', p.x, p.y, p.z, 2); }
    }
    const steer = p.rope === 1 ? 13 : 20;
    // steering never makes it faster than its own flight, only turns it
    const before = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    p.vx += mx * steer * DT; p.vz += mz * steer * DT;
    const after = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    const most = Math.max(before, p.rope === 1 ? 24 : 15);
    if (after > most) { p.vx *= most / after; p.vz *= most / after; }
  }
  p.vy -= gravity * DT;
  if (!p.g && buttons & BTN.jump && !(pressed & BTN.jump) && p.vy < -3.6 && p.rope !== 1) {
    p.glide = 1;
    p.vy += (-3.6 - p.vy) * 0.3;
    const v = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    if (v < 17) { p.vx += fx * 9 * DT; p.vz += fz * 9 * DT; }
  }
  if (p.rope === 2) {
    const [dx, dy, dz] = [ball.x - p.x, ball.y - p.y - 1.5, ball.z - p.z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d > tool.ball + 16) p.rope = 0;
    // in the air one is drawn to the ball
    else if (!p.g && d > size + 2) { const k = (30 * DT) / d; p.vx += dx * k; p.vy += dy * k + 6 * DT; p.vz += dz * k; }
  }
  cap(p, MOVE.fastest);
  travel(p, w, tell);
  if (p.rope === 1) {
    // the rope: no further away than its length; what is lost comes back as speed along the bow
    // so long that the bow would end on the street: it is reeled in quickly, and draws the body up with it
    const reel = p.len > p.hy - 3 ? 24 : tool.reel;
    p.len = Math.max(6, p.len - reel * DT);
    const [dx, dy, dz] = [p.x - p.hx, p.y + 1.5 - p.hy, p.z - p.hz];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d > p.len) {
      const [nx, ny, nz] = [dx / d, dy / d, dz / d];
      p.x = p.hx + nx * p.len; p.y = p.hy + ny * p.len - 1.5; p.z = p.hz + nz * p.len;
      if (p.y < 0) p.y = 0;
      const out = p.vx * nx + p.vy * ny + p.vz * nz;
      if (reel > 20 && out > -13) { p.vx -= nx * (out + 13); p.vy -= ny * (out + 13); p.vz -= nz * (out + 13); }
      else if (out > 0) {
        const v = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
        p.vx -= nx * out; p.vy -= ny * out; p.vz -= nz * out;
        const s = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
        if (s > 1) { const k = Math.min(1.25, (s + (v - s) * 0.85) / s); p.vx *= k; p.vy *= k; p.vz *= k; }
      }
      cap(p, MOVE.fastest);
      solid(p, w, tell);
    }
  }
}

/** Moves on and out of everything solid. */
function travel(p: Body, w: World, tell: Told): void {
  p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT;
  solid(p, w, tell);
}
function solid(p: Body, w: World, tell: Told): void {
  p.g = 0;
  for (const q of w.cars) {
    const [dx, dz] = [p.x - q[0], p.z - q[2]];
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d > 1.7 || p.y > q[1] + 1.5 || p.y + 1.8 < q[1]) continue;
    if (p.vy <= 0 && p.y > q[1] + 1.0) { p.y = q[1] + 1.5; p.vy = 0; p.g = 1; continue; }
    const k = d > 0.01 ? (1.7 - d) / d : 0;
    p.x += dx * k; p.z += dz * k;
  }
  // the body as a ball around its middle; its feet decide about the ground
  const c = { x: p.x, y: p.y + MID, z: p.z };
  if (p.y <= 0) { c.y = MID; if (p.vy < 0) { if (p.vy < -16 && p.down === 0) tell('land', p.x, 0, p.z, -p.vy); p.vy = 0; } p.g = 1; }
  keep(c, FAT, (nx, ny, nz) => {
    const into = p.vx * nx + p.vy * ny + p.vz * nz;
    if (into < 0) { p.vx -= nx * into; p.vy -= ny * into; p.vz -= nz * into; }
    if (ny > 0.7) p.g = 1;
    if (ny < 0.3 && ny > -0.3) { p.w = 0; p.wx = nx; p.wz = nz; }
  });
  p.x = c.x; p.y = c.y - MID; p.z = c.z;
  if (p.g && p.y < 0.02) p.y = 0;
}
/** After something pushed it: not into a house. */
export function inside(p: Body): void {
  const c = { x: p.x, y: Math.max(MID, p.y + MID), z: p.z };
  keep(c, FAT, () => undefined);
  p.x = c.x; p.y = c.y - MID; p.z = c.z;
}

export type Rope = readonly [x: number, y: number, z: number, team: number, hook: number];
/** The ball moves on, pulled by ropes: `ropes` are the hands that hold it (x, y, z, team, hook). */
export function roll(w: World, ropes: readonly Rope[], tell: Told): void {
  const b = w.ball;
  b.hot = down(b.hot);
  if (w.wait) { b.vx = b.vy = b.vz = 0; return; }
  const ground = GROUNDS[w.map]!;
  const size = sizeOf(b);
  if (b.held > 0) { carried(b); return; }
  const teams = [0, 0];
  for (const r of ropes) teams[r[3]!]! += 1;
  for (const [x, y, z, team, hook] of ropes) {
    const [dx, dy, dz] = [x - b.x, y - b.y, z - b.z];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d < size + 0.8) continue;
    const along = (b.vx * dx + b.vy * dy + b.vz * dz) / d;
    // two who pull together are much stronger than twice one, three much stronger than that
    const force = 17 * w.ease * (1 - b.big * GROW.heavy) * HOOKS[hook]!.force * TOGETHER[teams[team]!]! * clamp(1 - (along - (teams[team]! > 2 ? 14 : 9)) / 12, 0, 1) * DT;
    b.vx += (dx / d) * force; b.vy += (dy / d) * force; b.vz += (dz / d) * force;
  }
  b.vy -= MOVE.ball * ground.ball * DT;
  const low = b.y <= size + 0.05;
  const slow = low ? 0.9935 : 0.9985;
  // it gathers snow while it rolls
  if (low && ground.snow > 0 && b.big < 1) { const before = sizeOf(b); b.big = Math.min(1, b.big + Math.sqrt(b.vx * b.vx + b.vz * b.vz) * DT * ground.snow); b.y += sizeOf(b) - before; }
  b.vx *= slow; b.vz *= slow;
  cap(b, MOVE.ballFastest + w.heat * 14);
  b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  keep(b, sizeOf(b), (nx, ny, nz, what) => {
    const into = b.vx * nx + b.vy * ny + b.vz * nz;
    if (into >= 0) return;
    const spring = what === 'floor' ? (into > -2.2 ? 0 : ground.floor) : what === 'post' ? 0.85 : ground.wall + w.heat * 0.15;
    b.vx -= nx * into * (1 + spring); b.vy -= ny * into * (1 + spring); b.vz -= nz * into * (1 + spring);
    if (into < -5) tell(what === 'post' ? 'post' : 'bounce', b.x - nx * size, b.y - ny * size, b.z - nz * size, -into);
  });
}

/** In the claw of the crane: up and to the middle, slower and slower, then it is let go. */
function carried(b: Ball): void {
  b.held -= 1;
  const [dx, dy, dz] = [b.to - b.x, CRANE.high - b.y, -b.z];
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const v = Math.min(CRANE.speed, d * 3);
  const k = d > 0.01 ? v / d : 0;
  b.vx += (dx * k - b.vx) * 0.16; b.vy += (dy * k - b.vy) * 0.16; b.vz += (dz * k - b.vz) * 0.16;
  b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  keep(b, sizeOf(b), () => undefined);
  if (b.held === 0) { b.vx *= 0.3; b.vy = 0; b.vz *= 0.3; }
}

/** A body against the ball. Tells what became of it: 'shot' (a charge), 'push', or 'flat' (the ball ran it over). */
export function meet(p: Body, i: Input, w: World, goalZ: number, tell: Told): 'shot' | 'push' | 'flat' | null {
  const b = w.ball;
  const [dx, dy, dz] = [b.x - p.x, b.y - p.y - MID, b.z - p.z];
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const near = sizeOf(b) + FAT + 0.15;
  if (d >= near || w.wait) { if (w.wait && d < near && d > 0.01) { const k = (near - d) / d; p.x -= dx * k; p.z -= dz * k; } return null; }
  const [nx, ny, nz] = d > 0.01 ? [dx / d, dy / d, dz / d] : [0, 1, 0];
  if (p.down > 0) { p.x -= nx * (near - d); p.z -= nz * (near - d); return null; }
  if (p.ch > 0) {
    /* ---- the shot: where one looks, a little up, a little away from the foot, and drawn towards the goal when it is nearly aimed there */
    const look = i[2]! / 100;
    let [sx, sz] = [sin(look), cos(look)];
    const [gx, gz] = [-b.x, goalZ - b.z];
    const g = Math.sqrt(gx * gx + gz * gz) || 1;
    if ((sx * gx + sz * gz) / g > 0.86) { sx = sx * 0.55 + (gx / g) * 0.45; sz = sz * 0.55 + (gz / g) * 0.45; }
    const up = clamp(0.24 + i[3]! / 100 * 0.55, 0.06, 0.8);
    let [vx, vy, vz] = [sx + nx * 0.32, up + Math.max(0, ny) * 0.12, sz + nz * 0.32];
    const l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    const run = Math.sqrt(p.vx * p.vx + p.vz * p.vz);
    const power = (25 + Math.max(0, run - MOVE.charge)) * w.ease * (1 - b.big * GROW.heavy) * (p.pow > 0 ? 1.5 : 1) * (1 + w.heat * 0.3);
    vx = (vx / l) * power; vy = (vy / l) * power; vz = (vz / l) * power;
    b.vx = b.vx * 0.22 + vx; b.vy = Math.max(b.vy, 0) * 0.2 + vy; b.vz = b.vz * 0.22 + vz;
    if (p.pow > 0) { b.hot = TIME.hot; p.pow = 0; }
    // a shot knocks it out of the claw, and some of the snow off it
    if (b.held > 0) b.held = 0;
    if (b.big > 0.25) tell('puff', b.x, b.y, b.z, b.big);
    b.big *= GROW.burst;
    p.ch = 0; p.safe = Math.max(p.safe, T(0.6));
    p.vx = -nx * 6; p.vy = 6.5; p.vz = -nz * 6;
    p.x -= nx * (near - d); p.z -= nz * (near - d);
    tell('shot', p.x + nx, p.y + MID + ny, p.z + nz, power);
    return 'shot';
  }
  const comes = -(b.vx * nx + b.vy * ny + b.vz * nz);
  const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  const limit = b.hot > 0 || w.heat > 0.5 ? 9 : 13;
  if (comes > limit && p.safe === 0 && p.rope !== 2 && ny > -0.75) {
    knock(p, b.vx * 0.75 - nx * 3, 7 + Math.max(0, b.vy) * 0.3, b.vz * 0.75 - nz * 3, TIME.down);
    p.x -= nx * (near - d); p.z -= nz * (near - d);
    b.vx *= 0.93; b.vz *= 0.93;
    tell('flat', p.x, p.y + MID, p.z, speed);
    return 'flat';
  }
  // out of each other: the body gives way, standing on top it is carried
  const over = near - d;
  p.x -= nx * over; p.z -= nz * over;
  p.y = Math.max(0, p.y - ny * over);
  if (ny < -0.6) { p.g = 1; p.vx += (b.vx - p.vx) * 0.12; p.vz += (b.vz - p.vz) * 0.12; if (p.vy < b.vy) p.vy = b.vy; }
  const rel = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny + (p.vz - b.vz) * nz;
  if (rel <= 0) return null;
  const share = (0.32 + 0.34 * clamp((rel - 10) / 18, 0, 1)) * w.ease;
  b.vx += nx * rel * share; b.vy += ny * rel * share * 0.8 + (rel > 14 ? rel * 0.12 : 0); b.vz += nz * rel * share;
  const back = rel * (rel > 14 ? 0.9 : 0.55);
  p.vx -= nx * back; p.vy -= ny * back; p.vz -= nz * back;
  if (rel > 14) { p.safe = Math.max(p.safe, T(0.5)); tell('shot', p.x + nx, p.y + MID + ny, p.z + nz, rel * share); return 'shot'; }
  return 'push';
}
