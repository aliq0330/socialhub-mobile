import type { GameDefinition } from '../../engine/definition.ts';
import { COURSE_IDS, LEVEL_IDS } from './engine/rules.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const subwayDefinition: GameDefinition = {
  manifest: {
    id: 'subway', version: '1.0.0', category: 'reflex', icon: 'flash-outline', minPlayers: 2, maxPlayers: 7, estimatedMinutes: 3,
    multiplayer: true, teams: false, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    autoStart: true, platforms: ['ios', 'android', 'web'],
  },
  // The room's course and level (the server draws the obstacles); the number of riders is the room's seats.
  settings: [
    { key: 'course', kind: 'choice', options: COURSE_IDS, default: 'canyon' },
    { key: 'difficulty', kind: 'choice', options: LEVEL_IDS, default: 'easy' },
  ],
};
