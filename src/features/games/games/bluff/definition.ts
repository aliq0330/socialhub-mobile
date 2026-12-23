import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const bluffDefinition: GameDefinition = {
  manifest: {
    id: 'bluff', version: '1.0.0', category: 'cards', icon: 'glasses-outline', minPlayers: 2, maxPlayers: 6, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rounds', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'seconds', kind: 'choice', options: [15, 20, 30, 45], default: 20 },
  ],
};
