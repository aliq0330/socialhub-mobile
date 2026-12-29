import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'discovery',
  name: 'Discovery',
  description: 'Explore page: venues and one search across modules.',
  version: '0.1.0',
  category: 'platform',
  status: 'active',
  icon: 'compass-outline',
  dependencies: [],
  optionalDependencies: ['world', 'venues', 'events', 'communities', 'friends', 'social'],
  // Each category tile only appears when its target module is available.
  defaultEnabled: true,
};
