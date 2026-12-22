import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { RefereeGame } from '../../../referee/types.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { LAST, TRACK, YARD, fieldOf, legalMoves, ludoEngine, type State, type View } from '../engine/engine.ts';

const game = ludoEngine as RefereeGame;
const P4 = ['a', 'b', 'c', 'd'];

function position(pawns: Record<string, number[]>, dice: number | null, turn = 'a', players = ['a', 'b']) {
  const m = makeMatch(game, players, {}, 2);
  const s = m.engine<State>();
  m.put({ ...s, pawns: { ...s.pawns, ...pawns }, dice, turn, tries: 0 });
  return m;
}

describe('kızma birader rules', () => {
  it('seats two players across from each other', () => {
    const v = makeMatch(game, ['a', 'b']).view<View>('a');
    assert.deepEqual(v.color, { a: 0, b: 2 });
    assert.equal(fieldOf(2, 0), 20);
    assert.equal(fieldOf(2, TRACK), null);
  });

  it('needs a six to leave the yard and never stacks two own pawns', () => {
    const b = { players: ['a', 'b'], color: { a: 0, b: 2 }, gone: [] };
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [-1, -1, 3, 7], b: [] } }, 'a', 5), [2, 3]);
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [-1, -1, 3, 7], b: [] } }, 'a', 4), [3]);
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [-1, 0, 3, 7], b: [] } }, 'a', 6), [1, 2, 3], 'own pawn on the start field');
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [38, 41, 42, 43], b: [] } }, 'a', 3), [], 'home fields are taken');
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [40, 41, -1, -1], b: [] } }, 'a', 2), [1], 'no jumping over an own pawn inside the home row');
    assert.deepEqual(legalMoves({ ...b, pawns: { a: [LAST - 2, -1, -1, -1], b: [] } }, 'a', 3), [], 'exact count only');
  });

  it('sends a rival back to the yard', () => {
    // b (colour 2) with progress 5 stands on field 25.
    const m = position({ a: [22, -1, -1, -1], b: [5, -1, -1, -1] }, 3);
    assert.equal(m.act('a', { type: 'move', pawn: 0 }), null);
    const v = m.view<View>('b');
    assert.equal(v.pawns.b![0], YARD);
    assert.equal(v.turn, 'b');
    assert.deepEqual(v.log.at(-1)!.hit, { player: 'b', pawn: 0, from: 5 });
  });

  it('a six rolls again, other numbers pass the turn, wrong moves are refused', () => {
    const m = position({ a: [1, -1, -1, -1] }, 6);
    assert.equal(m.act('b', { type: 'roll' }), 'not_your_turn');
    assert.equal(m.act('a', { type: 'roll' }), 'wrong_phase');
    assert.equal(m.act('a', { type: 'move', pawn: 7 }), 'invalid_action');
    assert.equal(m.act('a', { type: 'move', pawn: 0 }), null);
    assert.equal(m.view<View>('a').turn, 'a');
    assert.equal(m.act('a', { type: 'move', pawn: 0 }), 'wrong_phase');
    const m2 = position({ a: [1, 5, -1, -1] }, 4);
    assert.equal(m2.act('a', { type: 'move', pawn: 0 }), 'illegal_move', 'an own pawn stands on the target');
  });

  it('gives three tries for a six while every pawn is in the yard', () => {
    let three = 0;
    for (let seed = 0; seed < 60; seed += 1) {
      const m = makeMatch(game, ['a', 'b'], {}, seed);
      const first = m.view<View>('a').turn;
      let rolls = 0;
      while (m.view<View>('a').turn === first && m.view<View>('a').dice === null) {
        m.act(first, { type: 'roll' });
        rolls += 1;
      }
      assert.ok(rolls <= 3);
      if (rolls === 3 && m.view<View>('a').turn !== first) three += 1;
    }
    assert.ok(three > 20);
  });

  it('moves for a sleeping player and ends a match nobody plays', () => {
    const m = makeMatch(game, P4, {}, 4);
    for (let i = 0; i < 60 && !m.done; i += 1) m.expire();
    assert.ok(m.done);
  });

  it('goes on without a player who left; with one left the match is over', () => {
    const m = makeMatch(game, ['a', 'b', 'c'], {}, 4);
    m.leave('b');
    assert.ok(!m.done);
    assert.notEqual(m.view<View>('a').turn, 'b');
    m.leave('c');
    assert.ok(m.done);
    assert.ok(m.last.state.scores.a! > m.last.state.scores.c!);
  });

  it('plays whole matches with 2, 3 and 4 players; the ranking follows the order of finishing', () => {
    let hard = 0;
    for (let seed = 0; seed < 60; seed += 1) {
      const players = P4.slice(0, 2 + (seed % 3));
      const m = makeMatch(game, players, { pawns: seed % 2 ? 2 : 4 }, seed);
      playOut(game, m, players, ['hard', 'easy']);
      const v = m.view<View>(null);
      const order = [...players].sort((x, y) => m.last.state.scores[y]! - m.last.state.scores[x]!);
      assert.deepEqual(order.slice(0, v.finished.length), v.finished);
      assert.ok(v.pawns[v.finished[0]!]!.every((p) => p >= TRACK));
      if (players.length === 2 && v.finished[0] === 'a') hard += 1;
    }
    assert.ok(hard >= 10, `hard won ${hard}/20 two-player matches`);
  });
});
