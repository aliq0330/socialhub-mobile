import { isNetworkError } from '../../../../shared/utils/netError.ts';
import type { RoomErrorCode, RoomResult } from '../../engine/ports.ts';

const CODES: readonly string[] = [
  'not_signed_in', 'not_found', 'room_closed', 'room_full', 'room_locked', 'banned', 'not_allowed', 'wrong_password', 'password_required',
  'invalid_input', 'forbidden', 'not_in_room', 'session_replaced', 'removed', 'moved', 'timed_out', 'muted', 'rate_limited',
  // Backend codes the world screens also handle; surfaced under 'unknown' for the engine but with their own text.
  'too_many_rooms', 'capacity_below_members', 'event_full', 'event_not_live', 'too_early', 'too_many_events',
];

const MESSAGES: Record<string, string> = {
  not_signed_in: 'Sign in to continue.',
  not_found: 'That room no longer exists.',
  room_closed: 'This room has closed.',
  room_full: 'This room is full.',
  room_locked: 'This room is locked by its host.',
  banned: 'You cannot join this room.',
  not_allowed: 'You are not allowed to join this room.',
  wrong_password: 'Wrong password.',
  password_required: 'This room needs a password.',
  invalid_input: 'Please check what you entered.',
  forbidden: 'You do not have permission to do that.',
  not_in_room: 'You are not in this room.',
  session_replaced: 'You joined this room from another device.',
  removed: 'You were removed from this room.',
  moved: 'You moved to another room.',
  timed_out: 'You were disconnected for too long.',
  muted: 'You are muted in this room.',
  rate_limited: 'Slow down a little.',
  too_many_rooms: 'You have too many open rooms.',
  capacity_below_members: 'The room already has more people than that.',
  event_full: 'This event is full.',
  event_not_live: 'This event has not started yet.',
  too_early: 'You can start this event up to 15 minutes before it begins.',
  too_many_events: 'You have too many upcoming events.',
  network: 'No internet connection, or the server could not be reached.',
  unknown: 'Something went wrong. Please try again.',
};

export interface RpcError {
  message?: string;
  code?: string;
  status?: number;
}

/** Maps a Supabase/PostgREST/Postgres failure to a stable room error code and a message that is safe to show. */
export function mapRoomError(error: unknown): { code: RoomErrorCode; message: string } {
  if (isNetworkError(error)) return { code: 'network', message: MESSAGES.network! };
  const e: RpcError = error && typeof error === 'object' ? (error as RpcError) : {};
  const raw = (e.message ?? '').trim();
  if (CODES.includes(raw)) {
    // Codes the engine does not know still show their own text.
    const known = raw as RoomErrorCode;
    return { code: known, message: MESSAGES[raw] ?? MESSAGES.unknown! };
  }
  if (e.code === '42501' || e.status === 401 || e.status === 403) return { code: 'forbidden', message: MESSAGES.forbidden! };
  if (e.code === 'PGRST116') return { code: 'not_found', message: MESSAGES.not_found! };
  if (e.code === 'PGRST202' || e.code === '42883') return { code: 'unknown', message: 'The world backend is not set up on this server yet.' };
  return { code: 'unknown', message: MESSAGES.unknown! };
}

export function failure<T = never>(error: unknown): RoomResult<T> {
  const m = mapRoomError(error);
  return { ok: false, code: m.code, message: m.message };
}

export function success<T>(value: T): RoomResult<T> {
  return { ok: true, value };
}
