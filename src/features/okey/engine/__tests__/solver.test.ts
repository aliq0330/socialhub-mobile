import assert from 'node:assert/strict';
import test from 'node:test';

import { bestPacking, bestPairs, candidates, canPartitionAll, findFinish } from '../solver.ts';
import { FALSE_OKEY_A, deal, makeTile as T, seededRng, type Okey } from '../tiles.ts';

const okey: Okey = { color: 3, value: 9 };
const W = T(3, 9);
const pack = (hand: number[], by: 'points' | 'covered' = 'points') => bestPacking(hand.length, candidates(hand, okey), by);

test('packs a plain hand into its sets and runs and reports the leftover', () => {
  const hand = [T(0, 1), T(0, 2), T(0, 3), T(1, 7), T(2, 7), T(3, 7), T(1, 12)];
  const p = pack(hand);
  assert.equal(p.melds.length, 2);
  assert.equal(p.points, 6 + 21);
  assert.deepEqual(p.leftover.map((i) => hand[i]), [T(1, 12)]);
});

test('the same tile is never used by two melds', () => {
  const hand = [T(0, 5), T(0, 6), T(0, 7), T(1, 5), T(2, 5)];
  const p = pack(hand, 'covered');
  const used = p.melds.flatMap((c) => c.ids);
  assert.equal(new Set(used).size, used.length);
  assert.equal(p.covered, 3);
});

test('two copies of a tile can serve two different melds', () => {
  const hand = [T(0, 5), T(0, 5, 1), T(0, 4), T(0, 6), T(1, 5), T(2, 5)];
  const p = pack(hand, 'covered');
  assert.equal(p.leftover.length, 0, 'run 4-5-6 red and set 5 red/black/blue');
});

test('wildcard completes a run and a set; 12-13-1 packs', () => {
  const hand = [T(0, 3), W, T(0, 5), T(1, 12), T(1, 13), T(1, 1)];
  const p = pack(hand, 'covered');
  assert.equal(p.leftover.length, 0);
  assert.equal(p.melds.length, 2);
});

test('false okey counts as a real tile with the okey face, not as a wildcard', () => {
  // red 3, red 4 and a false okey (yellow 9) cannot make a run: the false okey is NOT a wildcard.
  assert.equal(canPartitionAll([T(0, 3), T(0, 4), FALSE_OKEY_A], okey), false);
  // but it does complete yellow 8, yellow 10
  assert.equal(canPartitionAll([T(3, 8), FALSE_OKEY_A, T(3, 10)], okey), true);
});

test('points mode prefers the arrangement worth more points', () => {
  const hand = [T(0, 10), T(0, 11), T(0, 12), T(0, 13), T(1, 13), T(2, 13)];
  const p = pack(hand);
  assert.equal(p.points, 33 + 39, 'run 10-11-12 plus the set of three 13s beats the run 10-13 (46)');
  assert.equal(p.leftover.length, 0);
});

test('pairs: identical tiles, the wildcard completes a single tile', () => {
  const r = bestPairs([T(0, 4), T(0, 4, 1), T(1, 9), T(1, 9, 1), T(2, 2), W, T(3, 1)], okey);
  assert.equal(r.pairs.length, 3);
  assert.equal(r.singles.length, 1);
  assert.equal(bestPairs([T(0, 4), T(1, 4)], okey).pairs.length, 0);
});

test('classic finish: 15 tiles, one thrown, the other 14 all in sets/runs', () => {
  const junk = [T(0, 1), T(0, 2), T(0, 3), T(1, 5), T(2, 5), T(3, 5), T(0, 9), T(0, 10), T(0, 11), T(1, 1), T(1, 2), T(1, 3), T(2, 12), T(3, 13), T(0, 7)];
  assert.equal(findFinish(junk, okey).length, 0, 'three loose tiles: no finish');
  const good = [T(0, 1), T(0, 2), T(0, 3), T(1, 5), T(2, 5), T(3, 5), T(0, 9), T(0, 10), T(0, 11), T(0, 12), T(1, 1), T(1, 2), T(1, 3), T(1, 4), T(2, 13)];
  const f = findFinish(good, okey);
  assert.deepEqual(f.map((x) => x.discard), [T(2, 13)]);
  assert.equal(f[0]?.byPairs, false);
  assert.equal(f[0]?.groups.flat().length, 14);
});

test('classic finish by seven pairs', () => {
  const hand = [T(0, 1), T(0, 1, 1), T(1, 2), T(1, 2, 1), T(2, 3), T(2, 3, 1), T(3, 4), T(3, 4, 1), T(0, 6), T(0, 6, 1), T(1, 8), T(1, 8, 1), T(2, 12), T(2, 12, 1), T(3, 13)];
  const f = findFinish(hand, okey);
  assert.ok(f.some((x) => x.byPairs && x.discard === T(3, 13)));
});

test('speed: a full 15-tile hand with both wildcards solves in well under a second', () => {
  const dl = deal(seededRng(99), 0);
  const hand = dl.hands[0] as number[];
  const t0 = Date.now();
  for (let i = 0; i < 10; i++) bestPacking(hand.length, candidates(hand, dl.okey), 'points');
  assert.ok(Date.now() - t0 < 1500, `took ${Date.now() - t0} ms for 10 solves`);
});
