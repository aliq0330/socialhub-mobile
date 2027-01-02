import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const dodgeballDefinition: GameDefinition = {
  manifest: {
    id: 'dodgeball', version: '2.0.0', category: 'reflex', icon: 'basketball-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 4,
    multiplayer: true, teams: true, crew: { side: 4, bots: true }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'gym', 'beach', 'roof', 'ice'], default: 'surprise' },
    { key: 'size', kind: 'choice', options: [2, 3, 4], default: 4 },
    { key: 'sides', kind: 'choice', options: ['versus', 'together'], default: 'versus' },
    { key: 'wins', kind: 'choice', options: [1, 2, 3], default: 2 },
    { key: 'seconds', kind: 'choice', options: [60, 90, 120], default: 90 },
    { key: 'balls', kind: 'choice', options: [3, 5, 6], default: 5 },
    { key: 'catch', kind: 'choice', options: ['easy', 'normal', 'hard'], default: 'normal' },
    { key: 'rescue', kind: 'choice', options: ['off', 'on'], default: 'off' },
    { key: 'special', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
