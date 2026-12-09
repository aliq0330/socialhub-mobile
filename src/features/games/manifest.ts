import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'games',
  name: 'Games',
  description: 'Casual multiplayer games to play with friends and communities.',
  version: '0.1.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'game-controller-outline',
  dependencies: [],
  optionalDependencies: ['events', 'friends'],
  defaultEnabled: true,
  requires: { backend: true },
};
