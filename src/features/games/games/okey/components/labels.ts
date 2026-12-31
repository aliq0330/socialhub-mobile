import type { useT } from '@/core/i18n';

import type { BotLevel } from '../engine/bots.ts';
import type { GameConfig } from '../engine/types.ts';

type T = ReturnType<typeof useT>;

export function botLevelLabel(t: T, level: BotLevel): string {
  return level === 'easy' ? t('okey.level.easy') : level === 'medium' ? t('okey.level.medium') : t('okey.level.hard');
}

export function modeLabel(t: T, mode: GameConfig['mode']): string {
  return mode === 'classic' ? t('okey.mode.classic') : t('okey.mode.e101');
}

/** The rule badges of a table: mode, single or team, helper, fold, hands. Same wording on the table, in the waiting room and in the lists. */
export function configBadges(t: T, c: GameConfig): { key: string; label: string }[] {
  const out = [
    { key: 'mode', label: modeLabel(t, c.mode) },
    { key: 'team', label: c.team ? t('okey.badge.team') : t('okey.badge.single') },
    { key: 'assist', label: c.assisted ? t('okey.badge.assisted') : t('okey.badge.plain') },
  ];
  if (c.fold) out.push({ key: 'fold', label: t('okey.badge.fold') });
  out.push({ key: 'hands', label: t('okey.badge.hands', { count: c.hands }) });
  return out;
}

/** The rules a table is played by, for its score card. */
export function tableRules(t: T, c: GameConfig): string[] {
  const out = [c.team ? t('okey.badge.team') : t('okey.badge.single'), c.assisted ? t('okey.badge.assisted') : t('okey.badge.plain')];
  if (c.mode === 'e101') out.push(c.fold ? t('okey.badge.fold') : t('okey.badge.nofold'));
  if (c.strict) out.push(t('okey.badge.strict'));
  if (c.record) out.push(t('okey.badge.record'));
  return out;
}

/** What a refusal of the server means, in words. */
export function errorText(t: T, e: string): string {
  const map: Record<string, string> = {
    bad_action: t('okey.err.bad_action'), not_your_turn: t('okey.err.not_your_turn'), wrong_phase: t('okey.err.wrong_phase'), game_over: t('okey.err.game_over'),
    tile_not_in_hand: t('okey.err.tile_not_in_hand'), pile_empty: t('okey.err.pile_empty'), no_discard: t('okey.err.no_discard'), not_winning: t('okey.err.not_winning'),
    not_allowed_in_mode: t('okey.err.not_allowed_in_mode'), invalid_group: t('okey.err.invalid_group'), below_limit: t('okey.err.below_limit'),
    pairs_below_limit: t('okey.err.pairs_below_limit'), must_open_with_taken_tile: t('okey.err.must_open_with_taken_tile'), keep_one_tile: t('okey.err.keep_one_tile'), must_use_taken_tile: t('okey.err.must_use_taken_tile'), nothing_to_take_back: t('okey.err.nothing_to_take_back'),
    not_opened: t('okey.err.not_opened'), cannot_add: t('okey.err.cannot_add'), two_per_end: t('okey.err.two_per_end'), already_opened_by_pairs: t('okey.err.already_opened_by_pairs'),
    duplicate_tile: t('okey.err.duplicate_tile'), assist_disabled: t('okey.err.assist_disabled'), rate_limited: t('okey.err.rate_limited'), bad_rack: t('okey.err.bad_rack'),
    auth_required: t('okey.err.auth_required'), no_room: t('okey.err.no_room'), room_full: t('okey.err.room_full'), room_started: t('okey.err.room_started'),
    seat_taken: t('okey.err.seat_taken'), not_host: t('okey.err.not_host'), cannot_start: t('okey.err.cannot_start'), chips_short: t('chips.errors.short'), chips_level: t('chips.errors.level'), chips_table: t('chips.errors.table'), chips_off: t('okey.err.chips_off'), bad_config: t('okey.err.bad_config'),
    busy: t('okey.err.busy'), text_too_long: t('okey.err.text_too_long'), bad_version: t('okey.err.bad_version'), server_closing: t('okey.err.server_closing'),
  };
  return map[e] ?? t('okey.err.generic');
}
