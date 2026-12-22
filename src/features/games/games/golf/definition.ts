import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const golfDefinition: GameDefinition = {
  manifest: {
    id: 'golf', version: '1.0.0', category: 'party', icon: 'golf-outline', minPlayers: 2, maxPlayers: 6, estimatedMinutes: 8,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'holes', kind: 'choice', options: [3, 6, 9], default: 6 },
    { key: 'course', kind: 'choice', options: ['easy', 'mixed', 'hard'], default: 'mixed' },
    { key: 'seconds', kind: 'number', min: 45, max: 120, step: 15, default: 75 },
  ],
};
