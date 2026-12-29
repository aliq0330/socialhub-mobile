import type { Conversation } from '../types/index.ts';

/** Something new is in it, or I put the unread mark on it myself. */
export const isUnread = (c: Pick<Conversation, 'unreadCount' | 'markedUnread'>): boolean => c.unreadCount > 0 || c.markedUnread === true;

/** Conversations that wait for me: something unread in them, not muted, not archived. */
export function unreadConversations(list: readonly Pick<Conversation, 'unreadCount' | 'markedUnread' | 'isMuted' | 'archivedAt'>[]): number {
  return list.filter((c) => isUnread(c) && !c.isMuted && c.archivedAt === null).length;
}
