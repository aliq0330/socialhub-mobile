import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { INDUSTRIAL_DISTRICT as MAP } from '../../engine/map.ts';
import { WEAPON_IDS } from '../../engine/weapons.ts';
import { GRIPS, reloadStep } from '../grips.ts';
import { surfaceNormal } from '../surface.ts';

describe('NIGHTFALL picture helpers', () => {
  it('a hit on a wall faces out of the wall, a hit in the air has no surface', () => {
    const n: [number, number, number] = [0, 0, 0];
    // The west block ends at x = -12 (engine/map.ts).
    assert.equal(surfaceNormal(MAP, -12, 1.6, 23, n), true);
    assert.deepEqual(n, [1, 0, 0]);
    assert.equal(surfaceNormal(MAP, 0, 5.4, 44, n), false);
  });
  it('every weapon has its hand points; the barrel is in front of both hands', () => {
    for (const id of WEAPON_IDS) {
      const g = GRIPS[id];
      assert.ok(g, id);
      assert.ok(g.muzzle[2] < g.right[2], `${id}: the muzzle is behind the hand`);
    }
  });
  it('the reload starts and ends with the hand on the front grip', () => {
    for (const p of [-1, 0]) assert.ok(reloadStep(p).mag < 0.01 && reloadStep(p).down < 0.01);
    assert.ok(reloadStep(0.999).mag < 0.05 && reloadStep(0.999).down < 0.05);
    assert.ok(Math.max(...Array.from({ length: 50 }, (_, i) => reloadStep(i / 50).down)) > 0.5, 'the old magazine goes away');
  });
});
