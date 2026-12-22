import type { useT } from '@/core/i18n';

import { rankOf, suitOf } from './cards';

/** "Maça as": what a screen reader says for a card. */
export const cardName = (t: ReturnType<typeof useT>, c: number): string => t('arcade.kit.cardName', { suit: t(`arcade.kit.suit${suitOf(c) as 0 | 1 | 2 | 3}`), rank: t(`arcade.kit.rank${rankOf(c) as 0}`) });
