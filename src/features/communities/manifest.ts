import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'communities',
  name: 'Communities',
  description: 'Create and join communities, each with its own chat channels.',
  version: '0.1.0',
  category: 'social',
  status: 'active',
  icon: 'people-circle-outline',
  dependencies: ['account'],
  // Without chat the channels are closed and the rest of a community stays.
  optionalDependencies: ['chat', 'friends', 'social', 'moderation'],
  defaultEnabled: true,
  requires: { backend: true },
};
