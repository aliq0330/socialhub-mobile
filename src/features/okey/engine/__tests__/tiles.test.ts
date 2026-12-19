import assert from 'node:assert/strict';
import test from 'node:test';

import { deal, faceOf, fullDeck, isWild, makeTile, okeyFor, seededRng, shuffle, tileColor, tileValue, FALSE_OKEY_A, leftoverPoints } from '../tiles.ts';

test('the deck has 106 tiles: 104 numbered (4 colours x 13 values x 2) and 2 false okeys', () => {
  const d = fullDeck();
  assert.equal(d.length, 106);
  const seen = new Map<string, number>();
  for (const id of d.filter((x) => x < 104)) { const k = `${tileColor(id)}-${tileValue(id)}`; seen.set(k, (seen.get(k) ?? 0) + 1); }
  assert.equal(seen.size, 52);
  assert.ok([...seen.values()].every((n) => n === 2));
});

test('deal: starter 15, others 14, indicator out of the pile, 106 distinct tiles accounted for', () => {
  const dl = deal(seededRng(7), 2);
  assert.deepEqual(dl.hands.map((h) => h.length), [14, 14, 15, 14]);
  const all = [...dl.hands.flat(), ...dl.pile, dl.indicator];
  assert.equal(new Set(all).size, 106);
  assert.equal(dl.pile.length, 106 - 57 - 1);
  assert.ok(dl.indicator < 104, 'the indicator is never a false okey');
});

test('okey is the indicator +1 of the same colour, 13 wraps to 1', () => {
  assert.deepEqual(okeyFor(makeTile(2, 5)), { color: 2, value: 6 });
  assert.deepEqual(okeyFor(makeTile(1, 13)), { color: 1, value: 1 });
});

test('real okey is the wildcard, the false okey is an ordinary tile with the okey face', () => {
  const okey = okeyFor(makeTile(0, 4)); // red 5
  assert.equal(isWild(makeTile(0, 5), okey), true);
  assert.equal(isWild(makeTile(0, 5, 1), okey), true);
  assert.equal(isWild(FALSE_OKEY_A, okey), false);
  assert.deepEqual(faceOf(FALSE_OKEY_A, okey), { color: 0, value: 5 });
  assert.equal(faceOf(makeTile(0, 5), okey), null);
  assert.equal(leftoverPoints(makeTile(0, 5), okey), 5, 'a leftover okey counts its own value; the extra 101 is added by the penalty code');
  assert.equal(leftoverPoints(makeTile(3, 9), okey), 9);
});

test('shuffle is a permutation and depends on the generator', () => {
  const a = shuffle(fullDeck(), seededRng(1));
  const b = shuffle(fullDeck(), seededRng(2));
  assert.deepEqual([...a].sort((x, y) => x - y), fullDeck());
  assert.notDeepEqual(a, b);
  assert.deepEqual(a, shuffle(fullDeck(), seededRng(1)));
});
