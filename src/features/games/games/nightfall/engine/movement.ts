import type { Box } from './map.ts';
import { clamp } from './math.ts';

/**
 * Player movement: the one function the server runs to decide where a player is, and the phone runs to predict its own player between
 * snapshots (same code, same input, same result; prediction.ts replays the inputs the server has not confirmed yet).
 *
 * The player is an axis-aligned box (0.6 m wide, 1.8 m tall, 1.2 m crouched) moved one axis at a time against the map boxes; it climbs
 * steps up to STEP_HEIGHT and sticks to stairs going down. One step = one input = 1/TICK_HZ s.
 */
export const TICK_HZ = 30;
export const DT = 1 / TICK_HZ;

export const HALF_WIDTH = 0.3;
export const HEIGHT_STAND = 1.8;
export const HEIGHT_CROUCH = 1.2;
export const EYE_STAND = 1.62;
export const EYE_CROUCH = 1.05;
export const STEP_HEIGHT = 0.45;
export const GRAVITY = 20;
export const JUMP_SPEED = 6.4;
export const MAX_FALL = 22;

export const SPEED_RUN = 4.8;
export const SPEED_SPRINT = 6.3;
export const SPEED_CROUCH = 2.0;
export const ADS_SPEED = 0.72;
const ACCEL_GROUND = 42;
const ACCEL_AIR = 7;
const FRICTION = 11;

/** Input buttons (bit flags). */
export const BTN = {
  JUMP: 1,
  CROUCH: 2,
  SPRINT: 4,
  FIRE: 8,
  AIM: 16,
  RELOAD: 32,
  USE: 64,
  ALT: 128,
} as const;

/** One input step from a client. `mx` strafes right (+) / left (-), `mz` moves forward (+) / back (-); both -1..1. */
export interface Cmd {
  seq: number;
  mx: number;
  mz: number;
  yaw: number;
  pitch: number;
  b: number;
  /** Weapon slot the player wants in hand (0 primary, 1 secondary, 2 knife, 3 grenade, 4 bomb), -1 no change. */
  slot: number;
}

export interface MoveState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  onGround: boolean;
  /** 0 standing .. 1 fully crouched (it takes a few steps both ways). */
  crouch: number;
  /** Seconds since the player last left the ground, for landing sounds. */
  air: number;
  /** Set by the step that landed (for the landing sound and dust), cleared on the next step. */
  landed: number;
}

export interface MoveLimits {
  /** Speed multiplier of the weapon in hand (weapons.ts). */
  weaponSpeed: number;
  /** Frozen (buy time, planting, defusing): only turning. */
  frozen: boolean;
}

export const PITCH_LIMIT = 1.45;

export function newMoveState(x: number, y: number, z: number, yaw: number): MoveState {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, onGround: true, crouch: 0, air: 0, landed: 0 };
}

export function playerHeight(s: { crouch: number }): number {
  return HEIGHT_STAND + (HEIGHT_CROUCH - HEIGHT_STAND) * s.crouch;
}

export function eyeHeight(s: { crouch: number }): number {
  return EYE_STAND + (EYE_CROUCH - EYE_STAND) * s.crouch;
}

function overlaps(x: number, y: number, z: number, h: number, b: Box): boolean {
  return (
    x + HALF_WIDTH > b.min[0] && x - HALF_WIDTH < b.max[0] && z + HALF_WIDTH > b.min[2] && z - HALF_WIDTH < b.max[2] && y + h > b.min[1] && y < b.max[1]
  );
}

export function blockedAt(boxes: readonly Box[], x: number, y: number, z: number, h: number): boolean {
  for (const b of boxes) if (overlaps(x, y, z, h, b)) return true;
  return false;
}

/** Moves along one horizontal axis and stops at the first box face. Returns true when something stopped it. */
function slide(s: MoveState, boxes: readonly Box[], axis: 'x' | 'z', d: number, h: number): boolean {
  if (d === 0) return false;
  const k = axis === 'x' ? 0 : 2;
  let target = s[axis] + d;
  let hit = false;
  for (const b of boxes) {
    const x = axis === 'x' ? target : s.x;
    const z = axis === 'z' ? target : s.z;
    if (!overlaps(x, s.y, z, h, b)) continue;
    hit = true;
    target = d > 0 ? Math.min(target, b.min[k] - HALF_WIDTH - 1e-4) : Math.max(target, b.max[k] + HALF_WIDTH + 1e-4);
  }
  // Never move backwards because of a box we were already touching.
  s[axis] = d > 0 ? Math.max(s[axis], target) : Math.min(s[axis], target);
  return hit;
}

function vertical(s: MoveState, boxes: readonly Box[], d: number, h: number): 'floor' | 'ceiling' | null {
  if (d === 0) return null;
  let target = s.y + d;
  let what: 'floor' | 'ceiling' | null = null;
  for (const b of boxes) {
    if (!overlaps(s.x, target, s.z, h, b)) continue;
    if (d < 0) {
      if (b.max[1] - 1e-3 <= s.y + 1e-3 || b.max[1] <= s.y + STEP_HEIGHT) {
        target = Math.max(target, b.max[1]);
        what = 'floor';
      }
    } else if (b.min[1] >= s.y + h - 1e-3 - d) {
      target = Math.min(target, b.min[1] - h - 1e-4);
      what = 'ceiling';
    }
  }
  s.y = target;
  return what;
}

/** Horizontal move with step-up: blocked on the ground by something low enough, try the same move a step higher. */
function moveHorizontal(s: MoveState, boxes: readonly Box[], dx: number, dz: number, h: number): void {
  const x0 = s.x;
  const z0 = s.z;
  const y0 = s.y;
  const hitX = slide(s, boxes, 'x', dx, h);
  const hitZ = slide(s, boxes, 'z', dz, h);
  if (!s.onGround || (!hitX && !hitZ)) return;
  const flat = { x: s.x, z: s.z };
  // Try again from the start, lifted.
  const lifted: MoveState = { ...s, x: x0, z: z0, y: y0 };
  const up = vertical(lifted, boxes, STEP_HEIGHT, h);
  if (up === 'ceiling' && lifted.y - y0 < 0.05) return;
  slide(lifted, boxes, 'x', dx, h);
  slide(lifted, boxes, 'z', dz, h);
  vertical(lifted, boxes, -(lifted.y - y0) - 0.001, h);
  const gainFlat = Math.hypot(flat.x - x0, flat.z - z0);
  const gainStep = Math.hypot(lifted.x - x0, lifted.z - z0);
  if (gainStep > gainFlat + 1e-3 && lifted.y >= y0 - 1e-3) {
    s.x = lifted.x;
    s.z = lifted.z;
    s.y = lifted.y;
  }
}

/** Is there something right under the feet (within `d`)? */
function groundBelow(s: MoveState, boxes: readonly Box[], d: number, h: number): number | null {
  let best: number | null = null;
  for (const b of boxes) {
    if (s.x + HALF_WIDTH <= b.min[0] || s.x - HALF_WIDTH >= b.max[0] || s.z + HALF_WIDTH <= b.min[2] || s.z - HALF_WIDTH >= b.max[2]) continue;
    const top = b.max[1];
    if (top <= s.y + 1e-3 && top >= s.y - d && (best === null || top > best)) {
      // Room for the body above that top?
      if (!blockedAt(boxes, s.x, top + 1e-3, s.z, h - 0.01)) best = top;
    }
  }
  return best;
}

/**
 * Rounds the state to what a snapshot carries (millimetres). The server does it after every step and the client after every
 * predicted step, so both sides always continue from the very same numbers.
 */
export function quantizeMove(m: MoveState): void {
  const q = (v: number) => Math.round(v * 1000) / 1000;
  m.x = q(m.x);
  m.y = q(m.y);
  m.z = q(m.z);
  m.vx = q(m.vx);
  m.vy = q(m.vy);
  m.vz = q(m.vz);
  m.crouch = q(m.crouch);
  m.air = q(m.air);
}

/**
 * One movement step. Mutates `s`. The command's yaw/pitch become the player's view (clamped); the server keeps its own copy and never
 * trusts a position from a client.
 */
export function stepMove(s: MoveState, cmd: Cmd, boxes: readonly Box[], limits: MoveLimits): void {
  s.landed = 0;
  s.yaw = Number.isFinite(cmd.yaw) ? cmd.yaw : s.yaw;
  s.pitch = clamp(Number.isFinite(cmd.pitch) ? cmd.pitch : s.pitch, -PITCH_LIMIT, PITCH_LIMIT);
  const mx = clamp(Number.isFinite(cmd.mx) ? cmd.mx : 0, -1, 1);
  const mz = clamp(Number.isFinite(cmd.mz) ? cmd.mz : 0, -1, 1);

  // Crouch (cannot stand up under something).
  const wantCrouch = (cmd.b & BTN.CROUCH) !== 0;
  if (wantCrouch) s.crouch = Math.min(1, s.crouch + DT * 6);
  else if (s.crouch > 0) {
    const next = Math.max(0, s.crouch - DT * 6);
    if (!blockedAt(boxes, s.x, s.y + 0.01, s.z, playerHeight({ crouch: next }) - 0.01)) s.crouch = next;
  }
  const h = playerHeight(s);

  // Wanted horizontal velocity.
  let len = Math.hypot(mx, mz);
  const ix = len > 1 ? mx / len : mx;
  const iz = len > 1 ? mz / len : mz;
  len = Math.min(1, len);
  const sin = Math.sin(s.yaw);
  const cos = Math.cos(s.yaw);
  // forward = (-sin, -cos), right = (cos, -sin)
  const wx = ix * cos - iz * sin;
  const wz = -ix * sin - iz * cos;
  const sprinting = (cmd.b & BTN.SPRINT) !== 0 && mz > 0.5 && s.crouch < 0.2 && (cmd.b & (BTN.AIM | BTN.FIRE)) === 0;
  let speed = s.crouch > 0.5 ? SPEED_CROUCH : sprinting ? SPEED_SPRINT : SPEED_RUN;
  speed *= limits.weaponSpeed;
  if ((cmd.b & BTN.AIM) !== 0) speed *= ADS_SPEED;
  if (limits.frozen) speed = 0;
  const tvx = wx * speed;
  const tvz = wz * speed;

  if (s.onGround) {
    // Friction toward the wanted velocity, then acceleration.
    const fr = Math.min(1, FRICTION * DT);
    const want = Math.hypot(tvx, tvz);
    if (want < 0.01) {
      s.vx -= s.vx * fr;
      s.vz -= s.vz * fr;
    }
    const step = ACCEL_GROUND * DT;
    const dvx = tvx - s.vx;
    const dvz = tvz - s.vz;
    const dl = Math.hypot(dvx, dvz);
    if (dl > 0) {
      const k = Math.min(1, step / dl);
      s.vx += dvx * k;
      s.vz += dvz * k;
    }
    if ((cmd.b & BTN.JUMP) !== 0 && !limits.frozen && s.crouch < 0.5) {
      s.vy = JUMP_SPEED;
      s.onGround = false;
    }
  } else {
    const step = ACCEL_AIR * DT;
    const dvx = tvx - s.vx;
    const dvz = tvz - s.vz;
    const dl = Math.hypot(dvx, dvz);
    if (dl > 0 && Math.hypot(tvx, tvz) > 0.1) {
      const k = Math.min(1, step / dl);
      s.vx += dvx * k;
      s.vz += dvz * k;
    }
  }
  if (!s.onGround) s.vy = Math.max(-MAX_FALL, s.vy - GRAVITY * DT);

  moveHorizontal(s, boxes, s.vx * DT, s.vz * DT, h);
  const wasOnGround = s.onGround;
  if (s.vy !== 0 || !s.onGround) {
    const hit = vertical(s, boxes, s.vy * DT, h);
    if (hit === 'floor' && s.vy <= 0) {
      s.landed = s.air > 0.25 ? -s.vy : 0;
      s.vy = 0;
      s.onGround = true;
      s.air = 0;
    } else if (hit === 'ceiling') {
      s.vy = Math.min(0, s.vy);
      s.onGround = false;
    } else s.onGround = false;
  }
  if (s.onGround && s.vy === 0) {
    // Stick to the ground (stairs going down, small drops); otherwise start falling.
    const g = groundBelow(s, boxes, wasOnGround ? STEP_HEIGHT + 0.05 : 0.02, h);
    if (g === null) s.onGround = false;
    else s.y = g;
  }
  if (!s.onGround) s.air += DT;
}

/** Speed on the ground plane (m/s). */
export function groundSpeed(s: MoveState): number {
  return Math.hypot(s.vx, s.vz);
}
