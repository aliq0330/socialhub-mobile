import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const vampireDefinition: GameDefinition = {
  manifest: {
    id: 'vampire', version: '1.0.0', category: 'social', icon: 'moon-outline', minPlayers: 3, maxPlayers: 12, estimatedMinutes: 15,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'seats', kind: 'choice', options: [0, 6, 8, 10, 12], default: 8 },
    { key: 'roles', kind: 'choice', options: ['classic', 'full'], default: 'full' },
    { key: 'reveal', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'seconds', kind: 'number', min: 45, max: 180, step: 15, default: 90 },
  ],
};
