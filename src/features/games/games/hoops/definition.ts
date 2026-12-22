import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const hoopsDefinition: GameDefinition = {
  manifest: {
    id: 'hoops', version: '1.0.0', category: 'reflex', icon: 'basketball-outline', minPlayers: 2, maxPlayers: 6, estimatedMinutes: 4,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'racks', kind: 'choice', options: [3, 5, 7], default: 5 },
    { key: 'seconds', kind: 'number', min: 15, max: 40, step: 5, default: 20 },
    { key: 'aid', kind: 'choice', options: ['easy', 'normal', 'pro'], default: 'normal' },
    { key: 'moving', kind: 'choice', options: ['off', 'late', 'always'], default: 'late' },
  ],
};
