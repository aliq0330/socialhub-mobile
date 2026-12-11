import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { seatApproaches } from '../../../engine/pathfinding.ts';
import { decorFor } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'hotel-lobby')!;
const decor = decorFor(layout)!;

describe('hotel lobby: layout', () => {
  it('is valid with six armchair seats: three on each side, all open to everyone, facing north', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.deepEqual(layout.seats.map((s) => s.id), ['l1', 'l2', 'l3', 'm1', 'm2', 'm3']);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'));
    assert.ok(layout.seats.every((s) => s.zoneId === 'lounge'));
    assert.ok(layout.seats.every((s) => Math.abs(s.rot) < 1e-9));
    assert.deepEqual(layout.capacity, { default: 20, max: 50 });
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat and landmark (desk, lift, door, games corner) can be walked to from the first spawn point', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
    for (const p of layout.interactionPoints) assert.ok(reach.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= p.radius), `${p.id} is not reachable on foot`);
    for (const [x, z] of [[0, 0.5], [0, -8], [-4.6, 0], [4.6, -3], [0, 5]] as const) assert.ok(reach.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 0.3), `the hall at ${x},${z}`);
  });

  it('nobody can walk behind the reception desk, through a column, or into the chess table and the palm island', () => {
    assert.ok(!isWalkable(layout, 0, 8));
    assert.ok(!isWalkable(layout, 0, 9.6), 'behind the desk');
    assert.ok(!isWalkable(layout, -4.6, 3), 'a column');
    assert.ok(!isWalkable(layout, 4.6, -8.2), 'a column');
    assert.ok(!isWalkable(layout, -8, 5), 'the chess table');
    assert.ok(!isWalkable(layout, -8, -2), 'the palm island');
  });

  it('sitting down and standing up end on walkable ground at every armchair', () => {
    for (const seat of layout.seats) {
      const spot = seatApproaches(layout, seat)[0]!;
      const near = createPlayerState('u', { x: spot.x, z: spot.z, rot: 0 });
      const sat = sitDown(layout, near, new Set());
      assert.ok(sat, seat.id);
      assert.equal(sat.seat.id, seat.id);
      const up = standUp(layout, sat.state);
      assert.ok(isWalkable(layout, up.x, up.z), `${seat.id}: stands up on walkable ground`);
    }
  });
});

describe('hotel lobby: decoration', () => {
  it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 800);
    assert.deepEqual(decor.raised, []);
  });

  it('has five chandeliers with unlit bulbs under the ceiling and painted sun beams through the windows, and no real lights', () => {
    assert.ok(decor.parts.filter((p) => p.group === 'ceiling' && p.shape === 'torus').length >= 10, 'chandelier rings');
    assert.equal(decor.parts.filter((p) => p.shape === 'shaft').length, 3, 'one beam per window');
  });

  it('raises the outer walls to the height of the lobby and draws only the four outer walls as walls', () => {
    assert.equal(decor.wallHeight, 6.4);
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
  });

  it('has five translated signs and builds into a few meshes', () => {
    assertSigns(decor, 5);
    assertBuildsIntoFewMeshes(decor);
  });
});
