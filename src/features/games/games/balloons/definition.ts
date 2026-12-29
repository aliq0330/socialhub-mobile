import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const balloonsDefinition: GameDefinition = {
  manifest: {
    id: 'balloons', version: '1.0.0', category: 'reflex', icon: 'balloon-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 5,
    multiplayer: true, teams: true, crew: { side: 4, bots: true }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['team', 'king', 'survival', 'steal', 'giant'], default: 'team' },
    { key: 'map', kind: 'choice', options: ['surprise', 'isles', 'candy', 'pirate', 'space'], default: 'surprise' },
    { key: 'rounds', kind: 'choice', options: [1, 2, 3], default: 3 },
    { key: 'time', kind: 'choice', options: [60, 75, 90], default: 75 },
    { key: 'sides', kind: 'choice', options: ['split', 'together'], default: 'split' },
    { key: 'wind', kind: 'choice', options: ['off', 'normal', 'strong'], default: 'normal' },
    { key: 'gifts', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
