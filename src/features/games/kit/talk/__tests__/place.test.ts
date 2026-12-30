import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FEED_HEIGHT, feedAt } from '../place.ts';

const EDGES = { top: 47, bottom: 34, left: 0, right: 0 };

describe('where the two lines of the chat stand', () => {
  it('never where a thumb steers: the lower part of the picture stays free on every phone, however a game places them', () => {
    for (const [w, h] of [[390, 844], [320, 568], [430, 932], [844, 390], [667, 375], [568, 320]] as const) {
      const insets = w > h ? { top: 0, bottom: 21, left: 47, right: 47 } : EDGES;
      for (const [own, corner] of [[undefined, undefined], [{ wide: { top: 900 }, tall: { top: 900 } }, undefined], [undefined, { left: 200, top: 700 }], [undefined, { left: 0, top: 120 }]] as const) {
        const at = feedAt(w, h, insets, own, corner);
        assert.ok(at.top + FEED_HEIGHT <= h * 0.58, `${w}x${h} ${JSON.stringify(at)}`);
        assert.ok(at.top >= 0 && at.left >= insets.left && at.left + at.width <= w && at.width > 60, `${w}x${h} ${JSON.stringify(at)}`);
      }
    }
  });
  it('begins where the frame of the game says its picture begins', () => assert.deepEqual(feedAt(844, 390, EDGES, undefined, { left: 215, top: 8 }), { left: 227, top: 14, width: 300 }));
});
