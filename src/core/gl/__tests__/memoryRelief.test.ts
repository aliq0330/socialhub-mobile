import assert from 'node:assert/strict';
import { test } from 'node:test';

import { reliefOf } from '../memoryRelief.ts';

test('a game gives up its 3D view first and its effects second, never at a single warning', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 19].map(reliefOf), [0, 0, 1, 1, 2, 2, 2]);
});
