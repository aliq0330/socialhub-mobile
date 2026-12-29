import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { SHUT_VENUES, VENUE_TYPE_IDS } from '../../../venues/public.ts';
import { PLAYER_RADIUS, isSeatReachable, isWalkable, nearestInteractionPoint, nearestSeat, resolveCollisions, validateLayout } from '../layout.ts';
import { BUILT_IN_LAYOUTS } from '../layouts/index.ts';
import { WorldLayoutRegistry, createBuiltInLayoutRegistry } from '../registry.ts';
import { TIER_CAPACITY } from '../types.ts';

describe('world layouts', () => {
  it('has a layout for every venue one can enter, and none for those that were taken away', () => {
    const registry = createBuiltInLayoutRegistry();
    assert.equal(registry.list().length, 6);
    for (const id of Object.values(VENUE_TYPE_IDS)) assert.equal(registry.has(id), !SHUT_VENUES.includes(id), id);
  });

  it('every layout is valid: walkable spawn points, unique seat ids, sane capacity', () => {
    for (const l of BUILT_IN_LAYOUTS) assert.deepEqual(validateLayout(l), [], l.venueId);
  });

  it('every layout offers spawn points, a way to interact, and a scene id', () => {
    for (const l of BUILT_IN_LAYOUTS) {
      assert.ok(l.spawnPoints.length >= 4, `${l.venueId} spawns`);
      assert.ok(l.interactionPoints.length >= 1, `${l.venueId} interaction points`);
      assert.ok(l.sceneAssetId.length > 0);
    }
  });

  it('social venues have a game table that can be reached on foot', () => {
    for (const id of ['cafe', 'game-arcade', 'home']) {
      const l = BUILT_IN_LAYOUTS.find((x) => x.venueId === id)!;
      const table = l.interactionPoints.find((p) => p.id === 'games');
      assert.ok(table && table.kind === 'game', `${id}: game table`);
      assert.equal(isWalkable(l, table.x, table.z), true, `${id}: table spot is walkable`);
      assert.equal(nearestInteractionPoint(l, table.x, table.z)?.id, 'games', `${id}: standing at the table finds it`);
    }
  });

  it('every seat can be reached on foot', () => {
    for (const l of BUILT_IN_LAYOUTS) for (const s of l.seats) assert.equal(isSeatReachable(l, s.x, s.z), true, `${l.venueId} seat ${s.id}`);
  });

  it('capacity tiers match the targets (small 10 / medium 25 / large 50) and default stays within max', () => {
    assert.deepEqual(TIER_CAPACITY, { small: 10, medium: 25, large: 50 });
    for (const l of BUILT_IN_LAYOUTS) {
      assert.ok(l.capacity.default <= l.capacity.max);
      assert.ok(l.capacity.max <= 200, 'backend maximum');
    }
  });

  it('collision helpers keep players out of walls and furniture', () => {
    const cafe = createBuiltInLayoutRegistry().get('cafe')!;
    assert.equal(isWalkable(cafe, 0, -4.5), true);
    assert.equal(isWalkable(cafe, 100, 0), false);
    const out = resolveCollisions(cafe, 0, 5.5); // inside the counter
    assert.equal(isWalkable(cafe, out.x, out.z), true);
    assert.ok(PLAYER_RADIUS > 0);
  });

  it('finds the nearest seat and interaction point', () => {
    const cafe = createBuiltInLayoutRegistry().get('cafe')!;
    const seat = cafe.seats[0]!;
    assert.equal(nearestSeat(cafe, seat.x + 0.3, seat.z)?.id, seat.id);
    assert.equal(nearestSeat(cafe, 100, 100), null);
    assert.equal(nearestInteractionPoint(cafe, 0, -6.4)?.id, 'door');
    assert.equal(nearestInteractionPoint(cafe, 100, 100), null);
  });
});

describe('layout registry', () => {
  it('accepts a new venue layout without touching built-ins and rejects an invalid one', () => {
    const registry = createBuiltInLayoutRegistry();
    const base = registry.get('cafe')!;
    assert.deepEqual(registry.register({ ...base, venueId: 'rooftop' }, 'extension'), []);
    assert.equal(registry.has('rooftop'), true);
    assert.ok(registry.register({ ...base, venueId: 'broken', spawnPoints: [] }, 'extension').length > 0);
    assert.equal(registry.has('broken'), false);
    assert.equal(registry.list().length, 7);
  });

  it('extension layouts cannot replace a built-in one, and syncing removes stale extension layouts', () => {
    const registry = createBuiltInLayoutRegistry();
    const base = registry.get('cafe')!;
    assert.ok(registry.register({ ...base }, 'extension').length > 0);
    registry.syncExtensions([{ ...base, venueId: 'a-venue' }]);
    assert.equal(registry.has('a-venue'), true);
    registry.syncExtensions([]);
    assert.equal(registry.has('a-venue'), false);
    assert.equal(registry.list().length, 6);
  });

  it('an empty registry has no layouts', () => {
    assert.equal(new WorldLayoutRegistry().list().length, 0);
  });
});
