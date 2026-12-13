import type { GameDefinition } from '../../engine/definition.ts';

import { RACING_LAPS, RACING_TRACK_IDS } from './room.ts';

/** Must match the server catalogue (id, version, seat range); `serverParity.test.ts` parses the migration and fails when they drift. */
export const racingDefinition: GameDefinition = {
  manifest: {
    id: 'racing', version: '1.0.0', category: 'reflex', icon: 'car-sport-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    autoStart: true, platforms: ['ios', 'android', 'web'],
  },
  // SocialHub Racing: everyone drives the same circuit, laps and mode; each player picks their own car (docs/RACING-GAME.md §3).
  settings: [
    { key: 'track', kind: 'choice', options: RACING_TRACK_IDS, default: 'city_night' },
    { key: 'laps', kind: 'choice', options: RACING_LAPS, default: 3 },
    { key: 'mode', kind: 'choice', options: ['classic', 'nitro', 'drift'], default: 'classic' },
  ],
};
