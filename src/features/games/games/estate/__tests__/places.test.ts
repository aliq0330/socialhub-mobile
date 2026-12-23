import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { FIELDS, TILES } from '../engine/board.ts';
import { HALF, MAP_AT, ON_MAP, fieldAt, isCorner, spotOf, standOn, wayTo } from '../view/places.ts';

describe('Şehrin Sahibi: places on the board', () => {
  it('finds every field where it is drawn, and its neighbours next to it', () => {
    for (let i = 0; i < FIELDS; i += 1) {
      const s = spotOf(i);
      assert.equal(fieldAt(s.x, s.z), i);
      const n = spotOf((i + 1) % FIELDS);
      const d = Math.hypot(s.x - n.x, s.z - n.z);
      assert.ok(Math.abs(d - (isCorner(i) || isCorner((i + 1) % FIELDS) ? 1.3 : 1)) < 1e-6, `${i}: ${d}`);
    }
    assert.equal(fieldAt(0, 0), null);
    assert.equal(fieldAt(HALF + 1, 0), null);
  });
  it('keeps six figures on one field apart and inside it', () => {
    for (const i of [0, 3, 8, 13, 20, 24, 30]) for (let n = 1; n <= 6; n += 1) {
      const all = Array.from({ length: n }, (_, k) => standOn(i, k, n));
      for (const [k, a] of all.entries()) { assert.equal(fieldAt(a.x, a.z), i); for (const b of all.slice(k + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.28); }
    }
  });
  it('walks over the start', () => {
    assert.deepEqual(wayTo(30, 2), [31, 0, 1, 2]);
    assert.deepEqual(wayTo(5, 2, true), [4, 3, 2]);
  });
  it('has every city and sight on the map, in the sea in the middle', () => {
    for (const t of TILES) if (t.kind === 'city' || t.kind === 'sight') { const p = ON_MAP[t.id]!; assert.ok(Math.abs(p.x) < 3 && Math.abs(p.z - MAP_AT.z) < 1.2, t.id); }
  });
});
