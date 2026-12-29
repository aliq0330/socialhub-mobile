import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'voice',
  name: 'Voice chat',
  description: 'Voice chat in the game rooms.',
  version: '0.1.0',
  category: 'realtime',
  status: 'preview',
  icon: 'mic-outline',
  dependencies: [],
  optionalDependencies: ['moderation'],
  defaultEnabled: true,
  // Live audio needs WebRTC, which Expo Go does not ship. There the voice button is hidden.
  requires: { backend: true, nativeBuild: true },
};
