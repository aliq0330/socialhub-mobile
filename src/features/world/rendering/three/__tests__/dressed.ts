import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isWalkable, validateLayout } from '../../../engine/layout.ts';
import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { createPlayerState, sitDown, standUp } from '../../../engine/movement.ts';
import { seatApproaches } from '../../../engine/pathfinding.ts';
import { decorFor } from '../decor/index.ts';
import { buildSceneSpec } from '../sceneSpec.ts';
import { assertBuildsIntoFewMeshes, assertSigns, assertWellFormed, walkableFromSpawn } from './support.ts';

export interface DressedExpectation {
  venueId: string;
  title: string;
  seatIds: string[];
  /** Zone id every seat has. */
  zone: string | null;
  capacity: { default: number; max: number };
  minParts: number;
  signs: number;
  /** null for an open-air venue (no outer walls, no ceiling). */
  wallHeight: number | null;
  /** Points that must be solid (a counter, a pool, a stage, a tree trunk...). */
  solids: Array<readonly [number, number, string]>;
  /** Points that must be reachable on foot from the first spawn point (landmarks, aisles, steps). */
  reach: Array<readonly [number, number, string]>;
}

/** The checks every dressed venue has to pass (RULES.md K.1, K.3, K.4), on the real layout and decoration. */
export function dressedChecks(e: DressedExpectation): void {
  const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === e.venueId)!;
  const decor = decorFor(layout)!;

  describe(`${e.title}: layout`, () => {
    it('is valid, with the planned seats open to everyone', () => {
      assert.deepEqual(validateLayout(layout), []);
      assert.deepEqual(layout.seats.map((s) => s.id), e.seatIds);
      assert.ok(layout.seats.every((s) => (s.role ?? 'guest') === 'guest'));
      if (e.zone) assert.ok(layout.seats.every((s) => s.zoneId === e.zone));
      assert.deepEqual(layout.capacity, e.capacity);
    });

    it('no seat sits inside a solid piece and every spawn point is walkable', () => {
      const bare = { ...layout, seats: [] };
      for (const s of layout.seats) assert.ok(isWalkable(bare, s.x, s.z, 0.05), s.id);
      for (const s of layout.spawnPoints) assert.ok(isWalkable(layout, s.x, s.z), `${s.x},${s.z}`);
    });

    it('every seat, landmark and key spot can be walked to from the first spawn point', () => {
      const reach = walkableFromSpawn(layout);
      for (const seat of layout.seats) assert.ok(reach.some(([x, z]) => Math.hypot(x - seat.x, z - seat.z) <= 1.0), `${seat.id} is not reachable on foot`);
      for (const p of layout.interactionPoints) assert.ok(reach.some(([x, z]) => Math.hypot(x - p.x, z - p.z) <= p.radius), `${p.id} is not reachable on foot`);
      for (const [x, z, what] of e.reach) assert.ok(reach.some(([rx, rz]) => Math.hypot(rx - x, rz - z) < 0.3), `${what} (${x}, ${z}) is not reachable on foot`);
    });

    it('nobody can walk through the solid pieces', () => {
      for (const [x, z, what] of e.solids) assert.ok(!isWalkable(layout, x, z), `${what} (${x}, ${z}) is walkable`);
    });

    it('sitting down and standing up end on walkable ground at every seat', () => {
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

  describe(`${e.title}: decoration`, () => {
    it('is well-formed, within the budget and has a seat board and a shadow for every seat', () => {
      assertWellFormed(layout, decor, e.minParts);
    });

    it('draws the outer walls at the height of the hall (or none in the open air) and no blockout box over the decoration', () => {
      const spec = buildSceneSpec(layout);
      assert.equal(spec.decor, decor);
      const outer = spec.boxes.filter((x) => x.side);
      if (e.wallHeight === null) {
        assert.equal(outer.length, 0, 'an open-air venue has no outer walls');
        assert.equal(decor.ceilingHeight, null);
      } else {
        assert.equal(decor.wallHeight, e.wallHeight);
        assert.equal(outer.length, 4);
        for (const box of outer) assert.equal(box.h, decor.wallHeight);
      }
    });

    it(`has ${e.signs} translated signs and builds into a few meshes`, () => {
      assertSigns(decor, e.signs);
      assertBuildsIntoFewMeshes(decor);
    });
  });
}
