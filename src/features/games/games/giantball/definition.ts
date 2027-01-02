import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const giantballDefinition: GameDefinition = {
  manifest: {
    id: 'giantball', version: '2.0.0', category: 'reflex', icon: 'football-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 6,
    multiplayer: true, teams: true, crew: { side: 4, bots: true }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'street', 'winter', 'harbor', 'moon'], default: 'surprise' },
    { key: 'minutes', kind: 'choice', options: [3, 4, 6], default: 4 },
    { key: 'goals', kind: 'choice', options: [3, 5, 7, 99], default: 99 },
    { key: 'sides', kind: 'choice', options: ['split', 'together'], default: 'split' },
    { key: 'ball', kind: 'choice', options: ['light', 'normal', 'heavy'], default: 'normal' },
    { key: 'orbs', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
