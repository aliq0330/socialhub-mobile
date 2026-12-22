import assert from 'node:assert/strict';
import { test } from 'node:test';

import { HAND } from '../engine/engine.ts';
import { fan, fromView, land, seats, type Shown } from '../view/shown.ts';

const start: Shown = { pile: [{ card: 3, by: null }], color: 0, dir: 1, counts: { a: 2, b: 5 } };

test('the table follows the events: a card leaves the hand, a draw fills it, a new hand deals to those who stayed', () => {
  const played = land(start, { seq: 1, kind: 'card', by: 'a', card: 9, color: 2, dir: -1 });
  assert.deepEqual([played.pile.at(-1), played.color, played.dir, played.counts], [{ card: 9, by: 'a' }, 2, -1, { a: 1, b: 5 }]);
  assert.equal(land(played, { seq: 2, kind: 'draw', by: 'b', count: 4 }).counts.b, 9);
  assert.deepEqual(land(played, { seq: 3, kind: 'deal', by: 'a', card: 1, color: 1 }, ['b']).counts, { a: HAND, b: 0 });
  assert.equal(land(start, { seq: 4, kind: 'pass', by: 'a' }), start);
});

test('only the last nine cards of the pile are drawn', () => {
  const s = fromView({ pile: Array.from({ length: 30 }, (_, i) => i), color: 1, dir: 1, counts: { a: 1 } });
  assert.deepEqual(s.pile.map((p) => p.card), [21, 22, 23, 24, 25, 26, 27, 28, 29]);
});

test('every number of rivals has its own seats, and no two sit on each other', () => {
  for (let n = 1; n <= 7; n += 1) {
    const all = seats(n);
    assert.equal(all.length, n);
    all.forEach(([x, y], i) => all.slice(i + 1).forEach(([a, b]) => assert.ok(Math.abs(x - a) >= 0.24 || Math.abs(y - b) >= 0.13, `${n}: ${x},${y} ${a},${b}`)));
  }
});

test('a hand of any size stays on the screen of a small phone', () => {
  for (const n of [1, 2, 7, 11, 12, 20, 30]) for (const w of [320, 390, 844]) {
    for (const p of fan(n, w, 190, 62, 92)) assert.ok(p.x >= 31 && p.x <= w - 31 && p.y > 0 && p.y < 190, `${n} ${w} ${JSON.stringify(p)}`);
  }
});
