import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'avatar',
  name: 'Avatars',
  description: 'Avatar creator, wardrobe, saved looks (2D preview; 3D not available yet).',
  version: '0.2.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'happy-outline',
  dependencies: ['account'],
  defaultEnabled: true,
};
