import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const checkersDefinition: GameDefinition = {
  manifest: {
    id: 'checkers', version: '1.0.0', category: 'strategy', icon: 'ellipse-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 12,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: false, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rules', kind: 'choice', options: ['turkish', 'diagonal'], default: 'turkish' },
    { key: 'seconds', kind: 'choice', options: [20, 30, 45, 90], default: 30 },
  ],
};
