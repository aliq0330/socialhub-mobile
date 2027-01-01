import assert from 'node:assert/strict';
import { test } from 'node:test';

import { arrangeStraight } from '../../engine/assist.ts';
import { makeConfig } from '../../engine/config.ts';
import { newGame } from '../../engine/game.ts';
import { readMeld } from '../../engine/melds.ts';
import { makeTile as T, seededRng, type Color, type Okey } from '../../engine/tiles.ts';
import type { OnTable } from '../../engine/types.ts';
import { viewFor, type PlayerView } from '../../engine/view.ts';
import { heardBetween, laidBetween } from '../heard.ts';
import { planOpening } from '../opening.ts';
import { nearestEmpty, rackWith, slotSpot } from '../rackModel.ts';
import { tableLayout, type Insets } from '../tableLayout.ts';
import { zoneAt, zoneRect } from '../zones.ts';

/** What a hand does on the table: carrying a tile to the sides, drawing one into a place, what is heard and what flies. */
const SCREENS: [number, number, Insets][] = [[640, 360, { top: 0, left: 0, right: 0, bottom: 0 }], [844, 390, { top: 0, left: 47, right: 47, bottom: 21 }], [932, 430, { top: 0, left: 59, right: 59, bottom: 21 }], [1180, 820, { top: 24, left: 0, right: 0, bottom: 20 }]];
const view = (): PlayerView => viewFor(newGame(makeConfig('e101', { assisted: true }), seededRng(3), 0), 0);

test('a tile is thrown in the whole right column and given back in the whole left one, and nowhere else', () => {
  for (const [w, h, insets] of SCREENS) for (const mode of ['e101', 'classic'] as const) {
    const L = tableLayout(w, h, insets, { mode, turn: true });
    const out = zoneRect(L, 'throw')!;
    const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
    assert.ok(out.w >= 55 && out.h >= 100, `${w}x${h} ${mode}: wide enough (${out.w}x${out.h})`);
    assert.equal(zoneAt(L, mid(out), false), 'throw');
    assert.equal(zoneAt(L, mid(L.discard[0]), true), 'throw', 'where the tile will lie');
    assert.equal(zoneAt(L, { x: w / 2, y: L.rack.y - 60 }, true), null, 'the empty cloth throws nothing');
    assert.equal(zoneAt(L, { x: out.x + 5, y: L.rack.y + 30 }, true), null, 'over the rack a tile is being put in order');
    assert.ok(out.y + out.h <= L.rack.y);
    if (L.grid) {
      const back = zoneRect(L, 'back')!;
      assert.ok(back.w >= 40 && back.x + back.w < L.grid.laneX[0], `${w}x${h}: beside the cloth`);
      assert.deepEqual([zoneAt(L, mid(back), true), zoneAt(L, mid(back), false)], ['back', null], 'only the tile from the left goes back');
      assert.equal(zoneAt(L, mid(L.discard[3]), true), 'back');
    } else assert.equal(zoneRect(L, 'back'), null);
  }
});

test('a drawn tile goes to the nearest free place under the finger and stays there', () => {
  const L = tableLayout(844, 390, { top: 0, left: 47, right: 47, bottom: 21 });
  const hand = [T(0, 1), T(0, 2), T(0, 3)];
  const rack = rackWith(hand, null, null);
  const at = slotSpot(L.metrics, 20);
  assert.equal(nearestEmpty(rack, L.metrics, at.x + 5, at.y + 9), 20);
  const taken = slotSpot(L.metrics, 1);
  const beside = nearestEmpty(rack, L.metrics, taken.x + L.metrics.tileW / 2, taken.y + L.metrics.tileH / 2);
  assert.equal(rack[beside], null);
  assert.equal(nearestEmpty(rack.map((_, i) => i), L.metrics, 5, 5), -1, 'a full rack');
  const next = rackWith([...hand, T(1, 7)], rack, 20);
  assert.equal(next[20], T(1, 7));
  assert.deepEqual(next.slice(0, 3), rack.slice(0, 3), 'the others stay');
  const plain = rackWith([...hand, T(1, 7)], rack, 1);
  assert.equal(plain.filter((x) => x !== null).length, 4, 'a place that is taken: the first free one');
  assert.equal(plain[1], rack[1]);
});

test('the helper puts the okey where it stands for', () => {
  const okey: Okey = { color: 3, value: 5, runWrap: false };
  const wild = T(3, 5);
  const order = (hand: number[]) => arrangeStraight(hand, okey).filter((x) => x !== null);
  assert.deepEqual(order([T(2, 12), wild, T(2, 9), T(2, 11)]), [T(2, 9), wild, T(2, 11), T(2, 12)], '9, okey, 11, 12');
  const set = order([T(0, 8), wild, T(1, 8)]);
  assert.equal(set.length, 3);
  assert.ok(readMeld(set as number[], okey));
});

test('what is heard: drawn, thrown, laid and dealt, read from the table because the server tells only penalties', () => {
  const a = view();
  assert.deepEqual(heardBetween(a, a), []);
  const drawn = { ...a, pileCount: a.pileCount - 1 };
  assert.deepEqual(heardBetween(a, drawn), ['draw']);
  const thrown = { ...drawn, discards: [[T(1, 4)], ...a.discards.slice(1)] };
  assert.deepEqual(heardBetween(drawn, thrown), ['drop']);
  const taken = { ...thrown, discards: a.discards, taken: [[], [T(1, 4)], [], []] };
  assert.deepEqual(heardBetween(thrown, taken), ['draw'], 'taken from the left is no throw');
  const okey: Okey = { color: 3, value: 5, runWrap: false };
  const meld: OnTable = { id: 1, owner: 0, meld: readMeld([T(0, 4), T(0, 5), T(0, 6)], okey)! };
  assert.deepEqual(heardBetween(taken, { ...taken, melds: [meld] }), ['lay']);
  assert.deepEqual(laidBetween(taken, { ...taken, melds: [meld] }), [meld]);
  assert.deepEqual(heardBetween(taken, { ...a, handNo: a.handNo + 1 }), ['deal']);
  assert.deepEqual(laidBetween(taken, { ...taken, handNo: 9, melds: [meld] }), []);
});

test('an opening flies group after group from my places on the rack, others from their bar, and is over in time', () => {
  const okey: Okey = { color: 3, value: 5, runWrap: false };
  const L = tableLayout(844, 390, { top: 0, left: 47, right: 47, bottom: 21 }, { turn: true });
  const melds: OnTable[] = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, owner: 0, meld: readMeld([T((id % 3) as Color, id), T((id % 3) as Color, id + 1), T((id % 3) as Color, id + 2)], okey)! }));
  const rack = rackWith(melds[0]!.meld.tiles.map((t) => t.id), null, null);
  const mine = planOpening(L, melds, melds.slice(0, 1), rack, 0, 480)!;
  assert.equal(mine.flights.length, 3);
  for (const f of mine.flights) assert.ok(f.from.y >= L.rack.y && f.to.y < L.rack.y);
  assert.equal(mine.melds.length, 1);
  const other = planOpening(L, melds, melds, rack, 1, 480)!;
  for (const f of other.flights) assert.ok(f.from.x > L.width / 2 && f.from.y < L.rack.y);
  assert.ok(other.ends < 3000, `${other.ends}`);
  assert.equal(planOpening(tableLayout(844, 390, { top: 0, left: 0, right: 0, bottom: 0 }, { mode: 'classic' }), melds, melds, rack, 0, 480), null);
});
