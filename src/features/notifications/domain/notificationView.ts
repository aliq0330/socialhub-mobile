// How one stored notification looks and where a tap on it leads. Pure, so it is tested without a screen.
import { ROUTES } from '../../../core/config/routes.ts';
import type { ChatNotification } from '../../chat/public.ts';

/** Icon and tone of the square in front of a row; `accent` indexes `colors.accents`, `neutral` is the staff/safety grey. */
export interface NotificationLook {
  icon: 'mail' | 'people' | 'play' | 'heart' | 'chatbubble-outline' | 'pen' | 'calendar' | 'trophy' | 'gift' | 'shield' | 'home' | 'building' | 'notifications-outline';
  accent: number | 'neutral';
}

const LOOKS: Record<string, NotificationLook> = {
  venue_invite_received: { icon: 'mail', accent: 0 },
  direct_message: { icon: 'mail', accent: 0 },
  group_message: { icon: 'mail', accent: 0 },
  mention: { icon: 'mail', accent: 0 },
  message_reply: { icon: 'chatbubble-outline', accent: 0 },
  message_reaction: { icon: 'heart', accent: 2 },
  friend_request_received: { icon: 'people', accent: 1 },
  friend_request_accepted: { icon: 'people', accent: 1 },
  group_invite: { icon: 'people', accent: 1 },
  group_removed: { icon: 'people', accent: 1 },
  muted_by_admin: { icon: 'people', accent: 1 },
  community_join_request: { icon: 'people', accent: 1 },
  community_request_approved: { icon: 'people', accent: 1 },
  community_request_rejected: { icon: 'people', accent: 1 },
  community_invite: { icon: 'people', accent: 1 },
  community_announcement: { icon: 'people', accent: 1 },
  game_invite: { icon: 'play', accent: 4 },
  crew_invite: { icon: 'people', accent: 4 },
  crew_match: { icon: 'play', accent: 4 },
  chat_game_turn: { icon: 'play', accent: 4 },
  chat_game_nudge: { icon: 'play', accent: 4 },
  chat_game_over: { icon: 'trophy', accent: 4 },
  post_like: { icon: 'heart', accent: 2 },
  comment_like: { icon: 'heart', accent: 2 },
  post_comment: { icon: 'chatbubble-outline', accent: 2 },
  comment_reply: { icon: 'chatbubble-outline', accent: 2 },
  post_mention: { icon: 'pen', accent: 2 },
  followed_tag_post: { icon: 'pen', accent: 2 },
  event_starting_soon: { icon: 'calendar', accent: 3 },
  event_invite_received: { icon: 'calendar', accent: 3 },
  event_invite_accepted: { icon: 'calendar', accent: 3 },
  event_request_received: { icon: 'calendar', accent: 3 },
  event_request_accepted: { icon: 'calendar', accent: 3 },
  event_waitlist_promoted: { icon: 'calendar', accent: 3 },
  event_updated: { icon: 'calendar', accent: 3 },
  event_cancelled: { icon: 'calendar', accent: 3 },
  pair_ask: { icon: 'people', accent: 2 },
  pair_accepted: { icon: 'people', accent: 2 },
  home_knock: { icon: 'home', accent: 0 },
  home_door_open: { icon: 'home', accent: 0 },
  land_expiring: { icon: 'home', accent: 0 },
  land_freed: { icon: 'home', accent: 0 },
  building_invite: { icon: 'building', accent: 0 },
  building_ask: { icon: 'building', accent: 0 },
  building_ok: { icon: 'building', accent: 0 },
  building_joined: { icon: 'building', accent: 0 },
  building_leave: { icon: 'building', accent: 0 },
  building_no: { icon: 'building', accent: 0 },
  building_club: { icon: 'building', accent: 0 },
  building_left: { icon: 'building', accent: 0 },
  building_manager: { icon: 'building', accent: 0 },
  wedding_proposal: { icon: 'heart', accent: 2 },
  wedding_accepted: { icon: 'heart', accent: 2 },
  wedding_declined: { icon: 'heart', accent: 2 },
  wedding_planned: { icon: 'heart', accent: 2 },
  wedding_witness: { icon: 'heart', accent: 2 },
  wedding_invite: { icon: 'heart', accent: 2 },
  wedding_open: { icon: 'heart', accent: 2 },
  wedding_anniversary: { icon: 'heart', accent: 2 },
  wedding_engagement_ended: { icon: 'heart', accent: 2 },
  wedding_ended: { icon: 'heart', accent: 2 },
  room_place: { icon: 'mail', accent: 0 },
  place_record_beaten: { icon: 'trophy', accent: 5 },
  level_up: { icon: 'trophy', accent: 5 },
  gift_received: { icon: 'gift', accent: 5 },
  content_removed: { icon: 'shield', accent: 'neutral' },
  account_restricted: { icon: 'shield', accent: 'neutral' },
  restriction_lifted: { icon: 'shield', accent: 'neutral' },
  report_update: { icon: 'shield', accent: 'neutral' },
  appeal_decided: { icon: 'shield', accent: 'neutral' },
};

/** What the sentence is filled with. A building without a name that the reader may know (its manager blocked them, say) is called what the map calls it. */
export function notificationWords(params: Readonly<Record<string, unknown>>, unnamedBuilding: string): Record<string, string> {
  const words: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) words[k] = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  if ('building_name' in words && !words.building_name) words.building_name = unnamedBuilding;
  return words;
}

export function notificationLook(type: string): NotificationLook {
  return LOOKS[type] ?? { icon: 'notifications-outline', accent: 'neutral' };
}

/** The screen a notification is about, or null when it is only news. */
export function notificationRoute(n: Pick<ChatNotification, 'type' | 'params' | 'conversationId'>): string | null {
  const id = (key: string) => {
    const v = n.params[key];
    return typeof v === 'string' && v !== '' ? v : null;
  };
  // A message in a community channel belongs to the channel's page, not to a conversation of my own.
  if (n.conversationId && id('community_id') && id('channel_id')) return ROUTES.communityChannel(id('community_id')!, id('channel_id')!);
  if (n.conversationId) return ROUTES.chat(n.conversationId);
  switch (n.type) {
    case 'crew_invite':
      return ROUTES.gameGroup();
    case 'crew_match':
    case 'game_invite':
      return id('room_id') ? ROUTES.gameRoom(id('room_id')!) : null;
    case 'room_place':
    case 'venue_invite_received':
      return id('room_id') ? ROUTES.worldJoin(id('room_id')!) : null;
    case 'friend_request_received':
    case 'friend_request_accepted':
      return ROUTES.friends;
    case 'pair_ask':
    case 'pair_accepted':
      return ROUTES.profile;
    case 'home_knock':
      return ROUTES.homes;
    case 'home_door_open':
      // goes straight in
      return id('user_id') ? ROUTES.worldHome(id('user_id')!) : ROUTES.world;
    case 'land_expiring':
    case 'land_freed':
      return ROUTES.world;
    case 'building_invite':
    case 'building_ask':
    case 'building_ok':
    case 'building_joined':
    case 'building_leave':
    case 'building_no':
    case 'building_club':
    case 'building_left':
    case 'building_manager':
      return id('building_id') ? ROUTES.worldBuilding(id('building_id')!) : ROUTES.world;
    case 'wedding_proposal':
    case 'wedding_accepted':
    case 'wedding_declined':
    case 'wedding_planned':
    case 'wedding_witness':
    case 'wedding_invite':
    case 'wedding_open':
    case 'wedding_anniversary':
    case 'wedding_engagement_ended':
    case 'wedding_ended':
      return ROUTES.wedding;
    case 'place_record_beaten':
      return id('venue_id') ? ROUTES.worldVenue(id('venue_id')!) : ROUTES.world;
    case 'level_up':
      return ROUTES.rewards;
    case 'gift_received':
      return ROUTES.rewardsGifts;
    case 'community_join_request':
      return id('community_id') ? ROUTES.communityManage(id('community_id')!) : ROUTES.communities;
    case 'community_invite':
    case 'community_request_approved':
    case 'community_request_rejected':
    case 'muted_by_admin':
      return id('community_id') ? ROUTES.community(id('community_id')!) : ROUTES.communities;
    case 'account_restricted':
    case 'content_removed':
    case 'restriction_lifted':
    case 'appeal_decided':
      return ROUTES.safetyStatus;
    case 'report_update':
      return ROUTES.safetyReports;
    default:
      break;
  }
  if (n.type.startsWith('event_')) return id('event_id') ? ROUTES.event(id('event_id')!) : ROUTES.events;
  return id('post_id') ? ROUTES.post(id('post_id')!) : null;
}
