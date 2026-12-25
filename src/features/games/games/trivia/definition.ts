import type { GameDefinition } from '../../engine/definition.ts';

import { TRIVIA_CATEGORIES, TRIVIA_ROUNDS, TRIVIA_SECONDS } from './rules.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const triviaDefinition: GameDefinition = {
  manifest: {
    id: 'trivia', version: '1.0.0', category: 'trivia', icon: 'help-circle-outline', minPlayers: 2, maxPlayers: 12, estimatedMinutes: 6,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, onlineOnly: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'category', kind: 'choice', options: ['mixed', ...TRIVIA_CATEGORIES], default: 'mixed' },
    { key: 'rounds', kind: 'choice', options: TRIVIA_ROUNDS, default: 10 },
    { key: 'seconds', kind: 'number', min: TRIVIA_SECONDS.min, max: TRIVIA_SECONDS.max, step: 5, default: TRIVIA_SECONDS.default },
  ],
};
