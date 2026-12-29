import { withModuleGate, type FeatureModule } from '@/core/modules';

import { NotificationBell } from './components/NotificationBell';
import { manifest } from './manifest';
import { PhoneNotificationsRow } from './phone/PhoneNotificationsRow';
import { NotificationsScreen as NotificationsScreenBase } from './screens/NotificationsScreen';

export const notificationsModule: FeatureModule = {
  manifest,
  contributions: {
    homeHeaderActions: [{ id: 'notifications.bell', order: 10, component: NotificationBell }],
    settingsLinks: [{ id: 'notifications.phone', order: 10, component: PhoneNotificationsRow }],
  },
};

export const NotificationsScreen = withModuleGate(manifest.id, NotificationsScreenBase);
/** Mounted once over the whole app; it asks by itself which of the two modules (chat, notifications) is on. */
export { InboxRuntime } from './components/InboxRuntime';
