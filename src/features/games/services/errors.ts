import type { TKey } from '../../../core/i18n/resources.ts';
import { translate } from '../../../core/i18n/translate.ts';
import { mapChatError } from '../../../shared/utils/messagingErrors.ts';
import { NETWORK_ERROR, isNetworkError } from '../../../shared/utils/netError.ts';
import type { ServiceError } from '../../../shared/utils/result.ts';

/**
 * Codes the game functions raise or answer with -> the text shown to the user. Everything else (not_signed_in, rate_limited,
 * not_found, network) goes through the shared mapping.
 */
export const GAME_CODE_KEYS: Record<string, TKey> = {
  unknown_game: 'games.errors.unknownGame',
  game_closed: 'games.errors.gameClosed',
  invalid_settings: 'games.errors.invalidSettings',
  invalid_name: 'games.errors.invalidName',
  invalid_player_count: 'games.errors.invalidPlayerCount',
  too_many_games: 'games.errors.tooManyGames',
  too_many_rooms: 'games.errors.tooManyRooms',
  not_allowed: 'games.errors.notAllowed',
  kicked: 'games.errors.kicked',
  chat_closed: 'games.errors.chatClosed',
  room_full: 'games.errors.roomFull',
  room_closed: 'games.errors.roomClosed',
  game_in_progress: 'games.errors.gameInProgress',
  no_spectators: 'games.errors.noSpectators',
  already_started: 'games.errors.alreadyStarted',
  not_enough_players: 'games.errors.notEnoughPlayers',
  players_not_ready: 'games.errors.playersNotReady',
  not_enough_questions: 'games.errors.notEnoughQuestions',
  dictionary_empty: 'games.errors.dictionaryEmpty',
  not_a_player: 'games.errors.notAPlayer',
  not_in_progress: 'games.errors.notInProgress',
  invalid_action: 'games.errors.invalidAction',
  wrong_phase: 'games.errors.wrongPhase',
  too_late: 'games.errors.tooLate',
  already_answered: 'games.errors.alreadyAnswered',
  not_your_turn: 'games.errors.notYourTurn',
  invalid_word: 'games.errors.invalidWord',
  wrong_letter: 'games.errors.wrongLetter',
  word_used: 'games.errors.wordUsed',
  unknown_word: 'games.errors.unknownWord',
  card_taken: 'games.errors.cardTaken',
  duplicate: 'games.errors.duplicate',
  not_friends: 'games.errors.notFriends',
  already_in_room: 'games.errors.alreadyInRoom',
  invitation_expired: 'games.errors.invitationExpired',
  crew_none: 'games.errors.crewNone',
  crew_full: 'games.errors.crewFull',
  crew_busy: 'games.errors.crewBusy',
  crew_leader: 'games.errors.crewLeader',
  crew_member: 'games.errors.crewMember',
  crew_no_game: 'games.errors.crewNoGame',
  crew_small: 'games.errors.crewSmall',
  crew_big: 'games.errors.crewBig',
  not_in_venue: 'games.errors.notInVenue',
  venue_tables_full: 'games.errors.venueTablesFull',
  not_racing: 'games.errors.notRacing',
  already_finished: 'games.errors.alreadyFinished',
  too_fast: 'games.errors.tooFast',
  too_slow: 'games.errors.tooSlow',
  behind_clock: 'games.errors.behindClock',
  item_locked: 'games.errors.itemLocked',
  rejected: 'games.errors.runRejected',
  too_large: 'games.errors.runRejected',
  server_error: 'games.errors.verifyFailed',
  server_busy: 'games.errors.serverBusy',
  bad_fleet: 'games.errors.badFleet',
  cell_taken: 'games.errors.cellTaken',
  no_weapon: 'games.errors.noWeapon',
  illegal_move: 'games.errors.illegalMove',
  too_early: 'games.errors.tooEarly',
  not_usable: 'games.errors.notUsable',
  use_taken: 'games.errors.useTaken',
  not_a_meld: 'games.errors.notAMeld',
  too_few_points: 'games.errors.tooFewPoints',
  not_opened: 'games.errors.notOpened',
  sheet_not_full: 'games.errors.sheetNotFull',
  slept_out: 'games.errors.sleptOut',
  stop_soon: 'games.errors.stopSoon',
  guess_slow: 'games.errors.guessSlow',
  one_guess: 'games.errors.oneGuess',
  chips_short: 'chips.errors.short',
  chips_level: 'chips.errors.level',
  chips_table: 'chips.errors.table',
  chips_enough: 'chips.errors.enough',
  chips_wait: 'chips.errors.wait',
};

export function gameErrorText(code: string): string {
  const key = GAME_CODE_KEYS[code];
  return key ? translate(key) : translate('games.errors.unknown');
}

export function mapGameError(error: unknown): ServiceError {
  if (isNetworkError(error)) return NETWORK_ERROR;
  const code = error && typeof error === 'object' ? String((error as { message?: unknown }).message ?? '').trim() : '';
  if (GAME_CODE_KEYS[code]) return { code, message: gameErrorText(code) };
  return mapChatError(error);
}

export const notConfigured = (): ServiceError => ({ code: 'not_configured', message: translate('games.errors.notConfigured') });
