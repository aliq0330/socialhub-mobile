import type { PlayerAnimation } from '../../../shared/venue/emotes.ts';
import { isRoute, packRoute } from './route.ts';
import type { MovementState, PlayerState, Vec2 } from './types.ts';

/**
 * Wire format of the Broadcast events. Short keys and quantised numbers keep a packet near 60–80 bytes of JSON.
 * Version bumps must be additive; receivers ignore unknown versions.
 */
export const PROTOCOL_VERSION = 1;

export interface MovePacket {
  v: number;
  /** Claimed sender. Not verifiable on Broadcast (see docs/MULTIPLAYER-ARCHITECTURE.md). */
  u: string;
  /** Session epoch: increases every time the sender (re)joins, so late packets from an older session are ignored. */
  e: number;
  /** Sequence within the epoch. */
  s: number;
  x: number;
  z: number;
  r: number;
  m: 'i' | 'w' | 'r' | 's';
  /** Seat id when sitting. */
  k?: string;
  /** Storey, in buildings with several; left out on the ground floor. */
  l?: number;
  /** The way they walk now by themselves (x, z, x, z ...): nothing more comes until it ends or changes. */
  p?: number[];
}

export interface EmotePacket {
  v: number;
  u: string;
  e: number;
  s: number;
  /** Emote id. */
  a: string;
}

const MOVEMENT_CODE: Record<MovementState, MovePacket['m']> = { idle: 'i', walk: 'w', run: 'r', sit: 's' };
const CODE_MOVEMENT: Record<MovePacket['m'], MovementState> = { i: 'idle', w: 'walk', r: 'run', s: 'sit' };

const q2 = (n: number): number => Math.round(n * 100) / 100;

export function encodeMove(state: PlayerState, epoch: number, seq: number, route?: readonly Vec2[]): MovePacket {
  const p: MovePacket = { v: PROTOCOL_VERSION, u: state.userId, e: epoch, s: seq, x: q2(state.x), z: q2(state.z), r: q2(state.rot), m: MOVEMENT_CODE[state.movement] };
  if (state.seatId) p.k = state.seatId;
  if (state.level) p.l = state.level;
  if (route && route.length > 0) p.p = packRoute(route);
  return p;
}

export function isMovePacket(raw: unknown): raw is MovePacket {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Record<string, unknown>;
  return (
    p.v === PROTOCOL_VERSION &&
    typeof p.u === 'string' &&
    Number.isInteger(p.e) &&
    Number.isInteger(p.s) &&
    typeof p.x === 'number' &&
    typeof p.z === 'number' &&
    typeof p.r === 'number' &&
    typeof p.m === 'string' &&
    p.m in CODE_MOVEMENT &&
    (p.k === undefined || (typeof p.k === 'string' && p.k.length <= 40)) &&
    (p.l === undefined || (Number.isInteger(p.l) && (p.l as number) >= 0 && (p.l as number) <= 9)) &&
    (p.p === undefined || isRoute(p.p))
  );
}

export function isEmotePacket(raw: unknown): raw is EmotePacket {
  if (!raw || typeof raw !== 'object') return false;
  const p = raw as Record<string, unknown>;
  return p.v === PROTOCOL_VERSION && typeof p.u === 'string' && Number.isInteger(p.e) && Number.isInteger(p.s) && typeof p.a === 'string' && p.a.length <= 24;
}

export function movementFromCode(code: MovePacket['m']): MovementState {
  return CODE_MOVEMENT[code];
}

export function animationForMovement(m: MovementState): PlayerAnimation {
  return m === 'walk' ? 'walk' : m === 'run' ? 'run' : m === 'sit' ? 'sit' : 'idle';
}
