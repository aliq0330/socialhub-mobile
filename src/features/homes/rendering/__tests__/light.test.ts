import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as E from '../../engine/edit.ts';
import { normalizeDoc } from '../../engine/normalize.ts';
import { plansOf } from '../../engine/plan.ts';
import type { HomeDoc } from '../../engine/types.ts';
import { ATLAS_WIDTH, fewer, lampsOf, layProbes, ROOM_TEXELS, roomTable } from '../light/probes.ts';
import { AIR, PANE, voxelAt, voxelize, type Voxels } from '../light/voxels.ts';

const W: E.WallStyle = { t: 0.2, h: 0, k: 'wall', fa: { s: 'paint', c: '#ffffff' }, fb: { s: 'plaster', c: '#ffffff' } };
const F = { s: 'oak', c: '#ffffff' };
const base = () => {
  let d = normalizeDoc({ v: 1, plot: { w: 30, d: 30 }, levels: [2.8, 2.6], base: 0.3 })!;
  d = E.addRoom(d, 0, { x0: -4, z0: -3, x1: 1, z1: 3 }, 'living', W);
  d = E.addRoom(d, 0, { x0: 1, z0: -3, x1: 5, z1: 3 }, 'kitchen', W);
  // a slanted wall and an upper storey
  d = E.addWall(d, 0, [-4, 3], [-1, 6], W);
  d = E.addWall(d, 0, [-1, 6], [1, 3], W);
  return E.addRoom(d, 1, { x0: -4, z0: -3, x1: 1, z1: 3 }, 'bedroom', W);
};

/** Everything a light ray can reach from a point, walking from cube to cube. */
function flood(v: Voxels, x: number, y: number, z: number): Set<number> {
  const seen = new Set<number>();
  const rooms = new Set<number>();
  const todo = [[Math.floor((x - v.x0) / v.cell), Math.floor((y - v.y0) / v.cell), Math.floor((z - v.z0) / v.cell)] as const];
  while (todo.length) {
    const [a, b, c] = todo.pop()!;
    if (a < 0 || b < 0 || c < 0 || a >= v.nx || b >= v.ny || c >= v.nz) continue;
    const o = voxelAt(v, a, b, c);
    if (seen.has(o) || (v.data[o + 3] !== AIR && v.data[o + 3] !== PANE)) continue;
    seen.add(o);
    if (v.data[o + 3] === AIR) rooms.add(v.data[o]!);
    todo.push([a + 1, b, c], [a - 1, b, c], [a, b + 1, c], [a, b - 1, c], [a, b, c + 1], [a, b, c - 1]);
  }
  return rooms;
}

test('a closed house is tight: no light slips through walls, slants or ceilings', () => {
  const d = base();
  const plans = plansOf(d);
  const v = voxelize(d, plans, () => false);
  for (const p of plans) for (const r of p.rooms) assert.deepEqual([...flood(v, r.mid[0], 0.3 + p.level * 3.05 + 1.2, r.mid[1])], [r.no]);
  assert.deepEqual([...flood(v, -6, 1, -5)], [0]);
});

test('windows and open doors let it through', () => {
  const d = base();
  const wall = d.walls.find((w) => w.l === 0 && w.ax === 1 && w.bx === 1)!;
  const r = E.addOpening(d, wall.id, 'door', 3, F);
  const plans = plansOf(r.doc);
  const [a, b] = plans[0]!.rooms.filter((x) => x.info);
  assert.equal(flood(voxelize(r.doc, plans, () => false), a!.mid[0], 1.5, a!.mid[1]).size, 1);
  assert.deepEqual([...flood(voxelize(r.doc, plans, () => true), a!.mid[0], 1.5, a!.mid[1])].sort(), [a!.no, b!.no].sort());
  const win = E.addOpening(d, d.walls.find((w) => w.l === 0 && w.az === -3 && w.bz === -3)!.id, 'window2', 2.5, F);
  assert.ok(flood(voxelize(win.doc, plansOf(win.doc), () => false), -2, 1.5, 0).has(0));
});

test('every point stands in the air of its own room; grids do not overlap', () => {
  let d: HomeDoc = base();
  for (let i = 0; i < 12; i++) d = E.addItem(d, { k: 'sofa-line-3', l: 0, x: -3 + i * 0.4, y: 0, z: -2 + (i % 4), r: i * 30, s: 1 }).doc;
  const plans = plansOf(d);
  const v = voxelize(d, plans, () => false);
  const p = layProbes(d, plans, v, 0.6);
  const used = new Set<number>();
  for (const g of p.grids) {
    assert.ok(g.x + g.n[0] * 6 <= ATLAS_WIDTH && g.y + g.n[1] * g.n[2] <= p.height);
    let ok = 0;
    for (let y = g.y; y < g.y + g.n[1] * g.n[2]; y++) for (let x = g.x / 6; x < g.x / 6 + g.n[0]; x++) {
      const o = y * p.cellsWidth + x;
      assert.ok(!used.has(o));
      used.add(o);
      if (!p.cells[o * 4 + 3]) continue;
      ok++;
      assert.equal(v.data[voxelAt(v, p.cells[o * 4]!, p.cells[o * 4 + 1]!, p.cells[o * 4 + 2]!)], g.room);
    }
    assert.ok(ok > (g.n[0] * g.n[1] * g.n[2] * (g.room ? 0.8 : 0.5)), `room ${g.room}: ${ok}`);
  }
});

test('lamps go to their room, and many become few without losing light', () => {
  let d = base();
  for (let i = 0; i < 9; i++) d = E.addItem(d, { k: 'lamp-arc', l: 0, x: -3 + (i % 3), y: 0, z: -2 + Math.floor(i / 3), r: 0, s: 1 }).doc;
  const plans = plansOf(d);
  const lamps = lampsOf(d, plans);
  assert.equal(lamps.length, 9);
  const less = fewer(lamps, 4);
  assert.equal(less.length, 4);
  assert.ok(Math.abs(less.reduce((s, l) => s + l.c[0], 0) - lamps.reduce((s, l) => s + l.c[0], 0)) < 1e-6);
  const t = roomTable(d, plans, layProbes(d, plans, voxelize(d, plans, () => false), 0.6), lamps);
  assert.equal(t.rows, 5);
  assert.equal(t.data[(lamps[0]!.room * ROOM_TEXELS + 2) * 4 + 3], 6);
  assert.equal(lampsOf(E.patch(d, 'items', d.items[0]!.id, { on: false }), plans).length, 8);
});
