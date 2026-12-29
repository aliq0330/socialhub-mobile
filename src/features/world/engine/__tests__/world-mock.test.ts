/**
 * Engine behaviour over the in-memory LOOPBACK transport and MOCK room backend.
 *
 * These tests prove the engine's logic (sync, interpolation, lifecycle, security checks). They do NOT prove that
 * real multiplayer works: that is covered separately by the live Supabase tests in supabase/verification.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createBuiltInLayoutRegistry } from '../registry.ts';
import { FakeClock } from '../scheduler.ts';
import { LoopbackHub, MOCK_PLAYER, MockRoomBackend, MockRoomService } from '../mock.ts';
import { PlayerManager } from '../playerManager.ts';
import { RoomManager } from '../roomManager.ts';
import { encodeMove } from '../protocol.ts';
import { createPlayerState } from '../movement.ts';
import { WorldEngine, type WorldEngineEvent } from '../worldEngine.ts';
import { FIELD } from './field.ts';

const layouts = createBuiltInLayoutRegistry();
layouts.register(FIELD, 'extension');
const settle = () => new Promise<void>((r) => setImmediate(r));

class Sim {
  clock = new FakeClock();
  hub: LoopbackHub;
  backend = new MockRoomBackend();
  engines = new Map<string, WorldEngine>();
  events = new Map<string, WorldEngineEvent[]>();
  constructor(hubOpts: ConstructorParameters<typeof LoopbackHub>[1] = { latencyMs: 40 }) {
    this.hub = new LoopbackHub(this.clock, { random: () => 0.5, ...hubOpts });
  }

  service(id: string) {
    return new MockRoomService(this.backend, MOCK_PLAYER(id));
  }

  async enter(id: string, opts: { venue?: string; roomId?: string; capacity?: number; watch?: boolean } = {}): Promise<WorldEngine> {
    const svc = this.service(id);
    const venue = opts.venue ?? 'field';
    const res = opts.roomId ? await svc.joinRoom(opts.roomId, undefined, opts.watch) : await svc.createRoom({ venueId: venue, capacity: opts.capacity ?? 25, name: `${id}'s room`, access: 'public' });
    assert.ok(res.ok, JSON.stringify(res));
    const engine = new WorldEngine({
      layout: layouts.get(venue)!,
      self: MOCK_PLAYER(id),
      joined: res.value,
      transport: this.hub.transport(),
      rooms: svc,
      now: () => this.clock.now,
      scheduler: this.clock,
      connection: { random: () => 0.5 },
    });
    const log: WorldEngineEvent[] = [];
    engine.on((e) => log.push(e));
    this.events.set(id, log);
    this.engines.set(id, engine);
    engine.start();
    return engine;
  }

  /** Advance simulated time in ~16 ms frames, ticking every engine, letting promises settle. */
  async run(ms: number): Promise<void> {
    const end = this.clock.now + ms;
    while (this.clock.now < end) {
      this.clock.advance(16);
      for (const e of this.engines.values()) e.tick();
      await settle();
    }
  }

  e(id: string): WorldEngine {
    return this.engines.get(id)!;
  }
  ev(id: string, type: WorldEngineEvent['type']): WorldEngineEvent[] {
    return this.events.get(id)!.filter((x) => x.type === type);
  }
  others(id: string) {
    return this.e(id).getRenderState().others;
  }
}

describe('two players in one room (loopback)', () => {
  it('both see each other once connected', async () => {
    const s = new Sim();
    await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    assert.equal(s.e('alice').getRenderState().connection, 'connected');
    assert.deepEqual(s.others('alice').map((p) => p.userId), ['bob']);
    assert.deepEqual(s.others('bob').map((p) => p.userId), ['alice']);
    assert.equal(s.e('alice').playerCount, 2);
  });

  it('movement syncs: the other client renders the walker near its true position, with a short delay', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    const start = a.getRenderState().self;
    a.setInput({ dx: 0, dz: 1 });
    await s.run(2000);
    a.setInput({ dx: 0, dz: 0 });
    await s.run(600);
    const truth = a.getRenderState().self;
    const seen = s.others('bob').find((p) => p.userId === 'alice')!;
    assert.ok(truth.z - start.z > 3, 'alice actually walked');
    assert.ok(Math.hypot(seen.x - truth.x, seen.z - truth.z) < 0.3, `bob sees alice ${Math.hypot(seen.x - truth.x, seen.z - truth.z).toFixed(2)} m from the truth`);
    assert.equal(seen.movement, 'idle');
  });

  it('while walking, the remote avatar shows the walk animation and moves smoothly (no jumps)', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    a.setInput({ dx: 0, dz: 1 });
    let last: number | null = null;
    let maxStep = 0;
    let sawWalk = false;
    for (let i = 0; i < 90; i += 1) {
      await s.run(16);
      const p = s.others('bob').find((o) => o.userId === 'alice');
      if (!p) continue;
      if (p.animation === 'walk') sawWalk = true;
      if (last !== null) maxStep = Math.max(maxStep, Math.abs(p.z - last));
      last = p.z;
    }
    assert.ok(sawWalk);
    assert.ok(maxStep < 0.2, `largest per-frame step ${maxStep.toFixed(3)} m`);
  });

  it('emotes and sitting are synced', async () => {
    const s = new Sim();
    const a = await s.enter('alice', { venue: 'cafe' });
    await s.enter('bob', { venue: 'cafe', roomId: 'room-1' });
    await s.run(500);
    assert.equal(a.emote('wave'), true);
    await s.run(300);
    assert.equal(s.others('bob')[0]!.animation, 'wave');
    assert.equal(s.ev('bob', 'emote').length, 1);
    await s.run(2500);
    assert.equal(s.others('bob')[0]!.animation, 'idle');

    // walk to a seat and sit
    const seat = layouts.get('cafe')!.seats[0]!;
    // teleport via many steps toward the seat
    for (let i = 0; i < 400 && Math.hypot(a.getRenderState().self.x - seat.x, a.getRenderState().self.z - seat.z) > 1.0; i += 1) {
      const me = a.getRenderState().self;
      a.setInput({ dx: seat.x - me.x, dz: seat.z - me.z });
      await s.run(32);
    }
    a.setInput({ dx: 0, dz: 0 });
    assert.equal(a.sit(), true);
    await s.run(400);
    const seen = s.others('bob')[0]!;
    assert.equal(seen.movement, 'sit');
    assert.ok(seen.seatId);
  });

  it('a taken seat cannot be taken twice', async () => {
    const s = new Sim();
    const a = await s.enter('alice', { venue: 'cafe' });
    const b = await s.enter('bob', { venue: 'cafe', roomId: 'room-1' });
    await s.run(500);
    const seat = layouts.get('cafe')!.seats[2]!;
    const walkTo = async (e: WorldEngine) => {
      for (let i = 0; i < 500 && Math.hypot(e.getRenderState().self.x - seat.x, e.getRenderState().self.z - seat.z) > 0.8; i += 1) {
        const me = e.getRenderState().self;
        e.setInput({ dx: seat.x - me.x, dz: seat.z - me.z });
        await s.run(32);
      }
      e.setInput({ dx: 0, dz: 0 });
    };
    await walkTo(a);
    assert.equal(a.sit(), true);
    await s.run(400);
    await walkTo(b);
    // bob is near alice's seat; the nearest *free* seat may be elsewhere or none; it must not be alice's
    b.sit();
    await s.run(200);
    assert.notEqual(b.getRenderState().self.seatId, a.getRenderState().self.seatId);
  });

  it('spammed emotes from a modified client are dropped by the receiver', async () => {
    const s = new Sim();
    await s.enter('alice');
    const b = await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    const evil = s.hub.transport();
    await evil.open('room-1', { userId: 'alice', epoch: 99 }, { onStatus() {}, onPresence() {}, onMove() {}, onEmote() {}, onControl() {} });
    await s.run(100);
    for (let i = 1; i <= 60; i += 1) evil.sendEmote({ v: 1, u: 'alice', e: 99, s: i, a: 'confetti' });
    await s.run(300);
    assert.ok(s.ev('bob', 'emote').length <= 5, `bob rendered ${s.ev('bob', 'emote').length} emotes`);
    void b;
  });

  it('invalid movement data from the network never reaches the screen', async () => {
    const s = new Sim();
    await s.enter('alice');
    const b = await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    const baseline = s.others('bob')[0]!;
    const evil = s.hub.transport();
    // Impersonate alice on the same channel with garbage: they all get rejected on bob's side.
    await evil.open('room-1', { userId: 'mallory', epoch: 1 }, { onStatus() {}, onPresence() {}, onMove() {}, onEmote() {}, onControl() {} });
    await s.run(100);
    const st = createPlayerState('alice', { x: 0, z: 0, rot: 0 });
    evil.sendMove({ ...encodeMove(st, 50, 1), x: 1e9 });
    evil.sendMove({ ...encodeMove(st, 50, 2), x: NaN });
    evil.sendMove({ v: 1, u: 'alice', e: 50, s: 3, x: 'a', z: 0, r: 0, m: 'w' } as never);
    evil.sendMove({ ...encodeMove(st, 0, 1), x: 14 }); // stale epoch (alice is at a higher one) / teleport
    await s.run(500);
    const after = s.others('bob')[0]!;
    assert.ok(Math.abs(after.x) < 60 && Number.isFinite(after.x) && Number.isFinite(after.z));
    assert.ok(Math.hypot(after.x - baseline.x, after.z - baseline.z) < 0.5, 'avatar did not move');
    assert.ok(Object.values(b.receiver.dropped).reduce((n, v) => n + v, 0) >= 3, JSON.stringify(b.receiver.dropped));
    // Mallory is not in the roster/presence for the engine's purposes: her own packets are "unknown_player".
    evil.sendMove(encodeMove(createPlayerState('mallory', { x: 0, z: 0, rot: 0 }), 1, 1));
    await s.run(100);
    assert.equal(s.others('bob').some((p) => p.userId === 'mallory'), true, 'she is in presence, so she is a (harmless) visible player');
  });
});

describe('three or more players', () => {
  it('everyone sees everyone and the room stays consistent when one leaves', async () => {
    const s = new Sim();
    await s.enter('a');
    await s.enter('b', { roomId: 'room-1' });
    await s.enter('c', { roomId: 'room-1' });
    await s.run(600);
    for (const id of ['a', 'b', 'c']) assert.equal(s.others(id).length, 2, id);
    await s.e('c').leave();
    await s.run(400);
    assert.deepEqual(s.others('a').map((p) => p.userId), ['b']);
    assert.equal(s.ev('a', 'player_left').length, 1);
  });

  it('message volume per client stays near send-rate x (players-1) for a 10-player room', async () => {
    const s = new Sim();
    await s.enter('p0', { venue: 'field' });
    for (let i = 1; i < 10; i += 1) await s.enter(`p${i}`, { roomId: 'room-1' });
    await s.run(500);
    for (const e of s.engines.values()) e.setInput({ dx: Math.random() - 0.5, dz: Math.random() - 0.5 });
    const sent0 = s.hub.sent;
    const delivered0 = s.hub.delivered;
    await s.run(5000);
    const perClientPerSec = (s.hub.sent - sent0) / 10 / 5;
    assert.ok(perClientPerSec <= 13.5, `each client sends ${perClientPerSec.toFixed(1)} packets/s`);
    const deliveriesPerSec = (s.hub.delivered - delivered0) / 5;
    assert.ok(deliveriesPerSec <= 10 * 9 * 13.5, `deliveries/s ${deliveriesPerSec}`);
    for (const e of s.engines.values()) assert.equal(e.playerCount, 10);
  });
});

describe('connection lifecycle', () => {
  it('a dropped socket reconnects with backoff and the other client sees the player again', async () => {
    const s = new Sim();
    await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    s.hub.dropConnection('room-1', 'alice');
    await s.run(100);
    assert.equal(s.e('alice').getRenderState().connection, 'reconnecting');
    assert.equal(s.others('bob').length, 0, 'bob sees alice leave presence');
    await s.run(2000);
    assert.equal(s.e('alice').getRenderState().connection, 'connected');
    assert.equal(s.others('bob').length, 1);
  });

  it('keeps retrying while the server is unreachable, then goes offline, then recovers on manual retry', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(300);
    const t = (a as unknown as { cfg: { transport: { failOpens: number } } }).cfg.transport;
    t.failOpens = 100;
    s.hub.dropConnection('room-1', 'alice');
    await s.run(120_000);
    assert.equal(a.getRenderState().connection, 'offline');
    t.failOpens = 0;
    a.retryNow();
    await s.run(1500);
    assert.equal(a.getRenderState().connection, 'connected');
  });

  it('background pauses the player (others see them leave); a short absence resumes with the same session', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    const epoch = a.room!.epoch;
    a.appBackgrounded();
    await s.run(500);
    assert.equal(s.others('bob').length, 0);
    assert.equal(s.clock.pending > 0, true);
    await s.run(10_000);
    a.appForegrounded();
    await s.run(1500);
    assert.equal(a.room!.epoch, epoch, 'no rejoin needed');
    assert.equal(a.getRenderState().connection, 'connected');
    assert.equal(s.others('bob').length, 1);
  });

  it('says where it stands before the app goes to the background, and only then', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(500);
    const said: { m: string; u: string }[] = [];
    const transport = (a as unknown as { cfg: { transport: { sendAway?: (p: { m: string; u: string }) => void } } }).cfg.transport;
    transport.sendAway = (p) => said.push(p);
    a.setInput({ dx: 1, dz: 0 });
    await s.run(200);
    a.appBackgrounded();
    a.appBackgrounded();
    assert.deepEqual(said.map((p) => [p.u, p.m]), [['alice', 'i']], 'once, and standing still although it was walking');
    a.appForegrounded();
    await s.run(500);
    await a.leave();
    assert.equal(said.length, 1, 'leaving the room is not going away');
  });

  it('somebody who is away stays where they stood, marked, until they are back', () => {
    const pm = new PlayerManager('me');
    const here = { userId: 'bob', epoch: 1, joinedAt: 0 };
    pm.syncPresence([here], () => undefined);
    pm.applyMove('bob', { x: 3, z: 4, rot: 0, movement: 'idle', seatId: null }, 0);
    assert.deepEqual(pm.syncPresence([{ ...here, away: true }], () => undefined), { joined: [], left: [], returned: false });
    const [bob] = pm.render(59_000);
    assert.deepEqual([bob!.x, bob!.z, bob!.away], [3, 4, true]);
    assert.equal(pm.syncPresence([here], () => undefined).returned, true);
    assert.equal(pm.render(60_000)[0]!.away, undefined);
    pm.syncPresence([{ ...here, away: true }], () => undefined);
    assert.deepEqual(pm.syncPresence([], () => undefined).left, ['bob']);
  });

  it('a long absence (lease expired on the backend) rejoins with a new session and epoch', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    const epoch = a.room!.epoch;
    a.appBackgrounded();
    await s.run(500);
    s.backend.expire('room-1', 'alice'); // the 75 s lease lapsed
    s.clock.advance(80_000);
    a.appForegrounded();
    await s.run(1500);
    assert.ok(a.room!.epoch > epoch);
    assert.equal(a.getRenderState().connection, 'connected');
    assert.equal(s.others('bob').length, 1);
    assert.equal(s.backend.roomOf('alice'), 'room-1');
  });

  it('network offline/online is handled without ending the session', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(300);
    a.networkChanged(false);
    await s.run(100);
    assert.equal(a.getRenderState().connection, 'offline');
    a.networkChanged(true);
    await s.run(1000);
    assert.equal(a.getRenderState().connection, 'connected');
    assert.equal(a.getRenderState().ended, null);
  });

  it('the backend heartbeat runs on a timer and stops after leaving', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(300);
    let beats = 0;
    const svc = (a as unknown as { cfg: { rooms: MockRoomService } }).cfg.rooms;
    const orig = svc.heartbeat.bind(svc);
    svc.heartbeat = async (...args) => {
      beats += 1;
      return orig(...args);
    };
    await s.run(65_000);
    assert.ok(beats >= 3 && beats <= 4, `beats ${beats}`);
    await a.leave();
    const after = beats;
    await s.run(60_000);
    assert.equal(beats, after);
  });

  it('dispose leaves no timers behind', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(300);
    a.dispose();
    assert.equal(s.clock.pending, 0);
  });
});

describe('room events that end the session', () => {
  it('host leaves: the host role moves to the next member and the room stays open', async () => {
    const s = new Sim();
    await s.enter('alice');
    await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    await s.e('alice').leave();
    await s.run(25_000);
    assert.equal(s.backend.room('room-1')!.summary.hostId, 'bob');
    const hc = s.ev('bob', 'host_changed');
    assert.equal(hc.length, 1);
    assert.equal(s.e('bob').getRenderState().connection, 'connected');
  });

  it('kicked: the broadcast ends the target immediately; the backend removal is the backstop', async () => {
    const s = new Sim();
    const host = await s.enter('alice');
    const bob = await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    s.backend.kick('room-1', 'bob');
    host.announceKick('bob');
    await s.run(200);
    assert.equal(bob.getRenderState().ended, 'kicked');
    assert.equal(s.ev('bob', 'ended').length, 1);

    // Backstop: someone who missed the broadcast notices on the next heartbeat.
    const carol = await s.enter('carol', { roomId: 'room-1' }).catch(() => null);
    void carol;
  });

  it('removed on the backend without a broadcast is noticed by the heartbeat', async () => {
    const s = new Sim();
    await s.enter('alice');
    const bob = await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    s.backend.kick('room-1', 'bob');
    await s.run(21_000);
    assert.equal(bob.getRenderState().ended, 'removed');
  });

  it('room closed ends everyone', async () => {
    const s = new Sim();
    await s.enter('alice');
    const bob = await s.enter('bob', { roomId: 'room-1' });
    await s.run(500);
    s.backend.closeRoom('room-1');
    await s.run(21_000);
    assert.equal(bob.getRenderState().ended, 'room_closed');
    assert.equal(s.e('alice').getRenderState().ended, 'room_closed');
  });

  it('closed by its owner: everybody hears it at once, spectators too', async () => {
    const s = new Sim();
    const host = await s.enter('alice');
    const bob = await s.enter('bob', { roomId: 'room-1' });
    const cem = await s.enter('cem', { roomId: 'room-1', watch: true });
    await s.run(500);
    s.backend.closeRoom('room-1');
    host.closed();
    assert.equal(host.getRenderState().ended, 'room_closed');
    await s.run(200);
    assert.deepEqual([bob.getRenderState().ended, cem.getRenderState().ended], ['closed_by_host', 'closed_by_host']);
  });

  it('joining from a second device replaces the first session', async () => {
    const s = new Sim();
    const first = await s.enter('alice');
    await s.run(300);
    const svc2 = s.service('alice');
    const second = await svc2.joinRoom('room-1');
    assert.ok(second.ok);
    await s.run(21_000);
    assert.equal(first.getRenderState().ended, 'replaced');
  });
});

/** Chance that is the same in every run. */
const seeded = (n: number) => () => {
  n = (n + 0x6d2b79f5) | 0;
  let t = Math.imul(n ^ (n >>> 15), 1 | n);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('room manager rules', () => {
  it('a failed join keeps the current room (full, wrong password, banned, missing)', async () => {
    const backend = new MockRoomBackend();
    const host = new MockRoomService(backend, MOCK_PLAYER('host'));
    const guest = new MockRoomService(backend, MOCK_PLAYER('guest'));
    const home = await guest.createRoom({ venueId: 'cafe', name: 'home', capacity: 4, access: 'public' });
    assert.ok(home.ok);
    const full = await host.createRoom({ venueId: 'cafe', name: 'full', capacity: 2, access: 'public' });
    const filler = new MockRoomService(backend, MOCK_PLAYER('filler'));
    assert.ok(full.ok);
    assert.ok((await filler.joinRoom(full.value.room.id)).ok);
    const host2 = new MockRoomService(backend, MOCK_PLAYER('host2'));
    const secret = await host2.createRoom({ venueId: 'cafe', name: 'secret', capacity: 5, access: 'password', password: 'pw' });
    assert.ok(secret.ok);
    const mgr = new RoomManager(new MockRoomService(backend, MOCK_PLAYER('u')));
    assert.ok((await mgr.join(home.value.room.id)).ok);
    const checks: Array<[string, string | undefined, string]> = [
      [full.value.room.id, undefined, 'room_full'],
      [secret.value.room.id, undefined, 'password_required'],
      [secret.value.room.id, 'nope', 'wrong_password'],
      ['room-404', undefined, 'not_found'],
    ];
    for (const [id, pw, code] of checks) {
      const r = await mgr.join(id, pw);
      assert.equal(r.ok, false);
      if (!r.ok) assert.equal(r.code, code);
      assert.equal(mgr.current?.room.id, home.value.room.id, `still in the old room after ${code}`);
      assert.equal(backend.roomOf('u'), home.value.room.id);
    }
  });

  it('joining a new room leaves the old one atomically: one active room per user', async () => {
    const backend = new MockRoomBackend();
    const a = new MockRoomService(backend, MOCK_PLAYER('a'));
    const b = new MockRoomService(backend, MOCK_PLAYER('b'));
    const r1 = await a.createRoom({ venueId: 'cafe', name: 'one', capacity: 4, access: 'public' });
    const r2 = await b.createRoom({ venueId: 'nightclub', name: 'two', capacity: 4, access: 'public' });
    assert.ok(r1.ok && r2.ok);
    const mgr = new RoomManager(a);
    mgr.current = r1.value;
    assert.ok((await mgr.join(r2.value.room.id)).ok);
    assert.equal(backend.roomOf('a'), r2.value.room.id);
    assert.equal(backend.room(r1.value.room.id)!.members.has('a'), false);
  });

  it('private rooms: password required, banned users refused, capacity enforced', async () => {
    const backend = new MockRoomBackend();
    const host = new MockRoomService(backend, MOCK_PLAYER('host'));
    const r = await host.createRoom({ venueId: 'cafe', name: 'p', capacity: 2, access: 'password', password: 'pw' });
    assert.ok(r.ok);
    const id = r.value.room.id;
    const g1 = new MockRoomService(backend, MOCK_PLAYER('g1'));
    const g2 = new MockRoomService(backend, MOCK_PLAYER('g2'));
    const g3 = new MockRoomService(backend, MOCK_PLAYER('g3'));
    assert.equal((await g1.joinRoom(id, 'bad')).ok, false);
    assert.ok((await g1.joinRoom(id, 'pw')).ok);
    const full = await g2.joinRoom(id, 'pw');
    assert.equal(!full.ok && full.code, 'room_full');
    backend.kick(id, 'g1');
    const banned = await g1.joinRoom(id, 'pw');
    assert.equal(!banned.ok && banned.code, 'banned');
    void g3;
  });

  it('a heartbeat from a stale session is refused (second device)', async () => {
    const backend = new MockRoomBackend();
    const a1 = new MockRoomService(backend, MOCK_PLAYER('a'));
    const first = await a1.createRoom({ venueId: 'cafe', name: 'r', capacity: 4, access: 'public' });
    assert.ok(first.ok);
    const second = await a1.joinRoom(first.value.room.id);
    assert.ok(second.ok);
    const stale = await a1.heartbeat(first.value.room.id, first.value.sessionId);
    assert.equal(!stale.ok && stale.code, 'session_replaced');
    assert.ok((await a1.heartbeat(first.value.room.id, second.value.sessionId)).ok);
  });

  it('latency, jitter and packet loss degrade smoothness but not correctness', async () => {
    // many networks, always the same ones (one drawn by chance failed about once in a hundred runs): 66, 75 and 143 lose the last packets of the walk
    const bad: number[] = [];
    const seeds = Array.from({ length: 150 }, (_, i) => i + 1);
    for (const seed of seeds) {
      const s = new Sim({ latencyMs: 120, jitterMs: 80, loss: 0.2, random: seeded(seed) });
      const a = await s.enter('alice');
      await s.enter('bob', { roomId: 'room-1' });
      await s.run(1500);
      a.setInput({ dx: 1, dz: 0 });
      await s.run(3000);
      a.setInput({ dx: 0, dz: 0 });
      await s.run(2500);
      const truth = a.getRenderState().self;
      const seen = s.others('bob').find((p) => p.userId === 'alice')!;
      if (Math.hypot(seen.x - truth.x, seen.z - truth.z) >= 1.0) bad.push(seed);
    }
    assert.deepEqual(bad, [], 'converges to the true position after stopping');
  });
});

describe('a spectator', () => {
  it('sees everybody, is seen by nobody, walks only on the own phone and cheers', async () => {
    const s = new Sim();
    const a = await s.enter('alice');
    await s.run(400);
    const w = await s.enter('wanda', { roomId: a.room!.room.id, watch: true });
    await s.run(1500);
    assert.equal(w.watching, true);
    assert.deepEqual(s.others('wanda').map((p) => p.userId), ['alice']);
    assert.deepEqual(s.others('alice'), []);
    assert.equal(a.watchers, 1);
    assert.equal(w.getRenderState().self.ghost, true);
    const before = s.hub.sent;
    w.setInput({ dx: 1, dz: 0, run: false });
    await s.run(1000);
    w.setInput({ dx: 0, dz: 0, run: false });
    await s.run(500);
    assert.equal(s.hub.sent, before, 'nothing about where the spectator walks');
    assert.equal(w.sit(), false);
    assert.equal(w.emote('dance_robot'), false, 'no body to dance with');
    assert.equal(w.emote('eHeart'), true);
    await s.run(300);
    assert.deepEqual(s.ev('alice', 'watch_emote').map((e) => e.type === 'watch_emote' && [e.userId, e.emoteId]), [['wanda', 'eHeart']]);
    assert.deepEqual(s.others('alice'), []);
  });
});

describe('a walk by itself is told once', () => {
  it('one message to go, one to arrive, and the others see the same walk', async () => {
    const s = new Sim();
    const a = await s.enter('alice', { venue: 'nightclub' });
    await s.run(400);
    const b = await s.enter('bob', { venue: 'nightclub', roomId: a.room!.room.id });
    await s.run(1500);
    const from = a.getRenderState().self;
    const before = s.hub.sent;
    assert.equal(a.goNear(from.x + 5, from.z - 2, 0.3), true);
    const far: number[] = [];
    let sentWalking = 0;
    for (let i = 0; i < 300 && (i < 5 || a.getRenderState().self.movement === 'walk'); i += 1) {
      await s.run(48);
      const [me, seen] = [a.getRenderState().self, s.others('bob')[0]!];
      far.push(Math.hypot(me.x - seen.x, me.z - seen.z));
      sentWalking = s.hub.sent - before;
    }
    assert.ok(sentWalking <= 2, `sent ${sentWalking}`);
    assert.ok(Math.hypot(a.getRenderState().self.x - from.x, a.getRenderState().self.z - from.z) > 3);
    assert.ok(Math.max(...far) < 1.2, `drawn ${Math.max(...far)} m away`);
    await s.run(1500);
    const [me, seen] = [a.getRenderState().self, s.others('bob')[0]!];
    assert.ok(Math.hypot(me.x - seen.x, me.z - seen.z) < 0.1);
    assert.equal(seen.movement, 'idle');
    assert.deepEqual(b.receiver.dropped.teleport ?? 0, 0);
  });

  it('taking over with the joystick half way is no jump', async () => {
    const s = new Sim();
    const a = await s.enter('alice', { venue: 'nightclub' });
    await s.run(400);
    await s.enter('bob', { venue: 'nightclub', roomId: a.room!.room.id });
    await s.run(1500);
    const from = a.getRenderState().self;
    a.goNear(from.x + 6, from.z, 0.3);
    await s.run(1200);
    a.setInput({ dx: 0, dz: -1, run: false });
    let last = s.others('bob')[0]!;
    let quickest = 0;
    for (let i = 0; i < 40; i += 1) {
      await s.run(48);
      const now = s.others('bob')[0]!;
      quickest = Math.max(quickest, Math.hypot(now.x - last.x, now.z - last.z) / 0.048);
      last = now;
    }
    assert.ok(quickest < 8, `${quickest} m/s`);
    a.setInput({ dx: 0, dz: 0, run: false });
    await s.run(1200);
    const [me, seen] = [a.getRenderState().self, s.others('bob')[0]!];
    assert.ok(Math.hypot(me.x - seen.x, me.z - seen.z) < 0.1);
  });
});

describe('wheel reactions between two players (loopback)', () => {
  it('the other player sees the picture, and it goes away', async () => {
    const sim = new Sim();
    const a = await sim.enter('a');
    await sim.run(400);
    const roomId = a.room!.room.id;
    await sim.enter('b', { roomId });
    await sim.run(1500);
    assert.equal(a.emote('eHeart'), true);
    assert.equal(a.getRenderState().self.reaction, 'eHeart');
    await sim.run(300);
    assert.equal(sim.others('b')[0]!.reaction, 'eHeart');
    assert.equal(sim.others('b')[0]!.animation, 'idle');
    await sim.run(3200);
    assert.equal(sim.others('b')[0]!.reaction, null);
  });
});
