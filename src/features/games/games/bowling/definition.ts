import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const bowlingDefinition: GameDefinition = {
  manifest: {
    id: 'bowling', version: '1.0.0', category: 'reflex', icon: 'disc-outline', minPlayers: 2, maxPlayers: 6, estimatedMinutes: 6,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'frames', kind: 'choice', options: [3, 5, 10], default: 5 },
    { key: 'seconds', kind: 'number', min: 25, max: 60, step: 5, default: 40 },
    { key: 'oil', kind: 'choice', options: ['house', 'sport'], default: 'house' },
    { key: 'rails', kind: 'choice', options: ['off', 'on'], default: 'off' },
  ],
};
