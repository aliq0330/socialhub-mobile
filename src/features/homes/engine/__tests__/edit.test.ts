import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as E from '../edit.ts';
import { commit, historyOf, redo, seal, undo } from '../history.ts';
import { normalizeDoc } from '../normalize.ts';
import { planOf, plansOf } from '../plan.ts';
import { newItem, snapItem, snapPoint, surfaceAt } from '../snap.ts';
import type { HomeDoc } from '../types.ts';

const W: E.WallStyle = { t: 0.2, h: 0, k: 'wall', fa: { s: 'paint', c: '#ffffff' }, fb: { s: 'plaster', c: '#ffffff' } };
const empty = (levels = [2.8]): HomeDoc => normalizeDoc({ v: 1, plot: { w: 30, d: 30 }, levels })!;
const house = () => E.addRoom(E.addRoom(empty(), 0, { x0: 0, z0: 0, x1: 5, z1: 4 }, 'living', W), 0, { x0: 5, z0: 0, x1: 9, z1: 4 }, 'kitchen', W);
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);

test('neighbouring rooms share their wall', () => {
  const d = house();
  assert.equal(d.walls.length, 7);
  const p = planOf(d, 0);
  assert.deepEqual(p.rooms.map((r) => r.info?.use).sort(), ['kitchen', 'living']);
});

test('drawing over an existing wall adds only the missing part', () => {
  const d = E.addWall(house(), 0, [3, 0], [12, 0], W);
  assert.equal(d.walls.length, 8);
  near(d.walls[7]!.ax, 9);
  assert.equal(E.addWall(d, 0, [1, 0], [4, 0], W), d);
});

test('moving a wall keeps both rooms closed', () => {
  const d = house();
  const shared = d.walls.find((w) => w.ax === 5 && w.bx === 5)!;
  const m = E.moveWall(d, shared.id, 1, 5);
  const p = planOf(m, 0);
  assert.equal(p.rooms.length, 2);
  near(Math.max(...p.rooms.map((r) => r.area)), 5.8 * 3.8);
  const left = d.walls.find((w) => w.ax === 0 && w.bx === 0)!;
  near(planOf(E.moveWall(d, left.id, -1, 0), 0).rooms.reduce((s, r) => s + r.area, 0), 5.8 * 3.8 + 3.8 * 3.8);
  assert.equal(planOf(E.moveCorner(d, 0, [0, 0], [-1, -1]), 0).rooms.length, 2);
});

test('doors stay inside their wall and off each other', () => {
  const d = house();
  const w = d.walls[0]!;
  const a = E.addOpening(d, w.id, 'door', 0, { s: 'oak', c: '#ffffff' });
  assert.ok(a.id);
  const o = a.doc.openings[0]!;
  assert.ok(o.at - o.sw / 2 > 0.09);
  const b = E.addOpening(a.doc, w.id, 'door', 0, { s: 'oak', c: '#ffffff' });
  assert.ok(b.doc.openings[1]!.at - b.doc.openings[1]!.sw / 2 >= o.at + o.sw / 2);
  const moved = E.setOpening(a.doc, a.id!, { at: 99, sw: 50 });
  assert.ok(moved.openings[0]!.at + moved.openings[0]!.sw / 2 < 5);
  assert.equal(E.remove(a.doc, [w.id]).openings.length, 0);
  // the wall becomes too short for the door
  const small = E.moveWall(a.doc, d.walls.find((v) => v.ax === 5 && v.bx === 5)!.id, -4.4, 0);
  assert.equal(small.openings.filter((x) => x.w === w.id && x.at > 5).length, 0);
});

test('an opening never crosses a wall that meets here', () => {
  let d = house();
  d = E.addWall(d, 0, [2.5, 0], [2.5, 4], W);
  const w = d.walls.find((v) => v.az === 0 && v.bz === 0 && v.ax === 0)!;
  const r = E.addOpening(d, w.id, 'door', 2.5, { s: 'oak', c: '#ffffff' });
  const o = r.doc.openings[0]!;
  assert.ok(o.at + o.sw / 2 < 2.41 || o.at - o.sw / 2 > 2.59);
});

test('painting a room leaves the other side of its walls alone', () => {
  const d = house();
  const p = planOf(d, 0);
  const red = { s: 'paint', c: '#aa0000' };
  const r = p.rooms.find((x) => x.info?.use === 'living')!;
  const n = E.paintRoom(d, p, r, red);
  const q = planOf(n, 0);
  for (const s of q.sides) assert.equal((s.a ? s.wall.fa : s.wall.fb).c === red.c, s.room >= 0 && q.rooms[s.room]!.info?.use === 'living');
  const o = E.paintOutside(n, plansOf(n), { s: 'brick', c: '#ffffff' });
  for (const s of planOf(o, 0).sides) assert.equal((s.a ? s.wall.fa : s.wall.fb).s === 'brick', s.room < 0);
});

test('levels: add with outer walls, remove', () => {
  const d = E.addLevel(house(), 3, true);
  assert.equal(planOf(d, 1).rooms.length, 1);
  const s = E.addStair(d, 0, 2, 2).doc;
  assert.equal(s.stairs.length, 1);
  const back = E.removeLevel(s, 1);
  assert.equal(back.walls.length, 7);
  assert.equal(back.stairs.length, 0);
  assert.equal(E.removeLevel(back, 0), back);
});

test('roofs cover every wing once', () => {
  let d = E.addRoom(empty(), 0, { x0: 0, z0: 0, x1: 10, z1: 5 }, 'living', W);
  d = E.addRoom(d, 0, { x0: 0, z0: 5, x1: 4, z1: 9 }, 'kitchen', W);
  const r = E.autoRoof(d, 'gable', { s: 'clayroof', c: '#ffffff' });
  assert.equal(r.roofs.length, 2);
  near(r.roofs.reduce((s, x) => s + x.w * x.d, 0), 10.2 * 5.2 + 4.2 * 4, 0.01);
  assert.equal(E.autoRoof(r, 'flat', { s: 'clayroof', c: '#ffffff' }).roofs.length, 0);
  // only the part without a storey above gets a roof
  const two = E.addRoom({ ...d, levels: [2.8, 2.8] }, 1, { x0: 0, z0: 0, x1: 10, z1: 5 }, 'bedroom', W);
  const t = E.autoRoof(two, 'hip', { s: 'clayroof', c: '#ffffff' });
  assert.deepEqual(t.roofs.map((x) => x.l).sort(), [0, 1]);
});

test('furniture: walls, neighbours, tables, load', () => {
  let d = house();
  const p = () => planOf(d, 0);
  const sofa = snapItem(d, p(), newItem('sofa-line-3', 0, 2.5, 0.7, 2.8), 2.5, 0.7, 0.05);
  near(sofa.z - 0.5, 0.1, 0.02); // its back touches the wall at z = 0.1
  near(sofa.r, 0);
  const cab = E.addItem(d, { ...newItem('kit-base', 0, 0, 0, 2.8), x: 6, z: 0.41 });
  d = cab.doc;
  const n = snapItem(d, p(), newItem('kit-sink', 0, 6.75, 0.5, 2.8), 6.75, 0.5, 0.05);
  near(n.x, 6 + 0.3 + 0.4, 0.002);
  const kettle = snapItem(d, p(), newItem('kettle', 0, 6, 0.4, 2.8), 6, 0.4, 0);
  near(kettle.y, 0.9);
  const tv = snapItem(d, p(), newItem('tv-65', 0, 2.4, 3.6, 2.8), 2.4, 3.6, 0);
  near(tv.z, 3.9, 0.01);
  near(Math.abs(tv.r), 180);
  assert.equal(tv.y, 1);
  const k = E.addItem(d, kettle);
  d = k.doc;
  assert.deepEqual(E.withLoad(d, [cab.id!]), [cab.id!, k.id!]);
  const turned = E.rotate(d, E.withLoad(d, [cab.id!]), 90);
  near(turned.items[0]!.x, 6);
  const m = E.move(d, E.withLoad(d, [cab.id!]), 1, 0);
  near(m.items.find((i) => i.id === k.id)!.x, 7);
  assert.equal(surfaceAt(d, 0, 6, 0.4, new Set()) > 0.89, true);
  const c = E.duplicate(d, [cab.id!]);
  assert.equal(c.ids.length, 2);
  assert.equal(c.doc.items.length, 4);
  assert.equal(E.collides(c.doc, c.doc.items[0]!), false);
  assert.equal(E.collides(E.move(d, [cab.id!], 0.1, 0), { ...d.items[0]!, id: 'other' }), true);
});

test('points jump to corners, lines and straight directions', () => {
  const d = house();
  assert.deepEqual([snapPoint(d, 0, 0.1, 0.1, { grid: 0.1 }).x, snapPoint(d, 0, 0.1, 0.1, { grid: 0.1 }).z], [0, 0]);
  near(snapPoint(d, 0, 3.02, 0.1, { grid: 0.1 }).z, 0);
  const s = snapPoint(d, 0, -3, -4.2, { grid: 0.1, from: [-8, -4] });
  near(s.z, -4);
  const g = snapPoint(d, 0, 9.06, 8, { grid: 0.1 });
  near(g.x, 9);
  assert.equal(g.guides.length, 1);
});

test('undo, redo, and one step per gesture', () => {
  let h = historyOf(1);
  h = commit(h, 2, 'drag');
  h = commit(h, 3, 'drag');
  h = seal(h);
  h = commit(h, 4, 'drag');
  assert.equal(h.past.length, 2);
  h = undo(h);
  assert.equal(h.now, 3);
  h = undo(h);
  assert.equal(h.now, 1);
  assert.equal(undo(h), h);
  h = redo(redo(h));
  assert.equal(h.now, 4);
  assert.equal(redo(h), h);
  assert.equal(commit(undo(h), 9).future.length, 0);
});

test('the plot never gets smaller than the house', () => {
  assert.equal(E.setPlot(house(), { w: 10 }).plot.w, 18);
});
