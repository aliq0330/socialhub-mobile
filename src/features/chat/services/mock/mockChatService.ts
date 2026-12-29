import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { Page } from '../../../../shared/paging/pages.ts';
import { belongsIn, compareConversations } from '../../domain/conversationList.ts';
import { chatError } from '../../errors.ts';
import { toggleMine } from '../../domain/reactions.ts';
import { isUnread } from '../../domain/unread.ts';
import { attachedIn, type Poll } from '../../domain/attached.ts';
import { validateOutgoing } from '../../domain/validation.ts';
import type { AttachmentService, ChatService, ConversationRealtimeHandlers, ConversationSubscription, RealtimeService } from '../chatService.ts';
import type { ChatMessage, Conversation, ConversationChanges, ConversationCursor, ConversationDetail, ConversationFilter, ConversationView, InvitePreview, MessagePage, OutgoingMessage, SharedKind } from '../../types/index.ts';

/**
 * In-memory DEMO implementation. Nothing here reaches a server, so nothing is delivered to anyone: it exists so
 * the screens can be shown without a backend. The screens label it as demo data. It never pretends to be realtime.
 */
/** The account module's demo user (`DEMO_USER_ID`), so that what I write in the demo is on my side of the room. */
export const DEMO_ME = 'demo-user';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

interface DemoConversation extends Conversation {
  detail: ConversationDetail;
}

function seed(): { conversations: DemoConversation[]; messages: Map<string, ChatMessage[]> } {
  const person = (id: string, name: string) => ({ id, username: id.replace('demo-', ''), displayName: name, avatarUrl: null });
  const mk = (id: string, cid: string, seq: number, senderId: string, name: string, content: string, ago: number): ChatMessage => ({
    id, clientId: id, seq, conversationId: cid, sender: person(senderId, name), type: 'text', content, replyTo: null, attachments: [], reactions: [],
    createdAt: hoursAgo(ago), editedAt: null, deletedAt: null, pinnedAt: null, system: null, gameInvite: null, sticker: null, attached: null, status: 'sent',
  });
  const base = { avatarUrl: null, avatarPath: null, lastMessageType: 'text' as const, isMuted: false, isPinned: false, archivedAt: null, blocked: false, myRole: null };
  const messages = new Map<string, ChatMessage[]>([
    ['demo-c-maya', [mk('dm1', 'demo-c-maya', 1, 'demo-maya', 'Maya Chen', 'Are you joining the lo-fi room tonight?', 0.1)]],
    ['demo-c-weekend', [mk('dg1', 'demo-c-weekend', 1, 'demo-sofia', 'Sofia', 'Trivia at 8 works for me', 26)]],
  ]);
  const detail = (id: string, type: 'direct' | 'group', title: string): ConversationDetail => ({
    id, type, title, description: null, avatarPath: null, maxMembers: type === 'group' ? 50 : null, closedAt: null, myRole: type === 'group' ? 'owner' : null, isMuted: false, isPinned: false, isArchived: false, look: null, members: [],
  });
  const conversations: DemoConversation[] = [
    { ...base, id: 'demo-c-maya', type: 'direct', title: 'Maya Chen', memberCount: 2, otherUserId: 'demo-maya', otherUsername: 'maya', lastMessageAt: hoursAgo(0.1), lastMessageSeq: 1, lastMessagePreview: 'Are you joining the lo-fi room tonight?', lastMessageSenderId: 'demo-maya', unreadCount: 1, online: true, detail: { ...detail('demo-c-maya', 'direct', 'Maya Chen'), members: [{ userId: DEMO_ME, role: 'member', username: 'you', displayName: null, avatarUrl: null, mutedUntil: null }, { userId: 'demo-maya', role: 'member', username: 'maya', displayName: 'Maya Chen', avatarUrl: null, mutedUntil: null }] } },
    { ...base, id: 'demo-c-weekend', type: 'group', title: 'Weekend squad', memberCount: 4, otherUserId: null, otherUsername: null, lastMessageAt: hoursAgo(26), lastMessageSeq: 1, lastMessagePreview: 'Sofia: Trivia at 8 works for me', lastMessageSenderId: 'demo-sofia', unreadCount: 0, online: false, myRole: 'owner', detail: detail('demo-c-weekend', 'group', 'Weekend squad') },
  ];
  return { conversations, messages };
}

export class MockChatService implements ChatService {
  readonly source = 'mock' as const;
  private conversations: DemoConversation[];
  private messages: Map<string, ChatMessage[]>;
  private nextSeq = 100;

  constructor() {
    const s = seed();
    this.conversations = s.conversations;
    this.messages = s.messages;
  }

  private unavailable<T>(): ServiceResult<T> {
    return fail<T>('not_configured', chatError('not_configured').message);
  }

  async listConversations(filter: ConversationFilter): Promise<ServiceResult<Conversation[]>> {
    const rows = this.conversations.filter((c) => !c.archivedAt && (filter === 'all' || (filter === 'unread' && isUnread(c)) || (filter === 'direct' && c.type === 'direct') || (filter === 'groups' && c.type === 'group')));
    return ok(rows.map(({ detail: _detail, ...c }) => c));
  }

  async conversationPage(view: ConversationView, search: string): Promise<ServiceResult<Page<Conversation, ConversationCursor>>> {
    const term = search.trim().toLowerCase();
    const rows = this.conversations.filter((c) => belongsIn(view, c) && (!term || c.title.toLowerCase().includes(term) || (c.lastMessagePreview ?? '').toLowerCase().includes(term)));
    return ok({ items: rows.map(({ detail: _detail, ...c }) => c).sort(compareConversations), next: null });
  }

  async conversationChanges(ask: { ids: string[] } | { since: string }): Promise<ServiceResult<ConversationChanges>> {
    const rows = 'ids' in ask ? this.conversations.filter((c) => ask.ids.includes(c.id)) : [];
    return ok({ at: null, tooMany: false, items: rows.map(({ detail: _detail, ...c }) => ({ ...c })), gone: [] });
  }

  async getConversation(id: string): Promise<ServiceResult<ConversationDetail>> {
    const c = this.conversations.find((x) => x.id === id);
    return c ? ok(c.detail) : fail('not_found', chatError('not_found').message);
  }

  async startDirect(): Promise<ServiceResult<string>> {
    return ok('demo-c-maya');
  }

  async setState(id: string, state: { muted?: boolean; pinned?: boolean; archived?: boolean }): Promise<ServiceResult<true>> {
    const c = this.conversations.find((x) => x.id === id);
    if (!c) return fail('not_found', chatError('not_found').message);
    if (state.muted !== undefined) c.isMuted = state.muted;
    if (state.pinned !== undefined) c.isPinned = state.pinned;
    if (state.archived !== undefined) c.archivedAt = state.archived ? new Date().toISOString() : null;
    c.detail = { ...c.detail, isMuted: c.isMuted, isPinned: c.isPinned, isArchived: c.archivedAt !== null };
    return ok(true);
  }

  async markUnread(id: string): Promise<ServiceResult<true>> {
    const c = this.conversations.find((x) => x.id === id);
    if (!c) return fail('not_found', chatError('not_found').message);
    c.markedUnread = true;
    return ok(true);
  }

  async clear(id: string, remove: boolean): Promise<ServiceResult<true>> {
    const c = this.conversations.find((x) => x.id === id);
    if (!c) return fail('not_found', chatError('not_found').message);
    this.messages.set(id, []);
    Object.assign(c, { unreadCount: 0, markedUnread: false, sortAt: c.sortAt ?? c.lastMessageAt, lastMessageAt: null, lastMessageType: null, lastMessagePreview: null, lastMessageSenderId: null });
    if (remove) this.conversations = this.conversations.filter((x) => x.id !== id);
    return ok(true);
  }

  async listMessages(id: string, options: { beforeSeq?: number | null; afterSeq?: number | null; limit?: number } = {}): Promise<ServiceResult<MessagePage>> {
    const all = [...(this.messages.get(id) ?? [])];
    const limit = options.limit ?? 30;
    if (options.afterSeq != null) return ok({ items: all.filter((m) => (m.seq ?? 0) > (options.afterSeq ?? 0)).slice(0, limit), hasMore: false });
    const older = all.filter((m) => options.beforeSeq == null || (m.seq ?? 0) < options.beforeSeq);
    return ok({ items: older.slice(-limit), hasMore: older.length > limit });
  }

  async send(message: OutgoingMessage): Promise<ServiceResult<ChatMessage>> {
    const problem = validateOutgoing(message.type, message.content, message.files);
    if (problem) return fail(problem === 'too_long' ? 'too_long' : 'empty', chatError(problem === 'too_long' ? 'too_long' : 'empty').message);
    if (message.type !== 'text') return this.unavailable();
    const list = this.messages.get(message.conversationId) ?? [];
    const existing = list.find((m) => m.id === message.clientId);
    if (existing) return ok(existing);
    const m: ChatMessage = {
      id: message.clientId, clientId: message.clientId, seq: this.nextSeq++, conversationId: message.conversationId,
      sender: { id: DEMO_ME, username: 'you', displayName: 'You', avatarUrl: null }, type: 'text', content: message.content?.trim() ?? '',
      replyTo: null, attachments: [], reactions: [], createdAt: new Date().toISOString(), editedAt: null, deletedAt: null, pinnedAt: null, system: null, gameInvite: null, sticker: message.sticker ?? null, attached: attachedIn(message.meta), status: 'sent',
    };
    this.messages.set(message.conversationId, [...list, m]);
    const c = this.conversations.find((x) => x.id === message.conversationId);
    if (c) { c.lastMessageAt = m.createdAt; c.lastMessagePreview = m.content; c.lastMessageSenderId = DEMO_ME; c.lastMessageSeq = m.seq; }
    return ok(m);
  }

  private find(messageId: string): ChatMessage | undefined {
    for (const list of this.messages.values()) {
      const m = list.find((x) => x.id === messageId);
      if (m) return m;
    }
    return undefined;
  }

  async edit(messageId: string, content: string): Promise<ServiceResult<ChatMessage>> {
    const m = this.find(messageId);
    if (!m || m.sender?.id !== DEMO_ME) return fail('forbidden', chatError('forbidden').message);
    m.content = content.trim();
    m.editedAt = new Date().toISOString();
    return ok({ ...m });
  }

  async remove(messageId: string): Promise<ServiceResult<true>> {
    const m = this.find(messageId);
    if (!m || m.sender?.id !== DEMO_ME) return fail('forbidden', chatError('forbidden').message);
    m.deletedAt = new Date().toISOString();
    m.content = null;
    const last = this.conversations.find((c) => c.id === m.conversationId && c.lastMessageSeq === m.seq);
    if (last) Object.assign(last, { lastMessageType: 'deleted', lastMessagePreview: null });
    return ok(true);
  }

  async toggleReaction(messageId: string, emoji: string): Promise<ServiceResult<boolean>> {
    const m = this.find(messageId);
    if (!m) return fail('not_found', chatError('not_found').message);
    m.reactions = toggleMine(m.reactions, emoji);
    return ok(m.reactions.some((r) => r.emoji === emoji && r.mine));
  }

  async createPoll(): Promise<ServiceResult<ChatMessage>> {
    return this.unavailable();
  }

  async poll(): Promise<ServiceResult<Poll>> {
    return this.unavailable();
  }

  async votePoll(): Promise<ServiceResult<Poll>> {
    return this.unavailable();
  }

  async closePoll(): Promise<ServiceResult<Poll>> {
    return this.unavailable();
  }

  async pin(messageId: string, pinned: boolean): Promise<ServiceResult<true>> {
    const m = this.find(messageId);
    if (!m) return fail('not_found', chatError('not_found').message);
    m.pinnedAt = pinned ? new Date().toISOString() : null;
    return ok(true);
  }

  async listPinned(id: string) { return ok((this.messages.get(id) ?? []).filter((m) => m.pinnedAt && !m.deletedAt)); }
  async search(id: string, o: { term?: string | null }) {
    const term = (o.term ?? '').trim().toLowerCase();
    return ok((this.messages.get(id) ?? []).filter((m) => !m.deletedAt && (term === '' || (m.content ?? '').toLowerCase().includes(term))));
  }
  async listShared(id: string, kind: SharedKind) {
    return ok(kind === 'links' ? [...(this.messages.get(id) ?? [])].filter((m) => !m.deletedAt && /https?:\/\//i.test(m.content ?? '')).reverse() : []);
  }
  async overview(id: string) {
    const list = (this.messages.get(id) ?? []).filter((m) => !m.deletedAt);
    return ok({ messages: list.length, media: 0, files: 0, firstAt: list[0]?.createdAt ?? null, friendsSince: null, games: null });
  }
  async setLook(id: string, look: string | null): Promise<ServiceResult<true>> {
    const c = this.conversations.find((x) => x.id === id);
    if (c) c.detail = { ...c.detail, look };
    return ok(true);
  }
  async markDelivered() { return ok(true as const); }
  async markRead(id: string) {
    const c = this.conversations.find((x) => x.id === id);
    if (c) Object.assign(c, { unreadCount: 0, markedUnread: false });
    return ok(true as const);
  }
  async receipts() { return ok({ readUpTo: {}, deliveredUpTo: {} }); }
  async report() { return ok(true as const); }

  async createGroup(input: { title: string; memberIds: string[] }): Promise<ServiceResult<string>> {
    const id = `demo-c-${this.conversations.length + 1}`;
    const detail: ConversationDetail = { id, type: 'group', title: input.title, description: null, avatarPath: null, maxMembers: 50, closedAt: null, myRole: 'owner', isMuted: false, isPinned: false, isArchived: false, look: null, members: [] };
    this.conversations.unshift({
      id, type: 'group', title: input.title, avatarUrl: null, avatarPath: null, memberCount: input.memberIds.length + 1, otherUserId: null, otherUsername: null,
      lastMessageAt: new Date().toISOString(), lastMessageSeq: null, lastMessageType: null, lastMessagePreview: null, lastMessageSenderId: null, unreadCount: 0, isMuted: false, isPinned: false,
      archivedAt: null, blocked: false, online: false, myRole: 'owner', detail,
    });
    return ok(id);
  }

  // Everything below needs real people and a server.
  async addMembers() { return this.unavailable<true>(); }
  async removeMember() { return this.unavailable<true>(); }
  async leaveGroup() { return this.unavailable<true>(); }
  async setRole() { return this.unavailable<true>(); }
  async transferOwnership() { return this.unavailable<true>(); }
  async updateGroup() { return this.unavailable<true>(); }
  async closeGroup() { return this.unavailable<true>(); }
  async muteMember() { return this.unavailable<true>(); }
  async createInvite() { return this.unavailable<string>(); }
  async revokeInvite() { return this.unavailable<true>(); }
  async invitesPage() { return ok({ items: [], next: null }); }
  async joinByInvite() { return this.unavailable<string>(); }
  async previewInvite() { return this.unavailable<InvitePreview>(); }
  async listNotifications() { return ok([]); }
  async inboxCounts() { return ok({ conversations: this.conversations.filter((c) => isUnread(c) && !c.isMuted && !c.archivedAt).length, notifications: 0, friendRequests: 0 }); }
  async hideNotifications() { return ok(true as const); }
  async markNotificationsRead() { return ok(true as const); }
  async registerPushToken() { return this.unavailable<true>(); }
}

export class MockAttachmentService implements AttachmentService {
  readonly source = 'mock' as const;
  async upload(): Promise<ServiceResult<never>> {
    return fail('not_configured', chatError('not_configured').message);
  }
  async signedUrls(): Promise<Record<string, string>> {
    return {};
  }
}

/** Demo has no transport: subscriptions report `closed` and never deliver anything. */
export class MockRealtimeService implements RealtimeService {
  readonly source = 'mock' as const;
  subscribeConversation(_id: string, _self: string, handlers: ConversationRealtimeHandlers): ConversationSubscription {
    handlers.onStatus('closed');
    return { sendTyping: () => undefined, close: () => undefined };
  }
  subscribeInbox(): () => void {
    return () => undefined;
  }
}
