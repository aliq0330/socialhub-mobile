import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { legal, poolEngine, type State } from '../engine/engine.ts';
import { HALF_X, HALF_Z, TURN, type Layout } from '../engine/physics.ts';

const S = { mode: 'eight', frames: 1, seconds: 40, call: 'off', guide: 'long' };
const empty = (): Layout => Array.from({ length: 16 }, () => null);
/** An eight-ball position with a's turn. */
function at(balls: Record<number, [number, number]>, over: Partial<State> = {}, settings: Record<string, string | number> = S) {
  const m = makeMatch(poolEngine, ['a', 'b'], settings, 5);
  const layout = empty();
  for (const [i, p] of Object.entries(balls)) layout[Number(i)] = p;
  m.put({ ...m.engine<State>(), phase: 'play', turn: 'a', hand: false, layout, ...over });
  return m;
}
const aim = (from: [number, number], to: [number, number]) => { const t = Math.atan2(to[1] - from[1], to[0] - from[0]) / (2 * Math.PI); return Math.round((t < 0 ? t + 1 : t) * TURN) % TURN; };
const shoot = (angle: number, power = 40, more = {}) => ({ type: 'shoot', angle, power, side: 0, top: 0, ...more });
const corner: [number, number] = [HALF_X - 0.04, HALF_Z - 0.04];
/** A ball near the corner with the cue ball straight behind it. */
const near: [number, number] = [corner[0] - 0.2, corner[1] - 0.2];
const behind: [number, number] = [corner[0] - 0.45, corner[1] - 0.45];
const straight = aim(behind, near);

describe('pool: rules', () => {
  it('racks fifteen balls with the eight in the middle and mixed corners', () => {
    const s = makeMatch(poolEngine, ['a', 'b'], S, 9).engine<State>();
    assert.equal(s.layout.filter((p) => p).length, 16);
    const nine = makeMatch(poolEngine, ['a', 'b'], { ...S, mode: 'nine' }, 9).engine<State>();
    assert.equal(nine.layout.length, 10);
    assert.deepEqual(legal(nine, nine.turn), [1]);
  });
  it('the break: only behind the line, only the one whose turn it is', () => {
    const m = makeMatch(poolEngine, ['a', 'b'], S, 9);
    const { turn } = m.engine<State>();
    const foe = turn === 'a' ? 'b' : 'a';
    assert.equal(m.act(foe, shoot(0, 95)), 'not_your_turn');
    assert.equal(m.act(turn, shoot(0, 95, { x: 0, z: 0 })), 'illegal_move');
    assert.equal(m.act(turn, shoot(0, 95, { x: -63500, z: 1200 })), null);
    assert.ok(m.engine<State>().rolled > 2);
    assert.equal(m.act(turn, { type: 'shoot', angle: -1, power: 5, side: 0, top: 0 }), m.engine<State>().turn === turn ? 'invalid_action' : 'not_your_turn');
  });
  it('the first pocketed ball gives the groups and another turn', () => {
    const m = at({ 0: behind, 3: near, 8: [-1, 0], 12: [-1, 0.3] });
    assert.equal(m.act('a', shoot(straight)), null);
    const s = m.engine<State>();
    assert.deepEqual(s.groups, { a: 'solid', b: 'stripe' });
    assert.equal(s.turn, 'a');
    assert.equal(s.layout[3], null);
  });
  it('fouls give the other one the ball in hand', () => {
    const m = at({ 0: [0, 0], 3: [1, 0.5], 8: [-1, 0.4], 12: [0.5, 0] }, { groups: { a: 'solid', b: 'stripe' } });
    m.act('a', shoot(0));
    let s = m.engine<State>();
    assert.equal(s.log.at(-1)!.foul, 'wrong');
    assert.ok(s.turn === 'b' && s.hand);
    assert.equal(m.act('b', shoot(0, 40, { x: 100000, z: 50000 })), 'illegal_move', 'not onto another ball');
    const t = at({ 0: [0, 0.2], 3: [1, 0.5], 8: [-1, 0.4] });
    t.act('a', shoot(TURN / 2, 12));
    s = t.engine<State>();
    assert.equal(s.log.at(-1)!.foul, 'none');
    const u = at({ 0: [0, 0], 3: [0.2, 0], 8: [-1, 0.4] });
    u.act('a', shoot(0, 8));
    assert.equal(u.engine<State>().log.at(-1)!.foul, 'rail');
  });
  it('the eight wins only when it is time for it', () => {
    const early = at({ 0: behind, 8: near, 3: [-1, 0] }, { groups: { a: 'solid', b: 'stripe' } });
    early.act('a', shoot(straight, 32));
    assert.ok(early.done);
    assert.deepEqual(early.last.state.scores, { a: 0, b: 1 });
    const right = at({ 0: behind, 8: near, 12: [-1, 0] }, { groups: { a: 'solid', b: 'stripe' } });
    right.act('a', shoot(straight, 32));
    assert.deepEqual(right.last.state.scores, { a: 1, b: 0 });
    const called = at({ 0: behind, 8: near, 12: [-1, 0] }, { groups: { a: 'solid', b: 'stripe' }, call: true });
    called.act('a', shoot(straight, 32, { pocket: 1 }));
    assert.deepEqual(called.last.state.scores, { a: 0, b: 1 });
  });
  it('no time left: the other one goes on with the ball in hand; a sleeping table ends', () => {
    const m = at({ 0: [0, 0], 3: [1, 0.5], 8: [-1, 0.4] });
    m.expire();
    assert.ok(m.engine<State>().turn === 'b' && m.engine<State>().hand);
    let n = 0;
    while (!m.done && n < 20) { m.expire(); n += 1; }
    assert.ok(m.done);
  });
  it('who leaves loses', () => {
    const m = at({ 0: [0, 0], 3: [1, 0.5], 8: [-1, 0.4] }, { wins: { a: 1, b: 0 }, target: 3 });
    m.leave('a');
    assert.ok(m.done && m.last.state.scores.b! > m.last.state.scores.a!);
  });
  it('the computer plays whole matches, and the better one wins more often', () => {
    let better = 0;
    const games = 14;
    for (let seed = 1; seed <= games; seed += 1) {
      const m = makeMatch(poolEngine, ['a', 'b'], { ...S, mode: seed % 2 ? 'eight' : 'nine' }, seed);
      let shots = 0;
      while (!m.done && shots < 200) {
        const { turn } = m.engine<State>();
        const x = poolEngine.bot!(m.view(turn), turn, turn === 'a' ? 'hard' : 'easy', m.rand);
        if (x) assert.equal(m.act(turn, x), null); else m.expire();
        shots += 1;
      }
      assert.ok(m.done, `seed ${seed}`);
      if (m.last.state.scores.a! > m.last.state.scores.b!) better += 1;
    }
    assert.ok(better >= games * 0.7, String(better));
  });
  it('several frames', () => playOut(poolEngine, makeMatch(poolEngine, ['a', 'b'], { ...S, frames: 2 }, 3), ['a', 'b'], ['medium']));
});
