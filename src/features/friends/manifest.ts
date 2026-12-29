import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'friends',
  name: 'Friends',
  description: 'Find people, friend requests, blocking, friend list and online status.',
  version: '0.2.0',
  category: 'social',
  status: 'active',
  icon: 'people-outline',
  dependencies: ['account'],
  optionalDependencies: ['venues', 'world', 'chat'],
  defaultEnabled: true,
  requires: { backend: true },
};
