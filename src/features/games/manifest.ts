import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'games',
  name: 'Games',
  description: 'Server-authoritative multiplayer games (trivia, word chain, memory) with rooms, quick match and leaderboards.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'active',
  icon: 'game-controller-outline',
  dependencies: ['account'],
  optionalDependencies: ['friends', 'chat', 'rewards', 'moderation', 'voice', 'avatar', 'world', 'okey'],
  defaultEnabled: true,
  requires: { backend: true },
};
