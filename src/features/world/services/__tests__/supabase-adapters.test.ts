/** Adapter tests with FAKE Supabase clients (no network). Real-backend evidence lives in supabase/verification. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapRoomError } from '../supabase/errors.ts';
import { SupabaseChatService } from '../supabase/supabaseChat.ts';
import { SupabaseEventsService } from '../supabase/supabaseEvents.ts';
import { RoomAvatarCache } from '../supabase/supabaseAvatars.ts';
import { SupabaseRoomService } from '../supabase/supabaseRoomService.ts';
import { SupabaseRealtimeTransport } from '../supabase/supabaseTransport.ts';

type Reply = { data?: unknown; error?: { message?: string; code?: string } | null };
function fakeClient(replies: Record<string, Reply | ((args: Record<string, unknown>) => Reply)>, tables: Record<string, Reply> = {}) {
  const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const builder = (reply: Reply) => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit']) b[m] = () => b;
    b.maybeSingle = async () => ({ data: reply.data ?? null, error: reply.error ?? null });
    b.then = (res: (v: unknown) => unknown) => res({ data: reply.data ?? null, error: reply.error ?? null });
    return b;
  };
  return {
    calls,
    rpc: async (fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      const r = replies[fn];
      const reply = typeof r === 'function' ? r(args) : (r ?? { data: null, error: { message: 'unknown_function' } });
      return { data: reply.data ?? null, error: reply.error ?? null };
    },
    from: (t: string) => builder(tables[t] ?? { data: null }),
  };
}

const ROOM_ROW = { id: 'r1', venue_id: 'cafe', name: 'Cafe', host_id: 'u1', max_capacity: 10, access: 'public', status: 'open', event_id: null, created_at: '2026-01-01T00:00:00Z' };
const STATE = { room_id: 'r1', host_id: 'u1', status: 'open', session_id: 's1', joined_at: '2026-01-01T00:00:05.250Z' };
const MEMBER = { user_id: 'u1', username: 'ann', display_name: '  ', avatar_url: null, is_host: true, is_moderator: false, muted: false };

describe('error mapping', () => {
  it('maps backend codes, permission errors and network failures to stable codes', () => {
    for (const code of ['room_full', 'wrong_password', 'banned', 'session_replaced', 'rate_limited', 'muted', 'room_closed', 'removed']) assert.equal(mapRoomError({ message: code }).code, code);
    assert.equal(mapRoomError({ message: 'Failed to fetch' }).code, 'network');
    assert.equal(mapRoomError({ code: '42501', message: 'permission denied' }).code, 'forbidden');
    assert.equal(mapRoomError({ code: 'PGRST202', message: 'x' }).code, 'unknown');
    assert.equal(mapRoomError(null).code, 'unknown');
  });
  it('never leaks raw SQL or stack text to the UI', () => {
    const m = mapRoomError({ message: 'duplicate key value violates unique constraint "x" at line 42' });
    assert.ok(!/duplicate key|constraint|line 42/.test(m.message));
  });
});

describe('SupabaseRoomService', () => {
  it('join returns room, roster, session id and an epoch derived from the join time', async () => {
    const c = fakeClient({ enter_room: { data: STATE }, list_room_participants: { data: [MEMBER] } }, { virtual_rooms: { data: ROOM_ROW } });
    const r = await new SupabaseRoomService(c as never).joinRoom('r1', 'pw');
    assert.ok(r.ok);
    assert.equal(r.value.sessionId, 's1');
    assert.equal(r.value.epoch, Date.parse(STATE.joined_at));
    assert.equal(r.value.room.members, 1);
    assert.equal(r.value.members[0]!.displayName, 'ann', 'blank display names fall back to the username');
    assert.deepEqual(c.calls[0], { fn: 'enter_room', args: { rid: 'r1', room_password: 'pw', watch: false } });
  });

  it('a later join gets a larger epoch than an earlier one', async () => {
    const mk = (iso: string) => fakeClient({ enter_room: { data: { ...STATE, joined_at: iso } }, list_room_participants: { data: [MEMBER] } }, { virtual_rooms: { data: ROOM_ROW } });
    const a = await new SupabaseRoomService(mk('2026-01-01T00:00:00.000Z') as never).joinRoom('r1');
    const b = await new SupabaseRoomService(mk('2026-01-01T00:00:00.500Z') as never).joinRoom('r1');
    assert.ok(a.ok && b.ok && b.value.epoch > a.value.epoch);
  });

  it('passes backend refusals through as stable codes', async () => {
    const c = fakeClient({ enter_room: { error: { message: 'room_full' } } });
    const r = await new SupabaseRoomService(c as never).joinRoom('r1');
    assert.deepEqual([r.ok, !r.ok && r.code], [false, 'room_full']);
  });

  it('lists rooms, heartbeats, and calls every moderation RPC with the right argument names', async () => {
    const c = fakeClient({
      list_rooms: { data: [{ ...ROOM_ROW, participant_count: 3 }] },
      heartbeat_room: { data: { status: 'open', host_id: 'u2' } },
      kick_user: { data: null }, ban_user: { data: null }, unban_user: { data: null }, mute_user: { data: null },
      set_moderator: { data: null }, invite_to_room: { data: null }, update_room: { data: null }, close_room: { data: null }, leave_room: { data: null },
    });
    const s = new SupabaseRoomService(c as never);
    const rooms = await s.listRooms('cafe');
    assert.ok(rooms.ok && rooms.value[0]!.members === 3 && rooms.value[0]!.capacity === 10);
    const hb = await s.heartbeat('r1', 's1');
    assert.ok(hb.ok && hb.value.hostId === 'u2');
    await s.kick('r1', 'u9'); await s.ban('r1', 'u9'); await s.unban('r1', 'u9'); await s.mute('r1', 'u9', 10);
    await s.setModerator('r1', 'u9', true); await s.invite('r1', 'u9'); await s.closeRoom('r1'); await s.leaveRoom('r1');
    await s.updateRoom('r1', { name: 'N', capacity: 5, status: 'locked' });
    const byFn = Object.fromEntries(c.calls.map((x) => [x.fn, x.args]));
    assert.deepEqual(byFn.kick_user, { rid: 'r1', target: 'u9' });
    assert.deepEqual(byFn.mute_user, { rid: 'r1', target: 'u9', minutes: 10 });
    assert.deepEqual(byFn.set_moderator, { rid: 'r1', target: 'u9', make_moderator: true });
    assert.deepEqual(byFn.update_room, { rid: 'r1', new_name: 'N', new_capacity: 5, new_access: null, new_password: null, new_status: 'locked' });
  });

  it('asks for a part of the rooms, and makes the same answer from an older whole list', async () => {
    const query = { venueId: 'cafe', limit: 1, search: ' ca ', me: 'u1' };
    const row = (id: string, name: string, n: number) => ({ ...ROOM_ROW, id, name, participant_count: n });
    const now = fakeClient({ room_page: { data: { hash: 'h', value: { total: 3, inside: 6, more: true, rooms: [row('r1', 'Cafe', 1)] } } } });
    const a = await new SupabaseRoomService(now as never).roomPage(query);
    assert.deepEqual(now.calls[0]!.args, { venue: 'cafe', lim: 1, search: 'ca', only_: null, room: null, seen: null });
    const before = fakeClient({ room_page: { error: { code: 'PGRST202', message: 'x' } }, list_rooms: { data: [row('r1', 'Cafe', 1), row('r2', 'Cats', 2), row('r3', 'Cave', 3)] } });
    const b = await new SupabaseRoomService(before as never).roomPage(query);
    assert.ok(a.ok && b.ok);
    assert.deepEqual(b.value, a.value);
    const mine = await new SupabaseRoomService(before as never).roomPage({ venueId: 'cafe', limit: 5, only: 'mine', me: 'somebody' });
    assert.ok(mine.ok && mine.value.rooms.length === 0 && mine.value.total === 3);
  });

  it('a thrown network error becomes a "network" result, never an exception', async () => {
    const c = { rpc: async () => { throw new Error('Network request failed'); }, from: () => ({}) };
    const r = await new SupabaseRoomService(c as never).listRooms('cafe');
    assert.deepEqual([r.ok, !r.ok && r.code], [false, 'network']);
  });
});

describe('SupabaseChatService', () => {
  it('refuses empty and over-long messages without calling the backend, sends the rest', async () => {
    const c = fakeClient({ post_message: (a) => ({ data: { id: 7, room_id: 'r1', user_id: 'u1', body: a.message, created_at: 'now' } }) });
    const s = new SupabaseChatService(c as never);
    assert.equal((await s.send('r1', '   ')).ok, false);
    assert.equal((await s.send('r1', 'x'.repeat(501))).ok, false);
    assert.equal(c.calls.length, 0);
    const r = await s.send('r1', '  hi  ');
    assert.ok(r.ok && r.value.body === 'hi' && r.value.id === '7');
  });
  it('surfaces rate limits and mutes', async () => {
    const s = new SupabaseChatService(fakeClient({ post_message: { error: { message: 'rate_limited' } } }) as never);
    const r = await s.send('r1', 'hi');
    assert.equal(!r.ok && r.code, 'rate_limited');
  });
});

describe('SupabaseEventsService', () => {
  it('maps events and returns the room id when starting or entering', async () => {
    const c = fakeClient({
      list_events_seen: { data: { hash: 'h', value: [{ id: 'e1', title: 'T', description: '', event_type: 'concert', venue_id: 'concert-arena', starts_at: 'a', ends_at: 'b', max_participants: 50, access: 'public', status: 'live', room_id: 'r9', owner_id: 'o', owner_username: 'bob', going_count: 4, my_status: 'going' }] } },
      start_event: { data: { room_id: 'r9' } }, enter_event: { data: { room_id: 'r9' } },
    });
    const s = new SupabaseEventsService(c as never);
    const l = await s.list();
    assert.ok(l.ok && l.value[0]!.kind === 'concert' && l.value[0]!.goingCount === 4 && l.value[0]!.myStatus === 'going');
    const st = await s.start('e1'); const en = await s.enter('e1');
    assert.ok(st.ok && st.value === 'r9' && en.ok && en.value === 'r9');
  });
});

describe('RoomAvatarCache (3D avatars of the people in a room)', () => {
  // a document of the old MakeHuman creator (schema 1) and one of the Meshy avatars (schema 2): both must read as their sex
  const doc = (sex: string, schema = 2) => ({ schemaVersion: schema, sex, name: 'x', ...(schema === 1 ? { baseModel: { modelId: `mh_adult_${sex}`, modelVersion: 1 }, morphs: { faceRealistic: 1 }, heightCm: 165 } : {}) });
  const row = (id: string, updated: string, config: unknown = doc('male')) => ({ user_id: id, creator_config: config, updated_at: updated });
  it('calls list_room_creator_avatars and caches per user and updated_at, so unchanged avatars are not decoded again', async () => {
    let rows = [row('a', 't1'), row('b', 't1', doc('female', 1))];
    const calls: string[] = [];
    const cache = new RoomAvatarCache({ rpc: async (fn: string) => (calls.push(fn), { data: rows, error: null }) } as never);
    const first = await cache.refresh('r1');
    assert.deepEqual(first.ok && first.value, ['a', 'b']);
    assert.equal(calls[0], 'list_room_creator_avatars');
    assert.equal(cache.get('b')!.config.sex, 'female');
    assert.equal(cache.get('b')!.config.schemaVersion, 7);
    assert.equal(cache.get('a')!.config.sex, 'male');
    const again = await cache.refresh('r1');
    assert.deepEqual(again.ok && again.value, []);
    rows = [row('a', 't2'), row('b', 't1')];
    const changed = await cache.refresh('r1');
    assert.deepEqual(changed.ok && changed.value, ['a']);
    assert.equal(cache.fetches, 3);
  });
  it('a damaged document never breaks the room: odd values are normalised, non-objects get no entry (default avatar)', async () => {
    const cache = new RoomAvatarCache({ rpc: async () => ({ data: [row('ok', 't', { ...doc('female', 1), heightCm: 9999, morphs: { faceRealistic: 'x' }, animation: 'not_a_clip' }), row('bad', 't', [1, 2]), row('null', 't', null)], error: null }) } as never);
    const r = await cache.refresh('r1');
    assert.ok(r.ok);
    assert.ok(cache.get('ok'));
    assert.equal(cache.get('ok')!.config.sex, 'female');
    assert.equal(cache.get('ok')!.config.animation, undefined);
    assert.equal(cache.get('bad'), undefined);
    assert.equal(cache.get('null'), undefined);
    assert.equal(cache.get('nobody'), undefined);
  });
  it('a failed lookup is reported, not thrown', async () => {
    const cache = new RoomAvatarCache({ rpc: async () => ({ data: null, error: { message: 'not_in_room' } }) } as never);
    const r = await cache.refresh('r1');
    assert.equal(!r.ok && r.code, 'not_in_room');
  });
  it('before the database update is live (function missing) everyone gets the default avatar, and it stops asking', async () => {
    let n = 0;
    const cache = new RoomAvatarCache({ rpc: async () => (n++, { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.list_room_creator_avatars' } }) } as never);
    const r = await cache.refresh('r1');
    assert.deepEqual(r.ok && r.value, []);
    assert.equal(cache.unavailable, true);
    await cache.refresh('r1');
    assert.equal(n, 1);
  });
});

describe('SupabaseRealtimeTransport', () => {
  function fakeChannel() {
    const handlers: Record<string, (m: { payload: unknown }) => void> = {};
    const ch = {
      state: 'joined',
      sent: [] as unknown[],
      tracked: null as unknown,
      subscribeCb: null as ((s: string) => void) | null,
      on(type: string, filter: { event: string }, cb: never) { handlers[`${type}:${filter.event}`] = cb; return ch; },
      subscribe(cb: (s: string) => void) { ch.subscribeCb = cb; return ch; },
      track: async (p: unknown) => { ch.tracked = p; },
      send: async (m: unknown) => { ch.sent.push(m); return 'ok'; },
      presenceState: () => ({ u1: [{ e: 5, t: 1 }], u2: [{ e: 9, t: 2 }, { e: 7, t: 3 }] }),
      handlers,
    };
    return ch;
  }
  const mk = () => {
    const ch = fakeChannel();
    const removed: unknown[] = [];
    const opts: unknown[] = [];
    const client = { channel: (name: string, o: unknown) => { opts.push([name, o]); return ch; }, removeChannel: async (c: unknown) => { removed.push(c); }, realtime: { setAuth: async () => undefined } };
    return { ch, removed, opts, transport: new SupabaseRealtimeTransport(client as never) };
  };
  const handlers = () => {
    const log: Record<string, unknown[]> = { status: [], presence: [], move: [], emote: [], control: [] };
    return { log, h: { onStatus: (s: string) => log.status!.push(s), onPresence: (m: unknown) => log.presence!.push(m), onMove: (p: unknown) => log.move!.push(p), onEmote: (p: unknown) => log.emote!.push(p), onControl: (e: unknown) => log.control!.push(e) } };
  };

  it('opens a PRIVATE channel named room:<id> with presence keyed by user id', async () => {
    const { transport, opts } = mk();
    await transport.open('abc', { userId: 'me', epoch: 4 }, handlers().h as never);
    assert.deepEqual(opts[0], ['room:abc', { config: { private: true, broadcast: { self: false, ack: false }, presence: { key: 'me' } } }]);
  });

  it('tracks presence with the epoch once subscribed, then reports "subscribed"', async () => {
    const { transport, ch } = mk();
    const { h, log } = handlers();
    await transport.open('abc', { userId: 'me', epoch: 4 }, h as never);
    ch.subscribeCb!('SUBSCRIBED');
    await new Promise((r) => setImmediate(r));
    assert.equal((ch.tracked as { e: number }).e, 4);
    assert.deepEqual(log.status, ['subscribed']);
  });

  it('delivers move/emote/control broadcasts and presence (latest epoch per user)', async () => {
    const { transport, ch } = mk();
    const { h, log } = handlers();
    await transport.open('abc', { userId: 'me', epoch: 1 }, h as never);
    ch.handlers['broadcast:move']!({ payload: { x: 1 } });
    ch.handlers['broadcast:emote']!({ payload: { a: 'wave' } });
    ch.handlers['broadcast:ctl']!({ payload: { type: 'room_closed' } });
    ch.handlers['presence:sync']!({ payload: null });
    assert.deepEqual([log.move.length, log.emote.length, log.control.length], [1, 1, 1]);
    assert.deepEqual(log.presence[0], [{ userId: 'u1', epoch: 5, joinedAt: 1 }, { userId: 'u2', epoch: 9, joinedAt: 2 }]);
  });

  it('sends only on a joined channel (never falls back to HTTP broadcast)', async () => {
    const { transport, ch } = mk();
    await transport.open('abc', { userId: 'me', epoch: 1 }, handlers().h as never);
    transport.sendMove({ v: 1, u: 'me', e: 1, s: 1, x: 0, z: 0, r: 0, m: 'i' });
    assert.equal(ch.sent.length, 1);
    ch.state = 'joining';
    transport.sendMove({ v: 1, u: 'me', e: 1, s: 2, x: 0, z: 0, r: 0, m: 'i' });
    transport.sendEmote({ v: 1, u: 'me', e: 1, s: 1, a: 'wave' });
    assert.equal(ch.sent.length, 1);
  });

  it('removes the channel on error/timeout so the engine backoff stays in control; its own close is silent', async () => {
    const a = mk();
    const ha = handlers();
    await a.transport.open('abc', { userId: 'me', epoch: 1 }, ha.h as never);
    a.ch.subscribeCb!('CHANNEL_ERROR');
    assert.deepEqual(ha.log.status, ['error']);
    assert.equal(a.removed.length, 1);
    const b = mk();
    const hb = handlers();
    await b.transport.open('abc', { userId: 'me', epoch: 1 }, hb.h as never);
    await b.transport.close();
    b.ch.subscribeCb!('CLOSED');
    assert.deepEqual(hb.log.status, [], 'closing on purpose is not reported as a failure');
  });
});
