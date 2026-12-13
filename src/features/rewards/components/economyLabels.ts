import { useCallback } from 'react';

import { useTDynamic } from '@/core/i18n';

import type { Rarity } from '../types/economy';
import type { BadgeTone } from '@/shared/components';

/** "racing_paint_neon_pink" -> "Racing paint neon pink" (only for ids that have no translation yet: new content must still render). */
export function humanizeId(id: string): string {
  const s = id.replace(/_/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : id;
}

export const RARITY_TONE: Record<Rarity, BadgeTone> = { common: 'neutral', rare: 'info', epic: 'primary', legendary: 'warning' };

/** Names of DB-managed ids (games, items, missions, achievements, gifts). A new id without a translation shows a readable fallback. */
export function useEconomyLabels() {
  const td = useTDynamic();
  const scope = useCallback((id: string) => td(`rewards.scopes.${id}`, humanizeId(id)), [td]);
  const item = useCallback((id: string) => td(`rewards.items.${id}`, humanizeId(id)), [td]);
  const mission = useCallback((id: string) => td(`rewards.missions.${id}`, humanizeId(id)), [td]);
  const achievementTitle = useCallback((id: string) => td(`rewards.achievements.${id}.title`, humanizeId(id)), [td]);
  const achievementDescription = useCallback((id: string) => td(`rewards.achievements.${id}.description`, ''), [td]);
  const gift = useCallback((id: string) => td(`rewards.gifts.${id}`, humanizeId(id)), [td]);
  const slot = useCallback((id: string) => td(`rewards.slots.${id}`, humanizeId(id)), [td]);
  const rarity = useCallback((id: string) => td(`rewards.rarity.${id}`, humanizeId(id)), [td]);
  return { scope, item, mission, achievementTitle, achievementDescription, gift, slot, rarity };
}
