import assert from 'node:assert/strict';
import test from 'node:test';

import { arrangeStraight } from '../../engine/assist.ts';
import { makeTile as T } from '../../engine/tiles.ts';
import type { Okey } from '../../engine/tiles.ts';
import { RACK_SLOTS, moveTile, readyGroups, slotAt, slotSpot, sortRack } from '../rackModel.ts';
import { inside, menuAt, overlaps, relOf, tableLayout } from '../tableLayout.ts';
import type { Rect, TableLayout } from '../tableLayout.ts';

const okey: Okey = { color: 3, value: 9 };
const PHONES: { name: string; w: number; h: number; insets: { left: number; right: number; top: number; bottom: number } }[] = [
  { name: 'iPhone SE (667x375)', w: 667, h: 375, insets: { left: 0, right: 0, top: 0, bottom: 0 } },
  { name: 'iPhone 14 (844x390, notch)', w: 844, h: 390, insets: { left: 47, right: 47, top: 0, bottom: 21 } },
  { name: 'iPhone 15 Pro Max (932x430)', w: 932, h: 430, insets: { left: 59, right: 59, top: 0, bottom: 21 } },
  { name: 'Pixel 7 (915x412)', w: 915, h: 412, insets: { left: 0, right: 0, top: 24, bottom: 0 } },
  { name: 'small Android (640x360)', w: 640, h: 360, insets: { left: 0, right: 0, top: 24, bottom: 0 } },
  { name: 'iPad mini (1133x744)', w: 1133, h: 744, insets: { left: 0, right: 0, top: 24, bottom: 20 } },
];

/** Every place of a table with its name; what a player looks at or touches in this state. */
function places(L: TableLayout): Record<string, Rect> {
  const out: Record<string, Rect> = { rack: L.rack, indicator: L.indicator, pile: L.pile, menu: L.menu, chat: L.chat, drop: L.drop, sum: L.sum };
  if (!L.turn) out.scores = L.scores;
  if (L.turn || !L.names) out.hint = L.hint;
  if (!L.chips) out.hand = L.hand;
  L.chips?.forEach((r, i) => { out[`rule ${i}`] = r; });
  for (const rel of [0, 1, 2, 3] as const) {
    const p = L.people[rel];
    if (L.names) { if (!L.turn) out[`bar ${rel}`] = L.names[rel]; } else {
      out[`face ${rel}`] = { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 };
      if (p.plate) out[`plate ${rel}`] = p.plate;
    }
    if (rel !== 0) out[`discard ${rel}`] = L.discard[rel];
  }
  L.sort?.forEach((r, i) => { out[`sort ${i}`] = r; });
  L.actions.forEach((r, i) => { out[`action ${i}`] = r; });
  if (L.grid) {
    const g = L.grid;
    out.halves = { x: g.laneX[0], y: g.y, w: g.cellW * 26, h: g.cellH * 13 };
    out.pairs = { x: g.pairX[0], y: g.y, w: g.cellW * 6, h: g.cellH * 13 };
  }
  return out;
}

test('both tables fit every phone and tablet: everything on the screen and inside the safe areas, nothing on top of something else', () => {
  for (const p of PHONES) for (const mode of ['classic', 'e101'] as const) for (const assisted of [true, false]) for (const watching of [false, true]) for (const turn of [false, true]) {
    const L = tableLayout(p.w, p.h, p.insets, { mode, assisted, watching, turn });
    const at = `${p.name}, ${mode}${assisted ? ', helper' : ''}${watching ? ', watching' : ''}${turn ? ', my turn' : ''}`;
    const all = Object.entries(places(L));
    for (const [k, r] of all) {
      assert.ok(r.w > 8 && r.h > 8 && inside(r, p.w, p.h), `${at}: ${k} on the screen ${JSON.stringify(r)}`);
      assert.ok(r.x >= p.insets.left - 1 && r.x + r.w <= p.w - p.insets.right + 1, `${at}: ${k} inside the side safe areas ${JSON.stringify(r)}`);
    }
    assert.ok(L.rack.y + L.rack.h <= p.h - p.insets.bottom + 0.5, `${at}: rack above the home indicator`);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [a, x] = all[i] as [string, Rect];
      const [b, y] = all[j] as [string, Rect];
      const s = 1.5; // borders may touch
      assert.ok(!overlaps({ x: x.x + s, y: x.y + s, w: x.w - s * 2, h: x.h - s * 2 }, { x: y.x + s, y: y.y + s, w: y.w - s * 2, h: y.h - s * 2 }), `${at}: ${a} and ${b} lie on each other ${JSON.stringify([x, y])}`);
    }
  }
});

test('my turn in 101: the cloth grows from its fixed edge, bars make room for clock and buttons; rack, piles, thrown tiles, rules and points stay where they are', () => {
  for (const p of PHONES) for (const assisted of [true, false]) {
    const wait = tableLayout(p.w, p.h, p.insets, { mode: 'e101', assisted });
    const mine = tableLayout(p.w, p.h, p.insets, { mode: 'e101', assisted, turn: true });
    for (const k of ['rack', 'metrics', 'indicator', 'pile', 'discard', 'drop', 'chips', 'sum', 'sort', 'menu', 'chat'] as const) assert.deepEqual(mine[k], wait[k], `${p.name}: ${k} does not move`);
    const [a, b] = [wait.grid, mine.grid];
    assert.ok(a && b);
    assert.ok(b.cellW > a.cellW && b.cellH > a.cellH, `${p.name}: larger cells on my turn (${a.cellW}x${a.cellH} -> ${b.cellW}x${b.cellH})`);
    assert.equal(b.laneX[0] + b.cellW * 26, a.laneX[0] + a.cellW * 26, 'the right edge of the halves stays');
    assert.equal(b.pairX[0], a.pairX[0], 'the left edge of the pairs stays');
    assert.equal(wait.actions.length, 0);
    assert.equal(mine.actions.length, 4);
    assert.ok(a.cellW >= 11.5 && a.cellH >= 12, `${p.name}: numbers on the cloth stay readable (${a.cellW}x${a.cellH})`);
  }
  const i = { left: 47, right: 47, top: 0, bottom: 21 };
  assert.deepEqual(tableLayout(844, 390, i, { mode: 'classic', turn: true }), tableLayout(844, 390, i, { mode: 'classic' }), 'classic never moves');
  assert.deepEqual(tableLayout(844, 390, i, { mode: 'e101', watching: true, turn: true }), tableLayout(844, 390, i, { mode: 'e101', watching: true }), 'somebody who watches has no turn');
});

test('tiles stay readable and pickable: at least 24 points wide on the smallest phone, larger on bigger screens, every place inside the rack', () => {
  for (const mode of ['classic', 'e101'] as const) {
    const sizes = PHONES.map((p) => tableLayout(p.w, p.h, p.insets, { mode }).metrics);
    assert.ok(Math.min(...sizes.map((m) => m.tileW)) >= 24, `${mode}: smallest ${Math.min(...sizes.map((m) => m.tileW))}`);
    assert.ok((sizes[5] as { tileW: number }).tileW > (sizes[0] as { tileW: number }).tileW, 'bigger screen, bigger tiles');
    for (const m of sizes) {
      assert.ok(m.tileH / m.tileW > 1.25 && m.tileH / m.tileW < 1.5, 'real okey tile proportion');
      for (let s = 0; s < RACK_SLOTS; s++) {
        const at = slotSpot(m, s);
        assert.ok(at.x >= m.cap && at.x + m.tileW <= m.rackW - m.cap + 0.5 && at.y >= 0 && at.y + m.tileH <= m.rackH + 0.5, `${mode}: place ${s} inside the rack`);
        assert.equal(slotAt(at.x + m.tileW / 2, at.y + m.tileH / 2, m.stepX, m.stepY, m.cap + 2, 0), s, `${mode}: a tile dropped on place ${s} lands there`);
      }
    }
  }
});

test('the green line: finished sets and runs of at least three, never across the end of a shelf, not a pair and not a wrong group', () => {
  const rack = new Array(RACK_SLOTS).fill(null) as (number | null)[];
  [T(0, 3), T(0, 4), T(0, 5)].forEach((id, i) => { rack[i] = id; });
  [T(1, 8), T(1, 8, 1)].forEach((id, i) => { rack[4 + i] = id; });
  [T(1, 2), T(2, 5), T(0, 9)].forEach((id, i) => { rack[7 + i] = id; });
  [T(2, 10), T(2, 11), T(2, 12)].forEach((id, i) => { rack[14 + i] = id; });
  [T(0, 7), T(1, 7), T(2, 7)].forEach((id, i) => { rack[29 + i] = id; });
  assert.deepEqual(readyGroups(rack, okey), [{ slot: 0, len: 3 }, { slot: 29, len: 3 }]);
});

test('seats are drawn relative to me: next seat on my right, previous on my left, partner across', () => {
  assert.equal(relOf(2, 2), 0);
  assert.equal(relOf(3, 2), 1);
  assert.equal(relOf(0, 2), 2);
  assert.equal(relOf(1, 2), 3);
});

test('rack: drop on an empty slot moves, on an occupied slot swaps, off the rack changes nothing', () => {
  const rack = new Array(RACK_SLOTS).fill(null) as (number | null)[];
  rack[0] = 5; rack[1] = 6;
  const moved = moveTile(rack, 0, 20);
  assert.equal(moved[20], 5); assert.equal(moved[0], null);
  const swapped = moveTile(rack, 0, 1);
  assert.equal(swapped[0], 6); assert.equal(swapped[1], 5);
  assert.equal(moveTile(rack, 0, 99), rack);
  assert.equal(moveTile(rack, 7, 8), rack, 'nothing to move from an empty slot');
  assert.equal(rack.filter((x) => x !== null).length, moved.filter((x) => x !== null).length, 'no tile lost');
});

test('slotAt maps a touch to a slot in the 16 x 2 grid', () => {
  assert.equal(slotAt(5, 5, 30, 40), 0);
  assert.equal(slotAt(30 * 15 + 3, 5, 30, 40), 15);
  assert.equal(slotAt(3, 45, 30, 40), 16);
  assert.equal(slotAt(30 * 15 + 3, 45, 30, 40), 31);
  assert.equal(slotAt(-3, 5, 30, 40), -1);
  assert.equal(slotAt(5, 95, 30, 40), -1);
  assert.equal(slotAt(30 * 16 + 1, 5, 30, 40), -1);
});

test('sorting: by colour then number, by number then colour; wildcards last; manual order is untouched by sorting a copy', () => {
  const rack = new Array(RACK_SLOTS).fill(null) as (number | null)[];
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
  assert.equal(rack.length, RACK_SLOTS);
  assert.deepEqual(rack.filter((x) => x !== null).sort(), hand.slice().sort());
  const firstGap = rack.indexOf(null);
  assert.ok(firstGap === 3, `first group of three then a gap (gap at ${firstGap})`);
});

test('groupsOfRack: tiles side by side form a group, an empty slot or the row end splits it', async () => {
  const { groupsOfRack } = await import('../rackModel.ts');
  const rack = new Array(RACK_SLOTS).fill(null) as (number | null)[];
  rack[0] = 1; rack[1] = 2; rack[2] = 3; rack[4] = 7; rack[5] = 8;
  rack[15] = 20; rack[16] = 21; // end of row 1 and start of row 2 are different groups
  assert.deepEqual(groupsOfRack(rack), [[1, 2, 3], [7, 8], [20], [21]]);
  assert.deepEqual(groupsOfRack(new Array(RACK_SLOTS).fill(null)), []);
});

test('Taşları İşle plans every fitting tile (not the okey, never the last tile) on a copy, so later tiles see earlier ones', async () => {
  const { planAutoAdd } = await import('../rackModel.ts');
  const { readMeld } = await import('../../engine/melds.ts');
  const { viewFor } = await import('../../engine/view.ts');
  const { makeConfig } = await import('../../engine/config.ts');
  const { newGame } = await import('../../engine/game.ts');
  const { seededRng } = await import('../../engine/tiles.ts');
  const g = newGame(makeConfig('e101'), seededRng(3), 0);
  const hs = g.hand;
  hs.okey = { color: 3, value: 9, runWrap: false };
  hs.hands[0] = [T(0, 10), T(0, 9), T(3, 9), T(1, 4), T(0, 5)];
  hs.opened[0] = true;
  const run = readMeld([T(0, 11), T(0, 12), T(0, 13)], hs.okey);
  assert.ok(run);
  hs.melds = [{ id: 1, owner: 1, meld: run as NonNullable<typeof run> }];
  const plan = planAutoAdd(viewFor(g, 0));
  assert.deepEqual(plan, [{ t: 'add', tile: T(0, 10), meld: 1 }, { t: 'add', tile: T(0, 9), meld: 1 }], '10 first, then the 9 that only fits after the 10; okey kept; 4 and 5 do not fit');
  hs.hands[0] = [T(0, 10)];
  assert.deepEqual(planAutoAdd(viewFor(g, 0)), [], 'the last tile stays in the hand');
});

test('the menu opens under its button and stays on the screen, whichever side the button stands on', () => {
  const widest = 320; // `MenuCard` maxWidth
  for (const p of PHONES) for (const mode of ['classic', 'e101'] as const) {
    const L = tableLayout(p.w, p.h, p.insets, { mode, assisted: true, watching: false, turn: true });
    const at = menuAt(L.menu, p.w);
    const from = 'left' in at ? at.left : p.w - at.right - widest;
    assert.ok(from >= p.insets.left && from + widest <= p.w - p.insets.right, `${p.name} ${mode}: ${from}`);
    assert.ok(at.top >= L.menu.y + L.menu.h && at.top + 110 <= p.h, `${p.name} ${mode}: under the button`);
  }
});

test('held upright the line of the turn has room for its words and lies on nothing', () => {
  for (const p of PHONES) {
    const L = tableLayout(p.h, p.w, { left: 0, right: 0, top: 47, bottom: 34 }, { mode: 'classic', assisted: true, watching: false, turn: false });
    assert.ok(L.hint.w > 225, `${p.name}: ${L.hint.w}`);
    for (const r of [L.drop, L.sum, L.rack, L.pile]) assert.ok(!overlaps(L.hint, r), `${p.name}: the line lies on ${JSON.stringify(r)}`);
  }
});

test('held upright every button of the classic table is big enough for a finger and covers nothing', () => {
  for (const p of PHONES) {
    const L = tableLayout(p.h, p.w, { left: 0, right: 0, top: 47, bottom: 34 }, { mode: 'classic', assisted: true, watching: false, turn: false });
    const buttons = [L.menu, L.chat, L.scores, ...(L.sort ?? []), ...L.actions];
    for (const b of buttons) {
      assert.ok(b.w >= 44 && b.h >= 44, `${p.name}: ${JSON.stringify(b)}`);
      for (const r of [L.rack, L.hint, L.sum, L.drop, L.pile, L.indicator, ...Object.values(L.discard), L.people[2].plate!, ...buttons.filter((x) => x !== b)]) {
        assert.ok(!overlaps(b, r), `${p.name}: ${JSON.stringify(b)} lies on ${JSON.stringify(r)}`);
      }
    }
  }
});
