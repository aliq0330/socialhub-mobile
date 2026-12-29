import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'okey',
  name: 'Okey',
  description: 'The table of Okey and 101 Okey: rules, computer players, 2D and 3D picture. The game itself is one of the games of the games module.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'active',
  icon: 'grid-outline',
  dependencies: [],
  optionalDependencies: ['games', 'friends', 'moderation', 'rewards'],
  defaultEnabled: true,
  requires: { backend: true },
};
