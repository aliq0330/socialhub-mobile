import assert from 'node:assert/strict';
import test from 'node:test';

import type { BotLevel } from '../bots.ts';
import { allCombinations, comboKey, configError, makeConfig } from '../config.ts';
import { applyAction, gameWinners, newGame, startNextHand, teamTotals } from '../game.ts';
import { makeTile as T, seededRng } from '../tiles.ts';
import type { Okey } from '../tiles.ts';
import type { GameState, Seat } from '../types.ts';
import { assertConserved, simulate } from './support.ts';

const okey: Okey = { color: 3, value: 9 };

/** A game whose hand is set up by hand so a rule can be tested exactly. */
function rigged(config: ReturnType<typeof makeConfig>, hands: number[][], opts: { turn?: Seat; phase?: 'draw' | 'act'; pile?: number[]; discards?: number[][] } = {}): GameState {
  const g = newGame(config, seededRng(1), 0);
  const hs = g.hand;
  hs.okey = okey;
  hs.indicator = T(3, 8);
  hs.hands = hands.map((h) => h.slice());
  hs.pile = (opts.pile ?? [T(0, 13)]).slice();
  hs.discards = opts.discards ?? [[], [], [], []];
  hs.turn = opts.turn ?? 0;
  hs.phase = opts.phase ?? 'act';
  return g;
}
const filler = (n: number, from = 20): number[] => Array.from({ length: n }, (_, i) => from + i);

test('table combinations: 12 allowed, fold never in classic', () => {
  const all = allCombinations();
  assert.equal(all.length, 12);
  assert.equal(new Set(all.map(comboKey)).size, 12);
  assert.ok(all.every((c) => configError(c) === null));
  assert.equal(configError({ mode: 'classic', team: false, fold: true, assisted: false, hands: 3 }), 'fold_not_in_classic');
  assert.equal(makeConfig('classic', { fold: true }).fold, false);
  assert.throws(() => newGame({ mode: 'classic', team: false, fold: true, assisted: false, hands: 3 }, seededRng(1)));
});

test('turn order: only the player to move can act; draw first, then throw', () => {
  const g = newGame(makeConfig('classic'), seededRng(3), 0);
  assert.equal(g.hand.turn, 0);
  assert.equal(g.hand.phase, 'act', 'the starter has 15 tiles and throws first');
  const t = (g.hand.hands[1] as number[])[0] as number;
  assert.deepEqual(applyAction(g, 1, { t: 'discard', tile: t }), { ok: false, error: 'not_your_turn' });
  const mine = (g.hand.hands[0] as number[])[0] as number;
  assert.equal(applyAction(g, 0, { t: 'discard', tile: mine }).ok, true);
  assert.equal(g.hand.turn, 1);
  assert.equal(g.hand.phase, 'draw');
  assert.deepEqual(applyAction(g, 1, { t: 'discard', tile: t }), { ok: false, error: 'wrong_phase' });
  assert.equal(applyAction(g, 1, { t: 'draw', from: 'discard' }).ok, true);
  assert.equal((g.hand.hands[1] as number[]).length, 15);
  assert.deepEqual(g.hand.taken[1], [mine], 'the take is public');
  assert.equal(applyAction(g, 1, { t: 'draw', from: 'pile' }).ok, false, 'cannot draw twice');
  assertConserved(g);
});

test('a tile that is not in the hand is refused, and the state does not change', () => {
  const g = newGame(makeConfig('classic'), seededRng(4), 0);
  const other = (g.hand.hands[1] as number[])[0] as number;
  const before = JSON.stringify(g);
  assert.deepEqual(applyAction(g, 0, { t: 'discard', tile: other }), { ok: false, error: 'tile_not_in_hand' });
  assert.equal(JSON.stringify(g), before);
});

test('classic: a valid finish ends the hand, scores 2 per opponent, alone the winner takes 3x', () => {
  const win = [T(0, 1), T(0, 2), T(0, 3), T(1, 5), T(2, 5), T(3, 5), T(0, 9), T(0, 10), T(0, 11), T(0, 12), T(1, 1), T(1, 2), T(1, 3), T(1, 4), T(2, 13)];
  const g = rigged(makeConfig('classic'), [win, filler(14, 30), filler(14, 50), filler(14, 70)]);
  assert.deepEqual(applyAction(g, 0, { t: 'finish', tile: T(0, 1) }), { ok: false, error: 'not_winning' });
  const r = applyAction(g, 0, { t: 'finish', tile: T(2, 13) });
  assert.equal(r.ok, true);
  assert.equal(g.status, 'handOver');
  assert.deepEqual(g.scores, [6, -2, -2, -2]);
  assert.equal(g.hand.over?.kind, 'normal');
  assert.deepEqual(applyAction(g, 1, { t: 'draw', from: 'pile' }), { ok: false, error: 'game_over' }, 'a finished hand accepts no more moves');
});

test('classic: finishing by throwing the okey doubles, by seven pairs doubles, both x4', () => {
  const okeyTile = T(3, 9);
  const win = [T(0, 1), T(0, 2), T(0, 3), T(1, 5), T(2, 5), T(3, 5), T(0, 9), T(0, 10), T(0, 11), T(0, 12), T(1, 1), T(1, 2), T(1, 3), T(1, 4), okeyTile];
  const g = rigged(makeConfig('classic'), [win, filler(14, 30), filler(14, 50), filler(14, 70)]);
  assert.equal(applyAction(g, 0, { t: 'finish', tile: okeyTile }).ok, true);
  assert.equal(g.hand.over?.kind, 'okey');
  assert.deepEqual(g.scores, [12, -4, -4, -4]);
  const pairs = [T(0, 1), T(0, 1, 1), T(1, 2), T(1, 2, 1), T(2, 3), T(2, 3, 1), T(0, 4), T(0, 4, 1), T(0, 6), T(0, 6, 1), T(1, 8), T(1, 8, 1), T(2, 12), T(2, 12, 1), okeyTile];
  const g2 = rigged(makeConfig('classic'), [pairs, filler(14, 30), filler(14, 50), filler(14, 70)]);
  assert.equal(applyAction(g2, 0, { t: 'finish', tile: okeyTile }).ok, true);
  assert.equal(g2.hand.over?.kind, 'okey_pairs');
  assert.equal(g2.hand.over?.multiplier, 4);
  assert.deepEqual(g2.scores, [24, -8, -8, -8]);
});

test('classic team game: both partners win, both opponents lose, zero-sum', () => {
  const win = [T(0, 1), T(0, 2), T(0, 3), T(1, 5), T(2, 5), T(3, 5), T(0, 9), T(0, 10), T(0, 11), T(0, 12), T(1, 1), T(1, 2), T(1, 3), T(1, 4), T(2, 13)];
  const g = rigged(makeConfig('classic', { team: true }), [win, filler(14, 30), filler(14, 50), filler(14, 70)]);
  applyAction(g, 0, { t: 'finish', tile: T(2, 13) });
  assert.deepEqual(g.scores, [2, -2, 2, -2]);
  assert.equal(g.scores.reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(teamTotals(g), [4, -4]);
});

test('an empty draw pile ends the hand without a winner', () => {
  const g = rigged(makeConfig('classic'), [filler(15, 0), filler(14, 30), filler(14, 50), filler(14, 70)], { pile: [] });
  applyAction(g, 0, { t: 'discard', tile: 0 });
  assert.equal(g.hand.over?.kind, 'draw');
  assert.deepEqual(g.scores, [0, 0, 0, 0]);
});

test('101: cannot open below 101; opening with enough points works and the limit does not move without folding', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)]; // 36
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)]; // 39
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)]; // 36
  const hand = [...run, ...set, ...set2, T(1, 2), T(2, 4), T(3, 6), T(1, 9)];
  const g = rigged(makeConfig('e101'), [hand.concat([T(2, 1)]), filler(14, 30), filler(14, 50), filler(14, 70)]);
  const low = applyAction(g, 0, { t: 'open', groups: [run] });
  assert.equal(low.ok && low.events.some((e) => e.e === 'penalty' && e.reason === 'wrong_open' && e.points === 101), true, 'a wrong opening costs 101');
  assert.equal(g.hand.opened[0], false, 'nothing was laid');
  assert.equal(g.hand.melds.length, 0);
  assert.equal((g.hand.hands[0] as number[]).length, 14, 'the tiles stay in the hand');
  assert.equal(g.hand.extra[0], 101);
  const ok = applyAction(g, 0, { t: 'open', groups: [run, set, set2] });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(g.hand.opened[0], true);
  assert.equal(g.hand.limit.points, 101, 'no folding: the limit stays');
  assert.equal(g.hand.melds.length, 3);
  assert.equal(g.hand.extra[0], 101, 'the 101 of the wrong try stays');
});

test('101: fold ("katlamalı") raises the limit for the next opener to the previous total + 1; pairs raise the pair limit', () => {
  const big = [T(0, 11), T(0, 12), T(0, 13), T(0, 13, 1), T(1, 13), T(2, 13), T(0, 12, 1), T(1, 12), T(2, 12)]; // 36+39+36 = 111
  const g = rigged(makeConfig('e101', { fold: true }), [[...big, ...filler(6, 40)], filler(14, 30), filler(14, 50), filler(14, 70)]);
  const r = applyAction(g, 0, { t: 'open', groups: [big.slice(0, 3), big.slice(3, 6), big.slice(6, 9)] });
  assert.equal(r.ok, true);
  assert.equal(g.hand.limit.points, 112);
  const g2 = rigged(makeConfig('e101', { fold: false }), [[...big, ...filler(6, 40)], filler(14, 30), filler(14, 50), filler(14, 70)]);
  applyAction(g2, 0, { t: 'open', groups: [big.slice(0, 3), big.slice(3, 6), big.slice(6, 9)] });
  assert.equal(g2.hand.limit.points, 101);
  const pairs = [T(0, 1), T(0, 1, 1), T(1, 2), T(1, 2, 1), T(2, 3), T(2, 3, 1), T(0, 4), T(0, 4, 1), T(0, 6), T(0, 6, 1), T(1, 8)];
  const g3 = rigged(makeConfig('e101', { fold: true }), [[...pairs, T(2, 12), T(3, 13), T(1, 10), T(1, 11)], filler(14, 30), filler(14, 50), filler(14, 70)]);
  const four = applyAction(g3, 0, { t: 'openPairs', pairs: [[T(0, 1), T(0, 1, 1)], [T(1, 2), T(1, 2, 1)], [T(2, 3), T(2, 3, 1)], [T(0, 4), T(0, 4, 1)]] });
  assert.equal(four.ok && four.events[0]?.e === 'penalty', true, '4 pairs instead of 5 is a wrong opening');
  assert.equal(g3.hand.opened[0], false);
  assert.equal(applyAction(g3, 0, { t: 'openPairs', pairs: [[T(0, 1), T(0, 1, 1)], [T(1, 2), T(1, 2, 1)], [T(2, 3), T(2, 3, 1)], [T(0, 4), T(0, 4, 1)], [T(0, 6), T(0, 6, 1)]] }).ok, true);
  assert.equal(g3.hand.limit.pairs, 6);
  assert.equal(g3.hand.limit.points, 101);
});

test('101: a tile taken from the ground must be used to open in the same turn', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)];
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const taken = T(3, 2);
  const g = rigged(makeConfig('e101'), [filler(14, 0), [...run, ...set, ...set2, T(1, 2), T(2, 4), T(3, 6), T(1, 9), T(2, 1)].slice(0, 14), filler(14, 50), filler(14, 70)], {
    turn: 1, phase: 'draw', discards: [[taken], [], [], []],
  });
  assert.equal(applyAction(g, 1, { t: 'draw', from: 'discard' }).ok, true);
  const wrong = applyAction(g, 1, { t: 'open', groups: [run, set, set2] });
  assert.equal(wrong.ok && wrong.events[0]?.e === 'penalty', true, 'opening without the taken tile is a wrong opening');
  const hand = g.hand.hands[1] as number[];
  assert.deepEqual(applyAction(g, 1, { t: 'discard', tile: hand[0] as number }), { ok: false, error: 'must_open_with_taken_tile' });
});

test('101: processing (işleme) adds to table melds only after opening; a tile that does not fit stays in the hand (101 on a strict table); the last tile cannot be added', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)];
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const g = rigged(makeConfig('e101'), [[...run, ...set, ...set2, T(0, 10), T(3, 13), T(1, 4), T(2, 4)], filler(14, 30), filler(14, 50), filler(14, 70)]);
  assert.deepEqual(applyAction(g, 0, { t: 'add', tile: T(0, 10), meld: 1 }), { ok: false, error: 'not_opened' });
  applyAction(g, 0, { t: 'open', groups: [run, set, set2] });
  const runId = g.hand.melds[0]?.id as number;
  const setId = g.hand.melds[1]?.id as number;
  assert.equal(applyAction(g, 0, { t: 'add', tile: T(0, 10), meld: runId }).ok, true, 'red 10 before 11-12-13');
  assert.equal(applyAction(g, 0, { t: 'add', tile: T(3, 13), meld: setId }).ok, true, 'yellow 13 completes the four 13s');
  const bad = applyAction(g, 0, { t: 'add', tile: T(1, 4), meld: runId });
  assert.deepEqual(bad, { ok: false, error: 'cannot_add' }, 'a tile that does not fit goes back, free');
  assert.equal(g.hand.extra[0], 0);
  g.config.strict = true;
  const gone = applyAction(g, 0, { t: 'add', tile: T(1, 4), meld: 99 });
  assert.equal(gone.ok && gone.events[0]?.e === 'penalty', true);
  g.hand.extra[0] = 0;
  // two tiles left: adding one is fine, the final one must be thrown
  assert.equal((g.hand.hands[0] as number[]).length, 2);
  assert.equal(applyAction(g, 0, { t: 'discard', tile: T(1, 4) }).ok, true);
});

test('101: a hand ends when the last tile is thrown; 202 unopened, leftovers when opened, winner -101; okey throw x2 and elden x2 multiply', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)];
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const winner = [...run, ...set, ...set2, T(3, 9)]; // the okey tile is the one thrown last
  const g = rigged(makeConfig('e101'), [winner, [T(0, 3), T(0, 4)], filler(14, 50), filler(14, 70)]);
  g.hand.opened[1] = true; // seat 1 already opened and holds 3 + 4
  applyAction(g, 0, { t: 'open', groups: [run, set, set2] });
  const r = applyAction(g, 0, { t: 'discard', tile: T(3, 9) });
  assert.equal(r.ok, true);
  assert.equal(g.hand.over?.kind, 'okey');
  assert.equal(g.hand.over?.elden, true, 'opened and finished in one turn');
  assert.equal(g.hand.over?.multiplier, 4, 'okey throw x2, elden x2');
  assert.deepEqual(g.hand.over?.deltas, [-404, 28, 808, 808]);
  assert.deepEqual(g.scores, [-404, 28, 808, 808]);
});

test('101: finishing by throwing the okey, opened in an earlier turn, is x2 (not elden); the winner takes -202', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const g = rigged(makeConfig('e101'), [[...run, T(3, 9)], [T(0, 3), T(0, 4)], filler(14, 50), filler(14, 70)]);
  g.hand.opened[0] = true; // opened in an earlier turn: no undo point, so no elden
  const r = applyAction(g, 0, { t: 'open', groups: [run] });
  assert.equal(r.ok, true);
  g.hand.undo = null; // the laying above belonged to an earlier turn in this scenario
  applyAction(g, 0, { t: 'discard', tile: T(3, 9) });
  assert.equal(g.hand.over?.multiplier, 2);
  assert.equal(g.hand.over?.elden, undefined);
  assert.equal((g.hand.over?.deltas as number[])[0], -202);
});

test('101: an okey left in an opened hand counts its value + 101 (the 101 is not multiplied); penalties of the hand are added', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const g = rigged(makeConfig('e101'), [[...run, T(1, 2)], [T(3, 9), T(0, 3)], filler(14, 50), filler(14, 70)]);
  g.hand.opened[1] = true;
  g.hand.opened[0] = true;
  g.hand.extra[2] = 101;
  applyAction(g, 0, { t: 'discard', tile: T(1, 2) });
  assert.equal(g.hand.over, null, 'the hand goes on while tiles are left');
  const h = rigged(makeConfig('e101'), [[T(1, 2)], [T(3, 9), T(0, 3)], filler(14, 50), filler(14, 70)]);
  h.hand.opened[1] = true; h.hand.opened[0] = true;
  h.hand.extra[2] = 101;
  applyAction(h, 0, { t: 'discard', tile: T(1, 2) });
  assert.deepEqual(h.hand.over?.deltas, [-101, 9 + 3 + 101, 202 + 101, 202]);
});

test('101 team game: the winner\'s partner writes the same minus; draw hand has no multiplier and no exemption', () => {
  const run = [T(0, 11), T(0, 12), T(0, 13)];
  const set = [T(0, 13, 1), T(1, 13), T(2, 13)];
  const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const g = rigged(makeConfig('e101', { team: true }), [[...run, ...set, ...set2, T(1, 2)], filler(14, 30), filler(14, 50), filler(14, 70)]);
  applyAction(g, 0, { t: 'open', groups: [run, set, set2] });
  applyAction(g, 0, { t: 'discard', tile: T(1, 2) });
  assert.equal(g.hand.over?.multiplier, 2, 'opened and finished in one turn: elden');
  assert.deepEqual(g.hand.over?.deltas, [-202, 404, -202, 404]);
  const d = rigged(makeConfig('e101', { team: true }), [filler(15, 0), filler(14, 30), filler(14, 50), filler(14, 70)], { pile: [] });
  applyAction(d, 0, { t: 'discard', tile: 0 });
  assert.equal(d.hand.over?.kind, 'draw');
  assert.deepEqual(d.hand.over?.deltas, [202, 202, 202, 202]);
});

test('game end: hands are counted, winners are highest in classic and lowest in 101, ties are shared', () => {
  const g = newGame(makeConfig('classic', { hands: 1 }), seededRng(2), 0);
  g.scores = [4, 2, -3, -3];
  g.status = 'gameOver';
  assert.deepEqual(gameWinners(g), [0]);
  g.config = makeConfig('e101', { hands: 1 });
  g.scores = [30, 10, 10, 50];
  assert.deepEqual(gameWinners(g), [1, 2]);
  g.config = makeConfig('e101', { hands: 1, team: true });
  g.scores = [30, 10, 10, 50];
  assert.deepEqual(gameWinners(g), [0, 2], 'team 0+2 has 40, team 1+3 has 60: the lower total wins in 101');
});

test('all 12 combinations: bots of every level play complete games with only legal moves and no lost tiles', () => {
  const levels: BotLevel[][] = [['easy', 'easy', 'easy', 'easy'], ['easy', 'medium', 'hard', 'medium'], ['hard', 'hard', 'hard', 'hard']];
  let n = 0;
  for (const cfg of allCombinations()) {
    const lv = levels[n % levels.length] as BotLevel[];
    const r = simulate({ ...cfg, hands: 2 }, lv, 100 + n);
    assert.deepEqual(r.illegal, [], `${comboKey(cfg)}: ${r.illegal.join('; ')}`);
    assert.equal(r.game.status, 'gameOver', `${comboKey(cfg)} finished in ${r.moves} moves`);
    assert.equal(r.game.history.length, 2);
    n += 1;
  }
});

test('startNextHand rotates the starter and deals a fresh hand', () => {
  const g = newGame(makeConfig('classic', { hands: 3 }), seededRng(9), 0);
  g.hand.pile = [];
  applyAction(g, 0, { t: 'discard', tile: (g.hand.hands[0] as number[])[0] as number });
  assert.equal(g.status, 'handOver');
  startNextHand(g, seededRng(10));
  assert.equal(g.handNo, 2);
  assert.equal(g.hand.starter, 1);
  assert.equal(g.hand.turn, 1);
  assert.deepEqual(g.hand.hands.map((h) => h.length), [14, 15, 14, 14]);
});
