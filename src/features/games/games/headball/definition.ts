import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const headballDefinition: GameDefinition = {
  manifest: {
    id: 'headball', version: '2.0.0', category: 'reflex', icon: 'football-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 3,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['surprise', 'street', 'roof', 'winter', 'stadium'], default: 'surprise' },
    { key: 'length', kind: 'choice', options: [60, 90, 150], default: 90 },
    { key: 'goals', kind: 'choice', options: [3, 5, 7, 0], default: 7 },
    { key: 'extras', kind: 'choice', options: ['on', 'off'], default: 'on' },
  ],
};
