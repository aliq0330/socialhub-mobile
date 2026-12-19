import assert from 'node:assert/strict';
import test from 'node:test';

import { extendMeld, meldPoints, readMeld, readPair, readRuns, readSet } from '../melds.ts';
import { FALSE_OKEY_A, FALSE_OKEY_B, makeTile as T, type Okey } from '../tiles.ts';

const okey: Okey = { color: 3, value: 9 }; // yellow 9 is the wildcard in these tests
const W = T(3, 9);

test('set: same value, different colours, 3 or 4 tiles', () => {
  assert.ok(readSet([T(0, 7), T(1, 7), T(2, 7)], okey));
  assert.ok(readSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7)], okey));
  assert.equal(readSet([T(0, 7), T(0, 7, 1), T(2, 7)], okey), null, 'two reds');
  assert.equal(readSet([T(0, 7), T(1, 8), T(2, 7)], okey), null, 'values differ');
  assert.equal(readSet([T(0, 7), T(1, 7)], okey), null, 'too short');
  assert.equal(readSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7), W], okey), null, 'five tiles');
});

test('set with the wildcard takes a missing colour; the wildcard cannot duplicate a colour', () => {
  const m = readSet([T(0, 7), T(1, 7), W], okey);
  assert.ok(m);
  assert.equal(m.tiles.length, 3);
  assert.equal(new Set(m.tiles.map((t) => t.color)).size, 3);
  assert.equal(readSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7), W].slice(0, 3).concat([W]), okey)?.tiles.length, 4);
  assert.equal(readSet([T(0, 7), T(1, 7), T(2, 7), T(3, 7)].slice(0, 3).concat([T(3, 7), W]), okey), null);
});

test('run: consecutive same colour, 3+ tiles; 12-13-1 yes, 13-1-2 no', () => {
  assert.ok(readRuns([T(0, 3), T(0, 4), T(0, 5)], okey).length > 0);
  assert.ok(readRuns([T(1, 12), T(1, 13), T(1, 1)], okey).length > 0, '12-13-1');
  assert.ok(readRuns([T(1, 11), T(1, 12), T(1, 13), T(1, 1)], okey).length > 0, '11-12-13-1');
  assert.equal(readRuns([T(1, 13), T(1, 1), T(1, 2)], okey).length, 0, '13-1-2');
  assert.equal(readRuns([T(1, 3), T(2, 4), T(1, 5)], okey).length, 0, 'mixed colours');
  assert.equal(readRuns([T(1, 3), T(1, 4), T(1, 6)], okey).length, 0, 'gap');
  assert.equal(readRuns([T(1, 3), T(1, 3, 1), T(1, 4)], okey).length, 0, 'duplicate value');
});

test('run with the wildcard fills a gap or extends an end', () => {
  const gap = readRuns([T(0, 3), W, T(0, 5)], okey);
  assert.equal(gap.length, 1);
  assert.deepEqual(gap[0]?.tiles.map((t) => t.value), [3, 4, 5]);
  const ends = readRuns([T(0, 3), T(0, 4), W], okey);
  assert.equal(ends.length, 2, 'wildcard can be 2 or 5');
  assert.equal(readMeld([T(0, 3), T(0, 4), W], okey) && meldPoints(readMeld([T(0, 3), T(0, 4), W], okey)!), 12, 'the better reading (3-4-5) scores 12');
});

test('false okey is a plain tile showing the okey face (yellow 9)', () => {
  const m = readMeld([T(3, 8), FALSE_OKEY_A, T(3, 10)], okey);
  assert.ok(m && m.kind === 'run');
  assert.equal(m.tiles.every((t) => !t.wild), true);
  assert.equal(readMeld([T(0, 9), T(1, 9), FALSE_OKEY_A], okey)?.kind, 'set', 'yellow 9 + red 9 + black 9');
  assert.equal(readMeld([FALSE_OKEY_B, FALSE_OKEY_A, T(0, 9)], okey), null, 'two false okeys are both yellow 9: same colour twice');
  assert.equal(readMeld([T(3, 8), FALSE_OKEY_A, T(3, 10), T(3, 11)], okey)?.tiles.length, 4);
});

test('pairs: identical faces, a wildcard with anything, false okey equals the okey face', () => {
  assert.ok(readPair([T(0, 4), T(0, 4, 1)], okey));
  assert.equal(readPair([T(0, 4), T(1, 4)], okey), null);
  assert.ok(readPair([T(0, 4), W], okey));
  assert.ok(readPair([FALSE_OKEY_A, FALSE_OKEY_B], okey), 'two false okeys are an identical pair');
  assert.equal(readPair([FALSE_OKEY_A, T(2, 9)], okey), null);
});

test('extend: runs grow at both ends, sets up to 4, pairs never', () => {
  const run = readMeld([T(0, 5), T(0, 6), T(0, 7)], okey)!;
  assert.equal(extendMeld(run, T(0, 8), okey)?.tiles.length, 4);
  assert.equal(extendMeld(run, T(0, 4), okey)?.tiles.length, 4);
  assert.equal(extendMeld(run, T(0, 10), okey), null, 'not adjacent');
  assert.equal(extendMeld(run, T(1, 8), okey), null, 'wrong colour');
  assert.equal(extendMeld(run, W, okey)?.tiles.length, 4, 'the wildcard fits an end');
  const top = readMeld([T(0, 11), T(0, 12), T(0, 13)], okey)!;
  assert.equal(extendMeld(top, T(0, 1), okey)?.tiles.length, 4, '11-12-13-1');
  const wrapped = readMeld([T(0, 12), T(0, 13), T(0, 1)], okey)!;
  assert.equal(extendMeld(wrapped, T(0, 2), okey), null, 'no 13-1-2');
  const set3 = readMeld([T(0, 7), T(1, 7), T(2, 7)], okey)!;
  assert.equal(extendMeld(set3, T(3, 7), okey)?.tiles.length, 4);
  assert.equal(extendMeld(set3, T(2, 7, 1), okey), null, 'colour already there');
  const set4 = readMeld([T(0, 7), T(1, 7), T(2, 7), T(3, 7)], okey)!;
  assert.equal(extendMeld(set4, W, okey), null, 'full');
  const pair = readPair([T(0, 4), T(0, 4, 1)], okey)!;
  assert.equal(extendMeld(pair, T(0, 4), okey), null);
});
