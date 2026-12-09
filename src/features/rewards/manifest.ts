import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'rewards',
  name: 'Rewards',
  description: 'XP, levels, streaks and achievements.',
  version: '0.1.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'trophy-outline',
  dependencies: [],
  optionalDependencies: ['avatar'],
  defaultEnabled: true,
  requires: { backend: true },
};
