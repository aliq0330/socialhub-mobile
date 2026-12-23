import type { Conversation } from '../types/index.ts';

/** How many conversations wait for me: unread, not muted and not archived. */
export function unreadConversations(list: readonly Pick<Conversation, 'unreadCount' | 'isMuted' | 'archivedAt'>[]): number {
  return list.filter((c) => c.unreadCount > 0 && !c.isMuted && c.archivedAt === null).length;
}
