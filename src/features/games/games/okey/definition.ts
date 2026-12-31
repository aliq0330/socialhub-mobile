import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const okeyDefinition: GameDefinition = {
  manifest: {
    id: 'okey', version: '1.0.0', category: 'cards', icon: 'grid-outline', minPlayers: 2, maxPlayers: 4, estimatedMinutes: 20,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: true,
    referee: true, platforms: ['ios', 'android', 'web'], quickBy: 'mode',
  },
  settings: [
    { key: 'mode', kind: 'choice', options: ['classic', 'e101'], default: 'classic' },
    { key: 'sides', kind: 'choice', options: ['single', 'pairs'], default: 'single' },
    { key: 'fold', kind: 'choice', options: ['off', 'on'], default: 'off', only: { key: 'mode', is: 'e101' } },
    { key: 'penalty', kind: 'choice', options: ['normal', 'extra'], default: 'normal', only: { key: 'mode', is: 'e101' } },
    { key: 'record', kind: 'choice', options: ['off', 'on'], default: 'off', only: { key: 'mode', is: 'e101' } },
    { key: 'assist', kind: 'choice', options: ['off', 'on'], default: 'on' },
    // a quick match is always one hand (`quickWith` in the server's catalogue row)
    { key: 'hands', kind: 'choice', options: [1, 3, 5], default: 3 },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
