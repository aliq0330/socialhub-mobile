import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { JACK, card, rankOf } from '../../../kit/cards/cards.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { count, pistiEngine, type State, type View } from '../engine/engine.ts';

const start = (players = ['a', 'b'], settings = {}, seed = 4) => {
  const m = makeMatch(pistiEngine, players, { target: 101, ...settings }, seed);
  return { m, set: (s: Partial<State>) => m.put({ ...m.engine<State>(), ...s }) };
};

describe('pişti', () => {
  it('deals four cards, three face down, and never opens a jack', () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const { m } = start(['a', 'b'], {}, seed);
      const v = m.view<View>('a');
      assert.equal(v.mine.length, 4);
      assert.deepEqual(v.pile.slice(0, 3), [-1, -1, -1]);
      assert.notEqual(rankOf(v.pile[3]!), JACK);
      assert.equal(JSON.stringify(m.view<View>(null)).includes('"mine":[]'), true);
      const all = m.engine<State>();
      assert.equal(new Set([...all.pile, ...all.stock, ...all.hands.a!, ...all.hands.b!]).size, 52);
    }
  });
  it('a twin on a single card is a pişti, a jack on a jack 20, a jack alone takes without a bonus', () => {
    const go = (pile: number[], c: number) => {
      const { m, set } = start();
      set({ pile, covered: 0, turn: 'a', hands: { a: [c, 1], b: [2, 3] } });
      assert.equal(m.act('a', { type: 'card', card: c }), null);
      const e = m.engine<State>();
      return [e.bonus[0], e.taken[0]!.length, e.pile.length];
    };
    assert.deepEqual(go([card(0, 5)], card(1, 5)), [10, 2, 0]);
    assert.deepEqual(go([card(0, JACK)], card(1, JACK)), [20, 2, 0]);
    assert.deepEqual(go([card(0, 5)], card(1, JACK)), [0, 2, 0]);
    assert.deepEqual(go([card(0, 6), card(0, 5)], card(1, 5)), [0, 3, 0]);
    assert.deepEqual(go([card(0, 6)], card(1, 5)), [0, 0, 2]);
    assert.deepEqual(go([], card(1, JACK)), [0, 0, 1]);
  });
  it('only the taker sees the face-down cards', () => {
    const { m, set } = start();
    const pile = m.engine<State>().pile;
    const twin = (pile[3]! + 13) % 52;
    set({ turn: 'a', hands: { a: [twin, 1], b: [2, 3] } });
    m.act('a', { type: 'card', card: twin });
    assert.deepEqual(m.view<View>('a').peek, pile.slice(0, 3));
    assert.equal(m.view<View>('b').peek, null);
    assert.equal(m.view<View>(null).peek, null);
  });
  it('counts a hand: 16 points in the cards when nobody ties', () => {
    const [a, b] = count([Array.from({ length: 52 }, (_, i) => i).filter((c) => c < 30), Array.from({ length: 22 }, (_, i) => 30 + i)], [10, 0]);
    assert.equal(a!.total + b!.total, 16 + 10);
    assert.equal(a!.most, 3);
    assert.equal(count([[1, 2], [3, 4]], [0, 0])[0]!.most, 0);
  });
  it('refuses foreign cards and wrong turns', () => {
    const { m } = start();
    const v = m.view<View>(null);
    const other = v.players.find((p) => p !== v.turn)!;
    assert.equal(m.act(other, { type: 'card', card: m.view<View>(other).mine[0] }), 'not_your_turn');
    assert.equal(m.act(v.turn, { type: 'card', card: m.view<View>(other).mine[0] }), 'illegal_move');
    assert.equal(m.act(v.turn, { type: 'card', card: 77 }), 'invalid_action');
  });
  it('a chair left empty is played on by the computer; the last one left wins', () => {
    const { m } = start(['a', 'b', 'c']);
    m.leave('b');
    assert.equal(m.done, false);
    for (let i = 0; i < 6; i += 1) m.expire();
    m.leave('c');
    assert.ok(m.done);
    assert.ok(m.last.state.scores.a! > m.last.state.scores.c!);
  });
  it('plays whole matches with two, three and four (also in pairs)', () => {
    for (const [n, sides] of [[2, 'single'], [3, 'single'], [4, 'single'], [4, 'pairs']] as const) {
      const players = ['a', 'b', 'c', 'd'].slice(0, n);
      const { m } = start(players, { sides, target: 51 }, n);
      playOut(pistiEngine, m, players, ['hard', 'medium', 'easy']);
      const v = m.view<View>(null);
      assert.ok(Math.max(...v.points) >= 51);
      assert.equal(v.piles.reduce((a, b) => a + b), 52);
      if (sides === 'pairs') assert.equal(m.last.state.scores.a, m.last.state.scores.c);
    }
  });
});
