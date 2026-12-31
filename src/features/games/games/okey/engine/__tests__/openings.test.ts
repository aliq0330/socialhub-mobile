import assert from 'node:assert/strict';
import test from 'node:test';

import { openingsAfter } from '../openings.ts';
import type { PublicEvent } from '../types.ts';

const open = (seat: 0 | 1 | 2 | 3, total: number, pairs = false): PublicEvent => ({ e: 'open', seat, melds: [], total, pairs });

test('what everybody opened with: the first opening of the hand, points or pairs, gone after taking back and in the next hand', () => {
  const a = openingsAfter(undefined, [open(0, 102)], [true, false, false, false]);
  assert.deepEqual(a, [{ total: 102, pairs: false }, null, null, null]);
  const b = openingsAfter(a, [open(0, 12), open(2, 5, true)], [true, false, true, false]);
  assert.deepEqual(b, [{ total: 102, pairs: false }, null, { total: 5, pairs: true }, null], 'more groups later change nothing');
  assert.deepEqual(openingsAfter(b, [], [false, false, true, false]), [null, null, { total: 5, pairs: true }, null], 'taken back');
  assert.deepEqual(openingsAfter(b, [], [false, false, false, false]), [null, null, null, null], 'the next hand starts empty');
});

test('a match that began before this was kept has no number for an old opening', () => {
  assert.deepEqual(openingsAfter(undefined, [], [true, false, false, false]), [null, null, null, null]);
});
