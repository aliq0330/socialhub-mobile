import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const dominoDefinition: GameDefinition = {
  manifest: {
    id: 'domino', version: '1.0.0', category: 'strategy', icon: 'keypad-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['draw', 'block'], default: 'draw' },
    { key: 'target', kind: 'choice', options: [25, 50, 100, 150], default: 50 },
    { key: 'sides', kind: 'choice', options: ['solo', 'pairs'], default: 'solo' },
    { key: 'seconds', kind: 'choice', options: [20, 30, 45, 90], default: 30 },
  ],
};
