import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../layouts/index.ts';
import { CAFE_OKEY, CAFE_TAVLA } from '../layouts/cafe.ts';
import { isWalkable, rectContains } from '../layout.ts';
import { createPlayerState, NO_INPUT, standUp, stepPlayer } from '../movement.ts';
import { findPath, findSeatPath, isOpen, nearestOpen } from '../pathfinding.ts';
import type { PlayerState, Seat, WorldLayout } from '../types.ts';
import { WorldEngine } from '../worldEngine.ts';
import { FakeClock } from '../scheduler.ts';
import { LoopbackHub, MOCK_PLAYER, MockRoomBackend, MockRoomService } from '../mock.ts';

const sitting = (s: Seat): PlayerState => ({ ...createPlayerState('me', { x: s.x, z: s.z, rot: s.rot }), movement: 'sit', seatId: s.id });
const cafe = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cafe')!;

describe('getting up from every chair of every venue', () => {
  for (const layout of BUILT_IN_LAYOUTS) {
    it(`${layout.venueId}: on open floor, from where one can walk to the door`, () => {
      const door = layout.spawnPoints[0]!;
      for (const seat of layout.seats) {
        const up = standUp(layout, sitting(seat));
        assert.equal(up.movement, 'idle');
        assert.ok(isWalkable(layout, up.x, up.z), `${seat.id} stands in furniture`);
        assert.ok(findPath(layout, up, door), `${seat.id} is caught at ${up.x.toFixed(2)},${up.z.toFixed(2)}`);
        assert.ok(findSeatPath(layout, up, seat), `${seat.id} cannot be sat on again`);
      }
    });
  }

  it('whichever way the thumb pushes, and the step then goes on', () => {
    for (const seat of cafe.seats) {
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        const up = standUp(cafe, sitting(seat), { dx: Math.sin(a), dz: Math.cos(a) });
        assert.ok(findPath(cafe, up, cafe.spawnPoints[0]!), `${seat.id} pushed to ${k}`);
        assert.ok(Math.hypot(up.x - seat.x, up.z - seat.z) < 1.7, seat.id);
      }
    }
  });

  it('beside or behind the chair at a table, never on its other side', () => {
    for (const [id, x, z] of CAFE_OKEY) {
      for (const seat of cafe.seats.filter((s) => s.id.startsWith(id))) {
        const up = standUp(cafe, sitting(seat));
        assert.ok(Math.hypot(up.x - x, up.z - z) > 0.8, `${seat.id} stands at the table's middle`);
        assert.ok((up.x - x) * (seat.x - x) + (up.z - z) * (seat.z - z) > 0, `${seat.id} went through the table`);
      }
    }
  });
});

describe('nobody is caught', () => {
  it('the tables of the café are solid', () => {
    for (const [id, x, z] of [...CAFE_OKEY, ...CAFE_TAVLA]) assert.ok(cafe.colliders.some((c) => rectContains(c, x, z)), id);
  });

  it('a patch closed in by chairs is not open floor, and the nearest open floor is outside', () => {
    const ring: WorldLayout = { ...cafe, colliders: [], seats: [[0, -0.8], [0.8, 0], [0, 0.8], [-0.8, 0]].map(([x, z], i) => ({ id: `r${i}`, x: x!, z: z!, rot: 0 })) };
    assert.ok(isWalkable(ring, 0, 0) && !isOpen(ring, 0, 0), 'the middle of a table without a table');
    const out = nearestOpen(ring, 0, 0)!;
    assert.ok(Math.hypot(out.x, out.z) > 0.8 && isOpen(ring, out.x, out.z));
    for (const s of ring.seats) assert.ok(isOpen(ring, standUp(ring, sitting(s)).x, standUp(ring, sitting(s)).z), s.id);
  });

  it('from any place of the café, even inside a table, half a second of pushing sets one free', async () => {
    const clock = new FakeClock();
    const rooms = new MockRoomService(new MockRoomBackend(), MOCK_PLAYER('me'));
    const r = await rooms.createRoom({ venueId: 'cafe', name: 'x', access: 'public', capacity: 8 });
    assert.ok(r.ok);
    const engine = new WorldEngine({ layout: cafe, self: MOCK_PLAYER('me'), joined: r.value, transport: new LoopbackHub(clock).transport(), rooms, now: () => clock.now, scheduler: clock });
    engine.start();
    await new Promise<void>((done) => setImmediate(done));
    const inner = engine as unknown as { local: PlayerState };
    for (const [, x, z] of [...CAFE_OKEY, ...CAFE_TAVLA]) {
      inner.local = { ...inner.local, x, z, movement: 'idle', seatId: null };
      engine.setInput({ dx: 1, dz: 0 });
      for (let i = 0; i < 40; i += 1) {
        clock.advance(33);
        engine.tick();
      }
      engine.setInput(NO_INPUT);
      assert.ok(isOpen(cafe, inner.local.x, inner.local.z), `still caught at ${x},${z}`);
    }
    engine.dispose();
  });

  it('walking against a wall is not being caught', () => {
    let p = createPlayerState('me', cafe.spawnPoints[0]!);
    for (let i = 0; i < 200; i += 1) p = stepPlayer(cafe, p, { dx: 0, dz: -1 }, 0.033);
    assert.ok(isOpen(cafe, p.x, p.z));
  });
});
