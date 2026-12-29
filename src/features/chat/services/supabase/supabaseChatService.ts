import { fail, ok, type ServiceResult } from '../../../../shared/utils/result.ts';
import type { Page } from '../../../../shared/paging/pages.ts';
import { readPage } from '../../../../shared/paging/readPage.ts';
import { mapChatError } from '../../../../shared/utils/messagingErrors.ts';
import { belongsIn, conversationCursor } from '../../domain/conversationList.ts';
import { chatError } from '../../errors.ts';
import { mapPoll } from '../../domain/attached.ts';
import { mapConversation, mapConversationDetail, mapInboxCounts, mapInvite, mapMessage, mapMessagePage, mapNotification, mapOverview, mapReceipts } from '../../domain/mappers.ts';
import { SHARED_PAGE } from '../../domain/shared.ts';
import { unreadConversations } from '../../domain/unread.ts';
import { NOTIFICATION_PAGE } from '../../domain/inbox.ts';
import { validateOutgoing } from '../../domain/validation.ts';
import type { AttachmentService, ChatService, ConversationState, ListMessagesOptions, SearchOptions } from '../chatService.ts';
import type { ChatMessage, ChatNotification, Conversation, ConversationChanges, ConversationCursor, ConversationFilter, ConversationView, InboxCounts, OutgoingMessage, SharedKind } from '../../types/index.ts';
import { call, callVoid, mapResult, type RpcClient } from './rpc.ts';

const CONVERSATION_PAGE = 30;

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Direct messages and group chats over the database functions of migration 20260601000000.
 * The server checks who is acting, membership, roles, blocks and privacy for every call; nothing
 * here decides authorisation.
 */
export class SupabaseChatService implements ChatService {
  readonly source = 'supabase' as const;
  private readonly client: RpcClient;
  private readonly attachments: AttachmentService;
  private readonly getUserId: () => Promise<string | null>;

  constructor(client: RpcClient, attachments: AttachmentService, getUserId: () => Promise<string | null>) {
    this.client = client;
    this.attachments = attachments;
    this.getUserId = getUserId;
  }

  listConversations(filter: ConversationFilter, includeArchived = false) {
    return mapResult(call<unknown>(this.client, 'list_conversations', { filter, include_archived: includeArchived }), (raw) => {
      const now = Date.now();
      return list(raw).map((c) => mapConversation(c, now));
    });
  }

  async conversationPage(view: ConversationView, search: string, cursor: ConversationCursor | null): Promise<ServiceResult<Page<Conversation, ConversationCursor>>> {
    const page = await mapResult(
      call<{ more?: unknown; items?: unknown }>(this.client, 'conversation_page', { filter: view, search: search.trim() || null, lim: CONVERSATION_PAGE, after_pinned: cursor?.pinned ?? null, after_at: cursor?.at ?? null, after_id: cursor?.id ?? null }),
      (raw) => {
        const now = Date.now();
        const items = list(raw?.items).map((c) => mapConversation(c, now));
        return { items, next: raw?.more === true && items.length > 0 ? conversationCursor(items[items.length - 1]!) : null };
      },
    );
    if (page.ok || page.error.code !== 'missing') return page;
    // Before migration 20270203000000: one list of everything.
    if (cursor) return ok({ items: [], next: null });
    const term = search.trim().toLowerCase();
    return mapResult(this.listConversations(view === 'archived' ? 'all' : view, view === 'archived'), (rows) => ({
      items: rows.filter((c) => belongsIn(view, c) && (!term || c.title.toLowerCase().includes(term) || (c.lastMessagePreview ?? '').toLowerCase().includes(term))),
      next: null,
    }));
  }

  async conversationChanges(ask: { ids: string[] } | { since: string }): Promise<ServiceResult<ConversationChanges>> {
    const result = await mapResult(call<Record<string, unknown>>(this.client, 'conversation_changes', 'ids' in ask ? { ids: ask.ids } : { since: ask.since }), (raw) => {
      const now = Date.now();
      return {
        at: typeof raw?.at === 'string' ? raw.at : null,
        tooMany: raw?.too_many === true,
        items: list(raw?.items).map((c) => mapConversation(c, now)),
        gone: list(raw?.gone).filter((id): id is string => typeof id === 'string'),
      };
    });
    if (result.ok || result.error.code !== 'missing') return result;
    const all = await this.listConversations('all', true);
    if (!all.ok) return all;
    if (!('ids' in ask)) return ok({ at: null, tooMany: true, items: [], gone: [] });
    return ok({ at: null, tooMany: false, items: all.value.filter((c) => ask.ids.includes(c.id)), gone: [] });
  }

  getConversation(conversationId: string) {
    return mapResult(call<unknown>(this.client, 'get_conversation', { cid: conversationId }), mapConversationDetail);
  }

  startDirect(userId: string) {
    return call<string>(this.client, 'start_direct_conversation', { target: userId });
  }

  setState(conversationId: string, state: ConversationState) {
    return callVoid(this.client, 'set_conversation_state', {
      cid: conversationId,
      muted: state.muted ?? null,
      pinned: state.pinned ?? null,
      archived: state.archived ?? null,
    });
  }

  markUnread(conversationId: string) {
    return callVoid(this.client, 'mark_conversation_unread', { cid: conversationId });
  }

  clear(conversationId: string, remove: boolean) {
    return callVoid(this.client, 'clear_conversation', { cid: conversationId, remove });
  }

  listMessages(conversationId: string, options: ListMessagesOptions = {}) {
    return mapResult(
      call<unknown>(this.client, 'list_messages', {
        cid: conversationId,
        before_seq: options.beforeSeq ?? null,
        after_seq: options.afterSeq ?? null,
        lim: options.limit ?? 30,
      }),
      mapMessagePage,
    );
  }

  async send(message: OutgoingMessage): Promise<ServiceResult<ChatMessage>> {
    const files = message.files ?? [];
    const problem = validateOutgoing(message.type, message.content, files);
    if (problem === 'empty') return fail('empty', chatError('empty').message);
    if (problem === 'too_long') return fail('too_long', chatError('too_long').message);
    if (problem) return fail('invalid_input', chatError('invalid_input').message);

    let attachments: unknown[] = [];
    if (message.type !== 'text') {
      const userId = await this.getUserId();
      if (!userId) return fail('not_signed_in', chatError('not_signed_in').message);
      const uploaded: unknown[] = [];
      for (const file of files) {
        const result = await this.attachments.upload({ conversationId: message.conversationId, userId, file });
        if (!result.ok) return result;
        const u = result.value;
        uploaded.push({ path: u.path, name: u.name, mime: u.mime, size: u.size, width: u.width ?? null, height: u.height ?? null, duration_ms: u.durationMs ?? null });
      }
      attachments = uploaded;
    }
    return mapResult(
      call<unknown>(this.client, 'send_message', {
        cid: message.conversationId,
        mtype: message.type,
        content: message.content?.trim() ? message.content.trim() : null,
        client_id: message.clientId,
        reply_to: message.replyToId ?? null,
        attachments,
        mentions: message.mentions ?? [],
        ...(message.sticker ? { meta: { sticker: message.sticker } } : message.meta ? { meta: message.meta } : null),
      }),
      (raw) => mapMessage(raw, message.clientId),
    );
  }

  edit(messageId: string, content: string) {
    return mapResult(call<unknown>(this.client, 'edit_message', { message_id: messageId, new_content: content }), (raw) => mapMessage(raw));
  }

  remove(messageId: string) {
    return callVoid(this.client, 'delete_chat_message', { message_id: messageId });
  }

  toggleReaction(messageId: string, emoji: string) {
    return mapResult(call<unknown>(this.client, 'toggle_reaction', { message_id: messageId, emoji }), (v) => v === true);
  }

  createPoll(conversationId: string, clientId: string, poll: { question: string; options: string[]; multiple: boolean }) {
    return mapResult(call<unknown>(this.client, 'create_poll', { cid: conversationId, poll_question: poll.question, poll_options: poll.options, many: poll.multiple, client_id: clientId }), (raw) => mapMessage(raw, clientId));
  }

  poll(messageId: string) {
    return mapResult(call<unknown>(this.client, 'poll_state', { poll_message: messageId }), mapPoll);
  }

  votePoll(messageId: string, choices: number[]) {
    return mapResult(call<unknown>(this.client, 'vote_poll', { poll_message: messageId, choices }), mapPoll);
  }

  closePoll(messageId: string) {
    return mapResult(call<unknown>(this.client, 'close_poll', { poll_message: messageId }), mapPoll);
  }

  pin(messageId: string, pinned: boolean) {
    return callVoid(this.client, 'pin_message', { message_id: messageId, pin: pinned });
  }

  listPinned(conversationId: string) {
    return mapResult(call<unknown>(this.client, 'list_pinned_messages', { cid: conversationId }), (raw) => list(raw).map((m) => mapMessage(m)));
  }

  search(conversationId: string, options: SearchOptions) {
    return mapResult(
      call<unknown>(this.client, 'search_messages', {
        cid: conversationId,
        term: options.term?.trim() || null,
        from_user: options.fromUser ?? null,
        since: options.since ?? null,
        until: options.until ?? null,
        media_only: options.mediaOnly ?? false,
      }),
      (raw) => list(raw).map((m) => mapMessage(m)),
    );
  }

  listShared(conversationId: string, kind: SharedKind, beforeSeq: number | null = null) {
    return mapResult(call<unknown>(this.client, 'list_shared', { cid: conversationId, kind, before_seq: beforeSeq, lim: SHARED_PAGE }), (raw) => list(raw).map((m) => mapMessage(m)));
  }

  overview(conversationId: string) {
    return mapResult(call<unknown>(this.client, 'conversation_overview', { cid: conversationId }), mapOverview);
  }

  setLook(conversationId: string, look: string | null) {
    return callVoid(this.client, 'set_chat_look', { cid: conversationId, new_look: look });
  }

  markDelivered(conversationId: string, upToSeq: number) {
    return callVoid(this.client, 'mark_delivered', { cid: conversationId, up_to_seq: upToSeq });
  }

  markRead(conversationId: string, upToSeq: number) {
    return callVoid(this.client, 'mark_read', { cid: conversationId, up_to_seq: upToSeq });
  }

  async receipts(conversationId: string, people?: string[]) {
    if (people) {
      const some = await mapResult(call<unknown>(this.client, 'get_receipts_of', { cid: conversationId, people }), mapReceipts);
      if (some.ok || some.error.code !== 'missing') return some;
    }
    return mapResult(call<unknown>(this.client, 'get_receipts', { cid: conversationId }), mapReceipts);
  }

  report(messageId: string, reason: string, details: string | null = null) {
    return callVoid(this.client, 'report_message', { message_id: messageId, reason, details });
  }

  createGroup(input: { title: string; description?: string | null; memberIds: string[] }) {
    return call<string>(this.client, 'create_group', { group_title: input.title.trim(), group_description: input.description?.trim() || null, member_ids: input.memberIds });
  }

  addMembers(conversationId: string, userIds: string[]) {
    return callVoid(this.client, 'add_group_members', { cid: conversationId, member_ids: userIds });
  }

  removeMember(conversationId: string, userId: string) {
    return callVoid(this.client, 'remove_group_member', { cid: conversationId, target: userId });
  }

  leaveGroup(conversationId: string) {
    return callVoid(this.client, 'leave_group', { cid: conversationId });
  }

  setRole(conversationId: string, userId: string, role: 'admin' | 'moderator' | 'member') {
    return callVoid(this.client, 'set_group_role', { cid: conversationId, target: userId, new_role: role });
  }

  transferOwnership(conversationId: string, userId: string) {
    return callVoid(this.client, 'transfer_group_ownership', { cid: conversationId, target: userId });
  }

  updateGroup(conversationId: string, changes: { title?: string; description?: string; avatarPath?: string; clearAvatar?: boolean }) {
    return callVoid(this.client, 'update_group', {
      cid: conversationId,
      new_title: changes.title ?? null,
      new_description: changes.description ?? null,
      new_avatar_path: changes.avatarPath ?? null,
      clear_avatar: changes.clearAvatar ?? false,
    });
  }

  closeGroup(conversationId: string) {
    return callVoid(this.client, 'close_group', { cid: conversationId });
  }

  muteMember(conversationId: string, userId: string, minutes: number) {
    return callVoid(this.client, 'mute_group_member', { cid: conversationId, target: userId, minutes });
  }

  createInvite(conversationId: string, ttlHours = 72, uses: number | null = null) {
    return call<string>(this.client, 'create_group_invite', { cid: conversationId, ttl_hours: ttlHours, uses });
  }

  revokeInvite(inviteId: string) {
    return callVoid(this.client, 'revoke_group_invite', { invite_id: inviteId });
  }

  invitesPage(conversationId: string, offset: number | null) {
    const args = { cid: conversationId };
    return readPage(this.client, { name: 'group_invites_page', args, offset, old: { name: 'list_group_invites', args }, map: mapInvite, mapError: mapChatError });
  }

  joinByInvite(token: string) {
    return call<string>(this.client, 'join_group_by_invite', { token });
  }

  previewInvite(token: string) {
    return mapResult(call<unknown>(this.client, 'preview_group_invite', { token }), (raw) => {
      const row = list(raw)[0] as { title?: string; members?: number; sample?: { user_id: string; name: string; avatar_url: string | null }[] } | undefined;
      return { title: row?.title ?? '', members: row?.members ?? 0, sample: (row?.sample ?? []).map((s) => ({ userId: s.user_id, name: s.name, avatarUrl: s.avatar_url })) };
    });
  }

  async listNotifications(before: string | null = null): Promise<ServiceResult<ChatNotification[]>> {
    const page = await mapResult(call<unknown>(this.client, 'notification_inbox', { before_at: before, lim: NOTIFICATION_PAGE }), (raw) => list(raw).map(mapNotification));
    if (page.ok || page.error.code !== 'missing') return page;
    // Before migration 20270123000000: one list of fifty in which every chat message is a row; those stay in the Messages tab.
    if (before !== null) return ok([]);
    return mapResult(call<unknown>(this.client, 'list_notifications', { unread_only: false, lim: 50 }), (raw) =>
      list(raw).map(mapNotification).filter((n) => n.type !== 'direct_message' && n.type !== 'group_message'));
  }

  async inboxCounts(): Promise<ServiceResult<InboxCounts>> {
    const counts = await mapResult(call<unknown>(this.client, 'inbox_counts'), mapInboxCounts);
    if (counts.ok || counts.error.code !== 'missing') return counts;
    const [unread, news] = await Promise.all([this.listConversations('unread'), this.listNotifications()]);
    if (!unread.ok) return unread;
    return ok({
      conversations: unreadConversations(unread.value),
      notifications: news.ok ? news.value.filter((n) => n.readAt === null).length : 0,
      friendRequests: 0,
    });
  }

  hideNotifications(ids: string[] | null) {
    return callVoid(this.client, 'hide_notifications', { ids });
  }

  markNotificationsRead(ids: string[] | null = null) {
    return callVoid(this.client, 'mark_notifications_read', { ids });
  }

  registerPushToken(token: string, platform: 'ios' | 'android') {
    return callVoid(this.client, 'register_push_token', { push_token: token, device_platform: platform });
  }
}

export { ok };
