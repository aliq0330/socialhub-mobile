import type { GameDefinition } from '../../engine/definition.ts';

/** Manifest and room settings (docs/GAME-ENGINE.md §5). Must match the server's catalogue row; the parity test compares them. */
export const nightfallDefinition: GameDefinition = {
  manifest: {
    id: 'nightfall', version: '1.0.0', category: 'reflex', icon: 'shield-half-outline', minPlayers: 2, maxPlayers: 10, estimatedMinutes: 15,
    multiplayer: true, teams: true, spectators: false, requiresRealtime: true, requiresVenue: false, hiddenInformation: true, turnBased: false,
    referee: true, voice: 'judged', platforms: ['ios', 'android', 'web'],
  },
  settings: [
    { key: 'map', kind: 'choice', options: ['any', 'industrial', 'bazaar', 'glacier'], default: 'any' },
    { key: 'sides', kind: 'choice', options: ['versus', 'together'], default: 'versus' },
    { key: 'size', kind: 'choice', options: [1, 2, 3, 4, 5], default: 4 },
    { key: 'wins', kind: 'choice', options: [4, 7], default: 7 },
    { key: 'bots', kind: 'choice', options: ['easy', 'medium', 'hard'], default: 'medium' },
  ],
};
