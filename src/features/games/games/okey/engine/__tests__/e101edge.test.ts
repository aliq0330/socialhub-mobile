import assert from 'node:assert/strict';
import test from 'node:test';

import { makeConfig } from '../config.ts';
import { applyAction, newGame } from '../game.ts';
import { makeTile as T, seededRng } from '../tiles.ts';
import type { Okey } from '../tiles.ts';
import type { GameState } from '../types.ts';
import { F1 } from './support.ts';

const okey: Okey = { color: 3, value: 9 };
const REAL = T(3, 9);

function rigged(hands: number[][]): GameState {
  const g = newGame(makeConfig('e101'), seededRng(1), 0);
  const hs = g.hand;
  hs.okey = okey;
  hs.indicator = T(3, 8);
  hs.hands = hands.map((h) => h.slice());
  hs.pile = [T(0, 13)];
  hs.discards = [[], [], [], []];
  hs.turn = 0;
  hs.phase = 'act';
  return g;
}
const filler = (n: number, from: number): number[] => Array.from({ length: n }, (_, i) => from + i);
const others = [filler(14, 30), filler(14, 50), filler(14, 70)];

test('101: the real okey stands in for the missing tile and counts as that tile\'s number', () => {
  const run = [T(0, 11), T(0, 12), REAL]; // 11 + 12 + 13 = 36
  const set1 = [T(1, 13), T(2, 13), T(3, 13)]; // 39
  const hand = [...run, ...set1, T(0, 12, 1), T(1, 12, 1), T(2, 12, 1), T(0, 2), T(1, 5), T(2, 9), T(3, 1), T(1, 4)];
  const g = rigged([hand, ...others]);
  const r = applyAction(g, 0, { t: 'open', groups: [run, set1, [T(0, 12, 1), T(1, 12, 1), T(2, 12, 1)]] });
  assert.equal(r.ok, true, JSON.stringify(r));
  const total = g.hand.melds.reduce((s, m) => s + m.meld.tiles.reduce((a, t) => a + t.value, 0), 0);
  assert.equal(total, 36 + 39 + 36);
  const laidRun = g.hand.melds.find((m) => m.meld.kind === 'run');
  assert.ok(laidRun && laidRun.meld.tiles.some((t) => t.wild && t.value === 13), 'the okey is shown as the 13 it stands for');
});

test('101: a false okey is not a wildcard, so it cannot complete a run', () => {
  const g = rigged([[T(0, 11), T(0, 12), F1, T(1, 2), T(2, 3), T(3, 4), T(1, 5), T(2, 6), T(3, 1), T(0, 2), T(1, 8), T(2, 10), T(3, 12), T(0, 5), T(1, 13)], ...others]);
  const r = applyAction(g, 0, { t: 'open', groups: [[T(0, 11), T(0, 12), F1]] });
  assert.equal(r.ok && r.events[0]?.e === 'penalty', true, 'the false okey is no wildcard: the try is a wrong opening (101)');
  assert.equal(g.hand.opened[0], false);
});

test('101: after opening, more melds may be laid in the same turn or later without reaching the limit again', () => {
  const a = [T(0, 11), T(0, 12), T(0, 13)];
  const b = [T(1, 13), T(2, 13), T(3, 13)];
  const c = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const d = [T(0, 1), T(1, 1), T(2, 1)];
  const g = rigged([[...a, ...b, ...c, ...d, T(3, 6), T(2, 7)], ...others]);
  assert.equal(applyAction(g, 0, { t: 'open', groups: [a, b, c] }).ok, true);
  const more = applyAction(g, 0, { t: 'open', groups: [d] });
  assert.equal(more.ok, true, JSON.stringify(more));
  assert.equal(g.hand.melds.length, 4);
  assert.equal(g.hand.hands[0]?.length, 2);
});

test('101: opening may not lay down the whole hand: one tile must remain to throw', () => {
  const a = [T(0, 11), T(0, 12), T(0, 13)];
  const b = [T(1, 13), T(2, 13), T(3, 13)];
  const c = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const g = rigged([[...a, ...b, ...c], ...others]);
  const r = applyAction(g, 0, { t: 'open', groups: [a, b, c] });
  assert.deepEqual(r, { ok: false, error: 'keep_one_tile' });
  assert.equal(g.hand.hands[0]?.length, 9, 'nothing changed');
});

test('101: tiles that are not in the hand, or the same tile twice, are refused and nothing moves', () => {
  const a = [T(0, 11), T(0, 12), T(0, 13)];
  const g = rigged([[...a, ...filler(12, 40)], ...others]);
  const ghost = applyAction(g, 0, { t: 'open', groups: [[T(0, 11), T(0, 12), T(0, 13, 1)]] });
  assert.equal(ghost.ok, false);
  const twice = applyAction(g, 0, { t: 'open', groups: [a, a] });
  assert.equal(twice.ok, false);
  assert.equal(g.hand.melds.length, 0);
  assert.equal(g.hand.hands[0]?.length, 15);
});

test('101: a player to move can only open in the "act" phase, after drawing', () => {
  const a = [T(0, 11), T(0, 12), T(0, 13)];
  const b = [T(1, 13), T(2, 13), T(3, 13)];
  const c = [T(0, 12, 1), T(1, 12), T(2, 12)];
  const g = rigged([[...a, ...b, ...c, ...filler(5, 40)], ...others]);
  g.hand.phase = 'draw';
  g.hand.hands[0]?.pop();
  const r = applyAction(g, 0, { t: 'open', groups: [a, b, c] });
  assert.deepEqual(r, { ok: false, error: 'wrong_phase' });
});

test('101: classic-only moves do not exist in 101 and 101-only moves do not exist in classic', () => {
  const g = rigged([filler(15, 0), ...others]);
  const fin = applyAction(g, 0, { t: 'finish', tile: 0 });
  assert.deepEqual(fin, { ok: false, error: 'not_allowed_in_mode' });
  const c = newGame(makeConfig('classic'), seededRng(1), 0);
  const open = applyAction(c, c.hand.turn, { t: 'open', groups: [] });
  assert.equal(open.ok, false);
  assert.ok(open.ok === false && (open.error === 'not_allowed_in_mode' || open.error === 'invalid_group'));
});
