import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const estateDefinition: GameDefinition = {
  manifest: {
    id: 'estate', version: '1.0.0', category: 'strategy', icon: 'business-outline', minPlayers: 2, maxPlayers: 6, estimatedMinutes: 25,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rounds', kind: 'choice', options: [15, 10, 25], default: 15 },
    { key: 'cash', kind: 'choice', options: ['normal', 'low', 'high'], default: 'normal' },
    { key: 'takeover', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'seconds', kind: 'number', min: 15, max: 45, step: 10, default: 25 },
  ],
};
