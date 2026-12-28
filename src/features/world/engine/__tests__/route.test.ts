import assert from 'node:assert/strict';
import { it } from 'node:test';

import { alongRoute, isRoute, MAX_ROUTE_POINTS, offRoute, packRoute, readRoute, routeLength } from '../route.ts';

const L = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 4 }];

it('walks along the points and stops at the end', () => {
  assert.equal(routeLength(L), 7);
  assert.deepEqual(alongRoute(L, 1), { x: 1, z: 0, rot: Math.PI / 2, done: false });
  assert.deepEqual(alongRoute(L, 5), { x: 3, z: 2, rot: 0, done: false });
  assert.deepEqual(alongRoute(L, 99), { x: 3, z: 4, rot: 0, done: true });
  assert.equal(alongRoute([{ x: 1, z: 1 }], 1).done, true);
});

it('knows how far somebody is from the way', () => {
  assert.equal(offRoute(L, { x: 1, z: 0 }), 0);
  assert.equal(offRoute(L, { x: 1.5, z: 2 }), 1.5);
  assert.equal(offRoute([], { x: 0, z: 0 }), Infinity);
});

it('travels as plain numbers and refuses rubbish', () => {
  const p = packRoute(L);
  assert.deepEqual(readRoute(p), L);
  assert.equal(readRoute(undefined), null);
  assert.equal(isRoute(p), true);
  for (const bad of [[], [1], [1, 2, 3], ['1', 2], [1, NaN], [1, 1e9], Array(MAX_ROUTE_POINTS * 2 + 2).fill(1), 'x', null]) assert.equal(isRoute(bad), false, JSON.stringify(bad));
});
