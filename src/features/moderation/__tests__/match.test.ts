import assert from 'node:assert/strict';
import test from 'node:test';

import { adviceFor, fieldsFor, sameNumbers, stepped } from '../domain/match.ts';
import { mapMatch, mapMatchNumbers } from '../services/mappers.ts';

const numbers = { wait_s: 120, extra_s: 60, extras: 2, vote_s: 15, open_at: 2, alone_s: 120 };
const hall = (more = {}) => ({ matches: 20, people: 3.4, with_bots: 4, waited_s: 90, votes: 5, bots: 4, plain: 3, more: 1, left: 2, lost: 1, seats: 8, numbers, standard: numbers, ...more });
const one = (h: object | null, more = {}) => {
  const g = mapMatch({ days: 1, games: [{ game_id: 'dodgeball', searches: 30, people: 12, found: 25, gave_up: 5, wait_s: 21, hours: [{ hour: 21, n: 9 }], hall: h, ...more }] })[0];
  assert.ok(g);
  return g;
};

test('the answer of the server, whole and broken', () => {
  const g = one(hall());
  assert.deepEqual([g.gameId, g.searches, g.wait, g.hours[0]?.hour, g.hall?.people, g.hall?.waited, g.hall?.numbers.openAt], ['dodgeball', 30, 21, 21, 3.4, 90, 2]);
  assert.equal(one(null, { wait_s: null }).hall, null);
  assert.equal(one(null, { wait_s: null }).wait, null);
  assert.deepEqual(mapMatch({ games: [{ searches: 3 }, 'x'] }), []);
  assert.deepEqual(mapMatch(null), []);
});

test('a step stays inside the limits', () => {
  const [wait] = fieldsFor(8);
  assert.ok(wait);
  assert.deepEqual([stepped(wait, 120, 1), stepped(wait, 120, -1), stepped(wait, 295, 1), stepped(wait, 30, -1)], [135, 105, 300, 30]);
  assert.deepEqual(fieldsFor(2).map((f) => f.key), ['alone']);
  assert.equal(fieldsFor(5).find((f) => f.key === 'openAt')?.max, 5);
  const n = mapMatchNumbers(numbers);
  assert.ok(sameNumbers(n, { ...n }));
  assert.ok(!sameNumbers(n, { ...n, vote: 20 }));
});

test('a suggestion only when the numbers say enough', () => {
  assert.equal(adviceFor(one(hall())), null);
  assert.equal(adviceFor(one(hall({ with_bots: 16 }))), 'longer');
  assert.equal(adviceFor(one(hall({ matches: 9, with_bots: 9 }))), null, 'nine matches say nothing');
  assert.equal(adviceFor(one(hall({ with_bots: 16, left: 20 }))), 'shorter', 'people walking out come first');
  assert.equal(adviceFor(one(hall({ votes: 12, more: 9 }))), 'more');
  assert.equal(adviceFor(one(hall({ seats: 2, with_bots: 20, left: 20 }))), null, 'a game of two has no clock');
  assert.equal(adviceFor(one(null, { gave_up: 15 })), 'few');
});
