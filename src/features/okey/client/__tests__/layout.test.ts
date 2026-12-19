import assert from 'node:assert/strict';
import test from 'node:test';

import { arrangeStraight } from '../../engine/assist.ts';
import { makeTile as T } from '../../engine/tiles.ts';
import type { Okey } from '../../engine/tiles.ts';
import { MIN_TOUCH, moveTile, slotAt, sortRack, tileMetrics } from '../rackModel.ts';
import { inside, overlaps, relOf, tableLayout } from '../tableLayout.ts';

const okey: Okey = { color: 3, value: 9 };
const PHONES: { name: string; w: number; h: number; insets: { left: number; right: number; top: number; bottom: number } }[] = [
  { name: 'iPhone SE (667x375)', w: 667, h: 375, insets: { left: 0, right: 0, top: 0, bottom: 0 } },
  { name: 'iPhone 14 (844x390, notch)', w: 844, h: 390, insets: { left: 47, right: 47, top: 0, bottom: 21 } },
  { name: 'iPhone 15 Pro Max (932x430)', w: 932, h: 430, insets: { left: 59, right: 59, top: 0, bottom: 21 } },
  { name: 'Pixel 7 (915x412)', w: 915, h: 412, insets: { left: 0, right: 0, top: 24, bottom: 0 } },
  { name: 'small Android (640x360)', w: 640, h: 360, insets: { left: 0, right: 0, top: 24, bottom: 0 } },
  { name: 'iPad mini (1133x744)', w: 1133, h: 744, insets: { left: 0, right: 0, top: 24, bottom: 20 } },
];

test('the table fits every phone and tablet: rack, felt, plates and buttons inside the screen and the safe area', () => {
  for (const p of PHONES) {
    const L = tableLayout(p.w, p.h, p.insets);
    for (const [k, r] of Object.entries({ rack: L.rack, felt: L.felt, seriDiz: L.seriDiz, ciftDiz: L.ciftDiz, top: L.top })) assert.ok(inside(r, p.w, p.h), `${p.name}: ${k} inside the screen`);
    assert.ok(L.rack.y + L.rack.h <= p.h - p.insets.bottom + 0.5, `${p.name}: rack above the home indicator`);
    assert.ok(L.rack.x >= p.insets.left && L.rack.x + L.rack.w <= p.w - p.insets.right, `${p.name}: rack inside the side safe areas`);
    assert.ok(!overlaps(L.rack, L.felt), `${p.name}: rack does not cover the felt`);
    assert.ok(!overlaps(L.rack, L.seriDiz) && !overlaps(L.rack, L.ciftDiz), `${p.name}: buttons beside the rack`);
    for (const rel of [1, 2, 3] as const) assert.ok(inside(L.plate[rel], p.w, p.h), `${p.name}: plate ${rel} inside`);
    assert.ok(!overlaps(L.pile, L.indicator), `${p.name}: pile and indicator apart`);
    for (const rel of [0, 1, 2, 3] as const) assert.ok(inside(L.discard[rel], p.w, p.h), `${p.name}: discard ${rel} inside`);
    assert.ok(L.felt.h > 100, `${p.name}: felt has room (${L.felt.h})`);
  }
});

test('tiles stay readable and pickable: width >= 24 pt even on the smallest phone, larger on bigger screens, never above 54', () => {
  const sizes = PHONES.map((p) => tileMetrics(p.w, p.h, p.insets).tileW);
  assert.ok(Math.min(...sizes) >= 24, `smallest ${Math.min(...sizes)}`);
  assert.ok(Math.max(...sizes) <= 54);
  assert.ok((sizes[2] as number) >= (sizes[0] as number), 'bigger phone, bigger tiles');
  const se = tileMetrics(667, 375, { left: 0, right: 0, top: 0, bottom: 0 });
  assert.ok(se.fits);
  assert.ok(se.tileH / se.tileW > 1.3 && se.tileH / se.tileW < 1.5, 'real okey tile proportion');
  void MIN_TOUCH;
});

test('seats are drawn relative to me: next seat on my right, previous on my left, partner across', () => {
  assert.equal(relOf(2, 2), 0);
  assert.equal(relOf(3, 2), 1);
  assert.equal(relOf(0, 2), 2);
  assert.equal(relOf(1, 2), 3);
});

test('rack: drop on an empty slot moves, on an occupied slot swaps, off the rack changes nothing', () => {
  const rack = new Array(30).fill(null) as (number | null)[];
  rack[0] = 5; rack[1] = 6;
  const moved = moveTile(rack, 0, 20);
  assert.equal(moved[20], 5); assert.equal(moved[0], null);
  const swapped = moveTile(rack, 0, 1);
  assert.equal(swapped[0], 6); assert.equal(swapped[1], 5);
  assert.equal(moveTile(rack, 0, 99), rack);
  assert.equal(moveTile(rack, 7, 8), rack, 'nothing to move from an empty slot');
  assert.equal(rack.filter((x) => x !== null).length, moved.filter((x) => x !== null).length, 'no tile lost');
});

test('slotAt maps a touch to a slot in the 15 x 2 grid', () => {
  assert.equal(slotAt(5, 5, 30, 40), 0);
  assert.equal(slotAt(30 * 14 + 3, 5, 30, 40), 14);
  assert.equal(slotAt(3, 45, 30, 40), 15);
  assert.equal(slotAt(30 * 14 + 3, 45, 30, 40), 29);
  assert.equal(slotAt(-3, 5, 30, 40), -1);
  assert.equal(slotAt(5, 95, 30, 40), -1);
  assert.equal(slotAt(30 * 15 + 1, 5, 30, 40), -1);
});

test('sorting: by colour then number, by number then colour; wildcards last; manual order is untouched by sorting a copy', () => {
  const rack = new Array(30).fill(null) as (number | null)[];
  [T(1, 3), T(0, 9), T(0, 2), T(3, 9), T(2, 1)].forEach((id, i) => { rack[i * 2] = id; });
  const byColor = sortRack(rack, okey, 'color').filter((x) => x !== null);
  assert.deepEqual(byColor, [T(0, 2), T(0, 9), T(1, 3), T(2, 1), T(3, 9)], 'the real okey (yellow 9) goes last');
  const byNumber = sortRack(rack, okey, 'number').filter((x) => x !== null);
  assert.deepEqual(byNumber, [T(2, 1), T(0, 2), T(1, 3), T(0, 9), T(3, 9)]);
  assert.equal(rack[0], T(1, 3), 'the original rack was not changed');
  assert.equal(sortRack(rack, okey, 'color').filter((x) => x !== null).length, 5);
});

test('the assistant layout puts every tile in the rack once and keeps groups together', () => {
  const hand = [T(0, 1), T(0, 2), T(0, 3), T(1, 7), T(2, 7), T(3, 7), T(1, 12), T(2, 4)];
  const rack = arrangeStraight(hand, okey);
  assert.equal(rack.length, 30);
  assert.deepEqual(rack.filter((x) => x !== null).sort(), hand.slice().sort());
  const firstGap = rack.indexOf(null);
  assert.ok(firstGap === 3, `first group of three then a gap (gap at ${firstGap})`);
});

test('groupsOfRack: tiles side by side form a group, an empty slot or the row end splits it', async () => {
  const { groupsOfRack } = await import('../rackModel.ts');
  const rack = new Array(30).fill(null) as (number | null)[];
  rack[0] = 1; rack[1] = 2; rack[2] = 3; rack[4] = 7; rack[5] = 8;
  rack[14] = 20; rack[15] = 21; // end of row 1 and start of row 2 are different groups
  assert.deepEqual(groupsOfRack(rack), [[1, 2, 3], [7, 8], [20], [21]]);
  assert.deepEqual(groupsOfRack(new Array(30).fill(null)), []);
});
