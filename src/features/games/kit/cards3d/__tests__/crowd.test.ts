import assert from 'node:assert/strict';
import test from 'node:test';

import { crowded, headroom } from '../crowd.ts';

const row = (xs: number[], y = 90) => xs.map((x) => ({ x, y, wide: 116, side: 'over' as const }));

test('three names in a row are full on a wide screen and small when they would touch', () => {
  assert.equal(crowded(row([300, 512, 724]), 1024), false);
  assert.equal(crowded(row([110, 160, 210]), 390), true);
});
test('names above each other or on other sides do not count; a very narrow phone always gets the small ones', () => {
  assert.equal(crowded([...row([100]), ...row([140], 200)], 390), false);
  assert.equal(crowded(row([160]), 320), true);
});
test('only a short screen keeps extra room under the bar', () => {
  assert.equal(headroom(568), 40);
  assert.equal(headroom(844), 0);
  assert.equal(headroom(0), 0);
});
