import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'notifications',
  name: 'Notifications',
  description: 'In-app and push notifications. Scaffold only.',
  version: '0.0.1',
  category: 'platform',
  status: 'planned',
  icon: 'notifications-outline',
  dependencies: [],
  defaultEnabled: false,
  // Push notifications are not supported in Expo Go (SDK 53+); needs a development build.
  requires: { backend: true, nativeBuild: true },
};
