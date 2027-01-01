import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GRID_ROWS } from '../meldGrid.ts';
import { tableLayout, type Rect, type Rel, type TableLayout } from '../tableLayout.ts';
import { TILE_L, seenLayout, seenRect, table3, tileOn, type Table3 } from '../view3d.ts';

const SIZES: [string, number, number, { left: number; right: number; top: number; bottom: number }][] = [
  ['small', 640, 360, { left: 0, right: 0, top: 0, bottom: 0 }],
  ['iPhone 8', 667, 375, { left: 0, right: 0, top: 0, bottom: 0 }],
  ['iPhone 14', 844, 390, { left: 47, right: 47, top: 0, bottom: 21 }],
  ['Pro Max', 932, 430, { left: 59, right: 59, top: 0, bottom: 21 }],
  ['tablet', 1180, 820, { left: 0, right: 0, top: 24, bottom: 20 }],
  ['iPad mini', 1133, 744, { left: 0, right: 0, top: 24, bottom: 20 }],
];
const at = (w: number, h: number, i: (typeof SIZES)[0][3], mode: 'e101' | 'classic') => {
  const of = (turn: boolean): TableLayout => tableLayout(w, h, i, { mode, assisted: true, watching: false, turn });
  const [flat, wait] = [of(true), of(false)];
  const t: Table3 = table3(flat, wait);
  return { flat, wait, t, near: seenLayout(t, flat, flat), far: seenLayout(t, flat, wait) };
};
const apart = (a: Rect, b: Rect, slack = 1): boolean => a.x + a.w <= b.x + slack || b.x + b.w <= a.x + slack || a.y + a.h <= b.y + slack || b.y + b.h <= a.y + slack;

test('3D table, my turn: the cloth stands where the flat one has it, cells as large in front and hardly smaller at the back', () => {
  for (const [name, w, h, i] of SIZES) {
    const { flat, t, near } = at(w, h, i, 'e101');
    const g = flat.grid!;
    const cell = (c: number, r: number) => seenRect(t, t.near, { x: g.laneX[0] + c * g.cellW, y: g.y + r * g.cellH, w: g.cellW, h: g.cellH }, 0);
    // the cell nearest the middle of the screen: farther out the upright box of a slanted cell is a little wider
    const c = Math.round((w / 2 - g.laneX[0]) / g.cellW);
    const first = cell(c, GRID_ROWS - 1);
    const back = cell(c, 0);
    assert.ok(Math.abs(first.y + first.h - (g.y + GRID_ROWS * g.cellH)) < GRID_ROWS * g.cellH * 0.47, `${name}: lower edge`);
    assert.ok(first.y + first.h <= flat.rack.y, `${name}: over the rack`);
    assert.ok(back.y >= 0, `${name}: upper edge`);
    assert.ok(first.w > g.cellW * 0.95 && first.w < g.cellW * 1.12, `${name}: front cell ${first.w} of ${g.cellW}`);
    assert.ok(back.w > g.cellW * 0.78, `${name}: back cell ${back.w} of ${g.cellW}`);
    for (const b of flat.actions) assert.ok(apart(near.discard[0], b, 2), `${name}: my thrown tile under a button ${JSON.stringify([near.discard[0], b])}`);
    for (const r of [near.pile, near.indicator, ...Object.values(near.discard)]) assert.ok(r.x >= -1 && r.x + r.w <= w + 1 && r.y >= -1 && r.y + r.h <= flat.rack.y + 2, `${name}: on the screen ${JSON.stringify(r)}`);
  }
});

test('3D table, another\'s turn: everything that lies on the table is between the name bars and above my rack', () => {
  for (const [name, w, h, i] of SIZES) {
    const { wait, t, far } = at(w, h, i, 'e101');
    for (const [what, r] of [['pile', far.pile], ['sign', far.indicator], ...Object.entries(far.discard)] as [string, Rect][]) {
      for (const rel of [0, 1, 2, 3] as Rel[]) assert.ok(apart(r, wait.names![rel], 2), `${name}: ${what} ${JSON.stringify(r)} under the name ${rel} ${JSON.stringify(wait.names![rel])}`);
      assert.ok(r.y + r.h <= wait.rack.y + 1, `${name}: ${what} over the rack`);
    }
    for (const rel of [1, 2, 3] as const) {
      const k = t.racks![rel];
      const s = seenRect(t, t.far, { x: t.plane.cx + (k.x - 0.5) * t.plane.u, y: t.plane.y0 + (k.z - 0.5) * t.plane.v, w: t.plane.u, h: t.plane.v }, 1);
      assert.ok(s.x >= 0 && s.x + s.w <= w && s.y >= 0, `${name}: the rack of ${rel} is seen`);
    }
  }
});

test('3D table: taps and drops land on what is seen, nothing covers another thing', () => {
  for (const mode of ['e101', 'classic'] as const) {
    for (const [name, w, h, i] of SIZES) {
      const { near } = at(w, h, i, mode);
      const things: [string, Rect][] = [['pile', near.pile], ['sign', near.indicator], ...(Object.entries(near.discard) as [string, Rect][])];
      for (let a = 0; a < things.length; a++) for (let b = a + 1; b < things.length; b++) assert.ok(apart(things[a]![1], things[b]![1], 3), `${mode} ${name}: ${things[a]![0]} and ${things[b]![0]} ${JSON.stringify([things[a]![1], things[b]![1]])}`);
      if (near.chips) near.chips.slice(1).forEach((c, n) => assert.ok(near.chips![n]!.y + near.chips![n]!.h <= c.y + 0.6, `${name}: rows of numbers`));
    }
  }
});

test('3D table: a tile beside the cloth keeps the shape of a tile', () => {
  const { flat, t } = at(844, 390, SIZES[2]![3], 'e101');
  const p = tileOn(t, flat.discard[1]);
  assert.ok(p.size > 1 && p.size < 3.5, String(p.size));
});

test('3D table: the racks of the others stand the right way round: their tiles look at who holds them, never at the table', () => {
  for (const [name, w, h, i] of SIZES) {
    const { t } = at(w, h, i, 'e101');
    const middle = { x: 0, z: (GRID_ROWS * TILE_L) / 2 };
    for (const rel of [1, 2, 3] as const) {
      const r = t.racks![rel];
      // yaw 0 looks along +z, towards me
      const out = Math.sin(r.yaw) * (r.x - middle.x) + Math.cos(r.yaw) * (r.z - middle.z);
      assert.ok(out > 1, `${name}: rack ${rel}`);
    }
  }
});
