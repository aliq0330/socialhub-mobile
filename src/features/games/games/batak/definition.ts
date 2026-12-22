import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const batakDefinition: GameDefinition = {
  manifest: {
    id: 'batak', version: '1.0.0', category: 'cards', icon: 'heart-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 20,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'rounds', kind: 'choice', options: [3, 5, 9], default: 5 },
    { key: 'trump', kind: 'choice', options: ['choose', 'spades'], default: 'choose' },
    { key: 'sides', kind: 'choice', options: ['single', 'pairs'], default: 'single' },
    { key: 'seconds', kind: 'number', min: 10, max: 45, step: 5, default: 20 },
  ],
};
