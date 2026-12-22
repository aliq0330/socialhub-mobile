import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { card } from '../../../kit/cards/cards.ts';
import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { batakEngine, legalCards, type State, type View } from '../engine/engine.ts';

const four = ['a', 'b', 'c', 'd'];
const S = (r: number) => card(0, r);
const H = (r: number) => card(1, r);
const D = (r: number) => card(2, r);
const on = (...cards: number[]) => cards.map((c, i) => ({ by: four[i]!, card: c }));

describe('batak: which cards may be played', () => {
  it('trumps are not led before one was played, unless there is nothing else', () => {
    assert.deepEqual(legalCards([S(1), H(1)], [], 0, false), [H(1)]);
    assert.deepEqual(legalCards([S(1), H(1)], [], 0, true), [S(1), H(1)]);
    assert.deepEqual(legalCards([S(1), S(2)], [], 0, false), [S(1), S(2)]);
  });
  it('follow the suit and go higher when possible; the ace is the highest', () => {
    assert.deepEqual(legalCards([H(3), H(9), H(0), D(1)], on(H(5)), 0, false), [H(9), H(0)]);
    assert.deepEqual(legalCards([H(3), D(1)], on(H(5)), 0, false), [H(3)]);
    assert.deepEqual(legalCards([H(3), H(9)], on(H(5), S(1)), 0, true), [H(3), H(9)]);
  });
  it('without the suit a trump is a must, a higher one when possible', () => {
    assert.deepEqual(legalCards([S(1), S(8), D(1)], on(H(5)), 0, false), [S(1), S(8)]);
    assert.deepEqual(legalCards([S(1), S(8), D(1)], on(H(5), S(4)), 0, true), [S(8)]);
    assert.deepEqual(legalCards([S(1), D(1)], on(H(5), S(4)), 0, true), [S(1)]);
    assert.deepEqual(legalCards([D(1), D(2)], on(H(5)), 0, true), [D(1), D(2)]);
  });
});

describe('batak: a match', () => {
  const start = (players = four, settings = {}, seed = 2) => makeMatch(batakEngine, players, settings, seed);
  it('bids go up until one is left, who names the trump and leads', () => {
    const m = start();
    const order: string[] = [];
    const say = (value: number) => { const p = m.view<View>(null).turn; order.push(p); return m.act(p, { type: 'bid', value }); };
    assert.equal(say(3), 'illegal_move');
    order.length = 0;
    assert.equal(say(4), null);
    assert.equal(say(4), 'illegal_move');
    say(0); say(6); say(0); say(0);
    const v = m.view<View>(null);
    assert.equal(v.phase, 'trump');
    assert.deepEqual(v.high, { by: v.turn, value: 6 });
    assert.equal(m.act(v.turn, { type: 'trump', suit: 2 }), null);
    assert.equal(m.view<View>(null).trump, 2);
    assert.equal(m.view<View>(null).turn, v.turn);
  });
  it('when everybody passes the first chair must play four; spades mode skips the choice', () => {
    const m = start(four, { trump: 'spades' });
    const first = m.view<View>(null).turn;
    for (let i = 0; i < 4; i += 1) assert.equal(m.act(m.view<View>(null).turn, { type: 'bid', value: 0 }), null);
    const v = m.view<View>(null);
    assert.deepEqual([v.phase, v.high, v.trump], ['play', { by: first, value: 4 }, 0]);
  });
  it('scores: a bid not made is lost, no trick at all is lost too', () => {
    const m = start(four, { rounds: 1 });
    const e = m.engine<State>();
    m.put({ ...e, phase: 'play', turn: 'a', trump: 0, broken: true, high: { by: 'a', value: 5 }, tricks: { a: 3, b: 9, c: 0, d: 0 }, hands: { a: [H(0)], b: [H(1)], c: [H(2)], d: [H(3)] } });
    for (const [p, c] of [['a', H(0)], ['b', H(1)], ['c', H(2)], ['d', H(3)]] as const) assert.equal(m.act(p, { type: 'card', card: c }), null);
    assert.ok(m.done);
    assert.deepEqual(m.view<View>(null).result, { made: false, bid: 5, by: 'a', gains: [-5, 9, -5, -5], tricks: [4, 9, 0, 0] });
    assert.deepEqual(m.last.state.scores, { a: -5, b: 9, c: -5, d: -5 });
  });
  it('nobody sees another hand', () => {
    const m = start();
    const e = m.engine<State>();
    assert.deepEqual(m.view<View>('a').mine, e.hands.a);
    assert.deepEqual(m.view<View>(null).mine, []);
    assert.equal('hands' in m.view<object>('a'), false);
  });
  it('two friends: the computer fills the chairs and plays by itself', () => {
    const m = start(['a', 'b'], { rounds: 1 }, 7);
    assert.deepEqual(m.view<View>(null).seats, ['a', 'cpu:1', 'b', 'cpu:2']);
    playOut(batakEngine, m, ['a', 'b'], ['medium']);
    assert.deepEqual(Object.keys(m.last.state.scores).sort(), ['a', 'b']);
    const v = m.view<View>(null);
    assert.equal(Object.values(v.tricks).reduce((x, y) => x + y), 13);
  });
  it('plays whole matches, also in pairs and when somebody leaves', () => {
    for (const seed of [1, 2, 3, 4]) {
      const m = start(four, { rounds: 5, sides: seed % 2 ? 'pairs' : 'single', trump: seed > 2 ? 'spades' : 'choose' }, seed);
      if (seed === 4) m.leave('c');
      playOut(batakEngine, m, seed === 4 ? ['a', 'b', 'd'] : four, ['hard', 'medium']);
      assert.equal(m.view<View>(null).hand, 5);
    }
  });
  it('the hard computer beats the easy one over many hands', () => {
    let hard = 0;
    let easy = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const m = start(four, { rounds: 5 }, seed);
      playOut(batakEngine, m, four, ['hard', 'easy']);
      const s = m.last.state.scores;
      hard += s.a! + s.c!;
      easy += s.b! + s.d!;
    }
    assert.ok(hard > easy, `${hard} : ${easy}`);
  });
});
