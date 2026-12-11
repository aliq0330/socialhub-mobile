import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { decorFor } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cafe')!;
const decor = decorFor(layout)!;

describe('café: layout', () => {
  it('is valid with 18 seats: eight at the window tables, four stools, two on the sofa, two armchairs, two at the chess table', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 18);
    assert.equal(layout.seats.filter((s) => /^[a-d]-\d$/.test(s.id)).length, 8);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('stool-')).length, 4);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('sofa-')).length, 2);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('arm-')).length, 2);
    assert.equal(layout.seats.filter((s) => s.id.startsWith('game-')).length, 2);
    assert.equal(new Set(layout.seats.map((s) => s.id)).size, 18);
    assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'), 'every seat is for everyone');
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat can be walked to from the entrance, and the game table spot too', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
    const games = layout.interactionPoints.find((p) => p.id === 'games')!;
    assert.ok(reach.some(([x, z]) => Math.hypot(x - games.x, z - games.z) <= 0.3));
  });

  it('sitting down and standing up end on walkable ground at every kind of seat', () => {
    for (const id of ['a-1', 'b-2', 'stool-1', 'stool-4', 'sofa-1', 'sofa-2', 'arm-1', 'arm-2', 'game-1', 'game-2']) {
      const seat = layout.seats.find((s) => s.id === id)!;
      const near = createPlayerState('u', { x: seat.x + Math.sin(seat.rot) * 0.4, z: seat.z + Math.cos(seat.rot) * 0.4, rot: 0 });
      const sat = sitDown(layout, near, new Set());
      assert.ok(sat, id);
      assert.equal(sat.seat.id, id);
      const up = standUp(layout, sat.state);
      assert.ok(isWalkable(layout, up.x, up.z), `${id}: stands up on walkable ground`);
    }
  });
});

describe('café: decoration', () => {
  it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
    assertWellFormed(layout, decor, 600);
  });

  it('is flat and draws only the four outer walls as walls: the counter, the bookshelf and the plants are not', () => {
    assert.equal(decor.raised.length, 0);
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
