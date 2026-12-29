// What an open app does with a new message or notification: whether it says so, and where it keeps quiet. Pure, so it is tested without a screen.
import type { Conversation } from '../types/index.ts';

/** Rows of one page of the bell list. */
export const NOTIFICATION_PAGE = 30;

/** Full-screen 3D rooms, games and editors: a banner would cover the controls. The badges still count there. */
const QUIET: readonly RegExp[] = [
  /^\/world\/room\//,
  /^\/venue-room\//,
  /^\/homes(\/|$)/,
  /^\/avatar(\/|$)/,
  /^\/games\/solo\/(?!racing-leaderboard|subway-leaderboard)[^/]+$/,
  /^\/games\/room\//,
  /^\/games\/[^/]+\/match$/,
  /^\/games\/shop\/[^/]+\/try$/,
  /^\/post\/[^/]+\/media$/,
  /^\/chat\/file$/,
];

export function isQuietPlace(pathname: string): boolean {
  return QUIET.some((place) => place.test(pathname));
}

/** The person already looks at it: the open chat, the list of chats, or the screen a tap would lead to. */
export function isLookingAt(pathname: string, target: string | null, lists: readonly string[] = []): boolean {
  return (target !== null && pathname === target.split('?')[0]) || lists.includes(pathname);
}

/**
 * The newest message among the conversations that were just announced that deserves a banner: from somebody else, unread, not muted, not archived,
 * and not shown before (`shown` = the last message number a banner was made for, per conversation).
 * `announced` holds the message number of each announcement: reading a chat on another device announces an older one, which is no news.
 */
export function newestIncoming(conversations: readonly Conversation[], announced: ReadonlyMap<string, number>, me: string, shown: ReadonlyMap<string, number>): Conversation | null {
  let best: Conversation | null = null;
  for (const c of conversations) {
    if (announced.get(c.id) !== (c.lastMessageSeq ?? 0) || c.unreadCount === 0 || c.isMuted || c.archivedAt !== null || c.blocked) continue;
    if (c.lastMessageSenderId === null || c.lastMessageSenderId === me || c.lastMessageType === null || c.lastMessageType === 'system' || c.lastMessageType === 'deleted') continue;
    if ((c.lastMessageSeq ?? 0) <= (shown.get(c.id) ?? 0)) continue;
    if (!best || (c.lastMessageAt ?? '') > (best.lastMessageAt ?? '')) best = c;
  }
  return best;
}

/** Which other lists a notification makes out of date (the first part of their query key), so they are fresh when a tap leads there. */
export function staleAfter(type: string): string | null {
  if (type.startsWith('friend_request_')) return 'friends';
  if (type.startsWith('event_')) return 'events';
  if (type.startsWith('community_')) return 'communities';
  if (type === 'game_invite' || type.startsWith('crew_') || type.startsWith('chat_game_')) return 'games';
  if (type === 'gift_received' || type === 'level_up') return 'rewards';
  return null;
}
