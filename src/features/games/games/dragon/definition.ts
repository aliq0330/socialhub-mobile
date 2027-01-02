import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const dragonDefinition: GameDefinition = {
  manifest: {
    id: 'dragon', version: '2.0.0', category: 'reflex', icon: 'flame-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'dragon', 'kraken', 'clock', 'temple'], default: 'surprise' },
    { key: 'minutes', kind: 'choice', options: [3, 4, 5, 6], default: 4 },
    { key: 'rows', kind: 'choice', options: [10, 12, 15], default: 12 },
    { key: 'renew', kind: 'choice', options: [20, 30, 45], default: 30 },
    { key: 'temper', kind: 'choice', options: ['calm', 'normal', 'wild'], default: 'normal' },
    { key: 'prints', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'company', kind: 'choice', options: [4, 5, 6, 7, 8], default: 8 },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
