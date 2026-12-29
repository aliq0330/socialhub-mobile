import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'map',
  name: 'World map',
  description: 'Every venue and neighbourhood on one map: come closer, tap, go in.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'active',
  icon: 'globe',
  dependencies: ['world', 'venues'],
  optionalDependencies: ['games', 'avatar', 'homes', 'friends', 'communities', 'chat'],
  defaultEnabled: true,
};
