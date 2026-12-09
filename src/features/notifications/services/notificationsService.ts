import type { AppNotification } from '../types';

/** Contract only. No implementation exists yet (module status: planned). */
export interface NotificationsService {
  list(): Promise<AppNotification[]>;
  markRead(id: string): Promise<void>;
}
