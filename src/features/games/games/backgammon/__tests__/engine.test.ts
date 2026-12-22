import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { backgammonEngine, type State, type View } from '../engine/engine.ts';
import { MEN, START, allTurns, legalHops, pips, playTurn, spread, type Men } from '../engine/moves.ts';
import { shots } from '../engine/think.ts';

const men = (o: Record<number, number>): Men => Array.from({ length: 26 }, (_, i) => o[i] ?? 0);
const from = (hops: { from: number; die: number }[]) => hops.map((h) => `${h.from}/${h.die}`).sort();

describe('tavla moves', () => {
  it('starts with 167 pips and 15 men a side', () => { assert.equal(pips(START), 167); assert.equal(START.reduce((a, b) => a + b), MEN); });
  it('must come in from the bar first, and waits when the points are closed', () => {
    const foe = men({ 6: 2, 5: 2, 4: 2, 3: 2, 2: 2, 13: 5 });
    assert.deepEqual(legalHops(men({ 25: 1, 13: 14 }), foe, [2, 3]), []);
    assert.deepEqual(from(legalHops(men({ 25: 1, 13: 14 }), foe, [1, 3])), ['25/1']);
  });
  it('uses both dice when that is possible and the higher when only one is', () => {
    const only = legalHops(men({ 24: 1, 0: 14 }), men({ 12: 2, 6: 2 }), [6, 5]);
    // 24-6=18 and 24-5=19 (rival point 6: closed), 18-5=13 (rival point 12: closed): only the 6.
    assert.deepEqual(from(only), ['24/6']);
    // 24/1 leads nowhere further, 24/2 then 22/1 uses both.
    assert.deepEqual(from(legalHops(men({ 24: 1, 0: 14 }), men({ 2: 2 }), [1, 2])), ['24/2']);
  });
  it('bears off exactly, or from the highest point with a bigger die', () => {
    const none = men({ 24: 15 });
    assert.deepEqual(from(legalHops(men({ 6: 1, 3: 1, 0: 13 }), men({ 1: 15 }), [6, 3])), ['3/3', '6/3', '6/6']);
    assert.deepEqual(from(legalHops(men({ 3: 1, 2: 1, 0: 13 }), men({ 1: 15 }), [6, 5])), ['3/5', '3/6']);
    assert.equal(legalHops(men({ 8: 1, 3: 14 }), none, [3, 3]).some((h) => h.to === 0), false);
  });
  it('a double is played four times, and stopping early is refused', () => {
    const all = allTurns(START, START, spread([3, 3]));
    assert.ok(all.length > 20 && all.every((x) => x.hops.length === 4));
    assert.equal(playTurn(START, START, spread([3, 1]), [{ from: 8, die: 3 }]), null);
    const t = playTurn(START, START, spread([3, 1]), [{ from: 8, die: 3 }, { from: 6, die: 1 }])!;
    assert.equal(t.men[5], 2);
  });
  it('sends a single man to the bar', () => {
    const t = playTurn(men({ 6: 2, 0: 13 }), men({ 20: 1, 1: 14 }), [1], [{ from: 6, die: 1 }])!;
    assert.equal(t.foe[25], 1);
    assert.equal(t.hops[0]!.hit, true);
  });
  it('counts the shots at a single man (11 for a distance of one, 17 for six)', () => {
    // My man on point 10 = the rival's 15; a rival man one or six behind it.
    assert.equal(shots(men({ 10: 1 }), men({ 16: 1 }), 10), 11);
    assert.equal(shots(men({ 10: 1 }), men({ 21: 1 }), 10), 17);
  });
});

describe('tavla match', () => {
  const start = (settings = {}) => { const m = makeMatch(backgammonEngine, ['a', 'b'], { points: 3, ...settings }, 5); const me = m.view<View>(null).turn; return { m, me, foe: me === 'a' ? 'b' : 'a' }; };
  it('one turn: roll, whole move, other side', () => {
    const { m, me, foe } = start();
    assert.equal(m.act(foe, { type: 'roll' }), 'not_your_turn');
    assert.equal(m.act(me, { type: 'play', hops: [] }), 'wrong_phase');
    assert.equal(m.act(me, { type: 'roll' }), null);
    assert.equal(m.act(me, { type: 'play', hops: [] }), 'illegal_move');
    assert.equal(m.act(me, { type: 'play', hops: 'x' }), 'invalid_action');
    const v = m.view<View>(me);
    const t = allTurns(v.men[me]!, v.men[foe]!, spread(v.dice))[0]!;
    assert.equal(m.act(me, { type: 'play', hops: t.hops }), null);
    assert.equal(m.view<View>(me).turn, foe);
  });
  it('a mars counts two, and the winner starts the next game', () => {
    const { m, me, foe } = start();
    m.put({ ...m.engine<State>(), phase: 'move', dice: [1, 2], men: { [me]: men({ 0: 13, 1: 1, 2: 1 }), [foe]: START } });
    assert.equal(m.act(me, { type: 'play', hops: [{ from: 2, die: 2 }, { from: 1, die: 1 }] }), null);
    const v = m.view<View>(null);
    assert.equal(v.phase, 'break');
    assert.deepEqual(v.last, { winner: me, points: 2, mars: true, drop: false });
    m.act(foe, { type: 'next' });
    m.act(me, { type: 'next' });
    assert.equal(m.view<View>(null).turn, me);
    assert.equal(m.view<View>(null).game, 2);
  });
  it('the cube: double, take, drop; not in the game after match point', () => {
    const { m, me, foe } = start({ cube: 'on', points: 5 });
    assert.equal(m.act(me, { type: 'double' }), null);
    assert.equal(m.act(me, { type: 'take' }), 'not_your_turn');
    assert.equal(m.act(foe, { type: 'take' }), null);
    assert.deepEqual(m.view<View>(null).cube, { value: 2, owner: foe });
    assert.equal(m.act(me, { type: 'double' }), 'wrong_phase');
    m.put({ ...m.engine<State>(), turn: foe });
    m.act(foe, { type: 'double' });
    m.act(me, { type: 'drop' });
    assert.equal(m.view<View>(null).points[foe], 2);
    m.put({ ...m.engine<State>(), points: { [me]: 0, [foe]: 3 }, phase: 'offer', turn: foe, cube: { value: 1, owner: null } });
    m.act(me, { type: 'drop' });
    m.expire();
    assert.equal(m.act(foe, { type: 'double' }), 'wrong_phase');
  });
  it('time runs out: the referee plays, and an abandoned match ends', () => {
    const { m } = start();
    m.expire();
    assert.ok(m.view<View>(null).log.length > 1);
    for (let i = 0; i < 40 && !m.done; i += 1) m.expire();
    assert.ok(m.done);
  });
  it('leaving gives the match to the rival', () => {
    const { m, me, foe } = start();
    m.leave(me);
    assert.ok(m.done);
    assert.ok(m.last.state.scores[foe]! > m.last.state.scores[me]!);
  });
  it('computers play whole matches by the rules; the hard one wins more games', () => {
    let hard = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const m = makeMatch(backgammonEngine, ['a', 'b'], { points: 3, cube: seed % 2 ? 'on' : 'off' }, seed);
      playOut(backgammonEngine, m, ['a', 'b'], ['hard', 'easy'], 6000);
      hard += m.last.state.scores.a! > m.last.state.scores.b! ? 1 : 0;
    }
    assert.ok(hard >= 9, `${hard}/12`);
  });
});
