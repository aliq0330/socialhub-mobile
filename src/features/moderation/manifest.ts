import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'moderation',
  name: 'Moderation',
  description: 'Reporting, blocking and community moderation tools. Scaffold only.',
  version: '0.0.1',
  category: 'platform',
  status: 'planned',
  icon: 'shield-checkmark-outline',
  dependencies: ['social'],
  optionalDependencies: ['communities', 'chat'],
  defaultEnabled: false,
  requires: { backend: true },
};
