import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const hockeyDefinition: GameDefinition = {
  manifest: {
    id: 'hockey', version: '2.0.0', category: 'reflex', icon: 'disc-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 4,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'arcade', 'lake', 'orbit', 'deep'], default: 'surprise' },
    { key: 'goals', kind: 'choice', options: [5, 7, 10], default: 7 },
    { key: 'length', kind: 'choice', options: [90, 150, 240], default: 150 },
    { key: 'speed', kind: 'choice', options: ['calm', 'normal', 'fast'], default: 'normal' },
    { key: 'extras', kind: 'choice', options: ['on', 'off'], default: 'on' },
  ],
};
