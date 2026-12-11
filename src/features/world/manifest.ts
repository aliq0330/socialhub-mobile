import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'world',
  name: 'Virtual world',
  description: 'Realtime shared places: walk around with other people, chat, react, and join events. 2D today; 3D is planned.',
  version: '0.1.0',
  category: 'realtime',
  status: 'preview',
  icon: 'globe-outline',
  dependencies: ['venues'],
  // Enrich the world when present; none is required.
  optionalDependencies: ['account', 'avatar', 'friends', 'chat', 'moderation', 'notifications', 'games'],
  defaultEnabled: true,
  // Real rooms need Supabase (database + Realtime). Without it the app shows a clearly labelled simulated demo.
  requires: { backend: true },
};
