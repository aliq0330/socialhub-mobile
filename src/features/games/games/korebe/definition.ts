import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const korebeDefinition: GameDefinition = {
  manifest: {
    id: 'korebe', version: '1.0.0', category: 'reflex', icon: 'eye-off-outline', minPlayers: 2, maxPlayers: 7, estimatedMinutes: 5,
    multiplayer: true, teams: false, spectators: true, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'minutes', kind: 'choice', options: [3, 4, 6, 8], default: 4 },
    { key: 'pace', kind: 'choice', options: ['calm', 'normal', 'fast'], default: 'normal' },
    { key: 'ears', kind: 'choice', options: ['faint', 'normal', 'sharp'], default: 'normal' },
    { key: 'company', kind: 'choice', options: [4, 5, 6, 7], default: 7 },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
