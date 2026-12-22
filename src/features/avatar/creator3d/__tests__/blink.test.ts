import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BLINK_SECONDS, createBlinker, lidAt } from '../engine/blink.ts';

describe('the blinking eyes', () => {
  it('a blink closes the lids fully once, fast down and slower up, and starts and ends open', () => {
    assert.equal(lidAt(0), 0);
    assert.equal(lidAt(BLINK_SECONDS), 0);
    const line = Array.from({ length: 101 }, (_, i) => lidAt((i / 100) * BLINK_SECONDS));
    assert.equal(Math.max(...line), 1);
    assert.ok(line.indexOf(1) < 50, 'the way down is the shorter one');
    for (const v of line) assert.ok(v >= 0 && v <= 1);
  });
  it('an avatar blinks every few seconds, not in every frame, and each has its own rhythm', () => {
    const count = (random: () => number) => {
      const blink = createBlinker(random);
      let blinks = 0;
      let open = true;
      let closed = 0;
      for (let i = 0; i < 60 * 60; i += 1) {
        const lid = blink(1 / 60);
        if (lid > 0) closed += 1;
        if (lid > 0 && open) blinks += 1;
        open = lid === 0;
      }
      assert.ok(closed / 3600 < 0.12, 'the eyes are open most of the time');
      return blinks;
    };
    const slow = count(() => 0.9);
    const quick = count(() => 0.2);
    assert.ok(slow > 8 && quick > slow && quick < 40, `${slow} ${quick}`);
  });
  it('a long pause of the app does not leave the eyes closed or start a series', () => {
    const blink = createBlinker(() => 0.5);
    assert.equal(blink(1000), 0);
    assert.equal(blink(-5), 0);
    assert.equal(blink(Number.NaN) >= 0, true);
  });
});
