import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { CINEMA_RISE, CINEMA_ROWS, cinemaRowHeight, cinemaRowZ } from '../../../engine/layouts/cinemaHall.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cinema-hall')!;
const decor = decorFor(layout)!;

describe('cinema hall: layout', () => {
  it('is valid with 48 seats: five rows of eight recliners and four love seats in the back row', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 48);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('row-')).length, 40);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('couple-')).length, 8);
    assert.equal(new Set(layout.seats.map((s) => s.id)).size, 48);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'), 'every seat is for everyone');
    assert.deepEqual(layout.capacity, { default: 25, max: 60 });
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat, also on the top rows, can be walked to from the entrance', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
  });

  it('sitting down and standing up work in the front row, in the middle and in the back row', () => {
    for (const id of ['row-1-1', 'row-3-5', 'row-5-8', 'couple-1-1', 'couple-4-2']) {
      const seat = layout.seats.find((s) => s.id === id)!;
      const near = createPlayerState('u', { x: seat.x, z: seat.z - 0.5, rot: 0 });
      const sat = sitDown(layout, near, new Set());
      assert.ok(sat, id);
      assert.equal(sat.seat.id, id);
      const up = standUp(layout, sat.state);
      assert.ok(isWalkable(layout, up.x, up.z), `${id}: stands up on walkable ground`);
    }
  });
});

describe('cinema hall: stepped floor', () => {
  it('every row is one step higher than the one in front, and the exit ramp leads down to the foyer', () => {
    for (let r = 0; r < CINEMA_ROWS; r += 1) assert.ok(Math.abs(groundHeight(decor, 0, cinemaRowZ(r)) - cinemaRowHeight(r)) < 1e-9, `row ${r}`);
    assert.ok(Math.abs(cinemaRowHeight(CINEMA_ROWS - 1) - (CINEMA_ROWS - 1) * CINEMA_RISE) < 1e-9);
    const top = cinemaRowHeight(CINEMA_ROWS - 1);
    const mid = groundHeight(decor, 0, -5.3);
    assert.ok(mid > 0 && mid < top, `on the ramp: ${mid}`);
    assert.equal(groundHeight(decor, 0, -7), 0);
    assert.equal(groundHeight(decor, 9, 0), 0, 'beside the stepped block is floor');
  });

  it('the seats stand at their row height', () => {
    for (const s of layout.seats) assert.ok(Math.abs(groundHeight(decor, s.x, s.z) - cinemaRowHeight(Math.round((4.2 - s.z) / 1.5))) < 1e-9, s.id);
  });
});

describe('cinema hall: decoration', () => {
  it('is well-formed, within the budget and has a seat and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 600);
  });

  it('raises the outer walls and replaces the blockout furniture', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
    assert.equal(spec.boxes.length, layout.colliders.length);
  });

  it('only the four outer walls are drawn as walls of the hall: the stage and the plants are not', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
  });

  it('has six translated signs and builds into a few meshes', () => {
    assertSigns(decor, 6);
    assertBuildsIntoFewMeshes(decor);
  });
});
