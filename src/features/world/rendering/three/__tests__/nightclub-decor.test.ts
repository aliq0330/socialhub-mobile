import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { CLUB_PLATFORMS } from '../../../engine/layouts/nightclub.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { seatApproaches } from '../../../engine/pathfinding.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'nightclub')!;
const decor = decorFor(layout)!;

describe('nightclub: layout', () => {
  it('is valid with eight booth seats: two on each of the four sofas, all open to everyone', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 8);
    assert.deepEqual(layout.seats.map((s) => s.id), ['l1', 'l2', 'l3', 'l4', 'r1', 'r2', 'r3', 'r4']);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'), 'every seat is for everyone');
    assert.ok(layout.seats.every((s) => s.zoneId === 'lounge'));
    assert.ok(layout.seats.filter((s) => s.id.startsWith('l')).every((s) => Math.abs(s.rot - Math.PI / 2) < 1e-9), 'the west seats face east');
    assert.ok(layout.seats.filter((s) => s.id.startsWith('r')).every((s) => Math.abs(s.rot + Math.PI / 2) < 1e-9), 'the east seats face west');
    assert.deepEqual(layout.capacity, { default: 30, max: 80 });
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every booth seat and every landmark (DJ booth, bar, entrance) can be walked to from the first spawn point, and so can the whole dance floor', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
    for (const p of layout.interactionPoints) assert.ok(reach.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= p.radius), `${p.id} is not reachable on foot`);
    for (const [x, z] of [[-5, -7], [5, -7], [-5, 3], [5, 3], [0, -2]] as const) assert.ok(reach.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 0.3), `the dance floor at ${x},${z}`);
  });

  it('nobody can walk behind the bar counter or onto the DJ riser', () => {
    assert.ok(!isWalkable(layout, 0, -11.8));
    assert.ok(!isWalkable(layout, 0, -13.1), 'behind the counter');
    assert.ok(!isWalkable(layout, 0, 11));
  });

  it('sitting down and standing up end on walkable ground at every booth seat', () => {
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

describe('nightclub: VIP platforms', () => {
  it('lift the booths by 0.18 m, entered from the dance floor side, and the seats stand at platform height', () => {
    assert.equal(decor.raised.length, 2);
    assert.deepEqual(decor.raised, CLUB_PLATFORMS);
    for (const s of layout.seats) assert.equal(groundHeight(decor, s.x, s.z), 0.18, s.id);
    assert.equal(groundHeight(decor, 0, -4.7), 0, 'the dance floor is flat');
    assert.equal(groundHeight(decor, 10, -4.7), 0);
    const step = groundHeight(decor, 11.2, -4.7);
    assert.ok(step > 0 && step < 0.18, `on the ramp: ${step}`);
  });
});

describe('nightclub: decoration', () => {
  it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 800);
  });

  it('has a lit dance floor of 144 tiles (half of them glowing), beams and lasers', () => {
    const tiles = decor.parts.filter((p) => p.shape === 'box' && p.size[0] === 0.94 && p.size[2] === 0.94);
    assert.equal(tiles.length, 144);
    assert.equal(tiles.filter((p) => p.unlit).length, 72);
    assert.ok(decor.parts.filter((p) => p.shape === 'shaft').length >= 15, 'beams of light');
    assert.ok(decor.parts.filter((p) => p.shape === 'cyl' && p.unlit && p.size[0] === 0.012).length >= 11, 'lasers');
  });

  it('raises the outer walls to the height of the club and draws only the four outer walls as walls', () => {
    assert.equal(decor.wallHeight, 7);
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
  });

  it('has seven translated signs and builds into a few meshes', () => {
    assertSigns(decor, 7);
    assertBuildsIntoFewMeshes(decor);
  });
});
