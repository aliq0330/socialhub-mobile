import assert from 'node:assert/strict';
import { it } from 'node:test';

import { PLACES, podiumView } from '../../crew/podium.ts';

it('four places fit every size, in order, between what stands above and below', () => {
  for (const [w, h, top, bottom] of [[402, 430, 110, 44], [530, 402, 70, 60], [370, 260, 10, 40], [320, 300, 60, 40], [900, 700, 80, 60]] as const) {
    const v = podiumView(w, h, top, bottom);
    assert.equal(v.places.length, PLACES);
    v.places.forEach((p, i) => {
      assert.ok(p.x - p.width / 2 > -4 && p.x + p.width / 2 < w + 4, `${w}x${h}: place ${i} at ${p.x} is ${p.width} wide`);
      assert.ok(p.head >= top - 1, `${w}x${h}: head ${p.head}`);
      assert.ok(p.foot <= h - bottom + 1, `${w}x${h}: foot ${p.foot}`);
      assert.ok(p.head < p.chest && p.chest < p.foot);
      if (i > 0) assert.ok(p.x > v.places[i - 1]!.x);
    });
    assert.ok(Math.abs(v.places[0]!.x + v.places[3]!.x - w) < 0.01, 'in the middle');
  }
});
