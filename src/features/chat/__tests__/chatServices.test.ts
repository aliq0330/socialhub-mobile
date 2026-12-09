import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapChatError } from '../errors.ts';
import { MockChatService } from '../services/mock/mockChatService.ts';
import { SupabaseAttachmentService, type AttachmentClient, type UploadRequest } from '../services/supabase/supabaseAttachments.ts';
import { SupabaseChatService } from '../services/supabase/supabaseChatService.ts';
import { SupabaseRealtimeService, type RealtimeClient } from '../services/supabase/supabaseRealtime.ts';
import type { RpcClient } from '../services/supabase/rpc.ts';
import type { AttachmentService, ConversationRealtimeHandlers } from '../services/chatService.ts';

type Handler = (args: Record<string, unknown> | undefined) => { data?: unknown; error?: { message: string; code?: string } | null };

function fakeRpc(handlers: Record<string, Handler>) {
  const calls: Array<{ name: string; args: Record<string, unknown> | undefined }> = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      const h = handlers[name];
      if (!h) return Promise.resolve({ data: null, error: { message: 'missing' } });
      const r = h(args);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    },
  } as unknown as RpcClient;
  return { client, calls };
}

const noAttachments: AttachmentService = {
  source: 'mock',
  upload: async () => ({ ok: false, error: { code: 'x', message: 'x' } }),
  signedUrls: async () => ({}),
};
const CID = '11111111-1111-4111-8111-111111111111';
const MID = '22222222-2222-4222-8222-222222222222';

describe('SupabaseChatService', () => {
  it('sends text with the client id as the idempotency key and maps the answer', async () => {
    const { client, calls } = fakeRpc({
      send_message: (a) => ({ data: { id: a?.client_id, seq: 4, conversation_id: CID, type: 'text', content: 'hello', created_at: '2026-06-01T10:00:00Z' } }),
    });
    const svc = new SupabaseChatService(client, noAttachments, async () => 'u1');
    const result = await svc.send({ conversationId: CID, type: 'text', content: '  hello ', clientId: MID, mentions: ['u2'] });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.value.id, MID);
      assert.equal(result.value.seq, 4);
      assert.equal(result.value.status, 'sent');
    }
    assert.deepEqual(calls[0]?.args, { cid: CID, mtype: 'text', content: 'hello', client_id: MID, reply_to: null, attachments: [], mentions: ['u2'] });
  });

  it('does not call the server for an empty or too long message', async () => {
    const { client, calls } = fakeRpc({});
    const svc = new SupabaseChatService(client, noAttachments, async () => 'u1');
    const empty = await svc.send({ conversationId: CID, type: 'text', content: '   ', clientId: MID });
    const long = await svc.send({ conversationId: CID, type: 'text', content: 'a'.repeat(4001), clientId: MID });
    assert.equal(empty.ok ? 'ok' : empty.error.code, 'empty');
    assert.equal(long.ok ? 'ok' : long.error.code, 'too_long');
    assert.equal(calls.length, 0);
  });

  it('uploads a file first and then references the stored path', async () => {
    const { client, calls } = fakeRpc({ send_message: (a) => ({ data: { id: a?.client_id, seq: 1, conversation_id: CID, type: 'image', created_at: '2026-06-01T10:00:00Z' } }) });
    const uploads: Array<{ conversationId: string; userId: string; name: string }> = [];
    const attachments: AttachmentService = {
      ...noAttachments,
      upload: async ({ conversationId, userId, file }) => {
        uploads.push({ conversationId, userId, name: file.name });
        return { ok: true, value: { bucket: 'chat-images', path: `${conversationId}/${userId}/f.jpg`, name: file.name, mime: file.mime, size: file.size, width: 4, height: 3 } };
      },
    };
    const svc = new SupabaseChatService(client, attachments, async () => 'u1');
    const r = await svc.send({ conversationId: CID, type: 'image', clientId: MID, files: [{ uri: 'file://x', name: 'x.jpg', mime: 'image/jpeg', size: 1000, width: 4, height: 3 }] });
    assert.ok(r.ok);
    assert.equal(uploads.length, 1);
    const sent = calls[0]?.args?.attachments as Array<Record<string, unknown>>;
    assert.equal(sent[0]?.path, `${CID}/u1/f.jpg`);
    assert.equal(sent[0]?.mime, 'image/jpeg');
  });

  it('stops before sending when the upload fails', async () => {
    const { client, calls } = fakeRpc({});
    const attachments: AttachmentService = { ...noAttachments, upload: async () => ({ ok: false, error: { code: 'network', message: 'offline' } }) };
    const svc = new SupabaseChatService(client, attachments, async () => 'u1');
    const r = await svc.send({ conversationId: CID, type: 'file', clientId: MID, files: [{ uri: 'f', name: 'a.pdf', mime: 'application/pdf', size: 10 }] });
    assert.equal(r.ok ? 'ok' : r.error.code, 'network');
    assert.equal(calls.length, 0);
  });

  it('maps server codes to stable codes and never leaks raw messages', async () => {
    const { client } = fakeRpc({ list_messages: () => ({ error: { message: 'not_member' } }), start_direct_conversation: () => ({ error: { message: 'relation "x" does not exist', code: '42P01' } }) });
    const svc = new SupabaseChatService(client, noAttachments, async () => 'u1');
    const a = await svc.listMessages(CID);
    const b = await svc.startDirect('u2');
    assert.equal(a.ok ? 'ok' : a.error.code, 'not_member');
    assert.equal(b.ok ? 'ok' : b.error.code, 'unknown');
    if (!b.ok) assert.ok(!b.error.message.includes('relation'));
  });

  it('passes cursors for paging and reconnect catch-up', async () => {
    const { client, calls } = fakeRpc({ list_messages: () => ({ data: { items: [], has_more: true } }) });
    const svc = new SupabaseChatService(client, noAttachments, async () => 'u1');
    const page = await svc.listMessages(CID, { beforeSeq: 50, limit: 20 });
    await svc.listMessages(CID, { afterSeq: 80 });
    assert.ok(page.ok && page.value.hasMore);
    assert.deepEqual(calls[0]?.args, { cid: CID, before_seq: 50, after_seq: null, lim: 20 });
    assert.deepEqual(calls[1]?.args, { cid: CID, before_seq: null, after_seq: 80, lim: 30 });
  });

  it('calls the group and state functions with their argument names', async () => {
    const { client, calls } = fakeRpc({ create_group: () => ({ data: CID }), set_conversation_state: () => ({}), set_group_role: () => ({}), create_group_invite: () => ({ data: 'tok' }) });
    const svc = new SupabaseChatService(client, noAttachments, async () => 'u1');
    await svc.createGroup({ title: ' Squad ', memberIds: ['a', 'b'] });
    await svc.setState(CID, { muted: true });
    await svc.setRole(CID, 'u2', 'moderator');
    const invite = await svc.createInvite(CID, 24, 5);
    assert.deepEqual(calls[0]?.args, { group_title: 'Squad', group_description: null, member_ids: ['a', 'b'] });
    assert.deepEqual(calls[1]?.args, { cid: CID, muted: true, pinned: null, archived: null });
    assert.deepEqual(calls[2]?.args, { cid: CID, target: 'u2', new_role: 'moderator' });
    assert.deepEqual(calls[3]?.args, { cid: CID, ttl_hours: 24, uses: 5 });
    assert.ok(invite.ok && invite.value === 'tok');
  });
});

describe('error mapping', () => {
  it('maps network failures, permission errors and constraints', () => {
    assert.equal(mapChatError({ message: 'Network request failed' }).code, 'network');
    assert.equal(mapChatError({ message: 'x', code: '42501' }).code, 'forbidden');
    assert.equal(mapChatError({ message: 'x', code: '23514' }).code, 'invalid_input');
    assert.equal(mapChatError({ message: 'rate_limited' }).code, 'rate_limited');
    assert.equal(mapChatError(null).code, 'unknown');
  });
});

describe('SupabaseAttachmentService', () => {
  const session = { data: { session: { access_token: 'tok' } } };
  const client = { auth: { getSession: async () => session }, storage: { from: () => ({ createSignedUrls: async () => ({ data: [] }) }) } } as unknown as AttachmentClient;
  const make = (status: number, requests: UploadRequest[]) =>
    new SupabaseAttachmentService({
      client, supabaseUrl: 'https://x.supabase.co/', anonKey: 'anon', randomId: () => 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      transport: async (r) => { requests.push(r); return { status, body: '' }; },
    });
  const file = { uri: 'file://p.jpg', name: 'p.JPG', mime: 'image/jpeg', size: 1000 };

  it('uploads to <conversation>/<user>/<uuid>.<ext> in the private bucket', async () => {
    const requests: UploadRequest[] = [];
    const r = await make(200, requests).upload({ conversationId: CID, userId: 'u1', file });
    assert.ok(r.ok);
    assert.equal(requests[0]?.url, `https://x.supabase.co/storage/v1/object/chat-images/${CID}/u1/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`);
    assert.equal(requests[0]?.headers.Authorization, 'Bearer tok');
    assert.equal(requests[0]?.headers['x-upsert'], 'false');
  });
  it('validates before sending anything', async () => {
    const requests: UploadRequest[] = [];
    const svc = make(200, requests);
    const bad = await svc.upload({ conversationId: CID, userId: 'u1', file: { ...file, mime: 'application/x-msdownload' } });
    const big = await svc.upload({ conversationId: CID, userId: 'u1', file: { ...file, size: 16 * 1024 * 1024 } });
    assert.equal(bad.ok ? 'ok' : bad.error.code, 'unsupported_type');
    assert.equal(big.ok ? 'ok' : big.error.code, 'file_too_large');
    assert.equal(requests.length, 0);
  });
  it('maps storage refusals and network failure', async () => {
    const status = async (s: number) => { const r = await make(s, []).upload({ conversationId: CID, userId: 'u1', file }); return r.ok ? 'ok' : r.error.code; };
    assert.equal(await status(403), 'forbidden');
    assert.equal(await status(413), 'file_too_large');
    assert.equal(await status(500), 'upload_failed');
    assert.equal(await status(0), 'network');
  });
});

describe('SupabaseRealtimeService', () => {
  function fakeRealtime() {
    const listeners = new Map<string, (m: unknown) => void>();
    const sent: unknown[] = [];
    let statusCb: ((s: string) => void) | null = null;
    const removed: unknown[] = [];
    const channel = {
      on(_t: string, filter: { event: string }, cb: (m: unknown) => void) { listeners.set(filter.event, cb); return channel; },
      subscribe(cb: (s: string) => void) { statusCb = cb; return channel; },
      send(p: unknown) { sent.push(p); return Promise.resolve('ok'); },
    };
    const topics: Array<{ topic: string; opts: unknown }> = [];
    const client = {
      auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) },
      realtime: { setAuth: async () => undefined },
      channel: (topic: string, opts: unknown) => { topics.push({ topic, opts }); return channel; },
      removeChannel: (c: unknown) => { removed.push(c); return Promise.resolve('ok'); },
    } as unknown as RealtimeClient;
    return { client, listeners, sent, topics, removed, status: (s: string) => statusCb?.(s) };
  }
  const handlers = () => {
    const events: Array<[string, unknown]> = [];
    const h: ConversationRealtimeHandlers = {
      onMessageCreated: (m) => events.push(['created', m.id]),
      onMessageUpdated: (m) => events.push(['updated', m.id]),
      onReaction: (e) => events.push(['reaction', e]),
      onReceipt: (e) => events.push(['receipt', e.userId]),
      onMembership: () => events.push(['membership', null]),
      onTyping: (e) => events.push(['typing', e]),
      onStatus: (s) => events.push(['status', s]),
    };
    return { h, events };
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it('joins a private chat topic and decodes events', async () => {
    const f = fakeRealtime();
    const { h, events } = handlers();
    const sub = new SupabaseRealtimeService(f.client).subscribeConversation(CID, 'me', h);
    await tick();
    assert.equal(f.topics[0]?.topic, `chat:${CID}`);
    assert.equal((f.topics[0]?.opts as { config: { private: boolean } }).config.private, true);
    f.listeners.get('message_created')?.({ payload: { id: MID, seq: 3, type: 'text', content: 'x' } });
    f.listeners.get('reaction')?.({ payload: { message_id: MID, user_id: 'u2', emoji: '👍', added: true } });
    f.listeners.get('receipt')?.({ payload: { user_id: 'u2' } });
    f.status('SUBSCRIBED');
    assert.deepEqual(events.map((e) => e[0]), ['status', 'created', 'reaction', 'receipt', 'status']);
    assert.deepEqual(events[2]?.[1], { messageId: MID, userId: 'u2', emoji: '👍', added: true });
    assert.equal(events[4]?.[1], 'connected');
    sub.close();
    assert.equal(f.removed.length, 1);
  });
  it('ignores a typing event that claims to be me', async () => {
    const f = fakeRealtime();
    const { h, events } = handlers();
    new SupabaseRealtimeService(f.client).subscribeConversation(CID, 'me', h);
    await tick();
    f.listeners.get('typing')?.({ payload: { user_id: 'me', typing: true } });
    f.listeners.get('typing')?.({ payload: { user_id: 'u2', typing: true } });
    assert.deepEqual(events.filter((e) => e[0] === 'typing').map((e) => e[1]), [{ userId: 'u2', typing: true }]);
  });
  it('sends typing as broadcast and stops after close', async () => {
    const f = fakeRealtime();
    const { h } = handlers();
    const sub = new SupabaseRealtimeService(f.client).subscribeConversation(CID, 'me', h);
    await tick();
    sub.sendTyping(true);
    assert.equal(f.sent.length, 1);
    sub.close();
    sub.sendTyping(true);
    assert.equal(f.sent.length, 1);
  });
  it('closing before the channel is created creates none', async () => {
    const f = fakeRealtime();
    const { h } = handlers();
    new SupabaseRealtimeService(f.client).subscribeConversation(CID, 'me', h).close();
    await tick();
    assert.equal(f.topics.length, 0);
  });
  it('the inbox topic reports conversation changes', async () => {
    const f = fakeRealtime();
    const changes: Array<string | null> = [];
    const stop = new SupabaseRealtimeService(f.client).subscribeInbox('me', { onChange: (id) => changes.push(id) });
    await tick();
    assert.equal(f.topics[0]?.topic, 'inbox:me');
    f.listeners.get('conversation_updated')?.({ payload: { conversation_id: CID } });
    f.listeners.get('conversation_updated')?.({ payload: {} });
    assert.deepEqual(changes, [CID, null]);
    stop();
  });
});

describe('MockChatService (demo)', () => {
  it('is labelled mock, keeps order and is idempotent', async () => {
    const svc = new MockChatService();
    assert.equal(svc.source, 'mock');
    const a = await svc.send({ conversationId: 'demo-c-maya', type: 'text', content: 'hi', clientId: MID });
    const b = await svc.send({ conversationId: 'demo-c-maya', type: 'text', content: 'hi', clientId: MID });
    assert.ok(a.ok && b.ok);
    const page = await svc.listMessages('demo-c-maya');
    assert.ok(page.ok);
    if (page.ok) assert.equal(page.value.items.filter((m) => m.id === MID).length, 1);
  });
  it('refuses what needs a server instead of pretending', async () => {
    const svc = new MockChatService();
    const media = await svc.send({ conversationId: 'demo-c-maya', type: 'image', clientId: MID, files: [{ uri: 'f', name: 'a.jpg', mime: 'image/jpeg', size: 1 }] });
    const invite = await svc.createInvite('demo-c-weekend');
    assert.equal(media.ok ? 'ok' : media.error.code, 'not_configured');
    assert.equal(invite.ok ? 'ok' : invite.error.code, 'not_configured');
  });
});
