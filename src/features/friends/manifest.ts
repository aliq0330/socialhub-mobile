import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'friends',
  name: 'Friends',
  description: 'Friend lists, requests and presence.',
  version: '0.1.0',
  category: 'social',
  status: 'preview',
  icon: 'people-outline',
  dependencies: [],
  defaultEnabled: true,
  requires: { backend: true },
};
