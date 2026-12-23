import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaOf } from '../geom.ts';
import { planOf, roomAt } from '../plan.ts';
import type { Wall } from '../types.ts';

const F = { s: 'paint', c: '#ffffff' };
let n = 0;
export const wall = (ax: number, az: number, bx: number, bz: number, t = 0.2, l = 0): Wall => ({ id: `w${n++}`, l, ax, az, bx, bz, t, h: 0, k: 'wall', fa: F, fb: F });
const plan = (walls: Wall[], rooms = [] as never[]) => planOf({ walls, openings: [], rooms }, 0);
const box = (x0: number, z0: number, x1: number, z1: number) => [wall(x0, z0, x1, z0), wall(x1, z0, x1, z1), wall(x1, z1, x0, z1), wall(x0, z1, x0, z0)];
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ~ ${b}`);

test('four walls close one room with mitred corners', () => {
  const p = plan(box(0, 0, 5, 4));
  assert.equal(p.rooms.length, 1);
  near(p.rooms[0]!.area, 4.8 * 3.8);
  assert.equal(p.outlines.length, 1);
  near(areaOf(p.outlines[0]!), 5.2 * 4.2);
  assert.ok(roomAt(p, 2, 2));
  assert.equal(roomAt(p, 9, 2), null);
});

test('the direction a wall was drawn in does not matter', () => {
  const p = plan([wall(0, 0, 5, 0), wall(5, 4, 5, 0), wall(0, 4, 5, 4), wall(0, 4, 0, 0)]);
  near(p.rooms[0]!.area, 4.8 * 3.8);
});

test('a wall across cuts the room in two and joins at a T', () => {
  const p = plan([...box(0, 0, 6, 4), wall(3, 0, 3, 4, 0.1)]);
  assert.equal(p.rooms.length, 2);
  near(p.rooms[0]!.area + p.rooms[1]!.area, 2 * (3 - 0.1 - 0.05) * 3.8);
  near(areaOf(p.outlines[0]!), 6.2 * 4.2);
  // both halves of the long wall end where the thin wall begins
  for (const s of p.sides) if (s.room >= 0) assert.ok(Math.hypot(s.p1[0] - s.p0[0], s.p1[1] - s.p0[1]) > 2.8);
});

test('crossing walls make four rooms', () => {
  assert.equal(plan([...box(0, 0, 6, 6), wall(3, 0, 3, 6), wall(0, 3, 6, 3)]).rooms.length, 4);
});

test('a wall that ends inside the room stays one room', () => {
  const p = plan([...box(0, 0, 6, 4), wall(3, 0, 3, 2)]);
  assert.equal(p.rooms.length, 1);
  near(p.rooms[0]!.area, 5.8 * 3.8 - 0.2 * 1.9);
  near(areaOf(p.outlines[0]!), 6.2 * 4.2);
});

test('a wall that sticks out does not change the outline of the house', () => {
  const p = plan([...box(0, 0, 6, 4), wall(6, 4, 9, 4)]);
  near(areaOf(p.outlines[0]!), 6.2 * 4.2, 0.05);
});

test('a closed core in the middle becomes a hole of the room around it', () => {
  const p = plan([...box(0, 0, 8, 8), ...box(3, 3, 5, 5)]);
  assert.equal(p.rooms.length, 2);
  const big = p.rooms.find((r) => r.holes.length === 1)!;
  near(big.area, 7.8 * 7.8 - 2.2 * 2.2);
  assert.equal(p.outlines.length, 1);
  assert.notEqual(roomAt(p, 4, 4), big);
  assert.equal(roomAt(p, 1, 1), big);
});

test('slanted walls join without gaps', () => {
  const p = plan([wall(0, 0, 4, 0), wall(4, 0, 5, 3), wall(5, 3, 0, 3), wall(0, 3, 0, 0)]);
  assert.equal(p.rooms.length, 1);
  const r = p.rooms[0]!;
  assert.equal(r.poly.length, 4);
  for (const i of r.sides) near(Math.hypot(p.sides[i]!.p1[0] - p.sides[p.sides[i]!.next]!.p0[0], p.sides[i]!.p1[1] - p.sides[p.sides[i]!.next]!.p0[1]), 0);
});

test('room information belongs to the room its point lies in', () => {
  const p = planOf({ walls: [...box(0, 0, 6, 4), wall(3, 0, 3, 4)], openings: [], rooms: [{ id: 'r', l: 0, x: 4, z: 2, use: 'kitchen', floor: F, ceil: F }] }, 0);
  assert.equal(roomAt(p, 5, 2)?.info?.use, 'kitchen');
  assert.equal(roomAt(p, 1, 2)?.info, null);
});
