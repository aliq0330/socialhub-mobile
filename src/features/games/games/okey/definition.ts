import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const okeyDefinition: GameDefinition = {
  manifest: {
    id: 'okey', version: '1.0.0', category: 'cards', icon: 'grid-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 20,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'], quickBy: 'mode', module: 'okey',
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['classic', 'e101'], default: 'classic' },
    { key: 'sides', kind: 'choice', options: ['single', 'pairs'], default: 'single' },
    { key: 'fold', kind: 'choice', options: ['off', 'on'], default: 'off', only: { key: 'mode', is: 'e101' } },
    { key: 'assist', kind: 'choice', options: ['off', 'on'], default: 'on' },
    { key: 'hands', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
