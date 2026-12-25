import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapSocialError } from '../errors.ts';
import { MockSocialGraph, type MockPerson } from '../services/mock/mockSocialGraph.ts';
import { cleanSearchTerm } from '../services/socialServices.ts';
import { SupabaseBlockService, SupabaseFriendshipService, SupabasePresenceService, SupabaseUserSearchService, type RpcClient } from '../services/supabase/supabaseSocialServices.ts';

const codeOf = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? 'ok' : r.error?.code);

type Handler = (args: Record<string, unknown> | undefined) => { data?: unknown; error?: { message: string; code?: string } | null } | Promise<never>;

/** Scriptable rpc client: each function name maps to what the "server" answers. */
function fakeRpc(handlers: Record<string, Handler>) {
  const calls: Array<{ name: string; args: Record<string, unknown> | undefined }> = [];
  const client = {
    rpc: (name: string, args?: Record<string, unknown>) => {
      calls.push({ name, args });
      const handler = handlers[name];
      if (!handler) return Promise.resolve({ data: null, error: { message: 'missing' } });
      const out = handler(args);
      return Promise.resolve(out).then((r) => ({ data: r.data ?? null, error: r.error ?? null }));
    },
  } as unknown as RpcClient;
  return { client, calls };
}

describe('friendship service (Supabase): calls the server functions and maps answers', () => {
  it('sends a request and passes the target as a parameter (the server decides who is acting)', async () => {
    const { client, calls } = fakeRpc({ send_friend_request: () => ({ data: 'pending' }) });
    const result = await new SupabaseFriendshipService(client).sendRequest('user-2');
    assert.deepEqual(result, { ok: true, value: 'pending' });
    assert.deepEqual(calls[0], { name: 'send_friend_request', args: { target: 'user-2' } });
    assert.ok(!JSON.stringify(calls[0]).includes('requester'), 'no client-supplied requester id');
  });

  it('reports a crossing request that became a friendship', async () => {
    const { client } = fakeRpc({ send_friend_request: () => ({ data: 'accepted' }) });
    assert.deepEqual(await new SupabaseFriendshipService(client).sendRequest('user-2'), { ok: true, value: 'accepted' });
  });

  it('maps every server-side rejection to a stable code', async () => {
    const cases: Array<[string, string]> = [
      ['self_request', 'self_request'],
      ['already_friends', 'already_friends'],
      ['already_requested', 'already_requested'],
      ['not_allowed', 'not_allowed'],
      ['too_many_requests', 'too_many_requests'],
      ['not_signed_in', 'not_signed_in'],
    ];
    for (const [message, code] of cases) {
      const { client } = fakeRpc({ send_friend_request: () => ({ error: { message, code: 'P0001' } }) });
      assert.equal(codeOf(await new SupabaseFriendshipService(client).sendRequest('user-2')), code);
    }
  });

  it('accepts and declines a request, and reports a request that no longer exists', async () => {
    const { client, calls } = fakeRpc({ respond_friend_request: (a) => ({ data: a?.accept ? 'accepted' : 'declined' }) });
    const service = new SupabaseFriendshipService(client);
    assert.deepEqual(await service.respond('r1', true), { ok: true, value: 'accepted' });
    assert.deepEqual(await service.respond('r1', false), { ok: true, value: 'declined' });
    assert.deepEqual(calls[1]?.args, { request_id: 'r1', accept: false });
    const gone = fakeRpc({ respond_friend_request: () => ({ error: { message: 'not_found', code: 'P0001' } }) });
    assert.equal(codeOf(await new SupabaseFriendshipService(gone.client).respond('r1', true)), 'not_found');
  });

  it('cancels a request and removes a friend', async () => {
    const { client, calls } = fakeRpc({ cancel_friend_request: () => ({}), remove_friend: () => ({}) });
    const service = new SupabaseFriendshipService(client);
    assert.equal((await service.cancel('r1')).ok, true);
    assert.equal((await service.removeFriend('user-2')).ok, true);
    assert.deepEqual(calls.map((c) => c.name), ['cancel_friend_request', 'remove_friend']);
    assert.deepEqual(calls[1]?.args, { other: 'user-2' });
  });

  it('maps a page of friends, including hidden presence', async () => {
    const { client, calls } = fakeRpc({
      friends_page: () => ({
        data: [
          { user_id: 'u2', username: 'bob', display_name: 'Bob', avatar_url: null, since: '2026-01-01', last_seen_at: '2026-01-02', online: true },
          { user_id: 'u3', username: 'cy', display_name: null, avatar_url: null, since: null, last_seen_at: null, online: false },
        ],
      }),
    });
    const result = await new SupabaseFriendshipService(client).friendsPage(30, ' bo ');
    assert.ok(result.ok);
    assert.deepEqual(calls[0]?.args, { search: 'bo', lim: 30, off: 30 });
    assert.deepEqual(result.ok && result.value.items.map((f) => [f.userId, f.online, f.lastSeenAt]), [['u2', true, '2026-01-02'], ['u3', false, null]]);
  });

  it('empty friend list and request list are empty arrays, not errors', async () => {
    const { client } = fakeRpc({ friends_page: () => ({ data: null }), friend_requests_page: () => ({ data: [] }) });
    const service = new SupabaseFriendshipService(client);
    assert.deepEqual(await service.friendsPage(null), { ok: true, value: { items: [], next: null } });
    assert.deepEqual(await service.requestsPage('incoming', null), { ok: true, value: { items: [], next: null } });
  });

  it('asks for incoming and outgoing requests with the direction parameter', async () => {
    const { client, calls } = fakeRpc({ friend_requests_page: () => ({ data: [{ id: 'r1', user_id: 'u2', username: 'bob', display_name: null, avatar_url: null, created_at: 't' }] }) });
    const result = await new SupabaseFriendshipService(client).requestsPage('outgoing', null);
    assert.equal(result.ok && result.value.items[0]?.id, 'r1');
    assert.deepEqual(calls[0]?.args, { direction: 'outgoing', lim: 30, off: 0 });
  });

  it('asks nothing about nobody, and only about the people on the screen', async () => {
    const { client, calls } = fakeRpc({ friends_among: () => ({ data: [] }), friend_requests_page: () => ({ data: [] }) });
    const service = new SupabaseFriendshipService(client);
    assert.deepEqual([await service.friendsAmong([]), await service.requestsFrom([])], [{ ok: true, value: [] }, { ok: true, value: [] }]);
    assert.equal(calls.length, 0);
    await service.friendsAmong(['u2']);
    await service.requestsFrom(['u3']);
    assert.deepEqual(calls.map((c) => c.args), [{ people: ['u2'] }, { direction: 'incoming', people: ['u3'], lim: 60, off: 0 }]);
  });

  it('an older database: the numbers and the few people come from its whole lists', async () => {
    const none = () => ({ error: { message: 'no function', code: 'PGRST202' } });
    const row = (id: string, online: boolean) => ({ user_id: id, username: id, display_name: null, avatar_url: null, since: null, last_seen_at: null, online });
    const { client } = fakeRpc({
      friends_page: none, friends_among: none, friends_summary: none,
      list_friends: () => ({ data: [row('u2', true), row('u3', false)] }), list_friend_requests: () => ({ data: [{}, {}, {}] }), list_blocked_users: () => ({ data: [{}] }),
    });
    const service = new SupabaseFriendshipService(client);
    assert.deepEqual(await service.summary(), { ok: true, value: { friends: 2, online: 1, incoming: 3, blocked: 1, muted: null } });
    const some = await service.friendsAmong(['u3', 'u9']);
    assert.deepEqual(some.ok && some.value.map((f) => f.userId), ['u3']);
    const found = await service.friendsPage(null, 'U2');
    assert.deepEqual(found.ok && [found.value.items.map((f) => f.userId), found.value.next], [['u2'], null]);
  });

  it('relationship: unknown values fall back to "none"; friend count hides private profiles', async () => {
    const odd = fakeRpc({ get_relationship: () => ({ data: [{ relation: 'cosmic', request_id: null }] }), friend_count: () => ({ data: null }) });
    const service = new SupabaseFriendshipService(odd.client);
    assert.deepEqual(await service.getRelationship('u2'), { ok: true, value: { relation: 'none', requestId: null } });
    assert.deepEqual(await service.friendCount('u2'), { ok: true, value: null });
    const real = fakeRpc({ get_relationship: () => ({ data: [{ relation: 'incoming', request_id: 'r9' }] }), friend_count: () => ({ data: 7 }) });
    const s2 = new SupabaseFriendshipService(real.client);
    assert.deepEqual(await s2.getRelationship('u2'), { ok: true, value: { relation: 'incoming', requestId: 'r9' } });
    assert.deepEqual(await s2.friendCount('u2'), { ok: true, value: 7 });
  });

  it('network failures are reported, returned or thrown', async () => {
    const returned = fakeRpc({ friends_page: () => ({ error: { message: 'TypeError: Network request failed' } }) });
    assert.equal(codeOf(await new SupabaseFriendshipService(returned.client).friendsPage(null)), 'network');
    const thrown = { rpc: () => Promise.reject(new TypeError('Network request failed')) } as unknown as RpcClient;
    assert.equal(codeOf(await new SupabaseFriendshipService(thrown).sendRequest('u2')), 'network');
  });
});

describe('user search (Supabase)', () => {
  it('never calls the server for empty or one-letter searches', async () => {
    const { client, calls } = fakeRpc({ search_users: () => ({ data: [] }) });
    const service = new SupabaseUserSearchService(client);
    for (const term of ['', ' ', 'a', '@', '@a', '   x ']) assert.deepEqual(await service.search(term), { ok: true, value: [] });
    assert.equal(calls.length, 0);
  });

  it('cleans the term (trim, leading @) and maps results', async () => {
    const { client, calls } = fakeRpc({ search_users: () => ({ data: [{ user_id: 'u2', username: 'bob', display_name: 'Bob', avatar_url: null, relation: 'outgoing' }, { user_id: 'u3', username: 'bo2', display_name: null, avatar_url: null, relation: 'weird' }] }) });
    const result = await new SupabaseUserSearchService(client).search('  @Bob ');
    assert.deepEqual(calls[0]?.args, { term: 'Bob', max_results: 20 });
    assert.deepEqual(result.ok && result.value.map((r) => r.relation), ['outgoing', 'none']);
  });

  it('rejects over-long terms and reports server errors', async () => {
    assert.equal(cleanSearchTerm('x'.repeat(41)), null);
    assert.equal(cleanSearchTerm('ab'), 'ab');
    const { client } = fakeRpc({ search_users: () => ({ error: { message: 'boom', code: 'XX000' } }) });
    assert.equal(codeOf(await new SupabaseUserSearchService(client).search('bob')), 'unknown');
  });
});

describe('blocking (Supabase)', () => {
  it('blocks, unblocks and lists, passing only the target id', async () => {
    const { client, calls } = fakeRpc({
      block_user: () => ({}),
      unblock_user: () => ({}),
      blocked_users_page: () => ({ data: [{ user_id: 'u2', username: 'bob', display_name: null, avatar_url: null, blocked_at: 't' }] }),
    });
    const service = new SupabaseBlockService(client);
    assert.equal((await service.block('u2')).ok, true);
    assert.equal((await service.unblock('u2')).ok, true);
    const list = await service.blockedPage(null);
    assert.equal(list.ok && list.value.items[0]?.blockedAt, 't');
    assert.deepEqual(calls[0]?.args, { target: 'u2' });
  });
  it('blocking yourself is rejected by the server and mapped', async () => {
    const { client } = fakeRpc({ block_user: () => ({ error: { message: 'self_request', code: 'P0001' } }) });
    assert.equal(codeOf(await new SupabaseBlockService(client).block('me')), 'self_request');
  });
  it('presence heartbeat calls touch_presence', async () => {
    const { client, calls } = fakeRpc({ touch_presence: () => ({}) });
    assert.equal((await new SupabasePresenceService(client).touch()).ok, true);
    assert.equal(calls[0]?.name, 'touch_presence');
  });
});

describe('error mapping', () => {
  it('never shows raw server text', () => {
    const e = mapSocialError({ message: 'insert or update on table violates foreign key', code: '23503' });
    assert.equal(e.code, 'unknown');
    assert.ok(!e.message.includes('foreign key'));
    assert.equal(mapSocialError({ message: 'x', code: '42501' }).code, 'forbidden');
  });
  it('"not allowed" does not say whether the person blocked you or turned requests off', () => {
    const e = mapSocialError({ message: 'not_allowed' });
    assert.ok(!/block/i.test(e.message));
  });
});

// ---- demo-mode graph: same rules as the database functions -------------------------------

const people: MockPerson[] = [
  { userId: 'bob', username: 'bob', displayName: 'Bob Stone' },
  { userId: 'cy', username: 'cy_cat', displayName: 'Cy Cat' },
  { userId: 'dee', username: 'dee', displayName: 'Dee', allowFriendRequests: false },
  { userId: 'eve', username: 'eve', displayName: 'Eve', profileVisibility: 'private' },
  { userId: 'fay', username: 'fay', displayName: 'Fay', profileVisibility: 'public' },
];
const graph = () => new MockSocialGraph('me', people);

describe('friend requests (demo graph, mirrors the server rules)', () => {
  it('sends a request: it appears as outgoing and nowhere else', () => {
    const g = graph();
    assert.deepEqual(g.sendRequest('bob'), { ok: true, value: 'pending' });
    assert.equal(g.listRequests('outgoing').length, 1);
    assert.equal(g.listRequests('incoming').length, 0);
    assert.equal(g.relationship('bob').relation, 'outgoing');
  });
  it('cannot send a request to yourself', () => {
    assert.equal(codeOf(graph().sendRequest('me')), 'self_request');
  });
  it('cannot create a duplicate or a conflicting record', () => {
    const g = graph();
    g.sendRequest('bob');
    assert.equal(codeOf(g.sendRequest('bob')), 'already_requested');
    g.seedFriend('cy');
    assert.equal(codeOf(g.sendRequest('cy')), 'already_friends');
    assert.equal(g.listRequests('outgoing').length, 1);
  });
  it('accepting an incoming request makes you friends', () => {
    const g = graph();
    g.seedIncoming('bob');
    const request = g.listRequests('incoming')[0];
    assert.ok(request);
    assert.deepEqual(g.respond(request.id, true), { ok: true, value: 'accepted' });
    assert.deepEqual(g.listFriends().map((f) => f.userId), ['bob']);
    assert.equal(g.listRequests('incoming').length, 0);
  });
  it('declining removes the request and does not make friends', () => {
    const g = graph();
    g.seedIncoming('bob');
    const id = g.listRequests('incoming')[0]?.id ?? '';
    assert.deepEqual(g.respond(id, false), { ok: true, value: 'declined' });
    assert.equal(g.listFriends().length, 0);
    assert.equal(g.relationship('bob').relation, 'none');
    assert.equal(codeOf(g.respond(id, false)), 'not_found');
  });
  it('you cannot accept your own outgoing request', () => {
    const g = graph();
    g.sendRequest('bob');
    const id = g.listRequests('outgoing')[0]?.id ?? '';
    assert.equal(codeOf(g.respond(id, true)), 'not_found');
  });
  it('cancelling an outgoing request removes it; others cannot be cancelled', () => {
    const g = graph();
    g.sendRequest('bob');
    g.seedIncoming('cy');
    const out = g.listRequests('outgoing')[0]?.id ?? '';
    const incoming = g.listRequests('incoming')[0]?.id ?? '';
    assert.equal(codeOf(g.cancel(incoming)), 'not_found');
    assert.equal(g.cancel(out).ok, true);
    assert.equal(g.listRequests('outgoing').length, 0);
  });
  it('crossing requests become one friendship', () => {
    const g = graph();
    g.seedIncoming('bob');
    assert.deepEqual(g.sendRequest('bob'), { ok: true, value: 'accepted' });
    assert.equal(g.listFriends().length, 1);
  });
  it('removing a friend ends the friendship; removing a non-friend fails', () => {
    const g = graph();
    g.seedFriend('bob');
    assert.equal(g.removeFriend('bob').ok, true);
    assert.equal(g.listFriends().length, 0);
    assert.equal(codeOf(g.removeFriend('bob')), 'not_found');
    assert.equal(g.friendCount('me'), 0);
  });
  it('respects "do not accept friend requests" and unknown users, without saying why', () => {
    const g = graph();
    assert.equal(codeOf(g.sendRequest('dee')), 'not_allowed');
    assert.equal(codeOf(g.sendRequest('nobody')), 'not_allowed');
  });
  it('caps pending outgoing requests at 50', () => {
    const many: MockPerson[] = Array.from({ length: 52 }, (_, i) => ({ userId: `p${i}`, username: `p${i}`, displayName: null }));
    const g = new MockSocialGraph('me', many);
    for (let i = 0; i < 50; i += 1) assert.equal(g.sendRequest(`p${i}`).ok, true);
    assert.equal(codeOf(g.sendRequest('p50')), 'too_many_requests');
  });
});

describe('blocking (demo graph)', () => {
  it('blocking ends the friendship and any request, and hides both people from each other', () => {
    const g = graph();
    g.seedFriend('bob');
    g.sendRequest('cy');
    assert.equal(g.block('bob').ok, true);
    assert.equal(g.block('cy').ok, true);
    assert.equal(g.listFriends().length, 0);
    assert.equal(g.listRequests('outgoing').length, 0);
    assert.deepEqual(g.search('bob'), []);
    assert.equal(g.relationship('bob').relation, 'blocked');
    assert.equal(codeOf(g.sendRequest('bob')), 'not_allowed');
    assert.equal(g.listBlocked().length, 2);
  });
  it('unblocking restores visibility but not the old friendship', () => {
    const g = graph();
    g.seedFriend('bob');
    g.block('bob');
    g.unblock('bob');
    assert.equal(g.search('bob').length, 1);
    assert.equal(g.relationship('bob').relation, 'none');
    assert.equal(g.listFriends().length, 0);
    assert.equal(g.listBlocked().length, 0);
  });
  it('cannot block yourself or an unknown user; blocking twice is fine', () => {
    const g = graph();
    assert.equal(codeOf(g.block('me')), 'self_request');
    assert.equal(codeOf(g.block('ghost')), 'not_found');
    g.block('bob');
    g.block('bob');
    assert.equal(g.listBlocked().length, 1);
  });
});

describe('search and privacy (demo graph)', () => {
  it('finds by username prefix and by display name, case-insensitively', () => {
    const g = graph();
    assert.deepEqual(g.search('BO').map((r) => r.userId), ['bob']);
    assert.deepEqual(g.search('@stone').map((r) => r.userId), ['bob']);
    assert.deepEqual(g.search('cat').map((r) => r.userId), ['cy']);
  });
  it('does not find yourself, private profiles, or return anything for short terms', () => {
    const g = graph();
    assert.deepEqual(g.search('eve'), []);
    assert.deepEqual(g.search('me'), []);
    assert.deepEqual(g.search('b'), []);
    assert.deepEqual(g.search(''), []);
  });
  it('shows the relation of each result', () => {
    const g = graph();
    g.sendRequest('bob');
    g.seedFriend('cy');
    const rel = Object.fromEntries(g.search('bo').concat(g.search('cy')).map((r) => [r.userId, r.relation]));
    assert.deepEqual(rel, { bob: 'outgoing', cy: 'friends' });
  });
  it('friend counts are hidden for profiles you may not see', () => {
    const g = graph();
    assert.equal(g.friendCount('eve'), null, 'private');
    assert.equal(g.friendCount('bob'), null, 'default visibility: friends only, and not a friend');
    assert.equal(g.friendCount('fay'), 0, 'public');
    g.seedFriend('bob');
    assert.equal(g.friendCount('bob'), 1, 'now a friend, and bob has one friend (you)');
  });
});

describe('presence (demo graph)', () => {
  it('shows online only for friends who allow it, and hides last seen otherwise', () => {
    const g = new MockSocialGraph('me', [
      { userId: 'on', username: 'on', displayName: 'On', showOnline: true, lastSeenMinutesAgo: 0 },
      { userId: 'away', username: 'away', displayName: 'Away', showOnline: true, lastSeenMinutesAgo: 30 },
      { userId: 'hidden', username: 'hidden', displayName: 'Hidden', showOnline: false, lastSeenMinutesAgo: 0 },
    ]);
    for (const id of ['on', 'away', 'hidden']) g.seedFriend(id);
    const byId = Object.fromEntries(g.listFriends().map((f) => [f.userId, f]));
    assert.equal(byId.on?.online, true);
    assert.equal(byId.away?.online, false);
    assert.ok(byId.away?.lastSeenAt);
    assert.equal(byId.hidden?.online, false);
    assert.equal(byId.hidden?.lastSeenAt, null);
    assert.equal(g.listFriends()[0]?.userId, 'on', 'online friends come first');
  });
});
