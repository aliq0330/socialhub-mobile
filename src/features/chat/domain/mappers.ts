import type {
  Attachment,
  ChatMessage,
  ChatNotification,
  InboxCounts,
  Conversation,
  ConversationDetail,
  ConversationMember,
  ConversationOverview,
  GroupInvite,
  GroupRole,
  MessagePage,
  MessageType,
  ReactionSummary,
  SystemEvent,
  Receipts,
} from '../types/index.ts';
import { attachedIn } from './attached.ts';
import { stickerById } from './stickers.ts';

/** Raw JSON of the database functions -> the app's types. All fields are read defensively. */
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'string' && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const ROLES: readonly GroupRole[] = ['owner', 'admin', 'moderator', 'member'];
const role = (v: unknown): GroupRole | null => (typeof v === 'string' && (ROLES as readonly string[]).includes(v) ? (v as GroupRole) : null);
const TYPES: readonly MessageType[] = ['text', 'image', 'video', 'audio', 'file', 'system', 'game_invite'];
const mtype = (v: unknown): MessageType => (typeof v === 'string' && (TYPES as readonly string[]).includes(v) ? (v as MessageType) : 'text');

export function mapAttachment(raw: unknown): Attachment {
  const a = obj(raw);
  return {
    id: str(a.id) ?? '',
    bucket: str(a.bucket) ?? '',
    path: str(a.path) ?? '',
    name: str(a.name) ?? '',
    mime: str(a.mime) ?? '',
    size: num(a.size) ?? 0,
    durationMs: num(a.duration_ms),
    width: num(a.width),
    height: num(a.height),
  };
}

export function mapReactions(raw: unknown): ReactionSummary[] {
  return arr(raw).map((r) => {
    const o = obj(r);
    return { emoji: str(o.emoji) ?? '', count: num(o.count) ?? 0, mine: o.mine === true };
  }).filter((r) => r.emoji !== '' && r.count > 0);
}

function mapSystem(type: MessageType, metadata: unknown, actorId: string | null): SystemEvent | null {
  if (type !== 'system') return null;
  const m = obj(metadata);
  return { event: str(m.event) ?? '', actorId, targetId: str(m.target_id), role: str(m.role), title: str(m.title) };
}

function mapGameInvite(type: MessageType, metadata: unknown): ChatMessage['gameInvite'] {
  if (type !== 'game_invite') return null;
  const m = obj(metadata);
  const roomId = str(m.room_id);
  const gameId = str(m.game_id);
  return roomId && gameId ? { roomId, gameId } : null;
}

export function mapMessage(raw: unknown, clientIdFallback?: string): ChatMessage {
  const m = obj(raw);
  const sender = m.sender ? obj(m.sender) : null;
  const reply = m.reply_to ? obj(m.reply_to) : null;
  const id = str(m.id) ?? '';
  return {
    id,
    clientId: str(m.client_id) ?? clientIdFallback ?? id,
    seq: num(m.seq),
    conversationId: str(m.conversation_id) ?? '',
    sender: sender ? { id: str(sender.id) ?? '', username: str(sender.username) ?? '', displayName: str(sender.display_name), avatarUrl: str(sender.avatar_url) } : null,
    type: mtype(m.type),
    content: str(m.content),
    replyTo: reply ? { id: str(reply.id) ?? '', seq: num(reply.seq) ?? 0, type: mtype(reply.type), deleted: reply.deleted === true, content: str(reply.content), senderName: str(reply.sender_name) } : null,
    attachments: arr(m.attachments).map(mapAttachment),
    reactions: mapReactions(m.reactions),
    createdAt: str(m.created_at) ?? new Date(0).toISOString(),
    editedAt: str(m.edited_at),
    deletedAt: str(m.deleted_at),
    pinnedAt: str(m.pinned_at),
    system: mapSystem(mtype(m.type), m.metadata, sender ? str(sender.id) : null),
    gameInvite: mapGameInvite(mtype(m.type), m.metadata),
    sticker: mtype(m.type) === 'text' ? stickerById(obj(m.metadata).sticker) : null,
    attached: mtype(m.type) === 'text' ? attachedIn(m.metadata) : null,
    status: 'sent',
  };
}

export function mapMessagePage(raw: unknown): MessagePage {
  const p = obj(raw);
  return { items: arr(p.items).map((i) => mapMessage(i)), hasMore: p.has_more === true };
}

/** Seconds a contact counts as "online" after the last time we heard from them. */
const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function mapConversation(raw: unknown, now: number = Date.now()): Conversation {
  const c = obj(raw);
  const lastSeen = str(c.other_last_seen);
  return {
    id: str(c.id) ?? '',
    type: (str(c.type) as Conversation['type']) ?? 'group',
    title: str(c.title) ?? '',
    avatarUrl: str(c.other_avatar_url),
    avatarPath: str(c.avatar_path),
    memberCount: num(c.member_count) ?? 0,
    otherUserId: str(c.other_user_id),
    otherUsername: str(c.other_username),
    lastMessageAt: str(c.last_message_at),
    sortAt: str(c.sort_at),
    lastMessageSeq: num(c.last_message_seq),
    lastMessageType: c.last_message_type === 'deleted' ? 'deleted' : c.last_message_type ? mtype(c.last_message_type) : null,
    lastMessagePreview: str(c.last_message_preview),
    lastMessageSenderId: str(c.last_message_sender),
    lastMessageSenderName: str(c.last_message_sender_name),
    unreadCount: num(c.unread_count) ?? 0,
    markedUnread: c.marked_unread === true,
    isMuted: c.is_muted === true,
    isPinned: c.is_pinned === true,
    archivedAt: str(c.archived_at),
    blocked: c.blocked === true,
    online: lastSeen !== null && now - new Date(lastSeen).getTime() < ONLINE_WINDOW_MS,
    myRole: role(c.my_role),
  };
}

export function mapMember(raw: unknown): ConversationMember {
  const m = obj(raw);
  return { userId: str(m.user_id) ?? '', role: role(m.role) ?? 'member', username: str(m.username) ?? '', displayName: str(m.display_name), avatarUrl: str(m.avatar_url), mutedUntil: str(m.muted_until) };
}

export function mapConversationDetail(raw: unknown): ConversationDetail {
  const c = obj(raw);
  const state = obj(c.state);
  return {
    id: str(c.id) ?? '',
    type: (str(c.type) as ConversationDetail['type']) ?? 'group',
    title: str(c.title),
    description: str(c.description),
    avatarPath: str(c.avatar_path),
    maxMembers: num(c.max_members),
    closedAt: str(c.closed_at),
    myRole: role(c.my_role),
    isMuted: state.is_muted === true,
    isPinned: state.is_pinned === true,
    isArchived: str(state.archived_at) !== null,
    look: str(state.look),
    members: arr(c.members).map(mapMember),
  };
}

export function mapOverview(raw: unknown): ConversationOverview {
  const o = obj(raw);
  const games = num(o.games);
  return {
    messages: num(o.messages) ?? 0,
    media: num(o.media) ?? 0,
    files: num(o.files) ?? 0,
    firstAt: str(o.first_at),
    friendsSince: str(o.friends_since),
    games: games === null ? null : { count: games, aheadMe: num(o.ahead_me) ?? 0, aheadOther: num(o.ahead_other) ?? 0 },
  };
}

export function mapReceipts(raw: unknown): Receipts {
  const readUpTo: Record<string, number | null> = {};
  const deliveredUpTo: Record<string, number | null> = {};
  for (const item of arr(raw)) {
    const r = obj(item);
    const id = str(r.user_id);
    if (!id) continue;
    deliveredUpTo[id] = num(r.last_delivered_seq);
    // `null` = the member hides read receipts (or I do): never shown as read.
    readUpTo[id] = num(r.last_read_seq);
  }
  return { readUpTo, deliveredUpTo };
}

export function mapInvite(raw: unknown): GroupInvite {
  const i = obj(raw);
  const max = num(i.max_uses);
  return {
    id: str(i.id) ?? '',
    expiresAt: str(i.expires_at),
    usesLeft: max === null ? null : Math.max(0, max - (num(i.use_count) ?? 0)),
    revokedAt: str(i.revoked_at),
    createdAt: str(i.created_at) ?? '',
  };
}

export function mapNotification(raw: unknown): ChatNotification {
  const n = obj(raw);
  const a = n.actor && typeof n.actor === 'object' ? obj(n.actor) : null;
  return {
    id: str(n.id) ?? '', type: str(n.type) ?? '', params: obj(n.params), conversationId: str(n.conversation_id),
    actor: a && str(a.id) ? { id: str(a.id)!, username: str(a.username) ?? '', displayName: str(a.display_name), avatarUrl: str(a.avatar_url) } : null,
    createdAt: str(n.created_at) ?? '', readAt: str(n.read_at),
  };
}

export function mapInboxCounts(raw: unknown): InboxCounts {
  const c = obj(raw);
  return { conversations: num(c.conversations) ?? 0, notifications: num(c.notifications) ?? 0, friendRequests: num(c.friend_requests) ?? 0 };
}
