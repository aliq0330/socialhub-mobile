import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'chat',
  name: 'Chat',
  description: 'Direct messages and group conversations.',
  version: '0.1.0',
  category: 'social',
  status: 'preview',
  icon: 'chatbubbles-outline',
  dependencies: ['friends'],
  defaultEnabled: true,
  requires: { backend: true },
};
