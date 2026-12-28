import { WALK_SPEED } from '../../../shared/venue/pace.ts';
import { isWalkable, nearestSeat, rectContains, resolveCollisions } from './layout.ts';
import { isOpen, nearestOpen } from './pathfinding.ts';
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

/** Would the step from a seat to `to` lead through a table or a wall? (What the seat itself is built into does not count.) */
function steps(layout: WorldLayout, seat: { x: number; z: number }, to: { x: number; z: number }): boolean {
  const others = layout.colliders.filter((c) => !rectContains(c, seat.x, seat.z));
  for (let i = 1; i <= 10; i += 1) {
    const x = seat.x + ((to.x - seat.x) * i) / 10;
    const z = seat.z + ((to.z - seat.z) * i) / 10;
    if (others.some((c) => rectContains(c, x, z))) return true;
  }
  return false;
}

/**
 * From the chair onto the floor: to a place one can walk away from (`isOpen`), never through the table to its other side. In front of the chair first, then
 * beside and behind it (whoever sits at a table has no free front); with `toward`, the way the thumb pushes.
 */
export function standUp(layout: WorldLayout, state: PlayerState, toward?: MoveInput | null): PlayerState {
  if (state.movement !== 'sit') return state;
  const push = toward && Math.hypot(toward.dx, toward.dz) > 0.2 ? Math.atan2(toward.dx, toward.dz) : null;
  let best: { x: number; z: number; cost: number } | null = null;
  const look = (x: number, z: number, cost: number) => {
    if (best && cost >= best.cost) return;
    if (!isOpen(layout, x, z)) return;
    const c = cost + (steps(layout, state, { x, z }) ? 20 : 0);
    if (!best || c < best.cost) best = { x, z, cost: c };
  };
  for (const [k, dist] of [0.9, 1.2, 1.6].entries()) {
    for (const [order, turn] of [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4, -Math.PI / 4, (Math.PI * 3) / 4, (-Math.PI * 3) / 4].entries()) {
      const a = state.rot + turn;
      const cost = push === null ? k * 10 + order : k * 3 + Math.abs(shortestAngleDelta(push, a)) * 4;
      look(state.x + Math.sin(a) * dist, state.z + Math.cos(a) * dist, cost);
    }
  }
  // a seat in the corner of a long bench or booth: the nearest open floor there is
  const spot = (best as { x: number; z: number } | null) ?? nearestOpen(layout, state.x, state.z) ?? resolveCollisions(layout, state.x + Math.sin(state.rot) * 0.9, state.z + Math.cos(state.rot) * 0.9);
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
