import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const forbiddenDefinition: GameDefinition = {
  manifest: {
    id: 'forbidden', version: '1.0.0', category: 'party', icon: 'megaphone-outline', minPlayers: 4, maxPlayers: 8, estimatedMinutes: 12,
    multiplayer: true, teams: true, crew: { side: 4, bots: false }, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'lang', kind: 'choice', options: ['tr', 'en'], default: 'tr' },
    { key: 'words', kind: 'choice', options: ['easy', 'mixed', 'hard'], default: 'mixed' },
    { key: 'laps', kind: 'choice', options: [1, 2, 3], default: 1 },
    { key: 'seconds', kind: 'number', min: 45, max: 120, step: 15, default: 75 },
  ],
};
