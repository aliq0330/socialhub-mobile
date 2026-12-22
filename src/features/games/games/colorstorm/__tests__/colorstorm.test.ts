import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeMatch, playOut } from '../../../referee/__tests__/support.ts';
import { CARDS, GUST, HAIL, HURRICANE, STORM, WHIRL, colorOf, valueOf, worth } from '../engine/cards.ts';
import { HAND, colorstormEngine, fits, type State, type View } from '../engine/engine.ts';

/** The n-th card with this colour and sign. */
const card = (color: number, value: number, nth = 0): number => Array.from({ length: CARDS }, (_, i) => i).filter((c) => colorOf(c) === color && valueOf(c) === value)[nth]!;
const [FIRE, SEA, FOREST, SUN] = [0, 1, 2, 3];
function table(players: string[], hands: number[][], top: number, more: Partial<State> = {}, settings: Record<string, string | number> = {}) {
  const m = makeMatch(colorstormEngine, players, settings);
  const s = m.engine<State>();
  const used = new Set([...hands.flat(), top]);
  m.put({ ...s, players, turn: players[0], hands: Object.fromEntries(players.map((p, i) => [p, hands[i]])), pile: [top], color: colorOf(top), deck: Array.from({ length: CARDS }, (_, i) => i).filter((c) => !used.has(c)), ...more });
  return m;
}

describe('colour storm: the pack', () => {
  it('has the right cards', () => {
    const all = Array.from({ length: CARDS }, (_, i) => i);
    for (let c = 0; c < 4; c += 1) { const own = all.filter((x) => colorOf(x) === c); assert.equal(own.length, 25); assert.equal(own.filter((x) => valueOf(x) === 0).length, 1); for (const v of [1, 5, 9, GUST, WHIRL, HAIL]) assert.equal(own.filter((x) => valueOf(x) === v).length, 2, `${c} ${v}`); }
    assert.equal(all.filter((x) => valueOf(x) === STORM).length, 4);
    assert.equal(all.filter((x) => valueOf(x) === HURRICANE).length, 4);
    assert.equal(all.reduce((a, c) => a + worth(c), 0), 1240);
  });
  it('fits by colour, by sign or as a storm', () => {
    const top = card(FIRE, 5);
    assert.ok(fits(card(FIRE, 9), top, FIRE, 0, true) && fits(card(SEA, 5), top, FIRE, 0, true) && fits(100, top, FIRE, 0, true));
    assert.ok(!fits(card(SEA, 4), top, FIRE, 0, true));
    assert.ok(fits(card(SUN, 4), 100, SUN, 0, true) && !fits(card(SEA, 4), 100, SUN, 0, true));
  });
  it('hail is answered only by hail, when the table allows it', () => {
    const top = card(FIRE, HAIL);
    assert.ok(fits(card(SEA, HAIL), top, FIRE, 2, true) && fits(104, top, FIRE, 2, true) && !fits(card(FIRE, 3), top, FIRE, 2, true) && !fits(100, top, FIRE, 2, true));
    assert.ok(!fits(card(SEA, HAIL), top, FIRE, 2, false));
    assert.ok(!fits(card(SEA, HAIL), 104, SEA, 4, true) && fits(105, 104, SEA, 4, true));
  });
});

describe('colour storm: the table', () => {
  it('deals seven cards and shows nobody the hands of the others', () => {
    const m = makeMatch(colorstormEngine, ['a', 'b', 'c'], {});
    const v = m.view<View>('a');
    assert.equal(v.mine.length, HAND);
    assert.deepEqual(v.counts, { a: HAND, b: HAND, c: HAND });
    assert.ok(valueOf(v.pile[0]!) < 10);
    const s = m.engine<State>();
    for (const viewer of ['a', null]) { const text = JSON.stringify(m.view(viewer)); assert.ok(!text.includes('"hands"') && !text.includes('"deck"')); assert.ok(!text.includes(JSON.stringify(s.hands.b))); }
    assert.deepEqual(m.view<View>(null).mine, []);
  });
  it('refuses a card that does not fit, one not in the hand and a turn that is not yours', () => {
    const m = table(['a', 'b'], [[card(SEA, 4), card(FIRE, 2), card(SUN, 1)], [card(FIRE, 1), 3]], card(FIRE, 5));
    assert.equal(m.act('a', { type: 'card', card: card(SEA, 4) }), 'illegal_move');
    assert.equal(m.act('a', { type: 'card', card: card(FIRE, 1) }), 'invalid_action');
    assert.equal(m.act('b', { type: 'card', card: card(FIRE, 1) }), 'not_your_turn');
    assert.equal(m.act('a', { type: 'pass' }), 'illegal_move');
    assert.equal(m.act('a', { type: 'card', card: card(FIRE, 2) }), null);
    assert.equal(m.view<View>('b').turn, 'b');
  });
  it('gust skips, whirl turns the direction, and with two players both give another turn', () => {
    const three = (c: number) => { const m = table(['a', 'b', 'c'], [[c, 1, 2], [3, 4, 5], [6, 7, 8]], card(SUN, 5), { color: SUN }); assert.equal(m.act('a', { type: 'card', card: c }), null); return m.view<View>(null).turn; };
    assert.equal(three(card(SUN, GUST)), 'c');
    assert.equal(three(card(SUN, WHIRL)), 'c');
    const m = table(['a', 'b'], [[card(SUN, WHIRL), 1, 2], [3, 4, 5]], card(SUN, 5));
    m.act('a', { type: 'card', card: card(SUN, WHIRL) });
    assert.equal(m.view<View>(null).turn, 'a');
  });
  it('hail grows from hand to hand and falls on who cannot answer', () => {
    const m = table(['a', 'b', 'c'], [[card(SEA, HAIL), 1, 2], [104, 4, 5], [6, 7, 8]], card(SEA, 5));
    m.act('a', { type: 'card', card: card(SEA, HAIL) });
    assert.equal(m.act('b', { type: 'card', card: 4 }), 'illegal_move');
    assert.equal(m.act('b', { type: 'card', card: 104 }), 'invalid_action');
    assert.equal(m.act('b', { type: 'card', card: 104, color: FOREST }), null);
    assert.equal(m.view<View>('c').debt, 6);
    m.act('c', { type: 'draw' });
    const v = m.view<View>('a');
    assert.deepEqual([v.counts.c, v.debt, v.turn, v.color], [9, 0, 'a', FOREST]);
  });
  it('a drawn card may be played at once, and nothing else', () => {
    const m = table(['a', 'b'], [[card(SEA, 4), card(SUN, 1)], [3, 4]], card(FIRE, 9), { deck: [card(FIRE, 7), 60, 61] });
    m.act('a', { type: 'draw' });
    assert.equal(m.view<View>('a').drawn, card(FIRE, 7));
    assert.equal(m.view<View>('b').drawn, null);
    assert.equal(m.act('a', { type: 'draw' }), 'duplicate');
    assert.equal(m.act('a', { type: 'card', card: card(SEA, 4) }), 'illegal_move');
    assert.equal(m.act('a', { type: 'pass' }), null);
    assert.equal(m.view<View>('a').turn, 'b');
  });
  it('whoever forgets to call the last card can be caught, until the next move', () => {
    const start = () => table(['a', 'b', 'c'], [[card(FIRE, 2), 60], [card(FIRE, 1), card(FIRE, 3), 4], [6, 7]], card(FIRE, 5));
    const m = start();
    m.act('a', { type: 'card', card: card(FIRE, 2) });
    assert.equal(m.act('c', { type: 'catch' }), null);
    assert.equal(m.view<View>('a').mine.length, 3);
    assert.equal(m.act('b', { type: 'catch' }), 'too_late');
    const clock = start();
    clock.act('a', { type: 'card', card: card(FIRE, 2) });
    const due = clock.last.deadline;
    clock.wait(3000);
    clock.act('c', { type: 'catch' });
    assert.equal(clock.last.deadline, due, 'a catch gives nobody more time');
    const said = start();
    said.act('a', { type: 'card', card: card(FIRE, 2), last: true });
    assert.equal(said.act('c', { type: 'catch' }), 'too_late');
    const late = start();
    late.act('a', { type: 'card', card: card(FIRE, 2) });
    assert.equal(late.act('a', { type: 'last' }), null);
    assert.equal(late.act('c', { type: 'catch' }), 'too_late');
    const gone = start();
    gone.act('a', { type: 'card', card: card(FIRE, 2) });
    gone.act('b', { type: 'card', card: card(FIRE, 1) });
    assert.equal(gone.act('c', { type: 'catch' }), 'too_late');
  });
  it('the empty hand takes the points of the others, and the fewest left are worth something', () => {
    const m = table(['a', 'b', 'c', 'd'], [[card(FIRE, 2)], [card(SEA, 5)], [card(SEA, 9), card(SUN, GUST)], [100]], card(FIRE, 5), {}, { rounds: 1 });
    m.act('a', { type: 'card', card: card(FIRE, 2) });
    assert.ok(m.done);
    assert.deepEqual(m.last.state.scores, { a: 84, b: 20, c: 10, d: 0 });
    assert.deepEqual(m.view<View>('b').shown!.d, [100]);
  });
  it('a last hail still falls, and counts', () => {
    const m = table(['a', 'b'], [[card(FIRE, HAIL)], [card(SEA, 1)]], card(FIRE, 5), { deck: [card(SEA, 2), card(SEA, 3), 60] }, { rounds: 1 });
    m.act('a', { type: 'card', card: card(FIRE, HAIL) });
    assert.equal(m.last.state.scores.a, 6);
  });
  it('shuffles the pile when the deck is empty, and never loses a card', () => {
    const m = table(['a', 'b'], [[card(SEA, 4)], [card(SEA, 1), card(SUN, 2)]], card(FIRE, 5), { pile: [60, 61, 62, card(FIRE, 5)], deck: [] });
    m.act('a', { type: 'draw' });
    const s = m.engine<State>();
    assert.equal(s.pile.at(-1), card(FIRE, 5));
    assert.equal(s.deck.length + s.pile.length + s.hands.a!.length + s.hands.b!.length, 7);
  });
  it('goes on when somebody leaves in their turn, and the last one there wins', () => {
    const m = makeMatch(colorstormEngine, ['a', 'b', 'c'], {});
    const first = m.view<View>(null).turn;
    m.leave(first);
    const v = m.view<View>(null);
    assert.ok(v.turn !== first && v.counts[first] === 0 && !m.done);
    m.leave(v.turn);
    assert.ok(m.done);
    const last = v.players.find((p) => p !== first && p !== v.turn)!;
    assert.equal(Math.max(...Object.values(m.last.state.scores)), m.last.state.scores[last]);
    assert.ok(m.last.state.scores[last]! > 0);
  });
  it('a sleeping table ends', () => { const m = makeMatch(colorstormEngine, ['a', 'b'], {}); for (let i = 0; i < 8 && !m.done; i += 1) m.expire(); assert.ok(m.done); });
  it('computers finish matches of every size and rule, and all 108 cards stay in the game', () => {
    for (const [i, n] of [2, 3, 4, 6, 8].entries()) for (const rules of [{}, { stack: 'off', draw: 'until' }]) {
      const players = Array.from({ length: n }, (_, k) => `p${k}`);
      const m = makeMatch(colorstormEngine, players, { rounds: 3, ...rules }, i + 5);
      playOut(colorstormEngine, m, players, ['hard', 'easy', 'medium']);
      const s = m.engine<State>();
      const all = [...s.deck, ...s.pile, ...Object.values(s.hands).flat()];
      assert.equal(new Set(all).size, CARDS);
      assert.equal(all.length, CARDS);
      assert.equal(s.round, 3);
    }
  });
  it('the better computer wins more', () => {
    let won = 0;
    for (let seed = 1; seed <= 80; seed += 1) { const m = makeMatch(colorstormEngine, ['x', 'y'], { rounds: 3 }, seed); playOut(colorstormEngine, m, ['x', 'y'], ['hard', 'easy']); if (m.last.state.scores.x! > m.last.state.scores.y!) won += 1; }
    assert.ok(won > 46, `${won} of 80`);
  });
});
