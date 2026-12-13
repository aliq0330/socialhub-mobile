import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { REWARD_ITEMS, paintItem } from '../../../../../rewards/public.ts';
import { PAINTS, VEHICLES, paintOf } from '../vehicles.ts';

describe('racing paints and rewards (phase 6)', () => {
  it('the eight original paints stay free; every later paint is a reward item', () => {
    assert.equal(PAINTS.length, 14);
    for (let p = 0; p < 8; p += 1) assert.equal(paintItem(p), undefined, `paint ${p}`);
    for (let p = 8; p < PAINTS.length; p += 1) assert.ok(paintItem(p), `paint ${p} has a reward item`);
    for (const item of REWARD_ITEMS) assert.ok(item.ref >= 8 && item.ref < PAINTS.length, item.id);
  });

  it('a reward paint is drawn with its own colour, unknown indexes with the car colour', () => {
    const car = VEHICLES[0]!;
    assert.deepEqual(paintOf(car, 8), PAINTS[8]);
    assert.deepEqual(paintOf(car, 40), car.shape.paint);
  });
});
