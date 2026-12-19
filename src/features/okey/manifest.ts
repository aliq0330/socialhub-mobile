import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'okey',
  name: 'Okey',
  description: 'Okey and 101 Okey with real players on a game server, or against computer players on the phone.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'grid-outline',
  dependencies: [],
  optionalDependencies: ['friends', 'moderation', 'account'],
  defaultEnabled: true,
  requires: { backend: true },
};
