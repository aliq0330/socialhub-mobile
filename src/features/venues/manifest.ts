import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'venues',
  name: 'Virtual venues',
  description: 'Shared virtual places (wedding office, courtroom, concert arena, cinema, club, cafe...) you enter with your avatar.',
  version: '0.1.0',
  category: 'realtime',
  status: 'preview',
  icon: 'business-outline',
  dependencies: [],
  // Everything below enriches venues when present; none is required.
  optionalDependencies: ['chat', 'avatar', 'friends', 'voice', 'video', 'moderation', 'notifications', 'rewards'],
  defaultEnabled: true,
  // Rooms are simulated in memory today. Real multiplayer needs Supabase Realtime;
  // 3D scenes and live audio/video need a development build later.
  requires: { backend: true },
};
