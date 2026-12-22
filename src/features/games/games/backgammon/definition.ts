import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const backgammonDefinition: GameDefinition = {
  manifest: {
    id: 'backgammon', version: '1.0.0', category: 'dice', icon: 'dice-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 15,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'points', kind: 'choice', options: [1, 3, 5, 7], default: 3 },
    { key: 'cube', kind: 'choice', options: ['off', 'on'], default: 'off' },
    { key: 'seconds', kind: 'number', min: 20, max: 90, step: 5, default: 45 },
  ],
};
