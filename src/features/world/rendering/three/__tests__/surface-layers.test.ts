import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { decorFor } from '../decor/index.ts';
import { CAMERA_FAR, CAMERA_NEAR } from '../camera.ts';
import { coplanarFaces } from './coplanar.ts';

/**
 * A phone's depth buffer is coarse (16 bits on many devices): two surfaces closer than a few millimetres swap places from frame to frame, so a table's foot
 * tears through the planks and a picture flickers. These checks keep the dressed café and restaurant free of such layers.
 */
for (const venueId of ['cafe', 'restaurant', 'wedding-registry-office', 'courtroom', 'cinema-hall', 'concert-arena', 'nightclub', 'game-arcade', 'hotel-lobby', 'home', 'shopping-mall', 'park', 'beach', 'stadium', 'festival']) {
  describe(`${venueId}: surfaces do not share a plane`, () => {
    const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === venueId)!;
    const decor = decorFor(layout)!;
    const clashes = coplanarFaces(decor, layout.bounds);
    const show = (list: typeof clashes) => list.map((c) => `${c.axis}=${c.at.toFixed(3)} ${c.a.shape}(${c.a.x.toFixed(2)},${c.a.y.toFixed(2)},${c.a.z.toFixed(2)}) ${c.a.color} / ${c.b.shape}(${c.b.x.toFixed(2)},${c.b.y.toFixed(2)},${c.b.z.toFixed(2)}) ${c.b.color}`).join('\n');

    it('has no two floor-level tops (planks, rugs, table feet, mats) within 4.5 mm of each other', () => {
      const floor = clashes.filter((c) => c.axis === 'y' && c.at < 0.1);
      assert.deepEqual(floor, [], show(floor));
    });

    it('has nothing flush with the brick or panelling on the east wall (boards, frames, pictures)', () => {
      const east = clashes.filter((c) => c.axis === 'x' && c.at > layout.bounds.maxX - 0.4);
      assert.deepEqual(east, [], show(east));
    });
  });
}

for (const venueId of ['cafe', 'restaurant', 'wedding-registry-office', 'courtroom', 'cinema-hall', 'concert-arena', 'nightclub', 'game-arcade', 'hotel-lobby', 'home', 'shopping-mall', 'park', 'beach', 'stadium', 'festival']) {
  describe(`${venueId}: nothing is flush with any of the four walls`, () => {
    const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === venueId)!;
    const decor = decorFor(layout)!;
    const b = layout.bounds;
    const clashes = coplanarFaces(decor, b);
    const show = (list: typeof clashes) => list.map((c) => `${c.axis}=${c.at.toFixed(3)} ${c.a.shape}(${c.a.x.toFixed(2)},${c.a.y.toFixed(2)},${c.a.z.toFixed(2)}) ${c.a.color} / ${c.b.shape}(${c.b.x.toFixed(2)},${c.b.y.toFixed(2)},${c.b.z.toFixed(2)}) ${c.b.color}`).join('\n');

    it('has no two faces in one plane within 1.2 m of a wall (slats, boards, screens, panels, signs)', () => {
      const near = clashes.filter((c) => (c.axis === 'x' && (c.at < b.minX + 1.2 || c.at > b.maxX - 1.2)) || (c.axis === 'z' && (c.at < b.minZ + 1.2 || c.at > b.maxZ - 1.2)));
      assert.deepEqual(near, [], show(near));
    });

    it('has no two faces in one plane anywhere on the stage, the platforms or the furniture', () => {
      const rest = clashes.filter((c) => c.axis !== 'y' || c.at >= 0.1);
      assert.deepEqual(rest, [], show(rest));
    });
  });
}

describe('café: the games board', () => {
  it('hangs in front of the brick, not inside it', () => {
    const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === 'cafe')!;
    const decor = decorFor(layout)!;
    const wallX = layout.bounds.maxX;
    const board = decor.parts.filter((p) => p.shape === 'box' && p.x > wallX - 0.3 && Math.abs(p.z - 3.0) < 0.5 && p.y > 1.5 && p.y < 2.3 && ['#26302C', '#2B3631', '#F3EDE0'].includes(p.color));
    assert.ok(board.length >= 5, `the board and its chalk lines: ${board.length}`);
    // the bricks end 0.1 m from the wall plane (the room side of them is x = wallX - 0.1): the board starts 1 cm or more in front of that
    for (const p of board) assert.ok(p.x + p.size[0]! / 2 <= wallX - 0.1 - 0.01, `${p.color} at x ${p.x}`);
  });
});

describe('camera: the depth range', () => {
  it('keeps the near plane far enough from the lens for a 16-bit depth buffer', () => {
    assert.ok(CAMERA_NEAR >= 0.3, `near ${CAMERA_NEAR}`);
    assert.ok(CAMERA_FAR <= 80, `far ${CAMERA_FAR}`);
    // the smallest depth step 15 m from the camera: z² / (near · 2^16)
    const step = (15 * 15) / (CAMERA_NEAR * 65536);
    assert.ok(step < 0.012, `${(step * 1000).toFixed(1)} mm at 15 m`);
  });
});
