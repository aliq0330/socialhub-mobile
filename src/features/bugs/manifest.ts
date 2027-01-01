import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'bugs',
  name: 'Bug reports',
  description: 'A small movable button on every screen: a picture of the moment, marks on it, a ready-made reason and a note; the staff panel lists the reports.',
  version: '1.0.0',
  category: 'platform',
  status: 'preview',
  icon: 'bug-outline',
  dependencies: ['account', 'moderation'],
  defaultEnabled: true,
  requires: { backend: true },
};
