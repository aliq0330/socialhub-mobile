import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { keyboardOverlap, placeContextMenu } from '../overlayLayout.ts';

describe('keyboard overlap', () => {
  it('is exactly the covered part, whatever stands above the view', () => {
    assert.equal(keyboardOverlap(874, { top: 536, height: 338 }, 874), 338);
    // a view that ends above the bottom of the window (a tab bar under it)
    assert.equal(keyboardOverlap(790, { top: 536, height: 338 }, 874), 254);
  });
  it('is nothing when the window itself got smaller, or the keyboard is gone', () => {
    assert.equal(keyboardOverlap(536, { top: 536, height: 338 }, 874), 0);
    assert.equal(keyboardOverlap(874, { top: 874, height: 0 }, 874), 0);
  });
  it('knows the cross-fade keyboard that reports no position', () => {
    assert.equal(keyboardOverlap(874, { top: 0, height: 338 }, 874), 338);
  });
});

describe('press-and-hold menu', () => {
  const base = { windowHeight: 874, insets: { top: 59, bottom: 34 }, barHeight: 56, menuHeight: 260, gap: 8 };
  const fits = (r: ReturnType<typeof placeContextMenu>) => {
    assert.ok(r.barTop >= base.insets.top, 'the bar is under the status bar');
    assert.ok(r.menuTop + base.menuHeight <= base.windowHeight - base.insets.bottom, 'the menu ends above the home bar');
  };
  it('leaves the message where it is when there is room', () => {
    const r = placeContextMenu({ ...base, anchor: { y: 300, height: 44 } });
    assert.equal(r.top, 300);
    assert.equal(r.menuTop, 352);
    fits(r);
  });
  it('moves a message at the top down and one at the bottom up', () => {
    const top = placeContextMenu({ ...base, anchor: { y: 20, height: 44 } });
    assert.ok(top.top > 20);
    fits(top);
    const bottom = placeContextMenu({ ...base, anchor: { y: 780, height: 44 } });
    assert.ok(bottom.top < 780);
    fits(bottom);
  });
  it('cuts a message taller than the screen', () => {
    const r = placeContextMenu({ ...base, anchor: { y: -200, height: 1400 } });
    assert.ok(r.height < 600);
    fits(r);
  });
  it('fits a small phone', () => {
    const r = placeContextMenu({ ...base, windowHeight: 667, insets: { top: 20, bottom: 0 }, menuHeight: 330, anchor: { y: 600, height: 42 } });
    assert.ok(r.barTop >= 20 && r.menuTop + 330 <= 667);
  });
  it('uses the room of the bar when there is none', () => {
    const r = placeContextMenu({ ...base, barHeight: 0, anchor: { y: 0, height: 44 } });
    assert.equal(r.top, 67);
  });
});
