import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch } from '../../../referee/__tests__/support.ts';
import { DECK, GUARD_MS, bluffEngine, type State, type View } from '../engine/engine.ts';
import { chance, truth } from '../engine/think.ts';

const four = ['a', 'b', 'c', 'd'];
/** A position: `a` to play. Rank 4 = the fives; card = suit * 13 + rank. */
function table(over: Partial<State> = {}, players = ['a', 'b', 'c']) {
  const m = makeMatch(bluffEngine, players, { rounds: 1 }, 1);
  const s = m.engine<State>();
  m.put({ ...s, turn: 'a', phase: 'play', rank: null, pile: [], laid: [], hands: { a: [4, 17, 8, 52], b: [30, 31, 32], c: [40, 41, 42] }, ...over });
  return m;
}

describe('blöf: laying and calling', () => {
  it('deals at most 13 cards each, all of them different', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const players = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n);
      const s = makeMatch(bluffEngine, players, {}, n).engine<State>();
      const all = Object.values(s.hands).flat();
      assert.equal(new Set(all).size, all.length);
      for (const p of players) assert.equal(s.hands[p]!.length, Math.min(13, Math.floor(54 / n)));
    }
  });
  it('an honest call costs the caller the pile, and who told the truth begins again', () => {
    const m = table();
    assert.equal(m.act('a', { type: 'lay', cards: [4, 17, 52], rank: 4 }), null);
    assert.equal(m.act('a', { type: 'call' }), 'illegal_move');
    assert.equal(m.act('c', { type: 'call' }), null);
    const s = m.engine<State>();
    assert.deepEqual([s.hands.c!.length, s.pile.length, s.turn, s.rank], [6, 0, 'a', null]);
    assert.deepEqual(s.log.at(-1)!.cards, [4, 17, 52]);
  });
  it('a lie comes back with the whole pile, and the caller begins', () => {
    const m = table();
    m.act('a', { type: 'lay', cards: [4, 8], rank: 4 });
    m.wait(GUARD_MS);
    m.act('b', { type: 'lay', cards: [31], rank: 9 });
    let s = m.engine<State>();
    assert.equal(s.rank, 4, 'the rank stays');
    assert.equal(m.act('c', { type: 'call' }), null);
    s = m.engine<State>();
    assert.deepEqual([s.hands.b!.length, s.turn, s.rank], [5, 'c', null]);
  });
  it('nobody lays before the others had a moment to call', () => {
    const m = table();
    m.act('a', { type: 'lay', cards: [4], rank: 4 });
    assert.equal(m.act('b', { type: 'lay', cards: [30] }), 'too_early');
    m.wait(GUARD_MS);
    assert.equal(m.act('b', { type: 'lay', cards: [30] }), null);
  });
  it('cards one does not hold, too many or none are refused', () => {
    const m = table();
    for (const cards of [[30], [], [4, 4], [4, 17, 8, 52, 5]]) assert.ok(m.act('a', { type: 'lay', cards, rank: 1 }));
    assert.equal(m.act('a', { type: 'pass' }), 'illegal_move', 'the first must lay');
  });
  it('when everybody passes the pile leaves the game', () => {
    const m = table();
    m.act('a', { type: 'lay', cards: [4], rank: 4 });
    m.act('b', { type: 'pass' });
    m.act('c', { type: 'pass' });
    const s = m.engine<State>();
    assert.deepEqual([s.turn, s.rank, s.pile.length, s.burned], ['a', null, 0, 1]);
  });
});

describe('blöf: the last cards', () => {
  it('win the round when everybody believes them', () => {
    const m = table({ hands: { a: [4], b: [30, 31, 32], c: [40, 41] } });
    m.act('a', { type: 'lay', cards: [4], rank: 9 });
    assert.equal(m.view<View>('b').phase, 'last');
    m.act('b', { type: 'trust' });
    assert.ok(!m.done);
    m.act('c', { type: 'trust' });
    assert.ok(m.done);
    assert.equal(m.engine<State>().points.a, 5);
  });
  it('win when called wrongly: the caller pays with the pile as well', () => {
    const m = table({ hands: { a: [4], b: [30, 31, 32], c: [40, 41] } });
    m.act('a', { type: 'lay', cards: [4], rank: 4 });
    m.act('b', { type: 'call' });
    assert.ok(m.done);
    assert.equal(m.engine<State>().points.a, 6);
  });
  it('come back when they were a lie', () => {
    const m = table({ hands: { a: [4], b: [30, 31, 32], c: [40, 41] } });
    m.act('a', { type: 'lay', cards: [4], rank: 9 });
    m.act('b', { type: 'call' });
    const s = m.engine<State>();
    assert.deepEqual([m.done, s.phase, s.hands.a!.length, s.turn], [false, 'play', 1, 'b']);
  });
  it('win when time runs out', () => {
    const m = table({ hands: { a: [4], b: [30, 31, 32], c: [40, 41] } });
    m.act('a', { type: 'lay', cards: [4], rank: 9 });
    m.expire();
    assert.ok(m.done);
  });
});

describe('blöf: secrets, leaving, computers', () => {
  it('nobody sees another hand or the pile', () => {
    const m = makeMatch(bluffEngine, four, {}, 4);
    const s0 = m.engine<State>();
    m.act(s0.turn, { type: 'lay', cards: s0.hands[s0.turn]!.slice(0, 2), rank: 3 });
    const s = m.engine<State>();
    for (const who of [...four, null]) {
      const v = m.view<View>(who);
      assert.equal(v.pile, 2);
      assert.ok(!('hands' in v));
      assert.ok(!v.log.some((e) => e.kind === 'lay' && e.cards));
      assert.deepEqual(v.mine, who ? s.hands[who] : []);
    }
  });
  it('somebody leaves: their cards go, the game goes on', () => {
    for (const who of ['a', 'b', 'c']) {
      const m = table();
      m.act('a', { type: 'lay', cards: [4], rank: 4 });
      m.leave(who);
      const s = m.engine<State>();
      assert.ok(!m.done && s.turn !== who, who);
      assert.equal(s.hands[who]!.length, 0);
    }
    const m = table({}, ['a', 'b']);
    m.leave('a');
    assert.ok(m.done && m.engine<State>().points.b! > m.engine<State>().points.a!);
  });
  it('whole matches of every size end, and every card stays in the game', () => {
    let plays = 0;
    let cut = 0;
    let rounds = 0;
    for (const n of [2, 3, 4, 6]) {
      for (let seed = 1; seed <= 6; seed += 1) {
        const players = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n);
        const each = Math.min(13, Math.floor(DECK.length / n));
        const m = makeMatch(bluffEngine, players, { rounds: 3 }, seed);
        const levels = ['medium', 'hard', 'easy', 'medium', 'hard', 'easy'] as const;
        let moves = 0;
        while (!m.done) {
          assert.ok((moves += 1) < 3000);
          m.wait(2500);
          m.tick();
          if (m.done) break;
          const before = m.engine<State>().round;
          let moved = false;
          for (const [i, p] of players.entries()) {
            const a = bluffEngine.bot!(m.view(p), p, levels[i]!, m.rand);
            if (!a || m.done) continue;
            assert.equal(m.act(p, a), null, JSON.stringify(a));
            moved = true;
            break;
          }
          if (!moved) m.expire();
          const s = m.engine<State>();
          assert.equal(Object.values(s.hands).flat().length + s.pile.length + s.burned, each * n);
          if (s.log.at(-1)?.kind === 'round' && before === s.round) { rounds += 1; plays += s.plays; cut += Number(s.result!.cut); }
        }
      }
    }
    console.log(`plays per round ${(plays / rounds).toFixed(1)}, cut off ${cut} of ${rounds}`);
    assert.ok(cut < rounds * 0.15);
  });
  it('the chance of a claim: impossible is impossible, many are unlikely', () => {
    assert.equal(chance(40, 1, 10, 2), 0);
    assert.ok(chance(40, 4, 10, 1) > 0.6 && chance(40, 4, 10, 3) < 0.1);
    const m = table({ hands: { a: [4, 17, 30, 43, 52, 53], b: [8, 9], c: [40, 41] }, turn: 'b' });
    m.act('b', { type: 'lay', cards: [8], rank: 4 });
    assert.equal(truth(m.view<View>('a'), 'a'), 0);
    assert.deepEqual(bluffEngine.bot!(m.view<View>('a'), 'a', 'hard', () => 0.5), { type: 'call' });
  });
});
