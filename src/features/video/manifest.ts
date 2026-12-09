import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'video',
  name: 'Video calls',
  description: 'One-to-one and group video calls. Scaffold only.',
  version: '0.0.1',
  category: 'realtime',
  status: 'planned',
  icon: 'videocam-outline',
  dependencies: ['chat'],
  defaultEnabled: false,
  // Real-time video needs WebRTC native code, so a development build.
  requires: { backend: true, nativeBuild: true },
};
