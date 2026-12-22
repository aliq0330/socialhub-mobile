import { translateDynamic } from '@/core/i18n';

import type { Person } from '../engine/types';
import type { BotLevel } from '../referee/types';

const NAMES = 12;

/** The computers of one match: names from the texts, different ones each time. */
export function pickBots(count: number, level: BotLevel): { person: Person; level: BotLevel }[] {
  const from = Math.floor(Math.random() * NAMES);
  return Array.from({ length: count }, (_, i) => {
    const name = translateDynamic(`arcade.kit.bot${((from + i * 5) % NAMES) + 1}`);
    return { person: { id: `bot-${i + 1}`, username: `bot-${i + 1}`, displayName: name, avatarUrl: null }, level };
  });
}
