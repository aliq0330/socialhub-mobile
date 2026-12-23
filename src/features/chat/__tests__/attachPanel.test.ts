import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { clipLength, MAX_PICKS, panelSizes, settlePanel, shrinkTo, togglePick } from '../domain/attachPanel.ts';

describe('the attachment panel', () => {
  it('photos are sent in the order they were tapped; a second tap lets go of one', () => {
    let picks: readonly string[] = [];
    for (const id of ['b', 'a', 'c', 'a']) picks = togglePick(picks, id);
    assert.deepEqual(picks, ['b', 'c']);
  });
  it('a full selection takes no more, and can still let go', () => {
    const full = Array.from({ length: MAX_PICKS }, (_, i) => String(i));
    assert.equal(togglePick(full, 'more'), full);
    assert.equal(togglePick(full, '3').length, MAX_PICKS - 1);
  });
  it('is never higher than the window leaves room for, and opens up on every phone', () => {
    for (const h of [568, 667, 844, 932, 1366]) {
      const { half, full } = panelSizes(h);
      assert.ok(half >= 300 && half <= full && full <= h * 0.7, `${h}: ${half}/${full}`);
    }
  });
  it('settles by a flick, else at the nearest place', () => {
    const s = { half: 370, full: 570 };
    assert.equal(settlePanel(370, 900, s), 0);
    assert.equal(settlePanel(560, 900, s), 370);
    assert.equal(settlePanel(380, -900, s), 570);
    assert.equal(settlePanel(200, 0, s), 0);
    assert.equal(settlePanel(400, 0, s), 370);
    assert.equal(settlePanel(500, 0, s), 570);
  });
  it('writes the length of a clip', () => {
    assert.deepEqual([0, 7_400, 750_000, 3_723_000, -5].map(clipLength), ['0:00', '0:07', '12:30', '1:02:03', '0:00']);
  });
  it('shrinks only the longer side, and only when it is too long', () => {
    assert.equal(shrinkTo(2560, 1440), null);
    assert.deepEqual(shrinkTo(4032, 3024), { width: 2560 });
    assert.deepEqual(shrinkTo(3024, 4032), { height: 2560 });
  });
});
