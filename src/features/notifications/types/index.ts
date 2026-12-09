export type NotificationKind = 'friend-request' | 'message' | 'event-reminder' | 'room-live' | 'achievement';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  read: boolean;
}
