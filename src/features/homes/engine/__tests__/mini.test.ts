import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { MINI_BYTES, miniBytes, miniOf, miniSpace, readMini } from '../mini.ts';
import { TEMPLATES } from '../templates/index.ts';

describe('a home seen from far away', () => {
  for (const t of TEMPLATES) {
    it(`${t.id}: small, and read back as it was`, () => {
      const doc = t.make();
      const m = miniOf(doc);
      const text = JSON.stringify(m);
      assert.ok(miniBytes(m) <= MINI_BYTES, `${miniBytes(m)} bytes`);
      assert.deepEqual(readMini(JSON.parse(text)), m);
      assert.equal(m.levels.length > 0, t.id !== 'empty');
      if (t.id === 'empty') return;
      assert.ok(m.holes.filter((h) => !h.door).length >= 3, 'windows');
      // the whole plot fits, everything keeps its order, and the house is not drawn smaller than the rest
      const q = miniSpace(m, 4);
      let last = -1e9;
      for (let x = -m.w / 2; x <= m.w / 2; x += 0.5) {
        assert.ok(q.x(x) >= last && Math.abs(q.x(x)) <= 4);
        last = q.x(x);
      }
      assert.ok(q.s >= 8 / Math.max(m.w, m.d) - 1e-9, 'size of the house');
      for (const [x, z] of m.levels[0]!.shape.map((p) => [p[0]!, p[1]!] as const)) assert.ok(Math.abs((q.x(x + 0.5) - q.x(x - 0.5)) / q.s - 1) < 0.02 && Math.abs((q.z(z + 0.5) - q.z(z - 0.5)) / q.s - 1) < 0.02, 'true to its shape');
    });
  }
  it('says what one recognises a home by', () => {
    const of = (id: string) => miniOf(TEMPLATES.find((t) => t.id === id)!.make());
    const villa = of('villa');
    assert.ok(villa.skins!.some((s) => s.m === 'wood') && villa.skins!.some((s) => s.m === 'stone'), 'the wooden entrance and the wall of stone');
    assert.ok(villa.fences!.some((q) => q.k === 'hedge') && villa.fences!.some((q) => q.k === 'low'));
    assert.ok(villa.levels.at(-1)!.o! > 0 && villa.levels[0]!.o === undefined, 'only the uppermost roof stands out');
    const country = of('country');
    assert.ok(country.holes.filter((h) => !h.door && h.b! > 1).every((h) => parseInt(h.c!.slice(1, 3), 16) > 200), 'white windows with bars');
    assert.ok(of('future').trees.some((t) => t.k === 4) && of('future').things!.some((t) => t.k === 'car'));
    assert.equal(of('mansion').things!.filter((t) => t.k === 'car').length, 2);
  });
  it('a home full of things still fits, as the database counts it', () => {
    const doc = TEMPLATES.find((t) => t.id === 'mansion')!.make();
    const more = { ...doc, items: [...doc.items, ...doc.items.map((i, n) => ({ ...i, id: `x${n}`, x: i.x + 0.37 }))], openings: doc.openings.flatMap((o, n) => [o, { ...o, id: `y${n}`, at: o.at + 0.13 }]) };
    const m = miniOf(more);
    assert.ok(miniBytes(m) <= MINI_BYTES && m.holes.length >= 20 && m.levels.length === 2, `${miniBytes(m)}`);
    // Postgres writes jsonb with a space behind commas and colons
    assert.equal(miniBytes(m), JSON.stringify(m).replace(/[,:]/g, '$& ').length);
  });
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
