export type NotificationKind = 'friend-request' | 'message' | 'event-reminder' | 'room-live' | 'achievement';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  /** Finished text. Only for notifications written before Phase 5; new ones carry `type` + `params` instead. */
  title: string;
  body: string;
  /** Phase 5: what happened. The wording is produced in the viewer's language (see ../messages.ts). */
  type?: string;
  params?: Record<string, string | number>;
  /** ISO 8601 timestamp. */
  createdAt: string;
  read: boolean;
}
