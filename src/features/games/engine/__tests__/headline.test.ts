import assert from 'node:assert/strict';
import { test } from 'node:test';

import { headline } from '../headline.ts';

const row = (userId: string, outcome: 'win' | 'loss' | 'draw') => ({ userId, outcome });

test('a side that wins together is no draw', () => {
  const side = [row('a', 'win'), row('b', 'win'), row('c', 'loss'), row('d', 'loss')];
  assert.deepEqual(headline(side, 'b'), { kind: 'me' });
  assert.deepEqual(headline(side, 'c'), { kind: 'won', ids: ['a', 'b'] });
  assert.deepEqual(headline(side, null), { kind: 'won', ids: ['a', 'b'] });
});

test('equal best scores are a draw for everybody, one winner is named, nothing is nothing', () => {
  assert.deepEqual(headline([row('a', 'draw'), row('b', 'draw'), row('c', 'loss')], 'c'), { kind: 'draw' });
  assert.deepEqual(headline([row('a', 'win'), row('b', 'loss')], 'b'), { kind: 'won', ids: ['a'] });
  assert.deepEqual(headline([], 'a'), { kind: 'none' });
});
