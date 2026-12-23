import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { card } from '../../../kit/cards/cards.ts';
import { makeMatch } from '../../../referee/__tests__/support.ts';
import { playOut } from '../../../referee/playout.ts';
import { handsOf, kingEngine, openContracts, type State, type View } from '../engine/engine.ts';
import { PENALTIES, RIFKI, isTrump, leading, legalCards, trickPoints, type Contract } from '../engine/rules.ts';

const four = ['a', 'b', 'c', 'd'];
const [S, H, D, C] = [0, 1, 2, 3].map((s) => (r: number) => card(s, r)) as [(r: number) => number, (r: number) => number, (r: number) => number, (r: number) => number];
const on = (...cards: number[]) => cards.map((c, i) => ({ by: four[i]!, card: c }));

describe('king: which cards may be played', () => {
  it('hearts are not led in Kupa and Rıfkı before one was thrown, unless there is nothing else', () => {
    for (const c of ['hearts', 'king'] as const) {
      assert.deepEqual(legalCards([H(1), S(1)], [], c, false), [S(1)]);
      assert.deepEqual(legalCards([H(1), S(1)], [], c, true), [H(1), S(1)]);
      assert.deepEqual(legalCards([H(1), H(2)], [], c, false), [H(1), H(2)]);
    }
    assert.deepEqual(legalCards([H(1), S(1)], [], 'queens', false), [H(1), S(1)]);
  });
  it('a costly card goes under a higher one of its suit', () => {
    assert.deepEqual(legalCards([S(11), S(4)], on(S(12)), 'queens', false), [S(11)]);
    assert.deepEqual(legalCards([S(11), S(4)], on(S(10)), 'queens', false), [S(11), S(4)]);
    assert.deepEqual(legalCards([RIFKI, H(4)], on(H(0)), 'king', true), [RIFKI]);
  });
  it('without the suit: a costly card in a penalty, a trump in Koz, else anything', () => {
    assert.deepEqual(legalCards([D(11), C(3)], on(S(2)), 'queens', false), [D(11)]);
    assert.deepEqual(legalCards([D(10), D(12), C(3)], on(S(2)), 'men', false), [D(10), D(12)]);
    assert.deepEqual(legalCards([D(1), C(3)], on(S(2)), 'tricks', false), [D(1), C(3)]);
    assert.deepEqual(legalCards([D(1), C(3)], on(S(2)), 3, false), [C(3)]);
    assert.deepEqual(legalCards([D(1), D(3)], on(S(2)), 3, false), [D(1), D(3)]);
  });
  it('the highest of the suit takes the trick, a trump beats it', () => {
    assert.equal(leading(on(S(5), S(0), D(0), S(12)), 'tricks')!.card, S(0));
    assert.equal(leading(on(S(5), S(0), D(1), D(3)), 2)!.card, D(3));
  });
});

describe('king: points', () => {
  it('each contract', () => {
    assert.equal(trickPoints('tricks', [], 4), -50);
    assert.equal(trickPoints('hearts', [H(1), H(4), S(1), S(2)], 1), -60);
    assert.equal(trickPoints('men', [S(10), S(12), S(11), S(0)], 1), -120);
    assert.equal(trickPoints('queens', [S(11), D(11), S(1), S(2)], 1), -200);
    assert.equal(trickPoints('king', [RIFKI, H(1), H(2), H(3)], 1), -320);
    assert.ok(Object.is(trickPoints('king', [H(1), H(2), H(3), H(4)], 1), 0));
    assert.deepEqual([11, 12, 13].map((n) => trickPoints('last', [], n)), [0, -180, -180]);
    assert.equal(trickPoints(2, [], 1), 50);
  });
  it('a whole match of twenty hands adds up to nothing, every penalty comes twice and everybody announces 3 + 2', () => {
    const { last } = playOut(kingEngine, four, { hands: 5 }, 5, { levels: ['easy', 'easy', 'easy', 'easy'] });
    const s = last.state as State;
    assert.equal(s.history.length, 20);
    assert.equal(Object.values(s.points).reduce((a, b) => a + b, 0), 0);
    for (const p of PENALTIES) assert.equal(s.history.filter((h) => h.contract === p).length, 2);
    for (const p of four) {
      const own = s.history.filter((h) => h.by === p);
      assert.deepEqual([own.length, own.filter((h) => isTrump(h.contract)).length], [5, 2]);
    }
    for (const h of s.history) assert.equal(h.gains.reduce((a, b) => a + b, 0), isTrump(h.contract) ? 650 : { tricks: -650, hearts: -390, men: -480, queens: -400, king: -320, last: -360 }[h.contract]);
  });
});

describe('king: a match', () => {
  it('the declarer announces and leads; the choice gets smaller', () => {
    const m = makeMatch(kingEngine, four, {}, 3);
    const v = m.view<View>(null);
    assert.deepEqual([v.phase, v.hands, v.open.length], ['choose', 8, 10]);
    const other = four.find((p) => p !== v.turn)!;
    assert.equal(m.act(other, { type: 'choose', contract: 'men' }), 'not_your_turn');
    assert.equal(m.act(v.turn, { type: 'choose', contract: 'nonsense' }), 'invalid_action');
    assert.equal(m.act(v.turn, { type: 'choose', contract: 'men' }), null);
    const w = m.view<View>(null);
    assert.deepEqual([w.phase, w.contract, w.turn], ['play', 'men', v.turn]);
    assert.deepEqual(openContracts({ plan: 2, declarer: 'b', history: [{ by: 'a', contract: 'men', gains: [] }, { by: 'b', contract: 1, gains: [] }] }), ['tricks', 'hearts', 'queens', 'king', 'last']);
  });
  it('nobody sees another hand', () => {
    const m = makeMatch(kingEngine, four, {}, 4);
    for (const who of [...four, null]) {
      const v = m.view<View>(who);
      const text = JSON.stringify(v);
      assert.equal(v.mine.length, who ? 13 : 0);
      for (const p of four) if (p !== who) assert.ok(!text.includes(JSON.stringify(m.engine<State>().hands[p])));
    }
  });
  it('one person plays against three computers of the referee', () => {
    const { last, slowest } = playOut(kingEngine, ['a'], { hands: 2 }, 11);
    assert.equal((last.state as State).history.length, handsOf(2));
    assert.ok(slowest < 400, `${slowest} ms`);
  });
  it('a hand ends when nothing is left that costs', () => {
    let short = 0;
    playOut(kingEngine, four, { hands: 5 }, 8, { levels: ['easy', 'easy', 'easy', 'easy'], each: (st) => { const s = st.state as State; if (st.event === 'CARD_PLAYED' && (s.phase === 'break' || s.phase === 'done') && Object.values(s.tricks).reduce((a, b) => a + b, 0) < 13) { short += 1; assert.ok((['hearts', 'men', 'queens', 'king'] as Contract[]).includes(s.contract!)); } } });
    assert.ok(short > 0);
  });
  it('the stronger computer wins more', () => {
    let gain = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const { last } = playOut(kingEngine, four, { hands: 3 }, seed, { levels: ['medium', 'easy', 'medium', 'easy'] });
      const p = (last.state as State).points;
      gain += p.a! + p.c! - p.b! - p.d!;
    }
    assert.ok(gain > 1500, `${gain}`);
  });
  it('who is left alone wins', () => {
    const m = makeMatch(kingEngine, ['a', 'b'], {}, 3);
    m.leave('a');
    const { points } = m.engine<State>();
    assert.ok(m.done && points.b! > points.a!);
  });
});
