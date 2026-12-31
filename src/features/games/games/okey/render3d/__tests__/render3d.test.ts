import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { makeTile, okeyFor } from '../../engine/tiles.ts';
import { ATLAS_H, ATLAS_W, BACK_CELL, CELL_H, CELL_UV, CELL_W, FACES, LAID_CELL, SIDE_CELL, STAR_FACE, cellOrigin, faceIndex, laidCell, tileCell } from '../atlas.ts';
import { INTRO_FADE_MS, INTRO_MOVE_MS, INTRO_START_PITCH, ease, introPitch, introTime, rackSlide, tileRise } from '../intro.ts';
import { PROFILE, SLOT_STEP, TILE_W, liftedPose, slotPose } from '../rackShape.ts';
import {
  BOARD_FOV, BOARD_PITCH, CAMERA_PITCH, DISCARD_SHOWN, FAR_POINTS, NEAR_POINTS, TABLE_L, TABLE_W, boardCamera, discardSpot, discardTiles, hiddenSlots, onCloth, pileTiles, planCamera, rackSpot,
  relOf, screenRow, seatAngle, tangentOf,
} from '../tableScene.ts';

test('atlas: every face has its own cell in each style; side, back and the faces of laid tiles come after them and fit the picture', () => {
  const okey = okeyFor(makeTile(3, 6)); // okey = yellow 7
  const seen = new Set<number>();
  for (let id = 0; id < 106; id++) for (const islek of [false, true]) seen.add(tileCell(id, okey, { islek }));
  assert.equal(faceIndex(104), STAR_FACE);
  assert.equal(faceIndex(makeTile(0, 1)), 0);
  assert.equal(faceIndex(makeTile(3, 13, 1)), 51);
  assert.equal(tileCell(makeTile(3, 7), okey), FACES + faceIndex(makeTile(3, 7)), 'the real okey is golden');
  assert.equal(tileCell(makeTile(1, 9), okey, { islek: true }), 2 * FACES + 13 + 8);
  assert.ok(Math.max(...seen) < SIDE_CELL);
  assert.equal(BACK_CELL, SIDE_CELL + 1);
  assert.equal(laidCell({ color: 3, value: 13 }), LAID_CELL + 51);
  assert.equal(laidCell(null), LAID_CELL + STAR_FACE, 'an okey standing in is the golden star');
  assert.deepEqual([laidCell({ color: 1, value: 4 }, true), laidCell(null, true)], [16, FACES + STAR_FACE], 'tall cells take the faces of the rack');
  const last = cellOrigin(laidCell(null));
  assert.ok(last.u + CELL_UV.w <= 1 && last.v + CELL_UV.h <= 1, 'the last cell lies inside the picture');
  assert.deepEqual([CELL_UV.w * ATLAS_W, CELL_UV.h * ATLAS_H], [CELL_W, CELL_H]);
  const png = readFileSync(new URL('../../../../../../../assets/okey/tiles_atlas.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [ATLAS_W, ATLAS_H], 'the picture has the size the code counts with');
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

test('the classic table: racks and discards lie on it around the middle, the right player on +x, the one across on -z, everybody looks at the centre', () => {
  assert.equal(relOf(2, 3), 3);
  assert.deepEqual([seatAngle(0), seatAngle(2)], [0, Math.PI]);
  assert.ok(rackSpot(1).x > 0.5 && rackSpot(3).x < -0.5 && rackSpot(2).z < -0.3);
  for (const rel of [1, 2, 3] as const) assert.ok(Math.abs(rackSpot(rel).x) < TABLE_W / 2 && Math.abs(rackSpot(rel).z) < TABLE_L / 2, `rack ${rel} on the table`);
  for (const rel of [0, 1, 2, 3] as const) {
    const d = discardSpot(rel);
    assert.ok(Math.abs(d.x) < TABLE_W / 2 - 0.1 && Math.abs(d.z) < TABLE_L / 2 - 0.1, `discards ${rel} on the cloth`);
  }
});

test('discards and pile: a corner lies in front of the next player, three discards are drawn with the newest on top; the pile shrinks', () => {
  assert.ok(discardSpot(0).x > 0 && discardSpot(0).z > 0);
  assert.ok(discardSpot(3).x < 0 && discardSpot(3).z > 0, 'the left player\'s discards lie in front of me (bottom left)');
  const d = discardTiles([1, 2, 3, 4, 5, 6], 3);
  assert.equal(d.length, DISCARD_SHOWN);
  assert.equal(d[d.length - 1]!.id, 6);
  assert.ok(d[d.length - 1]!.y > d[0]!.y);
  assert.deepEqual([d[d.length - 1]!.x, d[d.length - 1]!.yaw + 0], [discardSpot(3).x, 0], 'the newest lies straight in its place');
  assert.equal(pileTiles(0).length, 0);
  assert.equal(pileTiles(1).length, 1);
  assert.ok(pileTiles(48).length > pileTiles(10).length);
  assert.ok(pileTiles(100).length <= 10);
  assert.deepEqual(hiddenSlots(3), [0, 15, 1]);
  assert.equal(hiddenSlots(40).length, 30);
});

test('the 101 camera: every point of the screen finds its point of the cloth, and that point is drawn where it was asked for', () => {
  for (const [w, h] of [[844, 390], [667, 375], [1133, 744]] as const) for (const [x, y] of [[0, 0], [w, 0], [w / 2, h / 2], [120, 260], [w - 40, h * 0.7]] as const) {
    const p = onCloth(w, h, x, y);
    const cam = boardCamera();
    const rad = (BOARD_PITCH * Math.PI) / 180;
    const dy = -cam.position[1];
    const dz = p.z - cam.position[2];
    const fwd = -Math.sin(rad) * dy - Math.cos(rad) * dz;
    const half = Math.tan((BOARD_FOV * Math.PI) / 360);
    assert.ok(Math.abs((p.x / fwd / (half * (w / h)) + 1) * (w / 2) - x) < 0.01, `x ${x} on ${w}x${h}`);
    assert.ok(Math.abs((1 - (Math.cos(rad) * dy - Math.sin(rad) * dz) / fwd / half) * (h / 2) - y) < 0.01, `y ${y} on ${w}x${h}`);
  }
});

test('camera: the near corners stay above my rack, the far rack on the screen, the width fits', () => {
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

test('camera: the corner I take from stays clear of my own picture, on narrow phones too', () => {
  for (const [w, h, near, side] of [[640, 360, 250, 62], [667, 375, 262, 62], [844, 390, 262, 55], [932, 430, 290, 116]] as const) {
    const c = planCamera(w, h, { top: 4, near, side });
    const rad = (CAMERA_PITCH * Math.PI) / 180;
    const half = Math.tan((c.fov * Math.PI) / 360) * c.aspect;
    for (const p of NEAR_POINTS) assert.ok((1 - Math.abs(tangentOf(rad, p).x) / half) * (w / 2) >= side - 0.5, `${w}x${h}`);
  }
});

test('switch animation: starts from above with the rack below and the tiles lying down, ends exactly in the playing view', () => {
  assert.equal(introTime(0), 0);
  assert.equal(introTime(INTRO_FADE_MS), 0, 'the picture holds still while the flat table fades');
  assert.equal(introTime(INTRO_FADE_MS + INTRO_MOVE_MS), 1);
  assert.equal(introTime(1e9), 1);
  assert.equal(introPitch(0), INTRO_START_PITCH);
  assert.equal(introPitch(1), CAMERA_PITCH);
  assert.equal(introPitch(1, BOARD_PITCH), BOARD_PITCH);
  assert.ok(INTRO_START_PITCH > BOARD_PITCH);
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
