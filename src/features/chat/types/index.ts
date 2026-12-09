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

/** What a chat channel belongs to. Lets other modules (e.g. virtual venues) get a channel without owning chat. */
export interface ChatScope {
  kind: 'venue-room' | 'community' | 'direct';
  /** Id of the owning entity, e.g. the venue room id. */
  id: string;
  title: string;
}

/** Pointer to a chat channel. Messaging itself is owned by the chat module. */
export interface ChatChannelRef {
  provider: 'chat-module';
  channelId: string;
}
