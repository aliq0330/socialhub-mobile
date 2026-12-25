import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isLookingAt, isQuietPlace, newestIncoming, staleAfter } from '../domain/inbox.ts';
import { mapConversation, mapInboxCounts, mapNotification } from '../domain/mappers.ts';
import { completeMention, splitMentions, suggestMentions } from '../domain/mentions.ts';
import { SupabaseChatService } from '../services/supabase/supabaseChatService.ts';
import { SupabaseRealtimeService, type RealtimeClient } from '../services/supabase/supabaseRealtime.ts';
import type { RpcClient } from '../services/supabase/rpc.ts';
import type { AttachmentService } from '../services/chatService.ts';

const chat = (id: string, more: Record<string, unknown> = {}) =>
  mapConversation({ id, type: 'direct', title: id, last_message_seq: 5, last_message_at: '2026-12-23T10:00:00Z', last_message_type: 'text', last_message_preview: 'hi', last_message_sender: 'other', unread_count: 1, ...more });

describe('where a banner may appear', () => {
  it('stays away from 3D rooms, games and editors', () => {
    for (const path of ['/world/room/abc', '/venue-room/x', '/homes', '/homes/edit', '/avatar/creator', '/okey/table', '/games/solo/enkaz', '/games/room/1', '/games/chess/match', '/chat/photo', '/post/1/media']) {
      assert.equal(isQuietPlace(path), true, path);
    }
    for (const path of ['/', '/games', '/messages', '/chat/1', '/okey', '/games/solo/subway-leaderboard', '/post/1', '/world/rooms/cafe']) assert.equal(isQuietPlace(path), false, path);
  });
  it('says nothing about what is on the screen already', () => {
    assert.equal(isLookingAt('/chat/1', '/chat/1'), true);
    assert.equal(isLookingAt('/chat/1', '/chat/2'), false);
    assert.equal(isLookingAt('/friends', '/friends?tab=requests'), true);
    assert.equal(isLookingAt('/messages', '/chat/2', ['/messages']), true);
    assert.equal(isLookingAt('/', null), false);
  });
});

describe('which message is news', () => {
  const none = new Map<string, number>();
  it('takes the newest announced chat', () => {
    const list = [chat('a'), chat('b', { last_message_at: '2026-12-23T10:00:05Z' }), chat('c', { last_message_at: '2026-12-23T11:00:00Z' })];
    assert.equal(newestIncoming(list, new Map([['a', 5], ['b', 5]]), 'me', none)?.id, 'b');
  });
  it('leaves out my own, read, muted, archived, blocked and system messages', () => {
    const all = new Map([['a', 5]]);
    for (const more of [{ last_message_sender: 'me' }, { last_message_sender: null }, { unread_count: 0 }, { is_muted: true }, { archived_at: '2026-12-01T00:00:00Z' }, { blocked: true }, { last_message_type: 'system' }]) {
      assert.equal(newestIncoming([chat('a', more)], all, 'me', none), null, JSON.stringify(more));
    }
    assert.equal(newestIncoming([chat('a')], all, 'me', none)?.id, 'a');
  });
  it('shows a message once, and an announcement of an older number (a read on another device) is no news', () => {
    assert.equal(newestIncoming([chat('a')], new Map([['a', 5]]), 'me', new Map([['a', 5]])), null);
    assert.equal(newestIncoming([chat('a')], new Map([['a', 4]]), 'me', none), null);
  });
  it('knows which list a notification makes old', () => {
    assert.equal(staleAfter('friend_request_received'), 'friends');
    assert.equal(staleAfter('event_starting_soon'), 'events');
    assert.equal(staleAfter('gift_received'), 'rewards');
    assert.equal(staleAfter('post_like'), null);
  });
});

describe('mentions and addresses in a message', () => {
  const people = [
    { username: 'kai', displayName: 'Kai Berg' },
    { username: 'mikail', displayName: 'Mikail' },
    { username: 'ece_rota', displayName: 'Ece Yıldız' },
  ];
  it('suggests while an @name is typed at the end', () => {
    assert.deepEqual(suggestMentions('selam @', people).length, 3);
    assert.deepEqual(suggestMentions('selam @ka', people).map((p) => p.username), ['kai', 'mikail']);
    assert.deepEqual(suggestMentions('@kai', people), []);
    assert.deepEqual(suggestMentions('selam', people), []);
    assert.deepEqual(suggestMentions('mail@ka', people), []);
  });
  it('completes the name', () => {
    assert.equal(completeMention('selam @ka', 'kai'), 'selam @kai ');
  });
  it('finds addresses without the punctuation behind them', () => {
    assert.deepEqual(splitMentions('bak: https://example.com/a?b=1. @kai'), [
      { text: 'bak: ', mention: false },
      { text: 'https://example.com/a?b=1', mention: false, url: 'https://example.com/a?b=1' },
      { text: '. ', mention: false },
      { text: '@kai', mention: true },
    ]);
    assert.equal(splitMentions('javascript:alert(1)').some((p) => p.url), false);
  });
});

describe('the inbox service', () => {
  const noAttachments = { source: 'mock' } as unknown as AttachmentService;
  const service = (handlers: Record<string, () => { data?: unknown; error?: { message: string; code?: string } }>) => {
    const calls: Array<[string, unknown]> = [];
    const client = {
      rpc: (name: string, args?: unknown) => {
        calls.push([name, args]);
        const r = handlers[name]?.() ?? { error: { message: `Could not find the function public.${name}`, code: 'PGRST202' } };
        return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
      },
    } as unknown as RpcClient;
    return { svc: new SupabaseChatService(client, noAttachments, async () => 'me'), calls };
  };
  const row = (id: string, type: string, more = {}) => ({ id, type, params: {}, created_at: '2026-12-23T10:00:00Z', read_at: null, ...more });

  it('maps who did it and the counts', () => {
    const n = mapNotification(row('1', 'post_like', { actor: { id: 'u2', username: 'ece', display_name: 'Ece', avatar_url: null } }));
    assert.deepEqual(n.actor, { id: 'u2', username: 'ece', displayName: 'Ece', avatarUrl: null });
    assert.equal(mapNotification(row('1', 'post_like')).actor, null);
    assert.deepEqual(mapInboxCounts({ conversations: 2, notifications: 3, friend_requests: 1 }), { conversations: 2, notifications: 3, friendRequests: 1 });
    assert.deepEqual(mapInboxCounts(null), { conversations: 0, notifications: 0, friendRequests: 0 });
    assert.equal(chat('g', { type: 'group', last_message_sender_name: 'Ece' }).lastMessageSenderName, 'Ece');
  });
  it('asks for the page before a time', async () => {
    const { svc, calls } = service({ notification_inbox: () => ({ data: [row('1', 'post_like')] }) });
    const r = await svc.listNotifications('2026-12-23T09:00:00Z');
    assert.ok(r.ok && r.value.length === 1);
    assert.deepEqual(calls, [['notification_inbox', { before_at: '2026-12-23T09:00:00Z', lim: 30 }]]);
  });
  it('still works with a database without the inbox functions', async () => {
    const { svc } = service({
      list_notifications: () => ({ data: [row('1', 'post_like'), row('2', 'direct_message'), row('3', 'gift_received', { read_at: '2026-12-23T10:00:01Z' })] }),
      list_conversations: () => ({ data: [{ id: 'a', type: 'direct', unread_count: 2 }, { id: 'b', type: 'group', unread_count: 1, is_muted: true }] }),
    });
    const page = await svc.listNotifications();
    assert.deepEqual(page.ok && page.value.map((n) => n.id), ['1', '3']);
    const older = await svc.listNotifications('2026-12-23T09:00:00Z');
    assert.deepEqual(older.ok && older.value, []);
    const counts = await svc.inboxCounts();
    assert.deepEqual(counts.ok && counts.value, { conversations: 1, notifications: 1, friendRequests: 0 });
  });
  it('asks for the next page of chats after the last row, and only for the chats a hint named', async () => {
    const raw = { id: 'a', type: 'direct', is_pinned: false, sort_at: '2026-12-23T09:00:00.123456+00:00' };
    const { svc, calls } = service({ conversation_page: () => ({ data: { more: true, items: [raw] } }), conversation_changes: () => ({ data: { at: 't', too_many: false, items: [raw], gone: ['b'] } }) });
    const first = await svc.conversationPage('all', '', null);
    assert.ok(first.ok && first.value.next !== null);
    if (!first.ok) return;
    await svc.conversationPage('all', ' ece ', first.value.next);
    assert.deepEqual(calls[1], ['conversation_page', { filter: 'all', search: 'ece', lim: 30, after_pinned: false, after_at: '2026-12-23T09:00:00.123456+00:00', after_id: 'a' }]);
    const changed = await svc.conversationChanges({ ids: ['a', 'b'] });
    assert.deepEqual(changed.ok && [changed.value.items.map((c) => c.id), changed.value.gone], [['a'], ['b']]);
    assert.deepEqual(calls[2], ['conversation_changes', { ids: ['a', 'b'] }]);
  });
  it('shows the whole old list as one page while the database has no pages', async () => {
    const { svc } = service({ list_conversations: () => ({ data: [{ id: 'a', type: 'direct', title: 'Ece' }, { id: 'b', type: 'group', title: 'Okul' }] }) });
    const page = await svc.conversationPage('all', 'ok', null);
    assert.deepEqual(page.ok && [page.value.items.map((c) => c.id), page.value.next], [['b'], null]);
    const changed = await svc.conversationChanges({ ids: ['b'] });
    assert.deepEqual(changed.ok && changed.value.items.map((c) => c.id), ['b']);
  });
  it('does not hide a real failure behind the old function', async () => {
    const { svc, calls } = service({ notification_inbox: () => ({ error: { message: 'rate_limited' } }) });
    const r = await svc.listNotifications();
    assert.equal(r.ok ? 'ok' : r.error.code, 'rate_limited');
    assert.equal(calls.length, 1);
  });
  it('hears notifications and the message number on the private topic', async () => {
    const listeners = new Map<string, (m: unknown) => void>();
    const channel = { on: (_t: string, f: { event: string }, cb: (m: unknown) => void) => { listeners.set(f.event, cb); return channel; }, subscribe: () => channel };
    const client = { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) }, realtime: { setAuth: async () => undefined }, channel: () => channel, removeChannel: async () => 'ok' } as unknown as RealtimeClient;
    const heard: unknown[] = [];
    const stop = new SupabaseRealtimeService(client).subscribeInbox('me', { onChange: (id, seq) => heard.push([id, seq]), onNotification: (e) => heard.push(e) });
    await new Promise((r) => setTimeout(r, 0));
    listeners.get('conversation_updated')?.({ payload: { conversation_id: 'c', seq: 7 } });
    listeners.get('notification_created')?.({ payload: { id: 'n1', type: 'mention' } });
    listeners.get('notification_created')?.({ payload: {} });
    assert.deepEqual(heard, [['c', 7], { id: 'n1', type: 'mention' }]);
    stop();
  });
});
