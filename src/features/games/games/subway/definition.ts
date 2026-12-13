import type { GameDefinition } from '../../engine/definition.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const subwayDefinition: GameDefinition = {
  manifest: {
    id: 'subway', version: '1.0.0', category: 'reflex', icon: 'flash-outline', minPlayers: 2, maxPlayers: 7, estimatedMinutes: 3,
    multiplayer: true, teams: false, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    autoStart: true, platforms: ['ios', 'android', 'web'],
  },
  // Same course and rules for everyone: the only choice is the number of riders (the room's seats).
  settings: [],
};
