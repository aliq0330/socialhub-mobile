import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'events',
  name: 'Events',
  description: 'Discover and schedule community events. Live multiplayer happens in virtual venues.',
  version: '0.1.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'calendar-outline',
  dependencies: [],
  optionalDependencies: ['voice', 'games', 'venues', 'moderation'],
  defaultEnabled: true,
  requires: { backend: true },
};
