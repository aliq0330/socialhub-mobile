import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const sketchDefinition: GameDefinition = {
  manifest: {
    id: 'sketch', version: '1.0.0', category: 'party', icon: 'brush-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'lang', kind: 'choice', options: ['tr', 'en'], default: 'tr' },
    { key: 'words', kind: 'choice', options: ['easy', 'mixed', 'hard'], default: 'mixed' },
    { key: 'rounds', kind: 'choice', options: [1, 2, 3], default: 2 },
    { key: 'seconds', kind: 'number', min: 50, max: 120, step: 10, default: 80 },
  ],
};
