import type { ChatAttached } from '../domain/attached.ts';
import type { StickerId } from '../domain/stickers.ts';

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

export type ConversationType = 'direct' | 'group' | 'channel';
export type ConversationFilter = 'all' | 'unread' | 'direct' | 'groups';
/** What a list of chats shows; the archived ones are only in their own. */
export type ConversationView = ConversationFilter | 'archived';
/** Where the next page of the list starts: the last row shown. */
export interface ConversationCursor {
  pinned: boolean;
  /** As the server wrote it (microseconds). */
  at: string;
  id: string;
}
export interface ConversationChanges {
  /** Time of the server, for the next question "since". */
  at: string | null;
  /** More changed than fits an answer: read the list again. */
  tooMany: boolean;
  items: Conversation[];
  /** Chats I am no longer in. */
  gone: string[];
}
/** `game_invite` is written by the games module's server function only (a room shared into the chat), never by send_message. */
export type MessageType = 'text' | 'image' | 'video' | 'audio' | 'file' | 'system' | 'game_invite';
export type GroupRole = 'owner' | 'admin' | 'moderator' | 'member';

/** Row of the conversation list. `title` of a direct chat is the other person's name. */
export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  avatarUrl: string | null;
  avatarPath: string | null;
  memberCount: number;
  otherUserId: string | null;
  otherUsername: string | null;
  lastMessageAt: string | null;
  /** Last message, or when the chat was made: the order of the list. */
  sortAt?: string | null;
  lastMessageSeq: number | null;
  /** 'deleted': the last message was taken away; its words are gone. */
  lastMessageType: MessageType | 'deleted' | null;
  lastMessagePreview: string | null;
  lastMessageSenderId: string | null;
  /** Who wrote last, in a group. Missing when the database is older than the inbox migration. */
  lastMessageSenderName?: string | null;
  unreadCount: number;
  /** I put the unread mark on it myself; reading the chat takes it off. */
  markedUnread?: boolean;
  isMuted: boolean;
  isPinned: boolean;
  archivedAt: string | null;
  blocked: boolean;
  online: boolean;
  myRole: GroupRole | null;
}

export interface MessageSender {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface Attachment {
  id: string;
  bucket: string;
  path: string;
  name: string;
  mime: string;
  size: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
}

export interface ReplyPreview {
  id: string;
  seq: number;
  type: MessageType;
  deleted: boolean;
  content: string | null;
  senderName: string | null;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  mine: boolean;
}

/** `sending`/`failed` exist only on this device; the server only ever confirms `sent`. */
export type DeliveryStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatMessage {
  id: string;
  /** Client idempotency key. The server returns the existing message for a repeated id. */
  clientId: string;
  /** Strict server order. `null` while the message exists only on this device. */
  seq: number | null;
  conversationId: string;
  sender: MessageSender | null;
  type: MessageType;
  content: string | null;
  replyTo: ReplyPreview | null;
  attachments: Attachment[];
  reactions: ReactionSummary[];
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  pinnedAt: string | null;
  /** Set for `type: 'system'` messages only. */
  system: SystemEvent | null;
  /** Set for `type: 'game_invite'` messages only: which room was shared. The server decides who may see or join it. */
  gameInvite: { roomId: string; gameId: string } | null;
  /** One of Catpa's stickers (`domain/stickers.ts`); `content` is then its emoji. */
  sticker: StickerId | null;
  /** A place, a person or a poll (`domain/attached.ts`); `content` then says the same in words. */
  attached: ChatAttached | null;
  status: DeliveryStatus;
}

/** What a system message says; the text is built on the device in the user's language. */
export interface SystemEvent {
  event: string;
  actorId: string | null;
  targetId: string | null;
  role: string | null;
  title: string | null;
}

export interface MessagePage {
  items: ChatMessage[];
  hasMore: boolean;
}

export interface ConversationMember {
  userId: string;
  role: GroupRole;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  mutedUntil: string | null;
}

export interface ConversationDetail {
  id: string;
  type: ConversationType;
  title: string | null;
  description: string | null;
  avatarPath: string | null;
  maxMembers: number | null;
  closedAt: string | null;
  myRole: GroupRole | null;
  isMuted: boolean;
  isPinned: boolean;
  isArchived: boolean;
  /** The ground and pattern I gave this chat (`domain/chatLook.ts`); null = the default. */
  look: string | null;
  members: ConversationMember[];
}

/** What the info page of a chat lists: photos and videos, web addresses, or files and voice messages. */
export type SharedKind = 'media' | 'links' | 'files';

export interface ConversationOverview {
  messages: number;
  media: number;
  files: number;
  firstAt: string | null;
  /** A direct chat of two people who did not block each other: since when they are friends, and the games both finished. */
  friendsSince: string | null;
  games: { count: number; aheadMe: number; aheadOther: number } | null;
}

export interface Receipts {
  /** Highest seq each other member has read; `null` for members who hide receipts (or when I hide mine). */
  readUpTo: Record<string, number | null>;
  deliveredUpTo: Record<string, number | null>;
}

export interface GroupInvite {
  id: string;
  expiresAt: string | null;
  usesLeft: number | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface ChatNotification {
  id: string;
  type: string;
  params: Record<string, unknown>;
  conversationId: string | null;
  /** The person behind it, when it is about one. */
  actor: MessageSender | null;
  createdAt: string;
  readAt: string | null;
}

/** What waits for me: conversations with something new (muted and archived ones left out), unread notifications, open friend requests. */
export interface InboxCounts {
  conversations: number;
  notifications: number;
  friendRequests: number;
}

/** Local file chosen by the user, before upload. */
export interface PickedFile {
  uri: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

export interface OutgoingMessage {
  conversationId: string;
  type: Exclude<MessageType, 'system' | 'game_invite'>;
  content?: string | null;
  clientId: string;
  replyToId?: string | null;
  files?: PickedFile[];
  mentions?: string[];
  sticker?: StickerId | null;
  /** What the card of a place or a person is drawn from. */
  meta?: Record<string, unknown>;
}

/** What a group invite link leads to, shown before joining. */
export interface InvitePreview {
  title: string;
  members: number;
  sample: { userId: string; name: string; avatarUrl: string | null }[];
}
