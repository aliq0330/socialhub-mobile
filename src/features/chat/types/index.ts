export interface Conversation {
  id: string;
  title: string;
  kind: 'direct' | 'group';
  lastMessage: string;
  /** ISO 8601 timestamp. */
  lastMessageAt: string;
  unreadCount: number;
  online: boolean;
}
