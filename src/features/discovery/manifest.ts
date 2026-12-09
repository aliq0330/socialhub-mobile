import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'discovery',
  name: 'Discovery',
  description: 'Explore tab: browse categories and trending topics across modules.',
  version: '0.1.0',
  category: 'platform',
  status: 'preview',
  icon: 'compass-outline',
  dependencies: [],
  // Each category tile only appears when its target module is available.
  optionalDependencies: ['venues', 'events', 'games', 'communities', 'voice'],
  defaultEnabled: true,
};
