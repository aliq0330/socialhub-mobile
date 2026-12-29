import assert from 'node:assert/strict';
import test from 'node:test';

import { fillOf, sizeOf } from '../domain/plan.ts';

test('a size is told in the unit people read it in', () => {
  assert.deepEqual([0, 1023, 1536, 500 * 1024 * 1024, 3 * 1024 ** 4].map(sizeOf), [
    { value: 0, unit: 'B' }, { value: 1023, unit: 'B' }, { value: 1.5, unit: 'KB' }, { value: 500, unit: 'MB' }, { value: 3072, unit: 'GB' },
  ]);
});

test('the mark changes at two thirds and at nine tenths', () => {
  assert.deepEqual([0, 65, 66, 89, 90, 120].map((n) => fillOf(n, 100)), ['fine', 'fine', 'watch', 'watch', 'full', 'full']);
});
