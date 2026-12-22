import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const pistiDefinition: GameDefinition = {
  manifest: {
    id: 'pisti', version: '1.0.0', category: 'cards', icon: 'copy-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'target', kind: 'choice', options: [51, 101, 151], default: 101 },
    { key: 'sides', kind: 'choice', options: ['single', 'pairs'], default: 'single' },
    { key: 'seconds', kind: 'number', min: 10, max: 40, step: 5, default: 20 },
  ],
};
