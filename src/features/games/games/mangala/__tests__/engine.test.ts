import assert from 'node:assert/strict';
import test from 'node:test';

import { playOut } from '../../../referee/playout.ts';
import { across, sow, startBoard } from '../engine/board.ts';
import { mangalaEngine, type State } from '../engine/engine.ts';

const put = (o: Record<number, number>): number[] => Array.from({ length: 14 }, (_, i) => o[i] ?? 0);
const sum = (b: readonly number[]) => b.reduce((a, n) => a + n, 0);

test('the first stone stays in its own pit, the others go round', () => {
  const s = sow(startBoard(), 0, 0);
  assert.deepEqual(s.path, [0, 1, 2, 3]);
  assert.equal(s.board[0], 1);
  assert.equal(s.end, null);
});
test('the last stone in the own treasure gives another turn', () => {
  const s = sow(startBoard(), 0, 3);
  assert.deepEqual(s.path, [3, 4, 5, 6]);
  assert.equal(s.end, 'again');
});
test('a single stone moves on, and the treasure of the other one is passed over', () => {
  assert.deepEqual(sow(put({ 2: 1, 9: 3 }), 0, 2).path, [3]);
  const long = sow(put({ 5: 10, 1: 1, 9: 3 }), 0, 5);
  assert.equal(long.path.includes(13), false);
  assert.deepEqual(long.path, [5, 6, 7, 8, 9, 10, 11, 12, 0, 1]);
});
test('making a pit of the other side even wins it', () => {
  const s = sow(put({ 5: 3, 0: 1, 7: 3, 9: 2 }), 0, 5);
  assert.deepEqual([s.end, s.won, s.board[6], s.board[7]], ['even', 4, 5, 0]);
  assert.equal(sow(put({ 5: 3, 0: 1, 7: 2, 9: 2 }), 0, 5).end, null);
});
test('the last stone in an empty pit of my own takes the pit across too', () => {
  const s = sow(put({ 1: 3, 0: 2, 9: 5, 12: 1 }), 0, 1);
  assert.equal(across(3), 9);
  assert.deepEqual([s.end, s.from, s.won, s.board[6]], ['empty', [3, 9], 6, 6]);
  assert.equal(sow(put({ 1: 3, 0: 2, 12: 1 }), 0, 1).end, null);
});
test('who runs out of stones first gets all that is left', () => {
  const s = sow(put({ 5: 1, 6: 20, 9: 4, 13: 23 }), 0, 5);
  assert.deepEqual(s.sweep, { by: 0, won: 4 });
  assert.equal(s.board[6], 25);
  assert.equal(sum(s.board), 48);
});
test('whole matches: 48 stones stay 48, the sets are counted in halves', () => {
  for (const sets of [1, 3, 5]) {
    for (let seed = 1; seed <= 5; seed += 1) {
      const { last, slowest } = playOut(mangalaEngine, ['a', 'b'], { sets }, seed * 7 + sets, { levels: ['easy', 'hard'], each: (x) => assert.equal(sum((x.state as State).board), 48) });
      const s = last.state as State;
      assert.equal(s.ending, 'sets');
      assert.equal(s.points.a! + s.points.b!, s.history.length * 2);
      assert.ok(slowest < 1500, `${slowest} ms`);
    }
  }
});
test('only pits of my own with stones in them', () => {
  const ctx = { now: 0, rand: () => 0.9 };
  const s = mangalaEngine.init(['a', 'b'], {}, ctx);
  for (const pit of [6, 7]) assert.throws(() => mangalaEngine.act(s.state, 'a', { type: 'sow', pit }, ctx), /illegal_move/);
  assert.throws(() => mangalaEngine.act(s.state, 'a', { type: 'sow', pit: 13 }, ctx), /invalid_action/);
  assert.throws(() => mangalaEngine.act(s.state, 'b', { type: 'sow', pit: 7 }, ctx), /not_your_turn/);
});
