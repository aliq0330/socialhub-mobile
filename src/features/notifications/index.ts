import type { FeatureModule } from '@/core/modules';

import { manifest } from './manifest';

export const notificationsModule: FeatureModule = { manifest };

export type { NotificationsService } from './services/notificationsService';
export type { AppNotification, NotificationKind } from './types';
