import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { playOut } from '../../../referee/playout.ts';
import { rummy51Engine, type State, type View } from '../engine/engine.ts';
import { DECK, arrange, extend, pointsOf, solve, swapJoker } from '../engine/melds.ts';

const four = ['a', 'b', 'c', 'd'];
/** suit 0 spades 1 hearts 2 diamonds 3 clubs, rank 0 = ace; `x` the second pack. */
const c = (suit: number, rank: number, x = 0) => suit * 13 + rank + 52 * x;
const [J1, J2] = [104, 105];

describe('51: sets and runs', () => {
  it('sets of one rank in different suits', () => {
    assert.equal(pointsOf(arrange([c(0, 12), c(1, 12), c(2, 12)])!), 30);
    assert.equal(pointsOf(arrange([c(0, 0), c(1, 0), c(2, 0), c(3, 0)])!), 44);
    assert.equal(arrange([c(0, 12), c(0, 12, 1), c(2, 12)]), null);
    assert.equal(arrange([c(0, 12), J1, J2]), null, 'two real cards at least');
    assert.equal(arrange([c(0, 12), c(1, 12)]), null);
  });
  it('runs of one suit, the ace before the two or after the king but not around', () => {
    assert.equal(pointsOf(arrange([c(1, 1), c(1, 0), c(1, 2)])!), 6);
    assert.equal(pointsOf(arrange([c(1, 0), c(1, 12), c(1, 11)])!), 31);
    assert.equal(arrange([c(1, 0), c(1, 12), c(1, 1)]), null);
    assert.equal(arrange([c(1, 3), c(1, 4), c(2, 5)]), null);
    assert.equal(arrange([c(1, 3), c(1, 3, 1), c(1, 4)]), null);
  });
  it('a joker fills the gap, then the high end, then the low one', () => {
    assert.deepEqual(arrange([c(1, 3), J1, c(1, 5)]), { kind: 'run', suit: 1, from: 3, cards: [c(1, 3), J1, c(1, 5)] });
    assert.deepEqual(arrange([c(1, 3), J1, c(1, 4)])!.cards, [c(1, 3), c(1, 4), J1]);
    assert.deepEqual(arrange([c(1, 12), J1, c(1, 0)])!.cards, [J1, c(1, 12), c(1, 0)]);
  });
  it('cards are added at the ends; the real card takes the joker', () => {
    const run = arrange([c(1, 3), J1, c(1, 5)])!;
    assert.ok(extend(run, c(1, 6)) && extend(run, c(1, 2)) && !extend(run, c(1, 7)) && !extend(run, c(1, 4)));
    assert.deepEqual(swapJoker(run, c(1, 4, 1)), { meld: { kind: 'run', suit: 1, from: 3, cards: [c(1, 3), c(1, 4, 1), c(1, 5)] }, joker: J1 });
    assert.equal(swapJoker(run, c(1, 6)), null);
    const set = arrange([c(0, 5), c(1, 5), J1])!;
    assert.equal(swapJoker(set, c(2, 5))!.joker, J1);
    assert.equal(swapJoker(set, c(1, 5, 1)), null);
    assert.ok(extend(arrange([c(1, 12), c(1, 11), c(1, 10)])!, c(1, 0)));
  });
  it('the solver finds the best way and always keeps a card to throw', () => {
    const hand = [c(0, 12), c(1, 12), c(2, 12), c(2, 11), c(2, 10), c(3, 1), c(3, 2), c(3, 3)];
    const p = solve(hand, { goal: 'points' });
    assert.equal(p.points, 39);
    assert.equal(solve([...hand, J1], { goal: 'points' }).points, 60, 'three kings, and J Q joker of diamonds');
    const full = solve([c(3, 1), c(3, 2), c(3, 3)], { goal: 'left' });
    assert.equal(full.left.length, 3);
    const must = solve(hand, { goal: 'points', must: c(2, 11) });
    assert.ok(must.melds.some((m) => m.cards.includes(c(2, 11))));
  });
  it('the solver is right on many hands: every meld is one, no card twice, never worse than laying nothing', () => {
    let slow = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const s = makeMatch(rummy51Engine, four, {}, seed).engine<State>();
      for (const hand of Object.values(s.hands)) {
        const t0 = performance.now();
        const cards = [...hand.filter((x) => x < 104).slice(0, 13), J1, J2];
        const p = solve(cards, { goal: 'points' });
        slow = Math.max(slow, performance.now() - t0);
        const laid = p.melds.flatMap((m) => m.cards);
        assert.equal(new Set(laid).size, laid.length);
        assert.equal(laid.length + p.left.length, cards.length);
        assert.ok(p.left.length >= 1);
        for (const m of p.melds) assert.deepEqual(arrange(m.cards)?.kind, m.kind);
      }
    }
    assert.ok(slow < 250, `${slow} ms`);
  });
});

describe('51: a turn', () => {
  const table = (hands: Record<string, number[]>, over: Partial<State> = {}) => {
    const m = makeMatch(rummy51Engine, Object.keys(hands), { rounds: 1 }, 1);
    const s = m.engine<State>();
    const inHand = Object.values(hands).flat();
    m.put({ ...s, hands, turn: 'a', phase: 'draw', stock: DECK.filter((x) => !inHand.includes(x)).slice(0, 40), thrown: [], melds: [], opened: [], ...over });
    return m;
  };
  const kings = [c(0, 12), c(1, 12), c(2, 12)];
  const queens = [c(0, 11), c(1, 11), c(2, 11)];
  it('draw, open with 51, throw', () => {
    const m = table({ a: [...kings, ...queens, c(3, 1), c(3, 5)], b: [c(3, 9)] });
    assert.equal(m.act('a', { type: 'throw', card: c(3, 1) }), 'wrong_phase');
    assert.equal(m.act('a', { type: 'draw' }), null);
    assert.equal(m.act('a', { type: 'open', groups: [kings] }), 'too_few_points');
    assert.equal(m.act('a', { type: 'open', groups: [kings, [c(0, 11), c(1, 11), c(3, 1)]] }), 'not_a_meld');
    assert.equal(m.act('a', { type: 'open', groups: [kings, queens] }), null);
    assert.equal(m.act('a', { type: 'throw', card: c(3, 1) }), null);
    const s = m.engine<State>();
    assert.deepEqual([s.turn, s.phase, s.melds.length, s.hands.a!.length], ['b', 'draw', 2, 2]);
  });
  it('a thrown card is taken only for use, and must be used before anything is thrown', () => {
    const m = table({ a: [...kings, c(0, 11), c(1, 11), c(3, 5)], b: [c(3, 9)] }, { thrown: [c(3, 7)] });
    assert.equal(m.act('a', { type: 'take' }), 'not_usable');
    const n = table({ a: [...kings, c(0, 11), c(1, 11), c(3, 5)], b: [c(3, 9)] }, { thrown: [c(2, 11)] });
    assert.equal((rummy51Engine.view(n.engine<State>(), 'a') as View).canTake, true);
    assert.equal(n.act('a', { type: 'take' }), null);
    assert.equal(n.act('a', { type: 'throw', card: c(3, 5) }), 'use_taken');
    assert.equal(n.act('a', { type: 'back' }), null);
    assert.equal(n.engine<State>().phase, 'draw');
    n.act('a', { type: 'take' });
    assert.equal(n.act('a', { type: 'open', groups: [kings, queens] }), null);
    assert.equal(n.act('a', { type: 'throw', card: c(3, 5) }), null);
    assert.ok(n.done, 'the last card is thrown: the round is over');
    assert.deepEqual(n.engine<State>().points, { a: 0, b: 100 });
  });
  it('after opening cards go to any meld and a joker can be won back', () => {
    const run = arrange([c(1, 3), J1, c(1, 5)])!;
    const m = table({ a: [c(1, 4), c(1, 6), c(3, 5), c(3, 8)], b: [c(3, 9), J2] }, { phase: 'play', opened: ['b'], melds: [{ id: 0, by: 'b', meld: run }], made: 1 });
    assert.equal(m.act('a', { type: 'add', card: c(1, 6), meld: 0 }), 'not_opened');
    m.put({ ...m.engine<State>(), opened: ['a', 'b'] });
    assert.equal(m.act('a', { type: 'add', card: c(3, 5), meld: 0 }), 'not_a_meld');
    assert.equal(m.act('a', { type: 'add', card: c(1, 6), meld: 0 }), null);
    assert.equal(m.act('a', { type: 'swap', card: c(1, 4), meld: 0 }), null);
    assert.ok(m.engine<State>().hands.a!.includes(J1));
  });
});

describe('51: whole matches', () => {
  it('end, keep all 106 cards, and the numbers add up', () => {
    let rounds = 0;
    let nobody = 0;
    let turns = 0;
    for (const n of [2, 3, 4]) {
      for (let seed = 1; seed <= 4; seed += 1) {
        const players = four.slice(0, n);
        const { last, slowest } = playOut(rummy51Engine, players, { rounds: 3 }, seed, { levels: ['medium', 'hard', 'easy', 'medium'], most: 9000, each: (st) => {
          const s = st.state as State;
          const all = [...Object.values(s.hands).flat(), ...s.stock, ...s.thrown, ...s.melds.flatMap((m) => m.meld.cards)];
          assert.equal(new Set(all).size, 106);
          if (st.event === 'THROWN') turns += 1;
          if (s.result && s.log.at(-1)?.kind === 'round') { rounds += 1; nobody += Number(s.result.by === null); }
        } });
        assert.equal((last.state as State).round, 3);
        assert.ok(slowest < 400, `${slowest} ms`);
      }
    }
    console.log(`turns per round ${(turns / rounds).toFixed(1)}, without a winner ${nobody} of ${rounds}`);
    assert.ok(nobody < rounds * 0.2);
  });
  it('sleeping players: every turn is played for them, then the match ends', () => {
    const m = makeMatch(rummy51Engine, ['a', 'b'], {}, 3);
    let n = 0;
    while (!m.done) { m.expire(); assert.ok((n += 1) < 60); }
  });
  it('nobody sees another hand or the stock', () => {
    const m = makeMatch(rummy51Engine, four, {}, 4);
    for (const who of [...four, null]) {
      const v = m.view<View>(who);
      assert.equal(typeof v.stock, 'number');
      assert.ok(!('hands' in v));
      assert.equal(v.mine.length, who ? m.engine<State>().hands[who]!.length : 0);
    }
  });
  it('somebody leaves: the cards go under the stock, who is left alone wins', () => {
    const m = makeMatch(rummy51Engine, ['a', 'b', 'c'], {}, 5);
    m.leave(m.engine<State>().turn);
    const s = m.engine<State>();
    assert.ok(!m.done && !s.gone.includes(s.turn));
    const other = s.seats.find((p) => !s.gone.includes(p) && p !== s.turn)!;
    m.leave(other);
    assert.ok(m.done);
  });
});
