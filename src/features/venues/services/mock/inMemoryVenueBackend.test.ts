import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { testRuntime, user } from '../../engine/__tests__/helpers.ts';
import { PresenceTracker } from '../../engine/venue-presence/tracker.ts';
import { VenueRegistry } from '../../engine/venue-registry/registry.ts';
import { VENUE_TYPE_IDS, registerBuiltInVenues } from '../../engine/venue-types/index.ts';
import type { RoomChatPort } from '../../engine/venue-core/ports.ts';
import { DEMO_ROOMS } from './demoRooms.ts';
import { InMemoryVenueBackend } from './inMemoryVenueBackend.ts';

function setup(options: { chat?: RoomChatPort; seed?: boolean } = {}) {
  const runtime = testRuntime();
  const registry = new VenueRegistry();
  registerBuiltInVenues(registry);
  const presence = new PresenceTracker(runtime, { idleAfterMs: 1000, disconnectAfterMs: 3000 });
  const backend = new InMemoryVenueBackend({ registry, runtime, presence, chat: options.chat });
  if (options.seed) backend.seed(DEMO_ROOMS);
  return { backend, registry, runtime, presence };
}

const me = user('me');

describe('mock backend: data honesty', () => {
  it('tags every result as mock and every seeded participant as simulated', async () => {
    const { backend } = setup({ seed: true });
    assert.deepEqual(backend.dataSource, { source: 'mock', simulated: true });
    const rooms = await backend.listRooms();
    assert.equal(rooms.length, DEMO_ROOMS.length);
    for (const summary of rooms) {
      assert.equal(summary.dataSource.simulated, true);
      assert.equal(summary.simulatedCount, summary.participantCount, 'no real user is in a seeded room');
      assert.ok(summary.participantCount <= summary.capacity);
    }
    const view = await backend.getRoom(rooms[0]?.id as string);
    assert.equal(view?.dataSource.source, 'mock');
    assert.ok(view?.participants.every((p) => p.simulated));
  });

  it('seeds through the real engine rules (roles, phases, capacity)', async () => {
    const { backend } = setup({ seed: true });
    const wedding = (await backend.listRooms(VENUE_TYPE_IDS.wedding))[0];
    const view = await backend.getRoom(wedding?.id as string);
    assert.equal(view?.phase, 'ceremony');
    assert.equal(view?.roleCounts.partner, 2);
    assert.equal(view?.roleCounts.registrar, 1);
    const full = (await backend.listRooms(VENUE_TYPE_IDS.cafe)).find((r) => r.title === 'Study Cafe');
    assert.equal(full?.participantCount, full?.capacity);
  });

  it('computes availability from the seeded rooms', async () => {
    const { backend } = setup({ seed: true });
    const a = await backend.availability();
    assert.equal(a.get(VENUE_TYPE_IDS.stadium)?.openRooms, 0);
    assert.equal(a.get(VENUE_TYPE_IDS.stadium)?.status, 'available');
    assert.equal(a.get(VENUE_TYPE_IDS.concert)?.participantCount, 169);
    assert.equal(a.get(VENUE_TYPE_IDS.concert)?.simulatedCount, 169);
    assert.equal(a.get(VENUE_TYPE_IDS.nightclub)?.joinableRooms, 1, '"After Hours" is full');
    assert.equal(a.get(VENUE_TYPE_IDS.nightclub)?.status, 'busy');
  });
});

describe('mock backend: join and leave', () => {
  it('lets a user create, join and leave rooms; real and simulated counts stay separate', async () => {
    const { backend } = setup({ seed: true });
    const target = (await backend.listRooms(VENUE_TYPE_IDS.cafe)).find((r) => r.title === 'Morning Coffee Club');
    const before = target?.participantCount ?? 0;
    const joined = await backend.joinRoom(target?.id as string, me);
    assert.ok(joined.ok);
    assert.equal(joined.value.participantCount, before + 1);
    assert.equal(joined.value.simulatedCount, before, 'the real user is not counted as simulated');
    const left = await backend.leaveRoom(target?.id as string, me.userId);
    assert.ok(left.ok && left.value?.participantCount === before);
  });

  it('refuses a full room and unknown rooms with clear codes', async () => {
    const { backend } = setup({ seed: true });
    const full = (await backend.listRooms(VENUE_TYPE_IDS.cafe)).find((r) => r.title === 'Study Cafe');
    const r = await backend.joinRoom(full?.id as string, me);
    assert.equal(!r.ok && r.error.code, 'room-full');
    const missing = await backend.joinRoom('nope', me);
    assert.equal(!missing.ok && missing.error.code, 'room-not-found');
  });

  it('keeps a person in one venue room at a time', async () => {
    const { backend } = setup({ seed: true });
    const [a, b] = (await backend.listRooms(VENUE_TYPE_IDS.concert)) as [{ id: string }, { id: string }];
    await backend.joinRoom(a.id, me);
    await backend.joinRoom(b.id, me);
    assert.equal((await backend.getRoom(a.id))?.participants.some((p) => p.userId === me.userId), false);
    assert.equal((await backend.getRoom(b.id))?.participants.some((p) => p.userId === me.userId), true);
  });

  it('creates rooms with validated configuration and closes them when empty', async () => {
    const { backend } = setup();
    const bad = await backend.createRoom(VENUE_TYPE_IDS.cafe, me, { capacity: 500 });
    assert.equal(!bad.ok && bad.error.code, 'invalid-capacity');
    const created = await backend.createRoom(VENUE_TYPE_IDS.cafe, me, { title: 'My cafe', capacity: 6, settings: { ambience: 'jazz' } });
    assert.ok(created.ok);
    assert.equal(created.value.config.settings.ambience, 'jazz');
    assert.equal(created.value.hostId, me.userId);
    assert.equal(created.value.simulatedCount, 0);
    assert.equal((await backend.listRooms()).length, 1);
    const left = await backend.leaveRoom(created.value.id, me.userId);
    assert.ok(left.ok && left.value === null, 'the room closed with its last participant');
    assert.equal((await backend.listRooms()).length, 0);
  });

  it('rejects unknown and switched-off venues', async () => {
    const { backend, registry } = setup();
    const unknown = await backend.createRoom('ghost', me);
    assert.equal(!unknown.ok && unknown.error.code, 'unknown-venue');
    registry.setEnabled('cafe', false);
    const off = await backend.createRoom('cafe', me);
    assert.equal(!off.ok && off.error.code, 'venue-unavailable');
  });
});

describe('mock backend: commands and moderation', () => {
  it('runs roles, phases, zones, interactions and moderation through the room rules', async () => {
    const { backend } = setup();
    const host = user('reg');
    const room = await backend.createRoom(VENUE_TYPE_IDS.wedding, host);
    assert.ok(room.ok);
    const id = room.value.id;
    await backend.joinRoom(id, user('a'));
    await backend.joinRoom(id, user('b'));
    assert.ok((await backend.assignRole(id, 'reg', 'a', 'partner')).ok);
    assert.ok((await backend.assignRole(id, 'reg', 'b', 'partner')).ok);
    assert.ok((await backend.setPhase(id, 'reg', 'ceremony')).ok);
    assert.ok((await backend.moveToZone(id, 'a', 'ceremony-table')).ok);
    const ring = await backend.interact(id, 'a', 'exchange-rings');
    assert.ok(ring.ok);
    assert.equal((await backend.recentEvents(id)).at(-1)?.type, 'interaction');

    const denied = await backend.moderate(id, 'a', { type: 'kick', targetId: 'b' });
    assert.equal(!denied.ok && denied.error.code, 'permission-denied');
    assert.ok((await backend.moderate(id, 'reg', { type: 'mute', targetId: 'a' })).ok);
    const kicked = await backend.moderate(id, 'reg', { type: 'kick', targetId: 'b' });
    assert.ok(kicked.ok && kicked.value?.participantCount === 2);
    const closed = await backend.moderate(id, 'reg', { type: 'close' });
    assert.ok(closed.ok && closed.value === null);
    assert.equal(await backend.getRoom(id), null);
  });

  it('notifies subscribers after changes', async () => {
    const { backend } = setup();
    let calls = 0;
    const off = backend.subscribe(() => (calls += 1));
    const room = await backend.createRoom(VENUE_TYPE_IDS.cafe, me);
    assert.ok(room.ok && calls > 0);
    const before = calls;
    off();
    await backend.joinRoom(room.ok ? room.value.id : '', user('x'));
    assert.equal(calls, before);
  });
});

describe('mock backend: presence', () => {
  it('removes real users whose heartbeats stop, but never simulated ones', async () => {
    const { backend, runtime } = setup({ seed: true });
    const target = (await backend.listRooms(VENUE_TYPE_IDS.cafe)).find((r) => r.title === 'Morning Coffee Club');
    await backend.joinRoom(target?.id as string, me);
    runtime.advance(1500);
    await backend.heartbeat(target?.id as string, me.userId);
    runtime.advance(2500);
    assert.equal((await backend.getRoom(target?.id as string))?.participants.some((p) => p.userId === me.userId), true, 'heartbeat kept them');
    runtime.advance(3500);
    const view = await backend.getRoom(target?.id as string);
    assert.equal(view?.participants.some((p) => p.userId === me.userId), false, 'silence disconnected them');
    assert.equal(view?.participantCount, 5, 'simulated participants stay');
  });
});

describe('mock backend: chat integration (no duplicated chat system)', () => {
  it('asks the chat port for a channel and stores only its reference', async () => {
    const asked: string[] = [];
    const chat: RoomChatPort = {
      ensureRoomChannel: async (roomId, title) => {
        asked.push(`${roomId}|${title}`);
        return { provider: 'chat-module', channelId: `mock:venue-room:${roomId}` };
      },
    };
    const { backend } = setup({ chat });
    const room = await backend.createRoom(VENUE_TYPE_IDS.cafe, me, { title: 'Chatty' });
    assert.ok(room.ok);
    assert.deepEqual(room.value.chatChannel, { provider: 'chat-module', channelId: `mock:venue-room:${room.value.id}` });
    assert.equal(asked.length, 1);
    assert.match(asked[0] ?? '', /\|Chatty$/);
  });

  it('still works when the chat module is unavailable', async () => {
    const chat: RoomChatPort = { ensureRoomChannel: async () => { throw new Error('chat disabled'); } };
    const { backend } = setup({ chat });
    const room = await backend.createRoom(VENUE_TYPE_IDS.cafe, me);
    assert.ok(room.ok);
    assert.equal(room.value.chatChannel, null);
  });
});
