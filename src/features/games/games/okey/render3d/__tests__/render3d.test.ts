import assert from 'node:assert/strict';
import test from 'node:test';

import type { OnTable } from '../../engine/types.ts';
import type { Slot } from '../../engine/melds.ts';
import { makeTile, okeyFor } from '../../engine/tiles.ts';
import { BACK_CELL, CELL_UV, FACES, SIDE_CELL, STAR_FACE, cellOrigin, faceIndex, tileCell } from '../atlas.ts';
import { INTRO_FADE_MS, INTRO_MOVE_MS, INTRO_START_PITCH, ease, introPitch, introTime, rackSlide, tileRise } from '../intro.ts';
import { PROFILE, SLOT_STEP, TILE_W, liftedPose, slotPose } from '../rackShape.ts';
import {
  CELL_W, DISCARD_SHOWN, MELD_D0, MELD_ROWS, PILE_SPOT, ROW_GAP, discardSpot, discardTiles, growthEnd, hiddenSlots, pileTiles, placeMelds3d,
  CAMERA_PITCH, FAR_POINTS, NEAR_POINTS, planCamera, rackSpot, relOf, screenRow, seatAngle, tangentOf, toTable,
} from '../tableScene.ts';

const slot = (color: 0 | 1 | 2 | 3, value: number, copy: 0 | 1 = 0, wild = false): Slot => ({ id: makeTile(color, value, copy), color, value, wild });
const run = (id: number, owner: 0 | 1 | 2 | 3, color: 0 | 1 | 2 | 3, from: number, n: number): OnTable => ({
  id, owner, meld: { kind: 'run', color, start: from, tiles: Array.from({ length: n }, (_, k) => slot(color, from + k)) },
});

test('atlas: every face has its own cell in each ring style; side and back cells come after them and fit the picture', () => {
  const okey = okeyFor(makeTile(3, 6)); // okey = yellow 7
  const seen = new Set<number>();
  for (let id = 0; id < 106; id++) for (const islek of [false, true]) seen.add(tileCell(id, okey, { islek }));
  assert.equal(faceIndex(104), STAR_FACE);
  assert.equal(faceIndex(makeTile(0, 1)), 0);
  assert.equal(faceIndex(makeTile(3, 13, 1)), 51);
  assert.equal(tileCell(makeTile(3, 7), okey), FACES + faceIndex(makeTile(3, 7)), 'the real okey has the filled red ring');
  assert.equal(tileCell(makeTile(3, 7), okey, { stands: { color: 0, value: 4 } }), FACES + 3, 'a wildcard in a meld shows what it stands for, still with the red ring');
  assert.equal(tileCell(makeTile(1, 9), okey, { islek: true }), 2 * FACES + 13 + 8);
  assert.ok(Math.max(...seen) < SIDE_CELL);
  assert.equal(BACK_CELL, SIDE_CELL + 1);
  const last = cellOrigin(BACK_CELL);
  assert.ok(last.u + CELL_UV.w <= 1 && last.v + CELL_UV.h <= 1, 'the last cell lies inside the 2048 x 2048 picture');
  assert.deepEqual(cellOrigin(17), { u: CELL_UV.w, v: CELL_UV.h });
});

test('rack: the profile is a closed wedge (flat bottom, vertical back); the top row sits higher and further back than the lower row', () => {
  assert.deepEqual(PROFILE[0], [-0.035, 0]);
  assert.equal((PROFILE[PROFILE.length - 1] as readonly number[])[0], -0.035, 'the back is vertical');
  const top = slotPose(0);
  const low = slotPose(15);
  assert.ok(top.y > low.y && top.z < low.z);
  for (const p of [top, low]) assert.ok(p.rx < -0.3 && p.rx > -0.7, `tiles lean back about 27-30 degrees, got ${(p.rx * 180) / Math.PI}`);
  assert.ok(Math.abs(slotPose(14).x - slotPose(0).x - 14 * SLOT_STEP) < 1e-9);
  assert.ok(Math.abs(slotPose(0).x + slotPose(14).x) < 1e-9, 'the rows are centred on the rack');
  assert.ok(SLOT_STEP > TILE_W, 'neighbouring tiles do not overlap');
  const up = liftedPose(3);
  assert.ok(up.y > slotPose(3).y && up.z < slotPose(3).z, 'a selected tile slides up the slope');
});

test('seats: angles turn my frame into the other seats; the right seat is on +x, the left on -x, the one across on -z', () => {
  assert.equal(relOf(2, 3), 3);
  assert.equal(seatAngle(0), 0);
  const right = toTable(1, 0, 1);
  const across = toTable(2, 0, 1);
  const left = toTable(3, 0, 1);
  assert.ok(right.x > 0.99 && Math.abs(right.z) < 1e-9);
  assert.ok(across.z < -0.99 && Math.abs(across.x) < 1e-9);
  assert.ok(left.x < -0.99);
  assert.deepEqual(rackSpot(0), { x: 0, z: 0.63, yaw: 0 });
});

test('melds: each owner lays one meld per row in front of their own rack, the next row closer to the centre, aligned left', () => {
  const melds = [run(1, 0, 0, 3, 4), run(2, 1, 2, 5, 3), run(3, 0, 1, 9, 5), run(4, 2, 3, 1, 3)];
  const placed = placeMelds3d(melds, 0);
  const a = placed.find((p) => p.id === 1)!;
  const b = placed.find((p) => p.id === 3)!;
  assert.equal(a.rel, 0);
  assert.ok(Math.abs((a.tiles[0] as { z: number }).z - MELD_D0) < 1e-9, 'my first meld lies next to my rack');
  assert.ok(Math.abs((b.tiles[0] as { z: number }).z - (MELD_D0 - ROW_GAP)) < 1e-9, 'my second meld is one row closer to the centre');
  assert.ok(Math.abs((a.tiles[0] as { x: number }).x - (b.tiles[0] as { x: number }).x) < 1e-9, 'both start at my left');
  const right = placed.find((p) => p.id === 2)!;
  assert.ok(right.tiles.every((t) => t.x > 0.3), 'the right player lays in front of the right rack');
  assert.ok(right.tiles.every((t) => Math.abs(t.yaw - Math.PI / 2) < 1e-9), 'tiles face their owner');
  const across = placed.find((p) => p.id === 4)!;
  assert.ok(across.tiles.every((t) => t.z < -0.3));
  // tiles of a meld are one cell apart along the owner's rack
  assert.ok(Math.abs((a.tiles[1] as { x: number }).x - (a.tiles[0] as { x: number }).x - CELL_W) < 1e-9);
  // the end cells are just outside the meld
  assert.ok(a.ends.left.x < (a.tiles[0] as { x: number }).x && a.ends.right.x > (a.tiles[3] as { x: number }).x);
  // nothing lies on the draw pile
  for (const p of placed) for (const t of p.tiles) assert.ok(Math.hypot(t.x - PILE_SPOT.x, t.z - PILE_SPOT.z) > 0.12);
});

test('melds: after five rows a new column starts to the right; no two tiles of one owner overlap', () => {
  const melds = Array.from({ length: MELD_ROWS + 2 }, (_, i) => run(i + 1, 0, (i % 4) as 0 | 1 | 2 | 3, 1 + i, 3));
  const placed = placeMelds3d(melds, 0);
  const sixth = placed.find((p) => p.id === MELD_ROWS + 1)!;
  const first = placed.find((p) => p.id === 1)!;
  assert.ok(Math.abs((sixth.tiles[0] as { z: number }).z - MELD_D0) < 1e-9, 'the new column starts at the rack again');
  assert.ok((sixth.tiles[0] as { x: number }).x > (first.tiles[2] as { x: number }).x);
  const all = placed.flatMap((p) => p.tiles);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const s = all[i] as { x: number; z: number };
    const t = all[j] as { x: number; z: number };
    assert.ok(Math.abs(s.x - t.x) >= CELL_W - 1e-9 || Math.abs(s.z - t.z) >= ROW_GAP - 1e-9);
  }
});

test('melds: an added tile goes to the end it extends; a wildcard shows its stand-in', () => {
  const old = run(1, 0, 0, 4, 3).meld;
  assert.equal(growthEnd(old, run(1, 0, 0, 3, 4).meld), 'left');
  assert.equal(growthEnd(old, run(1, 0, 0, 4, 4).meld), 'right');
  const withWild: OnTable = { id: 9, owner: 1, meld: { kind: 'set', value: 5, tiles: [slot(0, 5), slot(1, 5), { id: makeTile(3, 7), color: 2, value: 5, wild: true }] } };
  const p = placeMelds3d([withWild], 0)[0]!;
  assert.deepEqual(p.tiles[2]!.stands, { color: 2, value: 5 });
  assert.equal(p.tiles[0]!.stands, null);
});

test('discards and pile: corners follow the 2D table, at most four discards are drawn with the newest on top; the pile shrinks', () => {
  assert.ok(discardSpot(0).x > 0 && discardSpot(0).z > 0);
  assert.ok(discardSpot(3).x < 0 && discardSpot(3).z > 0, 'the left player\'s discards lie in front of me (bottom left)');
  const d = discardTiles([1, 2, 3, 4, 5, 6], 3);
  assert.equal(d.length, DISCARD_SHOWN);
  assert.equal(d[d.length - 1]!.id, 6);
  assert.ok(d[d.length - 1]!.y > d[0]!.y);
  assert.equal(pileTiles(0).length, 0);
  assert.equal(pileTiles(1).length, 1);
  assert.ok(pileTiles(48).length > pileTiles(10).length);
  assert.ok(pileTiles(100).length <= 12);
  assert.deepEqual(hiddenSlots(3), [0, 15, 1]);
  assert.equal(hiddenSlots(40).length, 30);
});

test('camera: my melds and near corners stay above my seat plate, the far melds and corners below the top bar, the width fits', () => {
  for (const [w, h, top, near] of [[844, 390, 38, 238], [667, 375, 38, 228], [1920, 1080, 40, 760], [932, 430, 50, 270]] as const) {
    for (const pitch of [36, CAMERA_PITCH, 55]) {
      const c = planCamera(w, h, { top, near }, pitch);
      const rad = (pitch * Math.PI) / 180;
      for (const p of NEAR_POINTS) assert.ok(screenRow(c, h, rad, p) <= near + 0.5, `near ${p} on ${w}x${h} at ${pitch}°`);
      for (const p of FAR_POINTS) assert.ok(screenRow(c, h, rad, p) >= top - 0.5, `far ${p} on ${w}x${h} at ${pitch}°`);
      const tanH = Math.tan((c.fov * Math.PI) / 360) * c.aspect;
      for (const p of [...NEAR_POINTS, ...FAR_POINTS]) assert.ok(Math.abs(tangentOf(rad, p).x) <= tanH + 1e-9, 'fits the width');
      assert.ok(c.fov > 10 && c.fov < 120);
    }
  }
});

test('camera: the table is drawn larger than with the old whole-table framing (near meld row spans more of the screen)', () => {
  const c = planCamera(844, 390, { top: 38, near: 238 });
  const rad = (CAMERA_PITCH * Math.PI) / 180;
  const half = Math.tan((c.fov * Math.PI) / 360) * c.aspect;
  const span = tangentOf(rad, [0.58, 0, 0.46]).x / half;
  assert.ok(span > 0.45, `the near meld row spans ${span.toFixed(2)} of the half width`);
});

test('switch animation: starts from above with the rack below and the tiles lying down, ends exactly in the playing view', () => {
  assert.equal(introTime(0), 0);
  assert.equal(introTime(INTRO_FADE_MS), 0, 'the picture holds still while the flat table fades');
  assert.equal(introTime(INTRO_FADE_MS + INTRO_MOVE_MS), 1);
  assert.equal(introTime(1e9), 1);
  assert.equal(introPitch(0), INTRO_START_PITCH);
  assert.equal(introPitch(1), CAMERA_PITCH);
  assert.equal(rackSlide(0), 1);
  assert.equal(rackSlide(1), 0);
  for (let col = 0; col < 15; col++) {
    assert.equal(tileRise(0, col), 0);
    assert.equal(tileRise(1, col), 1, `column ${col} stands up by the end`);
  }
  // the left column stands up first, and everything moves only forward
  assert.ok(tileRise(0.5, 0) > tileRise(0.5, 14));
  let last = { pitch: Infinity, slide: Infinity, rise: -Infinity };
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    const now = { pitch: introPitch(t), slide: rackSlide(t), rise: tileRise(t, 7) };
    assert.ok(now.pitch <= last.pitch && now.slide <= last.slide && now.rise >= last.rise);
    last = now;
  }
  assert.equal(ease(-1), 0);
  assert.equal(ease(Number.NaN), 0);
  assert.equal(ease(2), 1);
});

test('switch animation: the camera can be planned at every pitch the animation passes through', () => {
  for (const [w, h, top, near] of [[844, 390, 38, 238], [667, 375, 38, 228], [1920, 1080, 40, 760]] as const) {
    for (let i = 0; i <= 20; i++) {
      const c = planCamera(w, h, { top, near }, introPitch(i / 20));
      assert.ok(Number.isFinite(c.fov) && c.fov > 5 && c.fov < 150, `fov ${c.fov} at step ${i} on ${w}x${h}`);
      assert.ok(Number.isFinite(c.offsetY) && c.fullHeight >= h);
      assert.ok(c.position[1] > 0, 'the camera stays above the table');
    }
  }
});
