import { getActiveLanguage, translateIn } from '../../core/i18n/translate.ts';
import type { Language } from '../../core/i18n/languages.ts';
import type { AppNotification } from './types/index.ts';

/**
 * Notifications are stored as a TYPE plus PARAMETERS, never as finished sentences. The wording is produced when the
 * notification is shown (in-app) or sent (push), in the recipient's language, so one stored notification reads correctly
 * on a Turkish phone and an English phone alike.
 *
 * Text lives in `notifications.types.<type>.title|body` (locales/{tr,en}/notifications.ts); parameters are written in
 * snake_case in the text ({{sender_name}}). To add a notification: add the type here, add title and body in BOTH languages.
 */
export const NOTIFICATION_PARAMS = {
  friend_request_received: ['sender_name'],
  friend_request_accepted: ['friend_name'],
  venue_invite_received: ['sender_name', 'venue_name'],
  event_starting_soon: ['event_title', 'minutes'],
  event_invite_received: ['sender_name', 'event_title'],
  event_request_received: ['sender_name', 'event_title'],
  event_request_accepted: ['event_title'],
  event_invite_accepted: ['sender_name', 'event_title'],
  event_updated: ['event_title'],
  event_cancelled: ['event_title'],
  event_waitlist_promoted: ['event_title'],
  mention_received: ['sender_name', 'room_name'],
  game_invite: ['sender_name', 'room_name'],
  crew_invite: ['sender_name'],
  crew_match: [],
  gift_received: ['sender_name'],
  home_knock: ['sender_name'],
  pair_ask: ['sender_name'],
  pair_accepted: ['sender_name'],
  wedding_proposal: ['sender_name'],
  wedding_accepted: ['sender_name'],
  wedding_declined: ['sender_name'],
  wedding_planned: ['sender_name'],
  wedding_witness: ['sender_name', 'partner'],
  wedding_invite: ['sender_name', 'partner'],
  wedding_open: ['sender_name', 'partner'],
  wedding_anniversary: ['sender_name', 'months'],
  wedding_engagement_ended: ['sender_name'],
  wedding_ended: ['sender_name'],
  place_record_beaten: ['name'],
  room_place: ['room_name'],
  home_door_open: ['friend_name'],
  land_expiring: ['days'],
  land_freed: [],
  building_invite: ['sender_name', 'building_name'],
  building_ask: ['sender_name', 'building_name'],
  building_ok: ['sender_name', 'building_name'],
  building_joined: ['friend_name', 'building_name'],
  building_leave: ['building_name', 'days'],
  building_no: [],
  building_club: ['building_name', 'days'],
  building_left: [],
  building_manager: ['building_name'],
  level_up: ['level'],
  followed_tag_post: ['sender_name', 'tag'],
} as const satisfies Record<string, readonly string[]>;

export type NotificationType = keyof typeof NOTIFICATION_PARAMS;
export const NOTIFICATION_TYPES = Object.keys(NOTIFICATION_PARAMS) as NotificationType[];

export type NotificationParams = Record<string, string | number>;

/** What is stored (or sent from the server): a type and its parameters. */
export interface NotificationPayload {
  type: NotificationType;
  params: NotificationParams;
}

export interface NotificationText {
  title: string;
  body: string;
}

export function isNotificationType(value: unknown): value is NotificationType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(NOTIFICATION_PARAMS, value);
}

/** Title and body for a payload in `language` (default: the active language). */
export function notificationText(payload: NotificationPayload, language?: Language): NotificationText {
  const lang = language ?? getActiveLanguage();
  return {
    title: translateIn(lang, `notifications.types.${payload.type}.title`, payload.params),
    body: translateIn(lang, `notifications.types.${payload.type}.body`, payload.params),
  };
}

/**
 * Text of a stored notification. Notifications that carry a `type` are rendered in the viewer's language; older ones that only
 * have finished `title`/`body` text (written before Phase 5) are shown as stored: backward compatible.
 */
export function textOf(notification: Pick<AppNotification, 'title' | 'body' | 'type' | 'params'>, language?: Language): NotificationText {
  if (notification.type && isNotificationType(notification.type)) {
    return notificationText({ type: notification.type, params: notification.params ?? {} }, language);
  }
  return { title: notification.title, body: notification.body };
}
