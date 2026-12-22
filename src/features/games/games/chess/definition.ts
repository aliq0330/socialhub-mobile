import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const chessDefinition: GameDefinition = {
  manifest: {
    id: 'chess', version: '1.0.0', category: 'strategy', icon: 'trophy-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 20,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'minutes', kind: 'choice', options: [3, 5, 10, 20], default: 10 },
    { key: 'bonus', kind: 'choice', options: [0, 3, 5, 10], default: 3 },
  ],
};
