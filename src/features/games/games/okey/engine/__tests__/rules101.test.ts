import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../config.ts';
import { applyAction, newGame, safeMove } from '../game.ts';
import { extendMeld, readMeld } from '../melds.ts';
import { bestPacking, candidates } from '../solver.ts';
import { makeTile as T, seededRng } from '../tiles.ts';
import type { Okey } from '../tiles.ts';
import type { GameState, Seat } from '../types.ts';
import { TURN_MS } from '../types.ts';
import { viewFor } from '../view.ts';
import { allTiles, assertConserved } from './support.ts';

const okey: Okey = { color: 3, value: 9 };
const filler = (n: number, from: number): number[] => Array.from({ length: n }, (_, i) => from + i);

function rigged(hands: number[][], opts: { turn?: Seat; phase?: 'draw' | 'act'; discards?: number[][]; team?: boolean } = {}): GameState {
  const g = newGame(makeConfig('e101', { team: opts.team }), seededRng(1), 0);
  const hs = g.hand;
  hs.okey = okey;
  hs.indicator = T(3, 8);
  hs.hands = hands.map((h) => h.slice());
  hs.pile = [T(0, 13)];
  hs.discards = opts.discards ?? [[], [], [], []];
  hs.turn = opts.turn ?? 0;
  hs.phase = opts.phase ?? 'act';
  return g;
}
const run = [T(0, 11), T(0, 12), T(0, 13)]; // 36
const set = [T(0, 13, 1), T(1, 13), T(2, 13)]; // 39
const set2 = [T(0, 12, 1), T(1, 12), T(2, 12)]; // 36
const others = [filler(14, 30), filler(14, 50), filler(14, 70)];

test('101 deal: 22 tiles for the starter, 21 for the others, 20 in the pile after the indicator; classic stays 15/14', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const g = newGame(makeConfig('e101'), seededRng(seed), 2);
    assert.deepEqual(g.hand.hands.map((h) => h.length), [21, 21, 22, 21]);
    assert.equal(g.hand.pile.length, 20);
    assert.equal(g.hand.turn, 2);
    assertConserved(g);
    assert.equal(g.hand.okey.runWrap, false);
    const c = newGame(makeConfig('classic'), seededRng(seed), 0);
    assert.deepEqual(c.hand.hands.map((h) => h.length), [15, 14, 14, 14]);
    assert.equal(c.hand.pile.length, 48);
    assert.equal(c.hand.okey.runWrap, undefined);
    assert.equal(viewFor(g, 2).okey.runWrap, false, 'clients get the flag with the okey');
  }
});

test('101: 12-13-1 is not a run (classic: it is); 13-1-2 never is', () => {
  const noWrap: Okey = { ...okey, runWrap: false };
  const ids = [T(0, 12), T(0, 13), T(0, 1)];
  assert.equal(readMeld(ids, noWrap), null);
  assert.ok(readMeld(ids, okey));
  assert.equal(readMeld([T(0, 13), T(0, 1), T(0, 2)], okey), null);
  assert.ok(readMeld([T(0, 1), T(0, 2), T(0, 3)], noWrap), 'a run from the 1 still works');
  assert.equal(bestPacking(3, candidates(ids, noWrap)).covered, 0, 'the solver does not find it either');
  assert.equal(bestPacking(3, candidates(ids, okey)).covered, 3);
  // a 1 cannot be added after 11-12-13
  const m = readMeld(run, noWrap);
  assert.ok(m);
  assert.equal(extendMeld(m as NonNullable<typeof m>, T(0, 1), noWrap), null);
  assert.ok(extendMeld(m as NonNullable<typeof m>, T(0, 1), okey));
});

test('101: Geri Topla undoes everything laid this turn and costs 101; the opening and the limits are restored', () => {
  const hand = [...run, ...set, ...set2, T(1, 2), T(2, 4)];
  const g = rigged([hand, ...others]);
  g.config.fold = true;
  const before = hand.slice().sort((a, b) => a - b);
  const total = allTiles(g).length;
  assert.equal(applyAction(g, 0, { t: 'open', groups: [run, set, set2] }).ok, true);
  assert.equal(g.hand.opened[0], true);
  assert.equal(g.hand.limit.points, 112);
  assert.equal(viewFor(g, 0).laid, true);
  const r = applyAction(g, 0, { t: 'takeBack' });
  assert.equal(r.ok, true);
  assert.equal(r.ok && r.events.some((e) => e.e === 'penalty' && e.reason === 'take_back' && e.points === 101), true);
  assert.deepEqual((g.hand.hands[0] as number[]).slice().sort((a, b) => a - b), before);
  assert.equal(g.hand.opened[0], false);
  assert.equal(g.hand.limit.points, 101);
  assert.equal(g.hand.melds.length, 0);
  assert.equal(g.hand.extra[0], 101);
  assert.equal(viewFor(g, 0).laid, false);
  assert.equal(allTiles(g).length, total, 'no tile lost or made');
  // nothing laid and nothing taken from the ground: nothing to take back
  assert.deepEqual(applyAction(g, 0, { t: 'takeBack' }), { ok: false, error: 'nothing_to_take_back' });
});

test('101: Geri Topla also takes back tiles added to other melds', () => {
  const g = rigged([[T(0, 10), T(1, 4), T(2, 4)], ...others]);
  g.hand.opened[0] = true;
  g.hand.melds = [{ id: 1, owner: 1, meld: readMeld(run, okey) as NonNullable<ReturnType<typeof readMeld>> }];
  g.hand.nextMeldId = 2;
  assert.equal(applyAction(g, 0, { t: 'add', tile: T(0, 10), meld: 1 }).ok, true);
  assert.equal(g.hand.melds[0]?.meld.tiles.length, 4);
  applyAction(g, 0, { t: 'takeBack' });
  assert.equal(g.hand.melds[0]?.meld.tiles.length, 3);
  assert.equal((g.hand.hands[0] as number[]).includes(T(0, 10)), true);
  assert.equal(g.hand.opened[0], true, 'opened earlier: stays opened');
  assert.equal(g.hand.extra[0], 101);
});

test('101: a tile taken from the ground that cannot be used goes back for free (no penalty), then the player draws from the pile', () => {
  const taken = T(3, 2);
  const g = rigged([filler(14, 0), [...run, T(1, 2), T(2, 4), T(3, 6), T(1, 9), T(2, 1), T(0, 3), T(1, 3), T(2, 7), T(3, 10), T(0, 6), T(1, 6)], filler(14, 50), filler(14, 70)], {
    turn: 1, phase: 'draw', discards: [[taken], [], [], []],
  });
  const total = allTiles(g).length;
  assert.equal(applyAction(g, 1, { t: 'draw', from: 'discard' }).ok, true);
  assert.deepEqual(safeMove(g, 1), { t: 'takeBack' });
  const r = applyAction(g, 1, { t: 'takeBack' });
  assert.equal(r.ok && r.events[0]?.e === 'takeBack', true);
  assert.equal(g.hand.extra[1], 0);
  assert.equal(g.hand.phase, 'draw');
  assert.deepEqual(g.hand.discards[0], [taken]);
  assert.equal(g.hand.taken[1]?.length, 0);
  assert.equal(g.hand.fromGround, null);
  assert.equal(allTiles(g).length, total);
});

test('101: an already opened player who takes the ground tile has to add it to a meld in the same turn', () => {
  const taken = T(0, 10);
  const g = rigged([filler(14, 0), [T(1, 2), T(2, 4), T(3, 6), T(1, 9), T(1, 10)], filler(14, 50), filler(14, 70)], { turn: 1, phase: 'draw', discards: [[taken], [], [], []] });
  g.hand.opened[1] = true;
  g.hand.melds = [{ id: 1, owner: 0, meld: readMeld(run, okey) as NonNullable<ReturnType<typeof readMeld>> }];
  g.hand.nextMeldId = 2;
  assert.equal(applyAction(g, 1, { t: 'draw', from: 'discard' }).ok, true);
  assert.deepEqual(applyAction(g, 1, { t: 'discard', tile: T(1, 2) }), { ok: false, error: 'must_use_taken_tile' });
  assert.equal(applyAction(g, 1, { t: 'add', tile: taken, meld: 1 }).ok, true);
  assert.equal(applyAction(g, 1, { t: 'discard', tile: T(1, 2) }).ok, true);
});

test('101: finishing with pairs is x2, pairs + okey throw x4, never more; an okey left in an unopened hand is just the 202', () => {
  const pairs = [[T(0, 1), T(0, 1, 1)], [T(1, 2), T(1, 2, 1)], [T(2, 3), T(2, 3, 1)], [T(0, 4), T(0, 4, 1)], [T(0, 6), T(0, 6, 1)]];
  const g = rigged([[...pairs.flat(), T(3, 9)], [T(0, 3)], [T(3, 9, 1), T(1, 5)], filler(14, 70)]);
  g.hand.opened[1] = true;
  assert.equal(applyAction(g, 0, { t: 'openPairs', pairs }).ok, true);
  assert.equal(applyAction(g, 0, { t: 'discard', tile: T(3, 9) }).ok, true);
  assert.equal(g.hand.over?.kind, 'okey_pairs');
  assert.equal(g.hand.over?.multiplier, 4, 'pairs, okey and elden together: x4 at most');
  assert.deepEqual(g.hand.over?.deltas, [-404, 12, 808, 808]);
});

test('101: timeout and the player clock: a turn is one minute', () => {
  assert.equal(TURN_MS, 60_000);
});
