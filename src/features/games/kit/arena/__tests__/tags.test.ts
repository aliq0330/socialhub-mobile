import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTagKeeper } from '../tags.ts';
import { zoomFactor } from '../zoom.ts';

const space = { w: 800, h: 400, wide: [60, 60, 60, 60], top: 60, first: -1 };
const settle = (tags: number[], s = space) => { const keep = createTagKeeper(); let out: number[] = []; for (let i = 0; i < 80; i += 1) out = keep(tags, s); return out; };
const y = (out: number[], i: number) => out[i * 3 + 1]! * 400;

describe('names over heads', () => {
  it('leaves names alone that do not meet', () => {
    const tags = [0.2, 0.5, 1, 0.6, 0.5, 1];
    assert.deepEqual(settle(tags).map((v) => Math.round(v * 1000) / 1000), tags);
  });
  it('lifts the further of two that meet, and never the nearer one', () => {
    const out = settle([0.5, 0.5, 1, 0.52, 0.52, 1]);
    assert.ok(Math.abs(y(out, 1) - 208) < 0.5);
    assert.ok(y(out, 1) - y(out, 0) >= 18.5);
  });
  it('keeps the own name where it is', () => {
    const out = settle([0.5, 0.5, 1, 0.52, 0.52, 1], { ...space, first: 0 });
    assert.ok(Math.abs(y(out, 0) - 200) < 0.5);
  });
  it('hides a name for which there is no room, and names under the display', () => {
    const out = settle([0.5, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1]);
    assert.equal([0, 1, 2, 3].filter((i) => out[i * 3 + 2]! > 0.9).length, 3);
    assert.equal(settle([0.5, 0.1, 1])[2], 0);
  });
  it('moves softly when two people pass each other', () => {
    const keep = createTagKeeper();
    let last: number[] | null = null;
    for (let i = 0; i <= 200; i += 1) {
      const out = keep([0.3 + i * 0.002, 0.5, 1, 0.7 - i * 0.002, 0.505, 1], space);
      if (last) for (const s of [0, 1]) assert.ok(Math.abs(y(out, s) - y(last, s)) < 5, `step ${i}`);
      last = out;
    }
  });
});

describe('distance of the camera', () => {
  it('is the own distance of the game in the middle and grows all the way', () => {
    assert.equal(zoomFactor(0.5), 1);
    for (let i = 1; i <= 20; i += 1) assert.ok(zoomFactor(i / 20) > zoomFactor((i - 1) / 20));
  });
});
