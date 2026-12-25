import type { GameDefinition } from '../../engine/definition.ts';

import { MEMORY_DIFFICULTIES, MEMORY_SECONDS } from './rules.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const memoryDefinition: GameDefinition = {
  manifest: {
    id: 'memory', version: '1.0.0', category: 'memory', icon: 'grid-outline', minPlayers: 1, maxPlayers: 4, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, onlineOnly: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'difficulty', kind: 'choice', options: MEMORY_DIFFICULTIES, default: 'medium' },
    { key: 'seconds', kind: 'number', min: MEMORY_SECONDS.min, max: MEMORY_SECONDS.max, step: 5, default: MEMORY_SECONDS.default },
  ],
};
