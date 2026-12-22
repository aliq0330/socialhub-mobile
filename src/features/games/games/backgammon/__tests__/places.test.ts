import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { START } from '../engine/moves.ts';
import { goals, placeOf, pointAt } from '../view/places.ts';

describe('tavla board places', () => {
  it('a touch on a man finds its point, on both halves and for both sides', () => {
    for (let p = 1; p <= 24; p += 1) {
      for (let i = 0; i < 5; i += 1) {
        const a = placeOf(0, p, i);
        assert.equal(pointAt(a.x, a.z), p);
        const b = placeOf(1, p, i);
        assert.equal(pointAt(b.x, b.z), 25 - p);
      }
    }
    assert.equal(pointAt(placeOf(0, 25, 0).x, placeOf(0, 25, 0).z), 25);
    assert.equal(pointAt(placeOf(0, 0, 3).x, placeOf(0, 0, 3).z), 0);
  });
  it('no two men share a place', () => {
    const seen = new Set<string>();
    for (const side of [0, 1] as const) for (const [p, n] of [[0, 15], [25, 6], [6, 15], [13, 15]] as const) for (let i = 0; i < n; i += 1) {
      if (side === 1 && p === 13) continue;
      const a = placeOf(side, p, i);
      const k = [a.x, a.y, a.z].map((v) => v.toFixed(2)).join();
      assert.ok(!seen.has(k), `${side} ${p} ${i}`);
      seen.add(k);
    }
  });
  it('offers one man both dice at once', () => {
    const g = goals(START, START, [6, 5], 24);
    assert.deepEqual(g.map((x) => [x.to, x.hops.length]), [[18, 1], [13, 2]]);
  });
});
