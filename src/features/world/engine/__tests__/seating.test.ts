import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable } from '../layout.ts';
import { LoopbackHub, MOCK_PLAYER, MockRoomBackend, MockRoomService } from '../mock.ts';
import { createPlayerState, sitAt, sitDown, standUp } from '../movement.ts';
import { findPath } from '../pathfinding.ts';
import { createBuiltInLayoutRegistry } from '../registry.ts';
import { FakeClock } from '../scheduler.ts';
import { canUseSeat, seatRoleOf, seatStates } from '../seating.ts';
import { WorldEngine, type WorldEngineEvent } from '../worldEngine.ts';

const layout = createBuiltInLayoutRegistry().get('wedding-registry-office')!;
const GUEST = { isHost: false, isModerator: false };
const HOST = { isHost: true, isModerator: false };
const MOD = { isHost: false, isModerator: true };
const settle = () => new Promise<void>((r) => setImmediate(r));

describe('seat roles', () => {
  it('the five ceremony seats carry a role, the thirty guest seats are guest seats', () => {
    const roles = layout.seats.map((s) => seatRoleOf(s));
    assert.equal(roles.filter((r) => r === 'guest').length, 30);
    assert.deepEqual(roles.filter((r) => r !== 'guest').sort(), ['partner', 'partner', 'registrar', 'witness', 'witness']);
  });

  it('guests may take guest seats only; the host and moderators may take every seat', () => {
    for (const seat of layout.seats) {
      const ceremony = seatRoleOf(seat) !== 'guest';
      assert.equal(canUseSeat(seat, GUEST), !ceremony, seat.id);
      assert.equal(canUseSeat(seat, HOST), true, seat.id);
      assert.equal(canUseSeat(seat, MOD), true, seat.id);
      assert.equal(canUseSeat(seat, null), true, 'no rules without a person');
    }
  });

  it('sitDown skips a reserved seat for a guest and takes the next free one (or none)', () => {
    const partner = layout.seats.find((s) => s.id === 'partner-1')!;
    const near = createPlayerState('g', { x: partner.x, z: partner.z + 0.5, rot: 0 });
    assert.equal(sitDown(layout, near, new Set(), GUEST)?.seat.id !== 'partner-1', true);
    assert.equal(sitDown(layout, near, new Set(), HOST)?.seat.id, 'partner-1');
    const registrar = layout.seats.find((s) => s.id === 'registrar')!;
    const behind = createPlayerState('g', { x: registrar.x, z: registrar.z - 0.5, rot: 0 });
    assert.equal(sitDown(layout, behind, new Set(), GUEST), null, 'nothing else is within reach of the registrar chair');
    assert.equal(sitDown(layout, behind, new Set(), MOD)?.seat.id, 'registrar');
  });

  it('sitAt names its reasons: unknown, taken, reserved, too far, already sitting', () => {
    const seat = layout.seats.find((s) => s.id === 'guest-3-1')!;
    const at = createPlayerState('g', { x: seat.x, z: seat.z - 0.3, rot: 0 });
    assert.deepEqual(sitAt(layout, at, 'nope', new Set(), GUEST), { ok: false, reason: 'unknown' });
    assert.deepEqual(sitAt(layout, at, seat.id, new Set([seat.id]), GUEST), { ok: false, reason: 'taken' });
    assert.deepEqual(sitAt(layout, at, 'partner-1', new Set(), GUEST), { ok: false, reason: 'reserved' });
    assert.deepEqual(sitAt(layout, createPlayerState('g', { x: 0, z: -9, rot: 0 }), seat.id, new Set(), GUEST), { ok: false, reason: 'too_far' });
    const ok = sitAt(layout, at, seat.id, new Set(), GUEST);
    assert.ok(ok.ok);
    if (ok.ok) {
      assert.equal(ok.state.movement, 'sit');
      assert.equal(ok.state.seatId, seat.id);
      assert.deepEqual(sitAt(layout, ok.state, seat.id, new Set(), GUEST), { ok: false, reason: 'sitting' });
      assert.equal(standUp(layout, ok.state).movement, 'idle');
    }
  });

  it('seatStates tells free, taken, reserved and yours apart', () => {
    const states = new Map(seatStates(layout, new Set(['guest-1-1']), 'guest-1-2', GUEST).map((s) => [s.id, s.status]));
    assert.equal(states.get('guest-1-1'), 'taken');
    assert.equal(states.get('guest-1-2'), 'yours');
    assert.equal(states.get('guest-1-3'), 'free');
    assert.equal(states.get('registrar'), 'reserved');
    assert.equal(new Map(seatStates(layout, new Set(), null, HOST).map((s) => [s.id, s.status])).get('registrar'), 'free');
  });
});

describe('path finding', () => {
  const entrance = layout.spawnPoints[0]!;

  it('reaches every seat from the entrance along a walkable way, and every leg is a free straight line', () => {
    for (const seat of layout.seats) {
      const path = findPath(layout, entrance, seat);
      assert.ok(path, `a way to ${seat.id}`);
      let from = { x: entrance.x, z: entrance.z };
      for (const wp of path!) {
        assert.ok(isWalkable(layout, wp.x, wp.z), `${seat.id}: waypoint is walkable`);
        const n = Math.ceil(Math.hypot(wp.x - from.x, wp.z - from.z) / 0.1);
        for (let i = 1; i <= n; i += 1) assert.ok(isWalkable(layout, from.x + ((wp.x - from.x) * i) / n, from.z + ((wp.z - from.z) * i) / n), `${seat.id}: leg is free`);
        from = wp;
      }
      assert.deepEqual(path![path!.length - 1], { x: seat.x, z: seat.z });
    }
  });

  it('goes around the registrar desk to a witness seat, over a side ramp of the dais', () => {
    const path = findPath(layout, { x: 0, z: 7, rot: 0 } as never, layout.seats.find((s) => s.id === 'witness-1')!)!;
    assert.ok(path.length >= 2, 'not a straight line: the dais edge and the desk are in the way');
  });

  it('answers null when the goal is inside a wall', () => {
    assert.equal(findPath(layout, entrance, { x: 0, z: 9.4 }), null);
  });
});

async function enter(id: string, backend: MockRoomBackend, hub: LoopbackHub, clock: FakeClock, roomId?: string) {
  const svc = new MockRoomService(backend, MOCK_PLAYER(id));
  const res = roomId ? await svc.joinRoom(roomId) : await svc.quickJoin('wedding-registry-office', 60, 'wedding');
  assert.ok(res.ok);
  const engine = new WorldEngine({ layout, self: MOCK_PLAYER(id), joined: res.value, transport: hub.transport(), rooms: svc, now: () => clock.now, scheduler: clock, connection: { random: () => 0.5 } });
  const events: WorldEngineEvent[] = [];
  engine.on((e) => events.push(e));
  engine.start();
  return { engine, events };
}

describe('tap on a seat: the engine walks there and sits', () => {
  async function run(clock: FakeClock, engines: WorldEngine[], ms: number) {
    for (let t = 0; t < ms; t += 50) {
      clock.advance(50);
      for (const e of engines) e.tick();
      await settle();
    }
  }

  it('the host walks across the hall to a guest seat and sits; moving the joystick cancels the walk', async () => {
    const clock = new FakeClock();
    const hub = new LoopbackHub(clock, { random: () => 0.5, latencyMs: 20 });
    const backend = new MockRoomBackend();
    const { engine, events } = await enter('alice', backend, hub, clock);
    await run(clock, [engine], 300);
    assert.equal(engine.goToSeat('guest-4-2'), true);
    assert.equal(engine.walkingToSeat, 'guest-4-2');
    await run(clock, [engine], 15000);
    const me = engine.getRenderState().self;
    assert.equal(me.movement, 'sit');
    assert.equal(me.seatId, 'guest-4-2');
    assert.equal(engine.walkingToSeat, null);
    assert.equal(events.filter((e) => e.type === 'notice').length, 0);
    // stand up, walk toward another seat, then take the joystick: the walk stops
    engine.stand();
    assert.equal(engine.goToSeat('guest-1-6'), true);
    await run(clock, [engine], 400);
    engine.setInput({ dx: -1, dz: 0, run: false });
    await run(clock, [engine], 100);
    assert.equal(engine.walkingToSeat, null);
    engine.setInput({ dx: 0, dz: 0, run: false });
    await run(clock, [engine], 200);
    assert.notEqual(engine.getRenderState().self.movement, 'sit');
  });

  it('a guest is refused a ceremony seat with a notice; the host gets it, over the dais ramp', async () => {
    const clock = new FakeClock();
    const hub = new LoopbackHub(clock, { random: () => 0.5, latencyMs: 20 });
    const backend = new MockRoomBackend();
    const host = await enter('alice', backend, hub, clock);
    const guest = await enter('bob', backend, hub, clock, 'room-1');
    await run(clock, [host.engine, guest.engine], 500);
    assert.equal(guest.engine.goToSeat('registrar'), false);
    assert.equal(guest.events.some((e) => e.type === 'notice' && e.code === 'seat_reserved'), true);
    assert.equal(host.engine.goToSeat('registrar'), true);
    await run(clock, [host.engine, guest.engine], 20000);
    assert.equal(host.engine.getRenderState().self.seatId, 'registrar');
    // the other client sees the registrar seat as taken, the host's own view as "yours"
    const seen = new Map(guest.engine.getRenderState().seats.map((s) => [s.id, s.status]));
    assert.equal(seen.get('registrar'), 'taken');
    assert.equal(new Map(host.engine.getRenderState().seats.map((s) => [s.id, s.status])).get('registrar'), 'yours');
    // and cannot be taken again
    assert.equal(guest.engine.goToSeat('registrar'), false);
    assert.equal(guest.events.some((e) => e.type === 'notice' && e.code === 'seat_taken'), true);
  });

  it('a seat someone else sits on gives a "taken" notice', async () => {
    const clock = new FakeClock();
    const hub = new LoopbackHub(clock, { random: () => 0.5, latencyMs: 20 });
    const backend = new MockRoomBackend();
    const a = await enter('alice', backend, hub, clock);
    const b = await enter('bob', backend, hub, clock, 'room-1');
    await run(clock, [a.engine, b.engine], 500);
    a.engine.goToSeat('guest-2-2');
    await run(clock, [a.engine, b.engine], 15000);
    assert.equal(a.engine.getRenderState().self.seatId, 'guest-2-2');
    assert.equal(b.engine.goToSeat('guest-2-2'), false);
    assert.equal(b.events.some((e) => e.type === 'notice' && e.code === 'seat_taken'), true);
  });
});
