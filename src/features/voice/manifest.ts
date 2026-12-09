import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'voice',
  name: 'Voice rooms',
  description: 'Browse and (in a later phase) join live audio rooms.',
  version: '0.1.0',
  category: 'realtime',
  status: 'preview',
  icon: 'mic-outline',
  dependencies: [],
  defaultEnabled: true,
  // Live audio needs WebRTC, which Expo Go does not ship. Phase 1 only lists rooms.
  requires: { backend: true, nativeBuild: true },
};
