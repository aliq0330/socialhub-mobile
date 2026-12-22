import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const ludoDefinition: GameDefinition = {
  manifest: {
    id: 'ludo', version: '1.0.0', category: 'dice', icon: 'dice-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 15,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'pawns', kind: 'choice', options: [4, 2], default: 4 },
    { key: 'seconds', kind: 'number', min: 10, max: 40, step: 10, default: 20 },
  ],
};
