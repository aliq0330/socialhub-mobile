import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addFlying, FLIGHT_MS, FLYING_MOST, type Flying } from '../flying.ts';

test('emotes of spectators: few at once, the rest is counted, none stays', () => {
  let up: Flying[] = [];
  up = addFlying(up, { userId: 'a', emoteId: 'heart' }, 0);
  up = addFlying(up, { userId: 'b', emoteId: 'heart' }, 100);
  assert.deepEqual(up.map((f) => [f.userId, f.times]), [['a', 2]], 'the same emote of others is counted on the one that flies');
  for (let i = 0; i < 40; i += 1) up = addFlying(up, { userId: `u${i}`, emoteId: ['heart', 'fire', 'laugh'][i % 3]! }, 200 + i);
  assert.ok(up.length <= FLYING_MOST);
  assert.equal(up.reduce((n, f) => n + f.times, 0), 42, 'none is lost while there is one of its kind to count it');
  assert.equal(new Set(up.map((f) => f.lane)).size, up.length);
  const later = addFlying(up, { userId: 'z', emoteId: 'heart' }, 300 + FLIGHT_MS);
  assert.deepEqual(later.map((f) => [f.userId, f.times]), [['z', 1]]);
  assert.ok(later[0]!.key > up.at(-1)!.key, 'a key is never used twice');
});
