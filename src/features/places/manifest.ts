import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'places',
  name: 'Places',
  description: 'What there is to do in the venues: tables that play, records, treats, the DJ desk and the cinema.',
  version: '1.0.0',
  category: 'entertainment',
  status: 'active',
  icon: 'sparkles',
  dependencies: ['world', 'games', 'rewards', 'account'],
  optionalDependencies: ['avatar'],
  defaultEnabled: true,
};
