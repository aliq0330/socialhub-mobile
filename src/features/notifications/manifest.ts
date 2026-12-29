import type { ModuleManifest } from '@/core/modules';

export const manifest: ModuleManifest = {
  id: 'notifications',
  name: 'Notifications',
  description: 'The bell and its page, banners for what just arrived, and notifications on the phone while the app is closed.',
  version: '1.0.0',
  category: 'platform',
  status: 'active',
  icon: 'notifications-outline',
  dependencies: ['account'],
  // The server keeps one line for messages and news, which the code of chat holds open; the bell works while chat is off.
  optionalDependencies: ['chat', 'friends', 'venues'],
  defaultEnabled: true,
  requires: { backend: true },
};
