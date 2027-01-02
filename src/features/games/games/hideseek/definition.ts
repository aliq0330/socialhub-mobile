import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const hideseekDefinition: GameDefinition = {
  manifest: {
    id: 'hideseek', version: '2.0.0', category: 'reflex', icon: 'search-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 4,
    multiplayer: true, teams: true, crew: { side: 4, bots: true }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'school', 'museum', 'toyshop'], default: 'surprise' },
    { key: 'minutes', kind: 'choice', options: [2, 3, 4, 5], default: 3 },
    { key: 'halves', kind: 'choice', options: [1, 2], default: 1 },
    { key: 'hide', kind: 'choice', options: [15, 25, 40], default: 25 },
    { key: 'things', kind: 'choice', options: ['few', 'normal', 'many'], default: 'normal' },
    { key: 'radar', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
