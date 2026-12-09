import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const notificationsModule: FeatureModule = { manifest };

export type { NotificationsService } from './services/notificationsService';
export type { AppNotification, NotificationKind } from './types';
export {
  NOTIFICATION_PARAMS,
  NOTIFICATION_TYPES,
  isNotificationType,
  notificationText,
  textOf,
  type NotificationParams,
  type NotificationPayload,
  type NotificationText,
  type NotificationType,
} from './messages';
