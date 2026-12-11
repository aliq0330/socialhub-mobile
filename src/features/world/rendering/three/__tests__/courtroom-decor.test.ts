import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { COURT_DAIS, COURT_WITNESS_STAND } from '../../../engine/layouts/courtroom.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { canUseSeat } from '../../../engine/seating.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'courtroom')!;
const decor = decorFor(layout)!;

describe('courtroom: layout', () => {
  it('is valid with 35 seats: 24 gallery, 3 + 3 lawyers, the witness stand, the judge, two bench seats and the clerk', () => {
    assert.deepEqual(validateLayout(layout), []);
    assert.equal(layout.seats.length, 35);
    const count = (prefix: string) => layout.seats.filter((s) => s.id.startsWith(prefix)).length;
    assert.equal(count('gallery-'), 24);
    assert.equal(count('prosecution-'), 3);
    assert.equal(count('defence-'), 3);
    assert.equal(count('bench-'), 2);
    assert.equal(new Set(layout.seats.map((s) => s.id)).size, 35);
    assert.deepEqual(layout.capacity, { default: 25, max: 50 });
  });

  it('only the bench and the clerk are kept for a host or moderator', () => {
    const host = { isHost: true, isModerator: false };
    const visitor = { isHost: false, isModerator: false };
    for (const s of layout.seats) {
      const reserved = s.id === 'judge' || s.id.startsWith('bench-') || s.id === 'clerk';
      assert.equal(canUseSeat(s, visitor), !reserved, s.id);
      assert.ok(canUseSeat(s, host), s.id);
    }
  });

  it('no seat sits inside a solid piece and every spawn point is walkable', () => {
    const bare = { ...layout, seats: [] };
    for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
    for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
  });

  it('every seat can be walked to from the entrance: the judge and the witness are reached over their ramps', () => {
    const reach = walkableFromSpawn(layout);
    for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
  });

  it('sitting down and standing up work at the bench, the clerk, the lawyers, the witness and the gallery', () => {
    for (const id of ['judge', 'bench-1', 'clerk', 'prosecution-2', 'defence-3', 'witness-stand', 'gallery-1-1', 'gallery-4-6']) {
      const seat = layout.seats.find((s) => s.id === id);
      assert.ok(seat, id);
      const near = createPlayerState('u', { x: seat.x - Math.sin(seat.rot) * 0.5, z: seat.z - Math.cos(seat.rot) * 0.5, rot: seat.rot });
      const sat = sitDown(layout, near, new Set(), { isHost: true, isModerator: false });
      assert.ok(sat, id);
      assert.equal(sat.seat.id, id);
      const up = standUp(layout, sat.state);
      assert.ok(isWalkable(layout, up.x, up.z), `${id}: stands up on walkable ground`);
    }
  });
});

describe('courtroom: heights', () => {
  it('the floor is flat, the dais is 0.5 m and its front is a ramp, the witness stand rises from its open back', () => {
    assert.equal(groundHeight(decor, 0, 0), 0);
    assert.equal(groundHeight(decor, 0, 9), COURT_DAIS.height);
    assert.equal(groundHeight(decor, 0, COURT_DAIS.rect.minZ - COURT_DAIS.ramp - 0.01), 0);
    const mid = groundHeight(decor, 0, COURT_DAIS.rect.minZ - 0.4);
    assert.ok(mid > 0 && mid < COURT_DAIS.height);
    assert.equal(groundHeight(decor, 6.7, 6.4), COURT_WITNESS_STAND.height);
    const back = groundHeight(decor, 6.7, COURT_WITNESS_STAND.rect.maxZ + 0.2);
    assert.ok(back > 0 && back < COURT_WITNESS_STAND.height, `ramp behind the stand: ${back}`);
    assert.equal(groundHeight(decor, 6.7, COURT_WITNESS_STAND.rect.minZ - 0.5), 0, 'in front of the stand is the floor (a panel closes it)');
  });

  it('the judge and the bench seats are on the dais, the witness on the stand, everyone else (the clerk at the foot of the dais too) on the floor', () => {
    for (const s of layout.seats) {
      const want = s.id === 'witness-stand' ? COURT_WITNESS_STAND.height : s.id === 'judge' || s.id.startsWith('bench-') ? COURT_DAIS.height : 0;
      assert.equal(groundHeight(decor, s.x, s.z), want, s.id);
    }
  });
});

describe('courtroom: decoration', () => {
  it('is well-formed, within the budget and has a chair and a shadow under every seat', () => {
    assertWellFormed(layout, decor, 600);
  });

  it('has a beam and a light patch for each of the six windows', () => {
    const shafts = decor.parts.filter((p) => p.shape === 'shaft');
    assert.equal(shafts.length, 6);
    assert.deepEqual(shafts.map((p) => p.group).sort(), ['east', 'east', 'east', 'west', 'west', 'west']);
  });

  it('raises the outer walls and replaces the blockout furniture', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.decor, decor);
    for (const box of spec.boxes.filter((x) => x.side)) assert.equal(box.h, decor.wallHeight);
    assert.equal(spec.boxes.length, layout.colliders.length);
  });

  it('only the four outer walls are drawn as walls of the hall: the balustrade and the bookcase are decoration, not a wall', () => {
    const spec = buildSceneSpec(layout);
    assert.equal(spec.boxes.filter((x) => x.side).length, 4);
  });

  it('has seven translated signs and builds into a few meshes', () => {
    assertSigns(decor, 7);
    assertBuildsIntoFewMeshes(decor);
  });
});
