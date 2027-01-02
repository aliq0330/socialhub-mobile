import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const starshipDefinition: GameDefinition = {
  manifest: {
    id: 'starship', version: '2.0.0', category: 'social', icon: 'rocket-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'ship', 'polar', 'submarine'], default: 'surprise' },
    { key: 'company', kind: 'choice', options: [5, 6, 7, 8], default: 7 },
    { key: 'traitors', kind: 'choice', options: [1, 2], default: 1 },
    { key: 'jobs', kind: 'choice', options: [4, 6, 8], default: 6 },
    { key: 'minutes', kind: 'choice', options: [6, 8, 12], default: 8 },
    { key: 'cold', kind: 'choice', options: ['fast', 'normal', 'slow'], default: 'normal' },
    { key: 'sight', kind: 'choice', options: ['near', 'normal', 'far'], default: 'normal' },
    { key: 'talk', kind: 'choice', options: [15, 25, 45, 75], default: 25 },
    { key: 'reveal', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
