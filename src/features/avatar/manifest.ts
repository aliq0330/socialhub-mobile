import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'avatar',
  name: 'Avatars',
  description: '3D avatar creator; everyone\'s 3D avatar on profiles and in the rooms.',
  version: '0.3.0',
  category: 'entertainment',
  status: 'active',
  icon: 'happy-outline',
  dependencies: ['account'],
  optionalDependencies: ['rewards'],
  defaultEnabled: true,
};
