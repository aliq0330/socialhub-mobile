import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { RuleError, type RefereeContext } from '../../../referee/types.ts';
import { AIRPORT, CARDS, CITIES, FIELDS, REGIONS, SIGHTS, START, STORM, TILES, baseRent, buildCost, priceOf, regionTiles } from '../engine/board.ts';
import { STORM_FEE, STORM_TURNS, SALARY, buyPrice, estateEngine as game, landOf, playing, rentOf, sellPrice, takePrice, wealth, type State } from '../engine/engine.ts';
import { after, shownOf } from '../view/replay.ts';

function seeded(seed: number): () => number {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Dice as they are wished for, then the seed again. */
const throwing = (...dice: number[]): RefereeContext => { const rest = seeded(5); return { now: 1000, rand: () => (dice.length ? (dice.shift()! - 0.5) / 6 : rest()) }; };
const start = (n = 2, settings = {}): State => { const s = game.init(['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n), { rounds: 15, cash: 'normal', takeover: 'on', seconds: 25, ...settings }, { now: 0, rand: () => 0 }).state; assert.equal(s.turn, 'a'); return s; };
const code = (f: () => unknown): string => { try { f(); } catch (e) { if (e instanceof RuleError) return e.code; throw e; } return 'ok'; };

describe('Şehrin Sahibi: the board', () => {
  it('has 32 fields, corners in the corners, seven regions and four sights', () => {
    assert.equal(FIELDS, 32);
    assert.deepEqual([0, 8, 16, 24].map((i) => TILES[i]!.kind), ['start', 'storm', 'festival', 'airport']);
    assert.equal(CITIES.length, 20);
    assert.equal(SIGHTS.length, 4);
    for (const r of REGIONS) assert.ok(regionTiles(r).length >= 2 && regionTiles(r).length <= 3, r);
    const ids = TILES.filter((t) => t.kind === 'city' || t.kind === 'sight').map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length);
  });
  it('asks more rent for more building', () => {
    for (const i of CITIES) for (let l = 1; l <= 4; l += 1) { assert.ok(baseRent(i, l) > baseRent(i, l - 1)); assert.ok(buildCost(i, l) > 0); }
  });
});

describe('Şehrin Sahibi: a turn', () => {
  it('buys a city with a house and hands the turn on', () => {
    let s = game.act(start(), 'a', { type: 'roll' }, throwing(1, 2)).state; // Nemrut, a sight
    assert.equal(s.phase, 'buy');
    assert.equal(code(() => game.act(s, 'a', { type: 'buy', level: 1 }, throwing())), 'invalid_action');
    s = game.act(s, 'a', { type: 'buy', level: 0 }, throwing()).state;
    assert.equal(s.cash.a, 1300 - 160);
    assert.equal(s.turn, 'b');
    s = game.act(s, 'b', { type: 'roll' }, throwing(3, 1)).state; // Antep
    const price = buyPrice(s, 'b', 4, 2);
    s = game.act(s, 'b', { type: 'buy', level: 2 }, throwing()).state;
    assert.deepEqual(s.land[4], { by: 'b', level: 2 });
    assert.equal(s.cash.b, 1300 - price);
  });
  it('refuses what is not allowed', () => {
    const s = start();
    assert.equal(code(() => game.act(s, 'b', { type: 'roll' }, throwing())), 'not_your_turn');
    assert.equal(code(() => game.act(s, 'a', { type: 'buy', level: 0 }, throwing())), 'wrong_phase');
    assert.equal(code(() => game.act(s, 'a', { type: 'shelter' }, throwing())), 'wrong_phase');
    assert.equal(code(() => game.act(s, 'a', { type: 'hack' }, throwing())), 'invalid_action');
    const buy: State = { ...s, phase: 'buy', at: { ...s.at, a: 1 }, cash: { a: 85, b: 5 } };
    for (const level of [-1, 3, 1.5, '1', null]) assert.equal(code(() => game.act(buy, 'a', { type: 'buy', level }, throwing())), 'invalid_action');
    assert.equal(code(() => game.act(buy, 'a', { type: 'buy', level: 1 }, throwing())), 'illegal_move');
  });
  it('pays rent, doubled in a whole region and at the festival', () => {
    const s: State = { ...start(), land: { 1: { by: 'b', level: 1 } } };
    const rent = rentOf(s, 1);
    const paid = game.act(s, 'a', { type: 'roll' }, throwing(1, 1)); // a double, to field 2
    assert.equal(paid.state.phase, 'buy');
    const t = game.act({ ...s, at: { a: 30, b: 0 } }, 'a', { type: 'roll' }, throwing(1, 2)).state;
    assert.equal(t.cash.a, 1300 + SALARY - rent);
    assert.equal(t.cash.b, 1300 + rent);
    assert.equal(t.phase, 'take');
    const whole = { land: Object.fromEntries(regionTiles('southeast').map((i) => [i, { by: 'b', level: 1 }])), festival: null };
    assert.equal(rentOf(whole, 1), rent * 2);
    assert.equal(rentOf({ ...whole, festival: 1 }, 1), rent * 4);
  });
  it('takes a city over, but never a landmark, and not when the room forbids it', () => {
    const at = { a: 30, b: 0 };
    const s: State = { ...start(), at, land: { 1: { by: 'b', level: 1 } } };
    const price = takePrice(s, 1);
    let t = game.act(s, 'a', { type: 'roll' }, throwing(1, 2)).state;
    const before = t.cash;
    t = game.act(t, 'a', { type: 'take' }, throwing()).state;
    assert.deepEqual(t.land[1], { by: 'a', level: 1 });
    assert.equal(t.cash.b, before.b! + price);
    assert.equal(game.act({ ...s, land: { 1: { by: 'b', level: 4 } }, cash: { a: 5000, b: 0 } }, 'a', { type: 'roll' }, throwing(1, 2)).state.turn, 'b');
    assert.equal(game.act({ ...s, takeover: false }, 'a', { type: 'roll' }, throwing(1, 2)).state.turn, 'b');
  });
  it('throws again after a double and goes to the storm after three', () => {
    let s: State = { ...start(), cash: { a: 0, b: 0 } };
    s = game.act(s, 'a', { type: 'roll' }, throwing(1, 1)).state;
    assert.equal(s.turn, 'a');
    s = game.act(s, 'a', { type: 'roll' }, throwing(2, 2)).state;
    assert.equal(s.turn, 'a');
    s = game.act(s, 'a', { type: 'roll' }, throwing(3, 3)).state;
    assert.equal(s.at.a, STORM);
    assert.equal(s.storm.a, STORM_TURNS);
    assert.equal(s.turn, 'b');
  });
  it('leaves the storm with a double, for money, or after two turns', () => {
    const s: State = { ...start(), at: { a: STORM, b: 0 }, storm: { a: STORM_TURNS, b: 0 } };
    const out = game.act(s, 'a', { type: 'roll' }, throwing(2, 2)).state;
    assert.equal(out.at.a, STORM + 4);
    assert.equal(out.again, false);
    const paid = game.act(s, 'a', { type: 'shelter' }, throwing()).state;
    assert.equal(paid.cash.a, 1300 - STORM_FEE);
    assert.equal(paid.phase, 'roll');
    const wait = game.act(s, 'a', { type: 'roll' }, throwing(1, 2)).state;
    assert.equal(wait.storm.a, STORM_TURNS - 1);
    assert.equal(wait.turn, 'b');
  });
  it('flies from the airport, over the start for the salary', () => {
    const s: State = { ...start(), at: { a: AIRPORT - 3, b: 0 } };
    let t = game.act(s, 'a', { type: 'roll' }, throwing(1, 2)).state;
    assert.equal(t.phase, 'fly');
    for (const tile of [AIRPORT, STORM]) assert.equal(code(() => game.act(t, 'a', { type: 'fly', tile }, throwing())), 'illegal_move');
    t = game.act(t, 'a', { type: 'fly', tile: 31 }, throwing()).state;
    assert.equal(t.phase, 'buy');
    assert.equal(t.cash.a, 1300 - 50);
    const over = game.act(game.act(s, 'a', { type: 'roll' }, throwing(1, 2)).state, 'a', { type: 'fly', tile: START }, throwing()).state;
    assert.equal(over.cash.a, 1300 - 50 + SALARY);
  });
  it('makes a debtor sell, and lets nobody keep a city that was sold', () => {
    const s: State = { ...start(), at: { a: 30, b: 0 }, cash: { a: 0, b: 0 }, land: { 1: { by: 'b', level: 4 }, 31: { by: 'a', level: 1 }, 28: { by: 'a', level: 0 } } };
    let t = game.act(s, 'a', { type: 'roll' }, throwing(1, 2)).state;
    assert.equal(t.phase, 'debt');
    assert.equal(code(() => game.act(t, 'a', { type: 'pass' }, throwing())), 'wrong_phase');
    assert.equal(code(() => game.act(t, 'a', { type: 'sell', tile: 1 }, throwing())), 'illegal_move');
    const get = sellPrice(t, 31);
    t = game.act(t, 'a', { type: 'sell', tile: 31 }, throwing()).state;
    assert.equal(t.land[31], undefined);
    assert.equal(t.turn, 'b');
    assert.equal(t.cash.a, SALARY + get - rentOf(s, 1));
  });
  it('puts a player out who cannot pay, and the last one has won', () => {
    const s: State = { ...start(), at: { a: 30, b: 0 }, cash: { a: 0, b: 0 }, land: { 1: { by: 'b', level: 4 } } };
    const end = game.act(s, 'a', { type: 'roll' }, throwing(1, 2));
    assert.equal(end.done, true);
    assert.deepEqual(end.winners, ['b']);
    assert.deepEqual(end.state.won, { by: 'b', why: 'last' });
    assert.equal(end.state.cash.b, SALARY);
  });
  it('is won with all four sights or two whole regions', () => {
    const own = (list: number[], at: number): State => ({ ...start(3), phase: 'buy', at: { a: at, b: 0, c: 0 }, cash: { a: 5000, b: 90000, c: 0 }, land: Object.fromEntries(list.filter((i) => i !== at).map((i) => [i, { by: 'a', level: 0 }])) });
    const sights = game.act(own([...SIGHTS], SIGHTS[2]!), 'a', { type: 'buy', level: 0 }, throwing());
    assert.deepEqual([sights.state.won?.why, sights.winners], ['sights', ['a']]);
    const best = Object.entries(sights.scores).sort((x, y) => y[1] - x[1])[0]![0];
    assert.equal(best, 'a');
    const two = [...regionTiles('aegean'), ...regionTiles('marmara')];
    assert.equal(game.act(own(two, two[0]!), 'a', { type: 'buy', level: 0 }, throwing()).state.won?.why, 'regions');
  });
});

describe('Şehrin Sahibi: whole matches', () => {
  /** The computer plays every seat; what the screen replays must be what the referee says. */
  function match(n: number, seed: number, rounds: number, leaver = false): State {
    const rand = seeded(seed);
    const ctx = { now: 0, rand };
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    let r = game.init(ids, { rounds, cash: ['low', 'normal', 'high'][seed % 3]!, takeover: seed % 2 ? 'on' : 'off', seconds: 25 }, ctx);
    let shown = shownOf(r.state);
    for (let k = 0; !r.done; k += 1) {
      assert.ok(k < 3000, 'a match must end');
      const v = game.view(r.state, null) as State;
      const seq = v.seq;
      if (leaver && k === 25) r = game.leave(r.state, v.players[1]!, ctx);
      else if (k % 11 === 10) r = game.timeout({ ...r.state, idle: 0 }, ctx);
      else r = game.act(r.state, v.turn, game.bot!(v, v.turn, (['easy', 'medium', 'hard'] as const)[k % 3]!, rand)!, ctx);
      for (const e of r.state.log.filter((x) => x.seq > seq)) shown = after(shown, e);
      assert.deepEqual(shown, shownOf(r.state), `seed ${seed}, move ${k}`);
      for (const p of ids) assert.ok(r.state.cash[p]! >= 0);
      if (!r.done) { assert.ok(playing(r.state).includes(r.state.turn)); if (r.state.phase === 'debt') assert.ok(landOf(r.state, r.state.turn).length > 0); }
      assert.equal(JSON.stringify(game.view(r.state, 'p0')).includes('deck'), false);
    }
    assert.ok(r.winners!.length >= 1);
    return r.state;
  }
  it('ends for every number of players, and the screen can replay it exactly', () => {
    for (let seed = 0; seed < 60; seed += 1) match(2 + (seed % 5), seed, [10, 15, 25][seed % 3]!, seed % 7 === 0);
  });
  it('gives everybody on the board something to draw', () => {
    const drawn = new Set<string>();
    for (let seed = 100; seed < 130; seed += 1) { const rand = seeded(seed); const ctx = { now: 0, rand }; let r = game.init(['a', 'b'], { rounds: 25 }, ctx); for (let k = 0; !r.done && k < 3000; k += 1) { r = game.act(r.state, r.state.turn, game.bot!(game.view(r.state, null), r.state.turn, 'medium', rand)!, ctx); for (const e of r.state.log) if (e.card) drawn.add(e.card); } }
    assert.equal(drawn.size, CARDS.length);
  });
  it('ends an abandoned match and names the richest', () => {
    let r = game.init(['a', 'b'], { rounds: 25 }, { now: 0, rand: seeded(3) });
    for (let k = 0; !r.done; k += 1) { assert.ok(k < 40); r = game.timeout(r.state, { now: 0, rand: seeded(k) }); }
    const s = r.state;
    assert.equal(wealth(s, r.winners![0]!), Math.max(...s.players.map((p) => wealth(s, p))));
  });
  it('never sells land for more than it cost', () => { for (const i of [...CITIES, ...SIGHTS]) assert.ok(sellPrice({ land: { [i]: { by: 'a', level: 0 } } }, i) < priceOf(i)); });
});
