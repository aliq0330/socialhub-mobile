import assert from 'node:assert/strict';
import { test } from 'node:test';
import { elevation, homeEdit as E, normalizeDoc, walkOf, type HomeDoc } from '../../../homes/public.ts';
import { isWalkable, validateLayout } from '../layout.ts';
import { findPath, findSeatPath } from '../pathfinding.ts';

const W: E.WallStyle = { t: 0.2, h: 0, k: 'wall', fa: { s: 'paint', c: '#ffffff' }, fb: { s: 'plaster', c: '#ffffff' } };
const F = { s: 'oak', c: '#ffffff' };
function build(): HomeDoc {
  let d = normalizeDoc({ v: 1, plot: { w: 24, d: 24 }, levels: [2.8, 2.8] })!;
  d = E.addRoom(d, 0, { x0: -4, z0: -4, x1: 4, z1: 5 }, 'living', W);
  d = E.addRoom(d, 1, { x0: -4, z0: -4, x1: 4, z1: -1.5 }, 'bedroom', W);
  d = E.addRoom(d, 1, { x0: 1, z0: -1.5, x1: 4, z1: 5 }, 'hall', W);
  const front = d.walls.find((w) => w.l === 0 && w.az === 5 && w.bz === 5)!;
  d = E.addOpening(d, front.id, 'entrance', 4, F).doc;
  const mid = d.walls.find((w) => w.l === 1 && w.az === -1.5 && w.bz === -1.5)!;
  d = E.addOpening(d, mid.id, 'door', 2, F).doc;
  d = E.addStair(d, 0, 3, 1.8).doc;
  d = E.addItem(d, { k: 'sofa-line-2', l: 0, x: -2, y: 0, z: -3, r: 0, s: 1 }).doc;
  d = E.addItem(d, { k: 'bed-panel', l: 1, x: -2.6, y: 0, z: -2.75, r: 0, s: 1 }).doc;
  return d;
}

test('people arrive at the entrance and can walk in and sit down', () => {
  const d = build();
  const w = walkOf(d);
  const l = w.layouts[0]!;
  assert.deepEqual(validateLayout(l), []);
  assert.ok(l.spawnPoints.length >= 4);
  const s = l.spawnPoints[0]!;
  assert.ok(s.z < -6); // outside, on the viewer's side (z forwards)
  assert.ok(Math.abs(Math.cos(s.rot) - 1) < 1e-6); // looks at the house
  assert.ok(findPath(l, s, { x: 0, z: 0 }), 'through the door');
  assert.equal(l.seats.length, 2);
  assert.ok(findSeatPath(l, s, l.seats[0]!));
  // the sofa looks towards the viewer: -z in the world
  assert.ok(Math.cos(l.seats[0]!.rot) < -0.99);
  assert.equal(isWalkable(l, 4, 0), false);
});

test('without the door nobody gets in', () => {
  const d = build();
  const w = walkOf(E.remove(d, [d.openings[0]!.id]));
  assert.equal(findPath(w.layouts[0]!, { x: 0, z: -8 }, { x: 0, z: 0 }), null);
});

test('the stairs lead up and down', () => {
  const d = build();
  const w = walkOf(d);
  const f = { x: 3, foot: -1.8 - 2.2, head: -1.8 + 2.2 };
  assert.equal(w.levelAfter(0, f.x, f.foot + 0.3), 0);
  assert.equal(w.levelAfter(0, f.x, f.head - 0.3), 1);
  // the floor above closes over the first steps; down the opening one comes to the lower level
  assert.equal(w.levelAfter(1, f.x, f.foot + 0.3), 1);
  assert.equal(w.levelAfter(1, f.x, f.foot + 1.8), 0);
  assert.ok(w.heightAt(0, f.x, f.foot + 0.1) < 0.4);
  assert.ok(Math.abs(w.heightAt(1, f.x, f.head - 0.01) - elevation(d, 1)) < 0.05);
  // walk: up on level 0 to the middle, on from there on level 1
  assert.ok(findPath(w.layouts[0]!, { x: 0, z: 0 }, { x: f.x, z: f.foot - 0.5 }));
  for (let z = f.foot; z < f.head; z += 0.1) assert.ok(isWalkable(w.layouts[w.levelAfter(0, f.x, z)]!, f.x, z) || Math.abs(z - f.foot) < 0.01, `${z}`);
  assert.ok(isWalkable(w.layouts[1]!, f.x, f.head + 0.5));
  assert.ok(findPath(w.layouts[1]!, { x: f.x, z: f.head + 0.5 }, { x: 0.5, z: 2.2 }));
});

test('upstairs nobody walks on air', () => {
  const w = walkOf(build());
  assert.equal(isWalkable(w.layouts[1]!, -2, 0), false);
  assert.equal(isWalkable(w.layouts[1]!, -8, 0), false);
  assert.ok(isWalkable(w.layouts[1]!, 0.5, 2.2));
  assert.equal(w.layouts[1]!.seats[0]!.pose, 'lie');
});

test('garden walls, pools and rugs', () => {
  let d = build();
  d = E.addArea(d, 0, 'pool', [[-9, 6], [-5, 6], [-5, 9], [-9, 9]], F).doc;
  d = E.addItem(d, { k: 'rug-rect', l: 0, x: 0, y: 0, z: 0, r: 30, s: 1 }).doc;
  d = E.addWall(d, 0, [6, 5], [6, 10], { ...W, k: 'fence', h: 1.2 });
  const l = walkOf(d).layouts[0]!;
  assert.equal(isWalkable(l, -7, -7), false);
  assert.ok(isWalkable(l, 0, 0));
  assert.equal(isWalkable(l, 6, -7), false);
  assert.equal(walkOf(d).heightAt(0, 0, 0), d.base);
  assert.equal(walkOf(d).heightAt(0, 9, 9), 0);
});

test('an empty plot is a place to stand on', () => {
  const l = walkOf(normalizeDoc({ v: 1, plot: { w: 20, d: 20 }, levels: [2.8] })!).layouts[0]!;
  assert.deepEqual(validateLayout(l), []);
});
