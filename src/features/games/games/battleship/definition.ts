import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const battleshipDefinition: GameDefinition = {
  manifest: {
    id: 'battleship', version: '1.0.0', category: 'strategy', icon: 'boat-outline', minPlayers: 2, maxPlayers: 2, estimatedMinutes: 8,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['classic', 'salvo', 'arsenal'], default: 'classic' },
    { key: 'again', kind: 'choice', options: ['on', 'off'], default: 'on' },
    { key: 'seconds', kind: 'number', min: 15, max: 60, step: 15, default: 30 },
  ],
};
