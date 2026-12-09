import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'communities',
  name: 'Communities',
  description: 'Create and join communities, each with its own chat channels.',
  version: '0.1.0',
  category: 'social',
  status: 'preview',
  icon: 'people-circle-outline',
  dependencies: ['social'],
  optionalDependencies: ['chat', 'moderation'],
  defaultEnabled: true,
  requires: { backend: true },
};
