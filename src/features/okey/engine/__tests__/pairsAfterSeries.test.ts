import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../config.ts';
import { applyAction, newGame } from '../game.ts';
import { readMeld, readPair } from '../melds.ts';
import { makeTile as T, seededRng } from '../tiles.ts';
import type { Okey } from '../tiles.ts';
import type { GameState } from '../types.ts';

const okey: Okey = { color: 3, value: 9, runWrap: false };
const filler = (n: number, from: number): number[] => Array.from({ length: n }, (_, i) => from + i);

function table(openedByPairs: boolean, pairsOnTable: boolean): GameState {
  const g = newGame(makeConfig('e101'), seededRng(1), 0);
  const hs = g.hand;
  hs.okey = okey;
  hs.indicator = T(3, 8);
  hs.hands = [[T(0, 5, 0), T(0, 5, 1), T(1, 7, 0), T(1, 7, 1), T(2, 2), T(3, 4), T(0, 1)], filler(14, 30), filler(14, 50), filler(14, 70)];
  hs.pile = [T(0, 13)];
  hs.discards = [[], [], [], []];
  hs.turn = 0; hs.phase = 'act';
  hs.opened[0] = true; hs.openedByPairs[0] = openedByPairs;
  const a = readMeld([T(0, 11), T(0, 12), T(0, 13)], okey);
  const p = readPair([T(2, 6, 0), T(2, 6, 1)], okey);
  assert.ok(a && p);
  hs.melds = [{ id: 1, owner: 0, meld: a as NonNullable<typeof a> }];
  if (pairsOnTable) hs.melds.push({ id: 2, owner: 1, meld: p as NonNullable<typeof p> });
  hs.nextMeldId = 3;
  return g;
}

test('opened with runs/sets: more pairs can be laid once somebody has pairs on the table', () => {
  const g = table(false, true);
  const r = applyAction(g, 0, { t: 'openPairs', pairs: [[T(0, 5, 0), T(0, 5, 1)]] });
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(g.hand.melds.filter((m) => m.meld.kind === 'pair').length, 2);
  assert.equal(g.hand.openedByPairs[0], false, 'still a series opener (no add to pairs rights change)');
  assert.equal(g.hand.hands[0]?.length, 5);
  const again = applyAction(g, 0, { t: 'openPairs', pairs: [[T(1, 7, 0), T(1, 7, 1)]] });
  assert.ok(again.ok, 'and again');
});

test('opened with runs/sets and no pairs on the table: laying pairs is refused (no penalty, nothing changes)', () => {
  const g = table(false, false);
  const r = applyAction(g, 0, { t: 'openPairs', pairs: [[T(0, 5, 0), T(0, 5, 1)]] });
  assert.equal(r.ok, false);
  assert.equal(g.hand.melds.length, 1);
  assert.equal(g.hand.hands[0]?.length, 7);
});

test('opened with pairs: more pairs can be laid later, with or without other pairs on the table', () => {
  const g = table(true, false);
  const r = applyAction(g, 0, { t: 'openPairs', pairs: [[T(0, 5, 0), T(0, 5, 1)]] });
  assert.ok(r.ok);
  const r2 = applyAction(g, 0, { t: 'openPairs', pairs: [[T(1, 7, 0), T(1, 7, 1)]] });
  assert.ok(r2.ok);
  assert.equal(g.hand.melds.filter((m) => m.meld.kind === 'pair').length, 2);
});
