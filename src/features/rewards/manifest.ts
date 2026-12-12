import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'rewards',
  name: 'Rewards',
  description: 'XP, levels, coins, streaks, achievements and unlockable content, booked by the server from verified race results.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'preview',
  icon: 'trophy-outline',
  dependencies: ['account'],
  optionalDependencies: ['games'],
  defaultEnabled: true,
  requires: { backend: true },
};
