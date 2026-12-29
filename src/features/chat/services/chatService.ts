import type { Page } from '../../../shared/paging/pages.ts';
import type { ServiceResult } from '../../../shared/utils/result.ts';
import type { Poll } from '../domain/attached.ts';
import type { ConversationChanges, ConversationCursor, ConversationView, InvitePreview,
  ChatMessage,
  ChatNotification,
  Conversation,
  ConversationDetail,
  ConversationFilter,
  ConversationOverview,
  GroupInvite,
  GroupRole,
  InboxCounts,
  MessagePage,
  OutgoingMessage,
  PickedFile,
  Receipts,
  SharedKind,
} from '../types/index.ts';

export type Source = 'mock' | 'supabase';

export interface ConversationState {
  muted?: boolean;
  pinned?: boolean;
  archived?: boolean;
}

export interface ListMessagesOptions {
  /** Older page: messages with `seq` below this. */
  beforeSeq?: number | null;
  /** Catch-up after a reconnect: messages with `seq` above this, oldest first. */
  afterSeq?: number | null;
  limit?: number;
}

export interface SearchOptions {
  term?: string | null;
  fromUser?: string | null;
  since?: string | null;
  until?: string | null;
  mediaOnly?: boolean;
}

/**
 * Everything the server does for direct messages and group chats. Every method returns a ServiceResult
 * (failures are values with a stable code). Authorisation is done by the database; these methods never
 * decide who may do what, they only call and map.
 */
export interface ChatService {
  readonly source: Source;

  listConversations(filter: ConversationFilter, includeArchived?: boolean): Promise<ServiceResult<Conversation[]>>;
  /** One page of my chats, pinned first, then the newest; `cursor` null is the first page. */
  conversationPage(view: ConversationView, search: string, cursor: ConversationCursor | null): Promise<ServiceResult<Page<Conversation, ConversationCursor>>>;
  /** Only these chats, or only what changed since a time of the server. */
  conversationChanges(ask: { ids: string[] } | { since: string }): Promise<ServiceResult<ConversationChanges>>;
  getConversation(conversationId: string): Promise<ServiceResult<ConversationDetail>>;
  /** The one canonical direct conversation with a person (created on first use). */
  startDirect(userId: string): Promise<ServiceResult<string>>;
  setState(conversationId: string, state: ConversationState): Promise<ServiceResult<true>>;
  /** Puts my own unread mark on a chat. `markRead` takes it off. */
  markUnread(conversationId: string): Promise<ServiceResult<true>>;
  /** Empties a chat for me only; `remove` also takes it out of my lists until something new is written in it. */
  clear(conversationId: string, remove: boolean): Promise<ServiceResult<true>>;

  listMessages(conversationId: string, options?: ListMessagesOptions): Promise<ServiceResult<MessagePage>>;
  /** Returns the confirmed message. `clientId` makes a repeated call return the same message. */
  send(message: OutgoingMessage): Promise<ServiceResult<ChatMessage>>;
  edit(messageId: string, content: string): Promise<ServiceResult<ChatMessage>>;
  remove(messageId: string): Promise<ServiceResult<true>>;
  toggleReaction(messageId: string, emoji: string): Promise<ServiceResult<boolean>>;
  createPoll(conversationId: string, clientId: string, poll: { question: string; options: string[]; multiple: boolean }): Promise<ServiceResult<ChatMessage>>;
  poll(messageId: string): Promise<ServiceResult<Poll>>;
  /** My whole vote (1, 2, ...); an empty one takes it back. */
  votePoll(messageId: string, choices: number[]): Promise<ServiceResult<Poll>>;
  closePoll(messageId: string): Promise<ServiceResult<Poll>>;
  pin(messageId: string, pinned: boolean): Promise<ServiceResult<true>>;
  listPinned(conversationId: string): Promise<ServiceResult<ChatMessage[]>>;
  search(conversationId: string, options: SearchOptions): Promise<ServiceResult<ChatMessage[]>>;
  /** One page of what was shared, newest first; `beforeSeq` is the `seq` of the last one shown. */
  listShared(conversationId: string, kind: SharedKind, beforeSeq?: number | null): Promise<ServiceResult<ChatMessage[]>>;
  overview(conversationId: string): Promise<ServiceResult<ConversationOverview>>;
  /** My own look of this chat (`lookValue`); nobody else sees it. */
  setLook(conversationId: string, look: string | null): Promise<ServiceResult<true>>;
  markDelivered(conversationId: string, upToSeq: number): Promise<ServiceResult<true>>;
  markRead(conversationId: string, upToSeq: number): Promise<ServiceResult<true>>;
  /** Everyone's pointers, or only those of `people`. */
  receipts(conversationId: string, people?: string[]): Promise<ServiceResult<Receipts>>;
  report(messageId: string, reason: string, details?: string | null): Promise<ServiceResult<true>>;

  createGroup(input: { title: string; description?: string | null; memberIds: string[] }): Promise<ServiceResult<string>>;
  addMembers(conversationId: string, userIds: string[]): Promise<ServiceResult<true>>;
  removeMember(conversationId: string, userId: string): Promise<ServiceResult<true>>;
  leaveGroup(conversationId: string): Promise<ServiceResult<true>>;
  setRole(conversationId: string, userId: string, role: Exclude<GroupRole, 'owner'>): Promise<ServiceResult<true>>;
  transferOwnership(conversationId: string, userId: string): Promise<ServiceResult<true>>;
  updateGroup(conversationId: string, changes: { title?: string; description?: string; avatarPath?: string; clearAvatar?: boolean }): Promise<ServiceResult<true>>;
  closeGroup(conversationId: string): Promise<ServiceResult<true>>;
  muteMember(conversationId: string, userId: string, minutes: number): Promise<ServiceResult<true>>;
  /** The link token is returned once; only its hash is stored. */
  createInvite(conversationId: string, ttlHours?: number, uses?: number | null): Promise<ServiceResult<string>>;
  revokeInvite(inviteId: string): Promise<ServiceResult<true>>;
  invitesPage(conversationId: string, offset: number | null): Promise<ServiceResult<Page<GroupInvite>>>;
  joinByInvite(token: string): Promise<ServiceResult<string>>;
  /** The name and members behind a link that would still work; nothing is used up. */
  previewInvite(token: string): Promise<ServiceResult<InvitePreview>>;

  /** One page of the bell list, newest first, without direct and group messages. `before` is the `createdAt` of the last row shown. */
  listNotifications(before?: string | null): Promise<ServiceResult<ChatNotification[]>>;
  inboxCounts(): Promise<ServiceResult<InboxCounts>>;
  /** Takes notifications out of my list; null takes out every one I have read. */
  hideNotifications(ids: string[] | null): Promise<ServiceResult<true>>;
  markNotificationsRead(ids?: string[] | null): Promise<ServiceResult<true>>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<ServiceResult<true>>;
}

export interface AttachmentService {
  readonly source: Source;
  /** Uploads one file into the private bucket of its kind; the message send then references it by path. */
  upload(input: { conversationId: string; userId: string; file: PickedFile; onProgress?: (fraction: number) => void }): Promise<ServiceResult<UploadedAttachment>>;
  /** Short-lived URLs for private files. Returns only the paths it could sign. */
  signedUrls(items: ReadonlyArray<{ bucket: string; path: string }>): Promise<Record<string, string>>;
}

export interface UploadedAttachment {
  bucket: string;
  path: string;
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  durationMs?: number;
}

export type RealtimeStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed';

export interface ConversationRealtimeHandlers {
  onMessageCreated(message: ChatMessage): void;
  onMessageUpdated(message: ChatMessage): void;
  /** Someone added or removed one reaction. Apply it as a delta; `userId` is the person who did it. */
  onReaction(event: { messageId: string; userId: string; emoji: string; added: boolean }): void;
  /** Someone's read/delivered pointer moved. Pointers are not in the event: reload them with `receipts()`. */
  onReceipt(event: { userId: string }): void;
  onMembership(): void;
  onTyping(event: { userId: string; typing: boolean }): void;
  onStatus(status: RealtimeStatus): void;
}

export interface ConversationSubscription {
  sendTyping(typing: boolean): void;
  close(): void;
}

export interface InboxHandlers {
  /** Something changed in one of my conversations: a new message, or I read it on another device. `seq` is the message it is about. */
  onChange(conversationId: string | null, seq: number): void;
  /** A notification for the bell was written. Only its id and kind are announced; the app asks for the rest. */
  onNotification?(event: { id: string; type: string }): void;
  onStatus?(status: RealtimeStatus): void;
}

export interface RealtimeService {
  readonly source: Source;
  /** Private Broadcast topic `chat:<id>`; the server only lets members join. */
  subscribeConversation(conversationId: string, selfId: string, handlers: ConversationRealtimeHandlers): ConversationSubscription;
  /** Private topic `inbox:<user id>` (written by the database only): list/badge changes and new notifications. */
  subscribeInbox(userId: string, handlers: InboxHandlers): () => void;
}

export interface ChatServices {
  chat: ChatService;
  attachments: AttachmentService;
  realtime: RealtimeService;
}
