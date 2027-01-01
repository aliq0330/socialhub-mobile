import assert from 'node:assert/strict';
import test from 'node:test';

import { RACK_COLS, RACK_SLOTS, arrangeAuto, arrangePairs, arrangeStraight, countPairs, countStraight, isRackOf, keptRack, layout, rackOf, straightGroups } from '../assist.ts';
import type { Rack } from '../assist.ts';
import { readMeld, readPair } from '../melds.ts';
import { F1 } from './support.ts';
import { makeTile as T, okeyFor, seededRng, shuffle } from '../tiles.ts';
import type { Okey, TileId } from '../tiles.ts';

const okey: Okey = { color: 3, value: 9 }; // yellow 9 is the real okey

const groupsIn = (rack: Rack): TileId[][] => {
  const out: TileId[][] = [];
  for (let row = 0; row < 2; row++) {
    let cur: TileId[] = [];
    for (let c = 0; c < RACK_COLS; c++) {
      const id = rack[row * RACK_COLS + c];
      if (id === null || id === undefined) { if (cur.length) out.push(cur); cur = []; } else cur.push(id);
    }
    if (cur.length) out.push(cur);
  }
  return out;
};

const hand: TileId[] = [T(0, 1), T(0, 2), T(0, 3), T(0, 4), T(1, 7), T(2, 7), T(3, 7), T(1, 12), T(2, 4), T(3, 13), T(0, 9), T(1, 10), T(2, 11), T(3, 2)];

test('Düz Diz: every tile exactly once, every group next to each other is a legal run or set, the rest is loose', () => {
  const rack = arrangeStraight(hand, okey);
  assert.equal(rack.length, RACK_SLOTS);
  assert.ok(isRackOf(rack, hand));
  const { groups } = straightGroups(hand, okey);
  assert.ok(groups.length >= 2);
  for (const g of groups) assert.ok(readMeld(g, okey), `group ${g.join(',')} is legal`);
  const first = groupsIn(rack)[0] ?? [];
  assert.ok(first.length >= 3, 'the first block is a real meld');
});

test('Çift Diz: pairs are put side by side, only identical tiles (or one with the okey) form a pair', () => {
  const h: TileId[] = [T(0, 5), T(0, 5, 1), T(1, 6), T(1, 6, 1), T(2, 8), T(2, 8, 1), T(0, 1), T(1, 2), T(2, 3), T(3, 4), T(0, 12), T(1, 13), T(3, 9), T(2, 10)];
  const rack = arrangePairs(h, okey);
  assert.ok(isRackOf(rack, h));
  const pairs = groupsIn(rack).filter((g) => g.length === 2);
  assert.ok(pairs.length >= 3);
  for (const p of pairs) assert.ok(readPair(p, okey), `pair ${p.join(',')} is legal`);
});

test('the real okey is a wildcard; the false okey is NOT: it is an ordinary tile with the okey\'s face', () => {
  const real = T(3, 9);
  const h: TileId[] = [T(0, 4), T(0, 5), real, T(1, 1), T(2, 2), T(3, 3), T(0, 11), T(1, 12), T(2, 13), T(0, 7), T(1, 8), T(2, 6), T(3, 5), T(1, 3)];
  const withReal = straightGroups(h, okey);
  assert.ok(withReal.groups.some((g) => g.includes(real)), 'the real okey joins a group as a wildcard');
  const noReal = h.filter((x) => x !== real).concat([F1]);
  // F1 shows yellow 9 and only counts as yellow 9: [red 4, red 5, F1] is not a run, so it may not be put into one with red 4-5.
  const g2 = straightGroups(noReal, okey);
  for (const g of g2.groups) {
    const m = readMeld(g, okey);
    assert.ok(m);
    if (g.includes(F1)) assert.ok(m.tiles.find((s) => s.id === F1)?.wild === false, 'false okey is not marked wild');
  }
  assert.ok(!g2.groups.some((g) => g.includes(F1) && g.includes(T(0, 4)) && g.includes(T(0, 5)) && g.length === 3));
});

test('Düz Say in 101 reports the points of the best arrangement and whether it reaches 101', () => {
  const rich: TileId[] = [T(0, 11), T(0, 12), T(0, 13), T(1, 13), T(2, 13), T(3, 13), T(1, 12), T(2, 12), T(3, 12), T(0, 1), T(1, 4), T(2, 6), T(3, 2), T(1, 9)];
  const c = countStraight(rich, okey, 'e101');
  assert.equal(c.limit, 101);
  assert.ok(c.points >= 36 + 52 + 12, `points ${c.points}`);
  assert.equal(c.reachesLimit, c.points >= 101);
  const poor = countStraight([T(0, 1), T(1, 3), T(2, 5), T(3, 7), T(0, 9), T(1, 11), T(2, 13), T(0, 2), T(1, 4), T(2, 6), T(3, 8), T(0, 10), T(1, 12), T(3, 1)], okey, 'e101');
  assert.equal(poor.reachesLimit, false);
  const folded = countStraight(rich, okey, 'e101', 500);
  assert.equal(folded.limit, 500);
  assert.equal(folded.reachesLimit, false, 'a raised (katlamalı) limit is honoured');
});

test('Çift Say counts pairs against the limit of 5 and, in classic with 15 tiles, tells which tile finishes seven pairs', () => {
  const pairsHand: TileId[] = [T(0, 1), T(0, 1, 1), T(1, 2), T(1, 2, 1), T(2, 3), T(2, 3, 1), T(0, 4), T(0, 4, 1), T(0, 6), T(0, 6, 1), T(1, 8), T(1, 8, 1), T(2, 11), T(2, 11, 1), T(3, 2)];
  const c = countPairs(pairsHand, okey, 'classic');
  assert.equal(c.pairs, 7);
  assert.deepEqual(c.finishWith, [T(3, 2)]);
  const c101 = countPairs(pairsHand.slice(0, 14), okey, 'e101');
  assert.equal(c101.pairs, 7);
  assert.equal(c101.reachesLimit, true);
  assert.deepEqual(c101.finishWith, [], 'finishing by pairs is a classic notion; in 101 the helper does not suggest it');
});

test('the helper never suggests an illegal group: random hands, both modes, groups always parse', () => {
  const rng = seededRng(99);
  for (let n = 0; n < 60; n++) {
    const deck = shuffle(Array.from({ length: 106 }, (_, i) => i), rng).filter((x) => x !== T(3, 8));
    const h = deck.slice(0, 14 + (n % 2));
    const { groups } = straightGroups(h, okey);
    const seen = new Set<number>();
    for (const g of groups) { assert.ok(readMeld(g, okey), `random hand ${n}: ${g.join(',')}`); for (const id of g) { assert.ok(!seen.has(id)); seen.add(id); } }
    const rack = arrangeAuto(h, okey, n % 3 === 0 ? 'classic' : 'e101');
    assert.ok(isRackOf(rack, h));
    for (const p of countPairs(h, okey, 'e101').groups) assert.ok(readPair(p, okey), `pair ${p.join(',')}`);
  }
});

test('rackOf keeps the player\'s own order across draws and throws, and a new tile goes to the first free slot', () => {
  const start = rackOf(hand, null);
  assert.ok(isRackOf(start, hand));
  assert.ok(start.slice(0, RACK_COLS).some((x) => x !== null) && start.slice(RACK_COLS).some((x) => x !== null), 'a fresh deal uses both rows');
  const arranged = start.slice();
  const tmp = arranged[0] ?? null; arranged[0] = arranged[16] ?? null; arranged[16] = tmp; // the player swapped two tiles
  const afterThrow = hand.slice(1);
  const next = rackOf(afterThrow, arranged);
  assert.ok(isRackOf(next, afterThrow));
  assert.equal(next[16], arranged[16] === hand[0] ? null : arranged[16], 'untouched tiles stay where the player put them');
  const drawn = T(3, 1);
  const withNew = rackOf([...afterThrow, drawn], next);
  assert.equal(withNew[withNew.indexOf(drawn)], drawn);
  assert.equal(withNew.indexOf(drawn), next.indexOf(null));
});


test('Seri Diz: the tiles that belong to nothing lie sorted by colour and number, the okey last', () => {
  const okey = okeyFor(T(3, 6));
  const rack = arrangeStraight([T(3, 13), T(1, 9), T(0, 11), T(1, 2), T(0, 2), T(2, 6)], okey).filter((x): x is number => x !== null);
  assert.deepEqual(rack, [T(0, 2), T(0, 11), T(1, 2), T(1, 9), T(2, 6), T(3, 13)]);
});

test('a rack kept before the sixteenth place keeps its groups where they were; anything else is no rack', () => {
  const old = new Array(30).fill(null);
  old[0] = 1; old[14] = 2; old[15] = 3; old[29] = 4;
  const now = keptRack(old);
  assert.equal(now?.length, RACK_SLOTS);
  assert.deepEqual([now?.[0], now?.[14], now?.[15], now?.[RACK_COLS], now?.[RACK_COLS + 14], now?.[RACK_SLOTS - 1]], [1, 2, null, 3, 4, null]);
  assert.equal(keptRack(now)?.length, RACK_SLOTS);
  for (const bad of [null, {}, [], new Array(31).fill(null)]) assert.equal(keptRack(bad), null);
});

test('loose tiles are never left alone as two on a shelf: they would look like a pair', () => {
  for (let pairs = 0; pairs <= 5; pairs++) {
    for (let loose = 3; loose <= 22 - pairs * 2; loose++) {
      const groups = Array.from({ length: pairs }, (_, i) => [T(0, i + 1), T(0, i + 1, 1)]);
      const rest = Array.from({ length: loose }, (_, i) => T(1 + ((i / 13) | 0), 1 + (i % 13)));
      const rack = layout(groups, rest);
      assert.ok(isRackOf(rack, [...groups.flat(), ...rest]));
      assert.equal(groupsIn(rack).filter((g) => g.length === 2).length, pairs, `${pairs} pairs and ${loose} loose`);
    }
  }
});
