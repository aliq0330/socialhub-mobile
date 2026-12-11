import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { CONCERT_VIP_PODIUMS } from '../../../engine/layouts/concertArena.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { seatApproaches } from '../../../engine/pathfinding.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'concert-arena')!;
const decor = decorFor(layout)!;

describe('concert arena: layout', () => {
  it('is valid with six VIP seats, one on the left cushion of each sofa, all open to everyone', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 6);
    assert.deepEqual(layout.seats.map((s) => s.id), ['v1', 'v2', 'v3', 'v4', 'v5', 'v6']);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'), 'every seat is for everyone');
    assert.ok(layout.seats.every((s) => s.zoneId === 'vip'));
    assert.deepEqual(layout.capacity, { default: 50, max: 100 });
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every VIP seat, the gate, the bar, the merch stand, the pit in front of the stage and the stage point can be walked to from the first spawn point', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
    for (const p of layout.interactionPoints) assert.ok(reach.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= p.radius), `${p.id} is not reachable on foot`);
    assert.ok(reach.some(([x, z]) => Math.hypot(x - 16.8, z + 14) < 0.4), 'the merch stand');
    assert.ok(reach.some(([x, z]) => Math.hypot(x - 0, z - 11.5) < 0.4), 'the middle of the photo pit');
  });

  it('the barrier closes the photo pit to the crowd side only between x = -9 and 9: both ends stay open', () => {
    assert.ok(!isWalkable(layout, 0, 10.1));
    assert.ok(isWalkable(layout, 10.2, 10.1));
    assert.ok(isWalkable(layout, -10.2, 10.1));
  });

  it('sitting down and standing up end on walkable ground at every VIP seat', () => {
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

describe('concert arena: VIP podiums', () => {
  it('lift the sofas by 0.35 m, with the corridor to the gate left flat, and the seats stand at podium height', () => {
    assert.equal(decor.raised.length, 2);
    assert.deepEqual(decor.raised, CONCERT_VIP_PODIUMS);
    for (const s of layout.seats) assert.equal(groundHeight(decor, s.x, s.z), 0.35, s.id);
    assert.equal(groundHeight(decor, 0, -18), 0, 'the gate corridor is flat');
    assert.equal(groundHeight(decor, 0, -14), 0);
    assert.equal(groundHeight(decor, -8, -10), 0, 'in front of the wings is floor');
  });

  it('rise gently in front of the north edge', () => {
    const mid = groundHeight(decor, -7, -13.75);
    assert.ok(mid > 0 && mid < 0.35, `on the ramp: ${mid}`);
    assert.ok(groundHeight(decor, -7, -14.2) >= 0.34, 'on the podium');
  });
});

describe('concert arena: decoration', () => {
  it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 1200);
  });

  it('is dressed with a crowd, a stage and light: more than 1200 parts, soft light shapes and unlit panels', () => {
    assert.ok(decor.parts.some((p) => p.shape === 'shaft'), 'beams of light');
    assert.ok(decor.parts.filter((p) => p.shape === 'shaft').every((p) => p.size[4] === 0.5), 'stage beams have a narrow opening');
    assert.ok(decor.parts.filter((p) => p.unlit).length > 150, 'the LED walls and neon are unlit');
    assert.ok(decor.parts.some((p) => p.shape === 'disc' && p.color === '#FFD27A'), 'the sun of the LED wall is there');
  });

  it('raises the outer walls to the height of the hall and draws only the four outer walls as walls', () => {
    assert.equal(decor.wallHeight, 15);
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
  });

  it('has six translated signs and builds into a few meshes', () => {
    assertSigns(decor, 6);
    assertBuildsIntoFewMeshes(decor);
  });
});
