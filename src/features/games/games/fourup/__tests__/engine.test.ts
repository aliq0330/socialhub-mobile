import assert from 'node:assert/strict';
import test from 'node:test';

import { playOut } from '../../../referee/playout.ts';
import { GRIDS, emptyCells, linesOf, rest, winning } from '../engine/board.ts';
import { fourupEngine, type State } from '../engine/engine.ts';
import { chooseCol } from '../engine/think.ts';

const g = GRIDS[7]!;
const after = (cols: readonly number[]) => { const c = emptyCells(g); let at = 0; cols.forEach((col, i) => { at = rest(c, g, col) * 7 + col; c[at] = (i % 2) + 1; }); return { c, at }; };

test('the board has 69 lines of four, discs fall to the bottom, a full column is closed', () => {
  assert.equal(linesOf(g).length, 69);
  const { c } = after([3, 3, 3, 3, 3, 3]);
  assert.equal(rest(c, g, 3), -1);
  assert.deepEqual([c[3], c[10]], [1, 2]);
});

test('four in every direction, and a longer row is shown whole', () => {
  assert.deepEqual(winning(after([0, 0, 1, 1, 2, 2, 3]).c, g, 3), [0, 1, 2, 3]);
  assert.equal(winning(after([0, 1, 0, 1, 0, 1, 0]).c, g, 21).length, 4);
  const d = after([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
  assert.deepEqual(winning(d.c, g, d.at), [0, 8, 16, 24]);
  const five = emptyCells(g);
  [0, 1, 2, 3, 4].forEach((i) => { five[i] = 2; });
  assert.equal(winning(five, g, 2).length, 5);
});

test('the computer takes a win and stops one', () => {
  for (const level of ['medium', 'hard'] as const) {
    assert.equal(chooseCol(after([0, 6, 1, 6, 2, 5]).c, g, 1, level, () => 0.5), 3);
    assert.equal(chooseCol(after([0, 6, 1, 6, 2]).c, g, 2, level, () => 0.5), 3);
  }
});

test('matches of every size and length end with a fair count', () => {
  for (const columns of [7, 8, 9]) {
    for (const rounds of [1, 3, 5]) {
      const { last, slowest } = playOut(fourupEngine, ['a', 'b'], { columns, rounds }, columns * 10 + rounds, { levels: ['medium', 'easy'] });
      const s = last.state as State;
      assert.equal(s.ending, 'rounds');
      assert.ok(s.wins.a! + s.wins.b! <= rounds);
      assert.equal(s.winner, s.wins.a === s.wins.b ? null : s.wins.a! > s.wins.b! ? 'a' : 'b');
      assert.ok(slowest < 900, `${slowest} ms`);
    }
  }
});

test('the hard computer answers in time', () => {
  const t = performance.now();
  chooseCol(after([3, 3]).c, g, 1, 'hard', () => 0.5);
  assert.ok(performance.now() - t < 1500);
});

test('who lost begins the next round, and full columns are refused', () => {
  const ctx = { now: 0, rand: () => 0.9 };
  let s = fourupEngine.init(['a', 'b'], { rounds: 3 }, ctx);
  for (const [p, col] of [['a', 0], ['b', 6], ['a', 1], ['b', 6], ['a', 2], ['b', 6], ['a', 3]] as const) s = fourupEngine.act(s.state, p, { type: 'drop', col }, ctx);
  assert.equal(s.phase, 'break');
  s = fourupEngine.act(s.state, 'a', { type: 'next' }, ctx);
  s = fourupEngine.act(s.state, 'b', { type: 'next' }, ctx);
  assert.equal(s.state.turn, 'b');
  for (let i = 0; i < 6; i += 1) s = fourupEngine.act(s.state, i % 2 ? 'a' : 'b', { type: 'drop', col: 3 }, ctx);
  assert.throws(() => fourupEngine.act(s.state, 'b', { type: 'drop', col: 3 }, ctx), /illegal_move/);
  assert.throws(() => fourupEngine.act(s.state, 'b', { type: 'drop', col: 7 }, ctx), /invalid_action/);
});
