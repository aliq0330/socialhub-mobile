import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const copsrobbersDefinition: GameDefinition = {
  manifest: {
    id: 'copsrobbers', version: '1.0.0', category: 'reflex', icon: 'shield-half-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 7,
    multiplayer: true, teams: true, crew: { side: 4, bots: true }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'minutes', kind: 'choice', options: [2, 3, 4], default: 3 },
    { key: 'day', kind: 'choice', options: ['surprise', 'noon', 'golden', 'night'], default: 'surprise' },
    { key: 'weather', kind: 'choice', options: ['surprise', 'clear', 'rain', 'snow', 'fog'], default: 'surprise' },
    { key: 'extras', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'sides', kind: 'choice', options: ['split', 'together'], default: 'split' },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
