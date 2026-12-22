import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const categoriesDefinition: GameDefinition = {
  manifest: {
    id: 'categories', version: '1.0.0', category: 'word', icon: 'list-outline', minPlayers: 2, maxPlayers: 8, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'lang', kind: 'choice', options: ['tr', 'en'], default: 'tr' },
    { key: 'sheet', kind: 'choice', options: ['classic', 'world', 'full'], default: 'classic' },
    { key: 'rounds', kind: 'choice', options: [3, 5, 7], default: 5 },
    { key: 'seconds', kind: 'number', min: 45, max: 120, step: 15, default: 75 },
  ],
};
