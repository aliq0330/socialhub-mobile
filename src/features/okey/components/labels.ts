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
