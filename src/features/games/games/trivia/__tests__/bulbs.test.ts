import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { litBulbs, marquee } from '../bulbs.ts';

describe('trivia marquee', () => {
  it('runs once round the board, inside it, with even gaps and no bulb twice', () => {
    for (const [w, h] of [[358, 176], [290, 230], [528, 180]] as const) {
      const bulbs = marquee(w, h, 10, 25);
      assert.equal(new Set(bulbs.map((b) => `${b.x.toFixed(2)},${b.y.toFixed(2)}`)).size, bulbs.length);
      bulbs.forEach((b, i) => {
        assert.ok(b.x >= 9.9 && b.x <= w - 9.9 && b.y >= 9.9 && b.y <= h - 9.9);
        const next = bulbs[(i + 1) % bulbs.length]!;
        const gap = Math.hypot(next.x - b.x, next.y - b.y);
        assert.ok(gap > 17 && gap < 34, `gap ${gap}`);
      });
    }
    assert.deepEqual(marquee(10, 10, 10, 25), []);
  });

  it('goes out with the time: all, half, one, none', () => {
    assert.equal(litBulbs(40, 15000, 15), 40);
    assert.equal(litBulbs(40, 99000, 15), 40);
    assert.equal(litBulbs(40, 7500, 15), 20);
    assert.equal(litBulbs(40, 1, 15), 1);
    assert.equal(litBulbs(40, 0, 15), 0);
    assert.equal(litBulbs(40, 5000, 0), 0);
  });
});
