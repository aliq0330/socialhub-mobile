import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'games',
  name: 'Games',
  description: 'Server-authoritative multiplayer games (trivia, word chain, memory) with rooms, quick match and leaderboards.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'game-controller-outline',
  dependencies: [],
  optionalDependencies: ['friends', 'notifications', 'chat', 'rewards'],
  defaultEnabled: true,
  requires: { backend: true },
};
