import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { ARCADE_DANCE, ARCADE_PLATFORMS } from '../../../engine/layouts/arcade.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { seatApproaches } from '../../../engine/pathfinding.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'game-arcade')!;
const decor = decorFor(layout)!;

describe('game arcade: layout', () => {
  it('is valid with four lounge seats: two on each of the two north sofas, all open to everyone, facing south', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.deepEqual(layout.seats.map((s) => s.id), ['l1', 'l2', 'l3', 'l4']);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'));
    assert.ok(layout.seats.every((s) => s.zoneId === 'lounge'));
    assert.ok(layout.seats.every((s) => Math.abs(s.rot - Math.PI) < 1e-9), 'the sofas face the room');
    assert.deepEqual(layout.capacity, { default: 20, max: 50 });
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat, every landmark, the dance platform and all four aisles can be walked to from the first spawn point', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
    for (const p of layout.interactionPoints) assert.ok(reach.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= p.radius), `${p.id} is not reachable on foot`);
    const d = ARCADE_DANCE;
    assert.ok(reach.some(([x, z]) => x > d.minX + 0.3 && x < d.maxX - 0.3 && z > d.minZ + 0.3 && z < d.maxZ - 0.3), 'the dance platform');
    for (const [x, z] of [[0, -7], [0, 3], [-9, 0], [9, -3], [0, 0.5]] as const) assert.ok(reach.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 0.3), `the aisle at ${x},${z}`);
  });

  it('nobody can walk behind the prize counter, through a cabinet block or into the claw machines', () => {
    assert.ok(!isWalkable(layout, 0, 8.3), 'the counter');
    assert.ok(!isWalkable(layout, 0, 9.4), 'behind the counter');
    assert.ok(!isWalkable(layout, -6, 4), 'a cabinet block');
    assert.ok(!isWalkable(layout, 6, -2), 'a cabinet block');
    assert.ok(!isWalkable(layout, -11.1, -3.3), 'a claw machine');
  });

  it('sitting down and standing up end on walkable ground at every sofa seat', () => {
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

describe('game arcade: dance platform', () => {
  it('is a 0.16 m raised area with ramps, flat everywhere else', () => {
    assert.deepEqual(decor.raised, ARCADE_PLATFORMS);
    const d = ARCADE_DANCE;
    assert.equal(groundHeight(decor, (d.minX + d.maxX) / 2 + 0.2, (d.minZ + d.maxZ) / 2), d.height);
    assert.equal(groundHeight(decor, 0, -4), 0);
    assert.equal(groundHeight(decor, -8, 0), 0);
    for (const s of layout.seats) assert.equal(groundHeight(decor, s.x, s.z), 0, s.id);
  });
});

describe('game arcade: decoration', () => {
  it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 1000);
  });

  it('has lit cabinet screens, marquees and neon, and neon bars over the blocks', () => {
    const unlit = decor.parts.filter((p) => p.shape === 'box' && p.unlit);
    assert.ok(unlit.length >= 300, `lit boxes (screens, marquees, strips, tiles): ${unlit.length}`);
    assert.ok(decor.parts.filter((p) => p.group === 'ceiling' && p.unlit).length >= 30, 'hung neon');
  });

  it('raises the outer walls to the height of the arcade and draws only the four outer walls as walls', () => {
    assert.equal(decor.wallHeight, 4.8);
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
  });

  it('has fourteen translated signs and builds into a few meshes', () => {
    assertSigns(decor, 14);
    assertBuildsIntoFewMeshes(decor);
  });
});
