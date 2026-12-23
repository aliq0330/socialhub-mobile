import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const mangalaDefinition: GameDefinition = {
  manifest: {
    id: 'mangala', version: '1.0.0', category: 'strategy', icon: 'ellipsis-horizontal-circle-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 10,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'sets', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'seconds', kind: 'choice', options: [20, 30, 45, 90], default: 30 },
  ],
};
