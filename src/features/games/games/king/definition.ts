import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const kingDefinition: GameDefinition = {
  manifest: {
    id: 'king', version: '1.0.0', category: 'cards', icon: 'ribbon-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 20,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'hands', kind: 'choice', options: [2, 3, 5], default: 2 },
    { key: 'seconds', kind: 'choice', options: [15, 20, 30, 45], default: 20 },
  ],
};
