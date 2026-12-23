import assert from 'node:assert/strict';
import test from 'node:test';

import { playOut } from '../../../referee/playout.ts';
import { TILES, dominoEngine, has, isDouble, movesOf, pipsOf, type State, type View } from '../engine/engine.ts';

test('28 tiles with 168 pips', () => {
  assert.equal(TILES.length, 28);
  assert.equal(TILES.reduce((a, _, i) => a + pipsOf(i), 0), 168);
  assert.equal(new Set(TILES.map((t) => t.join())).size, 28);
});

test('what fits: both ends, once for equal ends, only the opener at the start', () => {
  const six = TILES.findIndex(([a, b]) => a === 6 && b === 6);
  assert.deepEqual(movesOf([six, 0], null, six), [{ tile: six, side: 'r' }]);
  const t = TILES.findIndex(([a, b]) => a === 5 && b === 2);
  assert.equal(movesOf([t], [5, 2], null).length, 2);
  assert.equal(movesOf([t], [5, 5], null).length, 1);
  assert.equal(movesOf([t], [1, 3], null).length, 0);
});

function whole(s: State): void {
  const all = [...Object.values(s.hands).flat(), ...s.stock, ...s.chain.map((c) => c.tile)];
  assert.equal(new Set(all).size, all.length, 'no tile twice');
  if (s.mode === 'draw' && s.gone.length === 0) assert.equal(all.length, 28);
  // The chain fits from one end to the other.
  const [first, ...rest] = s.chain;
  if (!first) return;
  let [l, r] = [...TILES[first.tile]!];
  for (const c of rest) {
    const at = c.side === 'l' ? l : r;
    assert.ok(has(c.tile, at!));
    const [a, b] = TILES[c.tile]!;
    const out = a === at ? b : a;
    assert.equal(c.out, out);
    if (c.side === 'l') l = out; else r = out;
  }
  assert.deepEqual(s.ends, [l, r]);
}

test('whole matches for two, three and four, with and without a stock, alone and in pairs', () => {
  const people = ['a', 'b', 'c', 'd'];
  for (const n of [2, 3, 4]) {
    for (const mode of ['draw', 'block']) {
      for (const sides of ['solo', 'pairs']) {
        const { last } = playOut(dominoEngine, people.slice(0, n), { mode, sides, target: 50 }, n * 100 + mode.length + sides.length, { levels: ['hard', 'medium', 'easy', 'hard'], each: (x) => whole(x.state as State) });
        const s = last.state as State;
        assert.equal(s.ending, 'target');
        assert.ok(s.points[s.winner!]! >= 50);
        assert.equal(last.winners!.length, n === 4 && sides === 'pairs' ? 2 : 1);
      }
    }
  }
});

test('the first hand opens with the highest double', () => {
  for (let seed = 1; seed < 9; seed += 1) {
    const s = dominoEngine.init(['a', 'b', 'c', 'd'], {}, { now: 0, rand: (() => { let x = seed * 0.137; return () => (x = (x * 7.31 + 0.173) % 1); })() }).state as State;
    const doubles = Object.values(s.hands).flat().filter(isDouble);
    if (doubles.length > 0) assert.equal(s.opener, Math.max(...doubles));
    assert.ok(s.hands[s.turn]!.includes(s.opener!));
  }
});

test('nobody sees the tiles of the others, nor what they drew', () => {
  playOut(dominoEngine, ['a', 'b'], { mode: 'draw' }, 5, { each: (x) => {
    const s = x.state as State;
    const v = dominoEngine.view(s, 'a') as View & { hands?: unknown };
    assert.equal(v.hands, undefined);
    assert.equal(typeof v.stock, 'number');
    assert.ok(v.log.every((e) => e.kind !== 'draw' || e.by === 'a' || e.tile === undefined));
    assert.deepEqual((dominoEngine.view(s, null) as View).mine, []);
  } });
});

test('who leaves: the others go on, the last one has won', () => {
  const ctx = { now: 0, rand: () => 0.37 };
  let s = dominoEngine.init(['a', 'b', 'c'], { mode: 'draw' }, ctx);
  s = dominoEngine.leave(s.state, s.state.turn, ctx);
  assert.equal(s.done, false);
  assert.equal(s.state.gone.includes(s.state.turn), false);
  const left = s.state.players.filter((p) => !s.state.gone.includes(p));
  s = dominoEngine.leave(s.state, left[0]!, ctx);
  assert.equal(s.done, true);
  assert.deepEqual(s.winners, [left[1]]);
});

test('drawing only when nothing fits', () => {
  playOut(dominoEngine, ['a', 'b'], { mode: 'draw' }, 11, { each: (x) => {
    const s = x.state as State;
    if (s.phase === 'move' && movesOf(s.hands[s.turn]!, s.ends, s.opener).length > 0) assert.throws(() => dominoEngine.act(s, s.turn, { type: 'draw' }, { now: 0, rand: () => 0.5 }), /illegal_move/);
  } });
});
