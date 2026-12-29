import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'events',
  name: 'Events',
  description: 'Discover and schedule community events. Live multiplayer happens in virtual venues.',
  version: '0.1.0',
  category: 'entertainment',
  status: 'active',
  icon: 'calendar-outline',
  dependencies: ['account'],
  optionalDependencies: ['venues', 'chat', 'communities', 'friends', 'moderation', 'voice'],
  defaultEnabled: true,
  requires: { backend: true },
};
