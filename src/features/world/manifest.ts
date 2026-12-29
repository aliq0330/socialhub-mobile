import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'world',
  name: 'Virtual world',
  description: 'Realtime shared places: walk around with other people, chat, react, and join events.',
  version: '0.1.0',
  category: 'realtime',
  status: 'active',
  icon: 'globe-outline',
  dependencies: ['venues', 'account'],
  optionalDependencies: ['avatar', 'friends', 'chat', 'moderation', 'games', 'voice', 'rewards'],
  // Enrich the world when present; none is required.
  defaultEnabled: true,
  // Real rooms need Supabase (database + Realtime). Without it the app shows a clearly labelled simulated demo.
  requires: { backend: true },
};
