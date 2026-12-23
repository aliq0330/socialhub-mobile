import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'homes',
  name: 'Homes',
  description: 'A home of one\'s own: build it, furnish it, walk through it and have friends over.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'home-outline',
  dependencies: ['world', 'avatar'],
  optionalDependencies: ['friends', 'chat'],
  defaultEnabled: true,
};
