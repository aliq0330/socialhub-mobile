import { isNetworkError } from '../../../../shared/utils/netError.ts';
import type { RoomErrorCode, RoomResult } from '../../engine/ports.ts';
import { translate } from '../../../../core/i18n/translate.ts';

const CODES: readonly string[] = [
  'not_signed_in', 'not_found', 'room_closed', 'room_full', 'room_locked', 'banned', 'not_allowed', 'wrong_password', 'password_required',
  'invalid_input', 'forbidden', 'not_in_room', 'session_replaced', 'removed', 'moved', 'timed_out', 'muted', 'rate_limited', 'chat_off',
  // Backend codes the world screens also handle; surfaced under 'unknown' for the engine but with their own text.
  'too_many_rooms', 'capacity_below_members', 'event_full', 'event_not_live', 'too_early', 'too_many_events',
  // Phase 9 enforcement
  'account_suspended', 'account_restricted',
  // homes
  'home_closed',
  // rooms that cost coins and end
  'venue_closed', 'room_time_up', 'price_changed', 'not_enough_coins', 'room_too_long',
  // rooms people run themselves
  'watch_full', 'watch_off', 'watch_quiet', 'watching_only', 'seat_ask', 'seat_none', 'helpers_full', 'password_costs',
];

const MESSAGES: Record<string, string> = {
  get not_signed_in() { return translate('common.shared.signContinue'); },
  get not_found() { return translate('multiplayer.errors.roomLongerExists'); },
  get room_closed() { return translate('multiplayer.errors.roomClosed'); },
  get room_full() { return translate('multiplayer.errors.roomFull'); },
  get room_locked() { return translate('multiplayer.errors.roomLockedItsHost'); },
  get banned() { return translate('multiplayer.errors.cannotJoinRoom'); },
  get not_allowed() { return translate('multiplayer.errors.allowedJoinRoom'); },
  get wrong_password() { return translate('multiplayer.errors.wrongPassword'); },
  get password_required() { return translate('multiplayer.errors.roomNeedsPassword'); },
  get invalid_input() { return translate('multiplayer.errors.pleaseCheckWhatEntered'); },
  get forbidden() { return translate('common.shared.doPermissionDo'); },
  get not_in_room() { return translate('common.shared.room'); },
  get session_replaced() { return translate('multiplayer.errors.joinedRoomAnotherDevice'); },
  get removed() { return translate('multiplayer.errors.wereRemovedRoom'); },
  get moved() { return translate('multiplayer.errors.movedAnotherRoom'); },
  get timed_out() { return translate('multiplayer.errors.wereDisconnectedTooLong'); },
  get muted() { return translate('multiplayer.errors.mutedRoom'); },
  get rate_limited() { return translate('multiplayer.errors.slowDownLittle'); },
  get chat_off() { return translate('multiplayer.errors.chatOff'); },
  get too_many_rooms() { return translate('multiplayer.errors.tooManyOpenRooms'); },
  get capacity_below_members() { return translate('multiplayer.errors.roomAlreadyMorePeopleThan'); },
  get event_full() { return translate('multiplayer.errors.eventFull'); },
  get event_not_live() { return translate('multiplayer.errors.eventStartedYet'); },
  get too_early() { return translate('multiplayer.errors.startEventUp15Minutes'); },
  get too_many_events() { return translate('multiplayer.errors.tooManyUpcomingEvents'); },
  get account_suspended() { return translate('common.enforcement.suspended'); },
  get account_restricted() { return translate('common.enforcement.restricted'); },
  get home_closed() { return translate('multiplayer.errors.homeClosed'); },
  get venue_closed() { return translate('multiplayer.errors.venueClosed'); },
  get room_time_up() { return translate('multiplayer.errors.roomTimeUp'); },
  get price_changed() { return translate('multiplayer.errors.priceChanged'); },
  get not_enough_coins() { return translate('multiplayer.errors.notEnoughCoins'); },
  get room_too_long() { return translate('multiplayer.errors.roomTooLong'); },
  get watch_full() { return translate('multiplayer.errors.watchFull'); },
  get watch_off() { return translate('multiplayer.errors.watchOff'); },
  get watch_quiet() { return translate('multiplayer.errors.watchQuiet'); },
  get watching_only() { return translate('multiplayer.errors.watchingOnly'); },
  get seat_ask() { return translate('multiplayer.errors.seatAsk'); },
  get seat_none() { return translate('multiplayer.errors.seatNone'); },
  get helpers_full() { return translate('multiplayer.errors.helpersFull'); },
  get password_costs() { return translate('multiplayer.errors.passwordCosts'); },
  get network() { return translate('multiplayer.errors.internetConnectionServerCouldReached'); },
  get unknown() { return translate('common.shared.somethingWentWrongPleaseTry'); },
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
  if (e.code === 'PGRST202' || e.code === '42883') return { code: 'unknown', message: translate('multiplayer.errors.worldBackendSetUpServer') };
  return { code: 'unknown', message: MESSAGES.unknown! };
}

export function failure<T = never>(error: unknown): RoomResult<T> {
  const m = mapRoomError(error);
  return { ok: false, code: m.code, message: m.message };
}

export function success<T>(value: T): RoomResult<T> {
  return { ok: true, value };
}
