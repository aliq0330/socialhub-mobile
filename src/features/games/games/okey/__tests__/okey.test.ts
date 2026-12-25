import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyAction, viewFor, type OkeyGame, type Seat } from '../../../../okey/public.ts';
import { createLocalMatch } from '../../../referee/local.ts';
import { makeMatch, playOut, seeded } from '../../../referee/__tests__/support.ts';
import { BREAK_MS, isCpu, okeyEngine, type State, type View } from '../engine/engine.ts';

const FOUR = ['a', 'b', 'c', 'd'];
const TURN = 60_000;
type M = ReturnType<typeof makeMatch>;
const turnOf = (m: M): string => { const s = m.engine<State>(); return s.seats[s.game.hand.turn]!; };
const clock = (m: M): number => m.last.deadline!;
/** Every tile exactly once. */
const tiles = (g: OkeyGame): number => new Set([...g.hand.hands.flat(), ...g.hand.pile, ...g.hand.discards.flat(), ...g.hand.melds.flatMap((x) => x.meld.tiles.map((t) => t.id)), g.hand.indicator]).size;

describe('okey at the shared table', () => {
  it('whole matches by all twelve kinds of rules: every move is legal, every tile stays, the ranking says who won', () => {
    let seed = 1;
    for (const mode of ['classic', 'e101']) for (const sides of ['single', 'pairs']) for (const fold of ['off', 'on']) for (const assist of ['off', 'on']) {
      if (mode === 'classic' && fold === 'on') continue;
      const m = makeMatch(okeyEngine, FOUR, { mode, sides, fold, assist, hands: 3, bots: 'medium' }, (seed += 1));
      playOut(okeyEngine, m, FOUR, ['hard', 'medium', 'easy', 'medium']);
      const s = m.engine<State>();
      assert.equal(s.game.status, 'gameOver');
      assert.equal(s.game.history.length, 3);
      assert.equal(tiles(s.game), 106);
      const won = m.view<View>('a').winners;
      const best = Math.max(...Object.values(m.last.state.scores));
      assert.deepEqual(FOUR.filter((p) => m.last.state.scores[p] === best), FOUR.filter((p) => won.includes(p)), `${mode} ${sides}`);
      if (sides === 'pairs' && won.length < 4) assert.deepEqual([...m.last.state.winners!].sort(), [...won].sort());
      if (sides === 'pairs') assert.equal(m.last.state.scores.a, m.last.state.scores.c, 'partners have one score');
    }
  });

  it('two and three people: the computer sits in the empty chairs and plays by itself', () => {
    for (const people of [['a', 'b'], ['a', 'b', 'c']]) {
      const m = makeMatch(okeyEngine, people, { mode: 'e101', hands: 1, bots: 'hard' }, 9);
      const s = m.engine<State>();
      assert.equal(s.seats.filter(isCpu).length, 4 - people.length);
      if (people.length === 2) assert.equal((s.seats.indexOf('a') + 2) % 4, s.seats.indexOf('b'), 'across from each other');
      playOut(okeyEngine, m, people, ['hard', 'medium']);
      assert.ok(m.done);
      assert.deepEqual(Object.keys(m.last.state.scores).sort(), people);
    }
  });

  it('two friends as a pair play against two computers: they win or lose together', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 14; seed += 1) {
      const m = makeMatch(okeyEngine, ['a', 'b'], { mode: 'classic', sides: 'pairs', hands: 1, bots: 'medium' }, seed);
      playOut(okeyEngine, m, ['a', 'b'], ['medium']);
      if (m.last.state.winners) seen.add(m.last.state.winners.length);
    }
    assert.deepEqual([...seen].sort(), [0, 2]);
  });

  it('nobody is told what others hold, and a spectator holds nothing', () => {
    const m = makeMatch(okeyEngine, FOUR, { mode: 'e101' }, 3);
    const s = m.engine<State>();
    for (const p of FOUR) {
      const v = m.view<View>(p);
      const seat = s.seats.indexOf(p);
      assert.deepEqual(v.table.hand, s.game.hand.hands[seat]);
      const text = JSON.stringify(v);
      assert.ok(!text.includes('"pile"') && !text.includes('"hands":[['));
      const own = new Set(v.table.hand);
      const known = new Set([...own, v.table.indicator, ...v.table.discards.flat()]);
      const listed = [...v.table.hand, ...v.table.taken.flat(), ...v.table.discards.flat()];
      assert.ok(listed.every((t) => known.has(t)));
    }
    const spectator = m.view<View>(null);
    assert.equal(spectator.seat, null);
    assert.deepEqual(spectator.table.hand, []);
  });

  it('a turn has one minute, whatever is done in it; opening in 101 gives a fresh one, once', () => {
    const m = makeMatch(okeyEngine, FOUR, { mode: 'e101', hands: 1 }, 5);
    const first = clock(m);
    const p = turnOf(m);
    m.wait(20_000);
    const hand = m.view<View>(p).table.hand;
    assert.equal(m.act(p, { type: 'move', move: { t: 'takeBack' } }), 'nothing_to_take_back');
    assert.equal(m.act(p, { type: 'move', move: { t: 'open', groups: [hand.slice(0, 3)] } }), null, 'a wrong opening is a move and costs 101');
    assert.equal(clock(m), first, 'the minute goes on');
    assert.equal(m.view<View>('a').log.at(-1)!.e.e, 'penalty');
    // an open hand: put one on the table by the rules' own hand
    const s = m.engine<State>();
    const seat = s.game.hand.turn;
    s.game.hand.opened[seat] = true;
    m.put(s);
    m.wait(10_000);
    assert.equal(m.act(p, { type: 'move', move: { t: 'open', groups: [[1, 2, 3]] } }) !== null, true);
    assert.equal(m.act(p, { type: 'move', move: { t: 'open', groups: [hand.slice(0, 3)] } }), null);
    assert.equal(clock(m), first + 30_000, 'thirty seconds in: a fresh minute');
    m.wait(5000);
    m.act(p, { type: 'move', move: { t: 'open', groups: [hand.slice(1, 4)] } });
    assert.equal(clock(m), first + 30_000, 'only once');
    assert.equal(m.act(p, { type: 'move', move: { t: 'discard', tile: hand[5]! } }), null);
    assert.equal(clock(m), first - TURN + 35_000 + TURN);
  });

  it('a minute that runs out is played; after two in a row the computer keeps the chair until the person comes back', () => {
    const m = makeMatch(okeyEngine, FOUR, { mode: 'classic', hands: 5 }, 8);
    const others = (id: string) => { for (let i = 0; i < 200 && turnOf(m) !== id && !m.done; i += 1) { const p = turnOf(m); const a = okeyEngine.bot!(m.view(p), p, 'medium', m.rand); if (a) assert.equal(m.act(p, a), null); else m.expire(); } };
    others('a');
    m.expire();
    assert.notEqual(turnOf(m), 'a', 'the turn was finished for them');
    assert.deepEqual(m.view<View>('a').asleep, []);
    others('a');
    m.expire();
    assert.deepEqual(m.view<View>('b').asleep, ['a']);
    others('a');
    assert.ok(m.last.deadline !== null && m.view<View>('a').turnEndsAt === null, 'no minute for the computer');
    m.expire();
    assert.notEqual(turnOf(m) === 'a' && m.view<View>('a').table.phase === 'draw', true);
    assert.equal(m.act('b', { type: 'back' }), 'wrong_phase', 'who is awake cannot stop the clock with it');
    assert.equal(m.act('a', { type: 'back' }), null);
    assert.deepEqual(m.view<View>('b').asleep, []);
  });

  it('between two hands: everybody says next, or the pause ends; pressing it again does not make it longer', () => {
    const m = makeMatch(okeyEngine, FOUR, { mode: 'classic', hands: 3 }, 21);
    const toBreak = () => { for (let i = 0; i < 2000 && m.engine<State>().phase === 'play'; i += 1) { const p = turnOf(m); m.act(p, okeyEngine.bot!(m.view(p), p, 'medium', m.rand)!); } };
    toBreak();
    assert.equal(m.engine<State>().phase, 'break');
    assert.equal(m.view<View>('a').table.over!.hands.length, 4, 'now everybody sees the hands');
    const end = clock(m);
    m.wait(3000);
    assert.equal(m.act('a', { type: 'next' }), null);
    assert.equal(m.act('a', { type: 'next' }), null);
    assert.equal(clock(m), end);
    assert.equal(m.act('b', { type: 'move', move: { t: 'draw', from: 'pile' } }), 'wrong_phase');
    for (const p of ['b', 'c', 'd']) m.act(p, { type: 'next' });
    assert.equal(m.engine<State>().game.handNo, 2);
    toBreak();
    const before = clock(m);
    m.expire();
    assert.equal(m.engine<State>().game.handNo, 3);
    assert.ok(before > 0 && BREAK_MS > 5000);
  });

  it('leaving: the computer plays on, the last one there has won, and a friend cannot give a friend the win', () => {
    const m = makeMatch(okeyEngine, FOUR, { mode: 'e101', hands: 3 }, 30);
    m.leave('b');
    m.leave('d');
    assert.equal(m.done, false);
    m.leave('a');
    assert.ok(m.done);
    assert.deepEqual(m.view<View>('c').winners, ['c']);
    assert.ok(m.last.state.scores.c! > Math.max(m.last.state.scores.a!, m.last.state.scores.b!, m.last.state.scores.d!));
    const pair = makeMatch(okeyEngine, ['a', 'b'], { sides: 'pairs', hands: 1 }, 31);
    pair.leave('b');
    assert.equal(pair.done, false, 'only computers were against them: the match goes on');
    playOut(okeyEngine, pair, ['a'], ['medium']);
    assert.ok(pair.done);
  });

  it('refuses what is not a move and changes nothing', () => {
    const m = makeMatch(okeyEngine, FOUR, {}, 2);
    const p = turnOf(m);
    const before = JSON.stringify(m.engine());
    for (const move of [null, 7, {}, { t: 'draw' }, { t: 'discard', tile: 999 }, { t: 'discard', tile: 1.5 }, { t: 'open', groups: 'x' }, { t: 'hands' }]) assert.equal(m.act(p, { type: 'move', move }), 'invalid_action');
    assert.equal(m.act(p, { type: 'deal' }), 'invalid_action');
    const other = FOUR.find((x) => x !== p)!;
    assert.equal(m.act(other, { type: 'move', move: { t: 'draw', from: 'pile' } }), 'not_your_turn');
    assert.equal(m.act(p, { type: 'next' }), 'wrong_phase');
    assert.equal(JSON.stringify(m.engine()), before);
  });

  it('the referee and the rules agree: a legal move of the rules is one here and the other way round', () => {
    const rand = seeded(4);
    const m = makeMatch(okeyEngine, FOUR, { mode: 'e101', hands: 1 }, 12);
    for (let i = 0; i < 400 && !m.done; i += 1) {
      const s = m.engine<State>();
      if (s.phase !== 'play') break;
      const g = JSON.parse(JSON.stringify(s.game)) as OkeyGame;
      const seat = g.hand.turn;
      const v = viewFor(g, seat as Seat);
      const tile = v.hand[Math.floor(rand() * v.hand.length)]!;
      const move = rand() < 0.3 ? { t: 'discard' as const, tile } : v.phase === 'draw' ? { t: 'draw' as const, from: rand() < 0.5 ? ('pile' as const) : ('discard' as const) } : { t: 'takeBack' as const };
      const r = applyAction(g, seat as Seat, move);
      assert.equal(m.act(s.seats[seat]!, { type: 'move', move }), r.ok ? null : r.error);
    }
  });

  it('against the computer on the phone, without a clock', () => {
    const person = (id: string) => ({ id, username: id, displayName: id, avatarUrl: null });
    const match = createLocalMatch({ game: okeyEngine, me: person('me'), bots: ['x', 'y', 'z'].map((id) => ({ person: person(id), level: 'easy' as const })), settings: { mode: 'classic', hands: 1 }, clock: false, rand: seeded(6) });
    for (let i = 0; i < 20_000 && match.snapshot().session!.status === 'in_progress'; i += 1) {
      const v = match.snapshot().session!.view as View;
      const a = okeyEngine.bot!(v, 'me', 'medium', seeded(i));
      if (a) match.act(a);
      match.advance(500);
    }
    assert.equal(match.snapshot().session!.status, 'completed');
    assert.equal(match.snapshot().results.length, 4);
  });
});
