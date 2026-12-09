import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'social',
  name: 'Social feed',
  description: 'Posts, photos and videos: the core social feed and creation flow.',
  version: '0.1.0',
  category: 'social',
  status: 'preview',
  icon: 'images-outline',
  dependencies: [],
  defaultEnabled: true,
  // Baseline of the product: the Create tab lives here.
  locked: true,
  requires: { backend: true },
};
