import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const colorstormDefinition: GameDefinition = {
  manifest: {
    id: 'colorstorm', version: '1.0.0', category: 'cards', icon: 'color-palette-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 10,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rounds', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'seconds', kind: 'number', min: 10, max: 40, step: 5, default: 25 },
    { key: 'stack', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'draw', kind: 'choice', options: ['single', 'until'], default: 'single' },
  ],
};
