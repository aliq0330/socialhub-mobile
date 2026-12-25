import type { GameDefinition } from '../../engine/definition.ts';

import { WORD_LIVES, WORD_MAX_WORDS, WORD_SECONDS } from './rules.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const wordChainDefinition: GameDefinition = {
  manifest: {
    id: 'word_chain', version: '1.0.0', category: 'word', icon: 'text-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 8,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, onlineOnly: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'lang', kind: 'choice', options: ['tr', 'en'], default: 'tr' },
    { key: 'seconds', kind: 'number', min: WORD_SECONDS.min, max: WORD_SECONDS.max, step: 5, default: WORD_SECONDS.default },
    { key: 'lives', kind: 'choice', options: WORD_LIVES, default: 2 },
    { key: 'max_words', kind: 'number', min: WORD_MAX_WORDS.min, max: WORD_MAX_WORDS.max, step: 10, default: WORD_MAX_WORDS.default },
  ],
};
