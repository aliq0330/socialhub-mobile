import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const poolDefinition: GameDefinition = {
  manifest: {
    id: 'pool', version: '1.0.0', category: 'strategy', icon: 'ellipse-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 10,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['eight', 'nine'], default: 'eight' },
    { key: 'frames', kind: 'choice', options: [1, 2, 3], default: 1 },
    { key: 'guide', kind: 'choice', options: ['long', 'short', 'off'], default: 'long' },
    { key: 'call', kind: 'choice', options: ['off', 'on'], default: 'off' },
    { key: 'seconds', kind: 'number', min: 20, max: 60, step: 10, default: 40 },
  ],
};
