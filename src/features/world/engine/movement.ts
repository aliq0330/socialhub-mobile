import { WALK_SPEED } from '../../../shared/venue/pace.ts';
import { isWalkable, nearestSeat, resolveCollisions } from './layout.ts';
import { seatApproaches } from './pathfinding.ts';
import { canUseSeat, SEAT_PROMPT_REACH, SEAT_REACH, type SeatUser } from './seating.ts';
import type { MovementState, PlayerState, Seat, SpawnPoint, WorldLayout } from './types.ts';

export { WALK_SPEED };
/** How fast versions of the app before 2026-12-28 run; nobody runs any more, but such a phone may still be in the room. */
const OLD_RUN_SPEED = 4.2;
/** Hard ceiling a remote player may be seen moving at (plus lag slack). Faster = rejected. */
export const MAX_REMOTE_SPEED = OLD_RUN_SPEED * 1.6;
/** Remote players cannot jump across the map: a single step longer than this (metres) is a teleport. */
export const MAX_TELEPORT_DISTANCE = 6;

/** Joystick direction in world space (|v| <= 1). */
export interface MoveInput {
  dx: number;
  dz: number;
}

export const NO_INPUT: MoveInput = { dx: 0, dz: 0 };

export function normalizeAngle(a: number): number {
  let r = a % (Math.PI * 2);
  if (r > Math.PI) r -= Math.PI * 2;
  if (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function shortestAngleDelta(from: number, to: number): number {
  return normalizeAngle(to - from);
}

export function createPlayerState(userId: string, spawn: SpawnPoint): PlayerState {
  return { userId, x: spawn.x, z: spawn.z, rot: spawn.rot, movement: 'idle', animation: 'idle', seatId: null };
}

/** Spawn point for the n-th player so people arriving together don't stack on each other. */
export function pickSpawn(layout: WorldLayout, index: number): SpawnPoint {
  const list = layout.spawnPoints;
  return list[((index % list.length) + list.length) % list.length]!;
}

/**
 * Advances the local player by `dt` seconds. Seated players do not move (call `standUp` first).
 * Movement is slide-along-walls: the full step is tried, then each axis separately, then collisions are resolved.
 */
export function stepPlayer(layout: WorldLayout, state: PlayerState, input: MoveInput, dt: number): PlayerState {
  if (state.movement === 'sit') return state;
  const mag = Math.hypot(input.dx, input.dz);
  if (mag < 0.05 || dt <= 0) {
    return state.movement === 'idle' ? state : { ...state, movement: 'idle' };
  }
  const scale = Math.min(1, mag) / mag;
  const vx = input.dx * scale * WALK_SPEED;
  const vz = input.dz * scale * WALK_SPEED;
  let nx = state.x + vx * dt;
  let nz = state.z + vz * dt;
  if (!isWalkable(layout, nx, nz)) {
    if (isWalkable(layout, nx, state.z)) nz = state.z;
    else if (isWalkable(layout, state.x, nz)) nx = state.x;
    else {
      const r = resolveCollisions(layout, nx, nz);
      // in a corner too narrow for a person the push can end inside the other side: then they simply stop
      const free = isWalkable(layout, r.x, r.z);
      nx = free ? r.x : state.x;
      nz = free ? r.z : state.z;
    }
  }
  const moved = Math.hypot(nx - state.x, nz - state.z);
  const movement: MovementState = moved < 1e-4 ? 'idle' : 'walk';
  const rot = moved < 1e-4 ? state.rot : Math.atan2(vx, vz);
  return { ...state, x: nx, z: nz, rot, movement, seatId: null };
}

/**
 * Seats the player on the nearest free seat within reach. `taken` holds seat ids other players occupy; with `who`, seats reserved for the
 * ceremony party are skipped for everyone else.
 */
export function sitDown(layout: WorldLayout, state: PlayerState, taken: ReadonlySet<string>, who?: SeatUser | null): { state: PlayerState; seat: Seat } | null {
  if (state.movement === 'sit') return null;
  const free = { ...layout, seats: layout.seats.filter((s) => !taken.has(s.id) && canUseSeat(s, who)) };
  const seat = nearestSeat(free, state.x, state.z);
  if (!seat) return null;
  return { seat, state: { ...state, x: seat.x, z: seat.z, rot: seat.rot, movement: 'sit', seatId: seat.id } };
}

/** The free seat the player stands beside (the one `sitDown` would take), or null while sitting or when none is within `SEAT_PROMPT_REACH`. Drives the contextual "Sit" button. */
export function seatToOffer(layout: WorldLayout, state: PlayerState, taken: ReadonlySet<string>, who?: SeatUser | null): Seat | null {
  if (state.movement === 'sit') return null;
  const free = { ...layout, seats: layout.seats.filter((s) => !taken.has(s.id) && canUseSeat(s, who)) };
  return nearestSeat(free, state.x, state.z, SEAT_PROMPT_REACH);
}

export type SitAtResult = { ok: true; state: PlayerState; seat: Seat } | { ok: false; reason: 'unknown' | 'sitting' | 'taken' | 'reserved' | 'too_far' };

/** Seats the player on one named seat when it is free, allowed and within `reach` (metres). */
export function sitAt(layout: WorldLayout, state: PlayerState, seatId: string, taken: ReadonlySet<string>, who?: SeatUser | null, reach = SEAT_REACH): SitAtResult {
  const seat = layout.seats.find((s) => s.id === seatId);
  if (!seat) return { ok: false, reason: 'unknown' };
  if (state.movement === 'sit') return { ok: false, reason: 'sitting' };
  if (taken.has(seat.id)) return { ok: false, reason: 'taken' };
  if (!canUseSeat(seat, who)) return { ok: false, reason: 'reserved' };
  if (Math.hypot(seat.x - state.x, seat.z - state.z) > reach) return { ok: false, reason: 'too_far' };
  return { ok: true, seat, state: { ...state, x: seat.x, z: seat.z, rot: seat.rot, movement: 'sit', seatId: seat.id } };
}

export function standUp(layout: WorldLayout, state: PlayerState): PlayerState {
  if (state.movement !== 'sit') return state;
  // A chair is solid, so the player steps out to the first free spot around it: in front first (0.9 m, then 1.2 m), then to its sides and behind it
  // (a registrar's chair behind a desk has no free front).
  for (const dist of [0.9, 1.2]) {
    for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
      const x = state.x + Math.sin(state.rot + turn) * dist;
      const z = state.z + Math.cos(state.rot + turn) * dist;
      if (isWalkable(layout, x, z)) return { ...state, x, z, movement: 'idle', seatId: null };
    }
  }
  // a seat in the corner of a long bench or booth: the nearest free ground within sitting reach
  const near = seatApproaches(layout, state)[0];
  if (near) return { ...state, x: near.x, z: near.z, movement: 'idle', seatId: null };
  const spot = resolveCollisions(layout, state.x + Math.sin(state.rot) * 0.9, state.z + Math.cos(state.rot) * 0.9);
  return { ...state, x: spot.x, z: spot.z, movement: 'idle', seatId: null };
}

export type MoveRejection = 'not_finite' | 'out_of_bounds' | 'inside_wall' | 'too_fast' | 'teleport' | 'bad_state';

const MOVEMENTS: readonly MovementState[] = ['idle', 'walk', 'run', 'sit'];

/**
 * Receiver-side validation of a remote player's next position. Realtime Broadcast cannot be checked on the
 * server, so every client defends itself: impossible data is dropped and never rendered.
 */
export function validateRemoteMove(
  layout: WorldLayout,
  prev: { x: number; z: number } | null,
  next: { x: number; z: number; rot: number; movement: string },
  dtSeconds: number,
): MoveRejection | null {
  if (![next.x, next.z, next.rot].every(Number.isFinite)) return 'not_finite';
  if (!MOVEMENTS.includes(next.movement as MovementState)) return 'bad_state';
  const b = layout.bounds;
  const slack = 0.5;
  if (next.x < b.minX - slack || next.x > b.maxX + slack || next.z < b.minZ - slack || next.z > b.maxZ + slack) return 'out_of_bounds';
  // Colliders are not enforced on remote positions (the sender is authoritative for itself), only gross violations.
  if (!prev) return null;
  const dist = Math.hypot(next.x - prev.x, next.z - prev.z);
  if (dist > MAX_TELEPORT_DISTANCE) return 'teleport';
  // 1.2 m of slack covers sit/stand snaps and collision corrections; real speed hacks still exceed it quickly.
  const allowed = MAX_REMOTE_SPEED * Math.max(dtSeconds, 0.05) + 1.2;
  if (dist > allowed) return 'too_fast';
  return null;
}
