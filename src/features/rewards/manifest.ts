import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'rewards',
  name: 'Rewards',
  description: 'Game-specific and global progression, the coin wallet, items, store, missions, achievements, daily login, leaderboards, seasons and gifts, all booked by the server from verified results.',
  version: '2.0.0',
  category: 'entertainment',
  status: 'active',
  icon: 'trophy-outline',
  dependencies: ['account'],
  optionalDependencies: ['games', 'friends', 'chat'],
  defaultEnabled: true,
  requires: { backend: true },
};
