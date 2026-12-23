import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'notifications',
  name: 'Notifications',
  description: 'Notifications on the phone while the app is closed (push). Not built yet; the in-app notifications belong to chat.',
  version: '0.0.1',
  category: 'platform',
  status: 'planned',
  icon: 'notifications-outline',
  dependencies: [],
  defaultEnabled: false,
  // Push notifications are not supported in Expo Go (SDK 53+); needs a development build.
  requires: { backend: true, nativeBuild: true },
};
