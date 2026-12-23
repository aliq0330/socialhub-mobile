import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MINI_BYTES, miniFrame, miniOf, readMini } from '../mini.ts';
import { TEMPLATES } from '../templates/index.ts';

describe('a home seen from far away', () => {
  for (const t of TEMPLATES) {
    it(`${t.id}: small, and read back as it was`, () => {
      const doc = t.make();
      const m = miniOf(doc);
      const text = JSON.stringify(m);
      assert.ok(text.length <= MINI_BYTES, `${text.length} bytes`);
      assert.deepEqual(readMini(JSON.parse(text)), m);
      assert.equal(m.levels.length > 0, t.id !== 'empty');
      if (t.id === 'empty') return;
      assert.ok(m.holes.filter((h) => !h.door).length >= 3, 'windows');
      const f = miniFrame(m);
      assert.ok(f.size > 6 && f.size < 45);
    });
  }
  it('believes nothing', () => {
    for (const bad of [null, 1, 'x', [], {}, { v: 2 }]) assert.equal(readMini(bad), null);
    const m = readMini({ v: 1, w: 1e9, d: 'x', ground: 'red', levels: [{ y: -5, h: NaN, shape: [[1, 2], [0, 0, 1e9, 0, 0, 5], 'x'] }], roofs: Array(99).fill({ w: -3 }), holes: [null], areas: [{ shape: [1] }], trees: {} })!;
    assert.equal(m.w, 60);
    assert.equal(m.ground, '#f3ead9');
    assert.deepEqual(m.levels[0]!.shape, [[0, 0, 40, 0, 0, 5]]);
    assert.equal(m.roofs.length, 16);
    assert.equal(m.areas.length + m.trees.length, 0);
    for (const n of JSON.stringify(m).match(/-?\d+(\.\d+)?/g)!) assert.ok(Math.abs(Number(n)) <= 60 || n.length === 6);
  });
});
