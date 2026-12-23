import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const fourupDefinition: GameDefinition = {
  manifest: {
    id: 'fourup', version: '1.0.0', category: 'strategy', icon: 'grid-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 6,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rounds', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'columns', kind: 'choice', options: [7, 8, 9], default: 7 },
    { key: 'seconds', kind: 'choice', options: [20, 30, 45, 90], default: 30 },
  ],
};
