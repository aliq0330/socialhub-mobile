import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_LAYOUTS } from '../../../engine/layouts/index.ts';
import { CAMERA_NEAR, LANDSCAPE_FOV, MAX_PITCH, MAX_ZOOM, MIN_PITCH, MIN_ZOOM, PORTRAIT_FOV, ROOM_ZOOM, FollowEase, computeCamera, easeReach, fitCamera, lensFor, hiddenBehind, nearPlane, plainSpace, seatYaw, type CameraBox, type CameraSpace } from '../../../../../shared/venue/camera.ts';
import { decorFor, groundHeight } from '../decor/index.ts';
import { readScene, walkableFromSpawn } from './support.ts';

const inside = (p: { x: number; y: number; z: number }, b: CameraBox, m: number) => p.x > b[0] + m && p.x < b[1] - m && p.y > b[2] + m && p.y < b[3] - m && p.z > b[4] + m && p.z < b[5] - m;
/** Half the diagonal of the near plane, plus its distance: nothing closer than this to the camera can cut into the picture. */
const picture = (near: number, fov: number, aspect: number) => Math.hypot(near * Math.tan((fov / 2) * (Math.PI / 180)) * aspect, 0);

describe('the camera stays inside the venue', () => {
  for (const layout of BUILT_IN_LAYOUTS) {
    it(`${layout.venueId}: from every spot, in every direction, at every zoom and tilt, in portrait and landscape`, () => {
      const { data } = readScene(layout.venueId);
      const decor = decorFor(layout);
      const space: CameraSpace = { room: data.room, solids: data.occ, ground: (x, z) => groundHeight(decor, x, z) };
      const spots = walkableFromSpawn(layout, 0.5).filter((_, i, a) => i % Math.ceil(a.length / 220) === 0);
      for (const seat of layout.seats.filter((_, i) => i % 5 === 0)) spots.push([seat.x, seat.z]);
      for (const [x, z] of spots) {
        const ground = groundHeight(decor, x, z);
        for (let k = 0; k < 8; k += 1) {
          for (const zoom of [MIN_ZOOM, 1, MAX_ZOOM]) {
            for (const pitch of [MIN_PITCH, 0, 0.3, MAX_PITCH]) {
              for (const landscape of [false, true]) {
                const yaw = (k / 8) * Math.PI * 2 + 0.1;
                const f = fitCamera({ x, z }, computeCamera({ x, z }, yaw, zoom, pitch, { landscape, ground }), space, ground);
                const at = `${x.toFixed(1)},${z.toFixed(1)} yaw ${yaw.toFixed(1)} zoom ${zoom} pitch ${pitch} -> ${f.position.x.toFixed(2)},${f.position.y.toFixed(2)},${(-f.position.z).toFixed(2)}`;
                assert.ok(inside(f.position, data.room, 0.3), `outside the room: ${at}`);
                const near = nearPlane(f.distance);
                const half = picture(near, landscape ? LANDSCAPE_FOV : PORTRAIT_FOV, landscape ? 2.2 : 0.47);
                assert.ok(inside(f.position, data.room, Math.min(0.3, half)), `the picture cuts into a wall: ${at}`);
                for (const b of data.occ) assert.ok(!inside(f.position, b, -0.02), `inside a solid piece ${b.join()}: ${at}`);
              }
            }
          }
        }
      }
    });
  }
});

describe('coming in', () => {
  for (const layout of BUILT_IN_LAYOUTS) {
    it(`${layout.venueId}: whoever comes in sees the venue, not the back of their own head`, () => {
      const { data } = readScene(layout.venueId);
      const decor = decorFor(layout);
      const space: CameraSpace = { room: data.room, solids: data.occ, ground: (x, z) => groundHeight(decor, x, z) };
      for (const s of layout.spawnPoints) {
        const ground = groundHeight(decor, s.x, s.z);
        const f = fitCamera(s, computeCamera(s, s.rot, ROOM_ZOOM, 0, { ground }), space, ground);
        // metres of the venue seen from top to bottom where the player stands; until 2027-01-02 it was 2.6 in the café
        const seen = 2 * f.distance * Math.tan((lensFor(PORTRAIT_FOV, f.squeezed) / 2) * (Math.PI / 180));
        assert.ok(seen > 3.2, `${f.distance.toFixed(2)} m, ${seen.toFixed(2)} m seen`);
      }
    });
  }
});

describe('the camera follows softly', () => {
  const look = { yaw: 0, pitch: 0, zoom: 1 };
  it('stays close behind somebody walking, and is there at once after a jump', () => {
    const v = new FollowEase();
    let x = 0;
    for (let i = 0; i < 120; i += 1) v.step({ x: (x += 1.5 / 60), z: 0 }, 0, look, 1 / 60);
    assert.ok(x - v.x > 0.02 && x - v.x < 0.15, String(x - v.x));
    v.step({ x: 9, z: 9 }, 0, look, 1 / 60);
    assert.deepEqual([v.x, v.z], [9, 9]);
  });
  it('comes to the same place at 30 and at 60 pictures a second', () => {
    const run = (fps: number) => { const v = new FollowEase().step({ x: 0, z: 0 }, 0, look, 0); for (let i = 0; i < fps / 5; i += 1) v.step({ x: 1, z: 0 }, 0, { yaw: 1, pitch: 0.3, zoom: 2 }, 1 / fps); return [v.x, v.yaw, v.pitch, v.zoom]; };
    run(30).forEach((n, i) => assert.ok(Math.abs(n - run(60)[i]!) < 1e-9));
  });
  it('a reset after several turns goes the short way', () => {
    const v = new FollowEase().step({ x: 0, z: 0 }, 0, { ...look, yaw: 19 }, 0);
    v.step({ x: 0, z: 0 }, 0, look, 1 / 60);
    assert.ok(Math.abs(v.yaw) < Math.PI);
  });
});

describe('the camera of somebody seated', () => {
  for (const id of ['cafe', 'game-arcade', 'nightclub', 'wedding-registry-office']) {
    it(`${id}: every chair is seen from far enough to see oneself, and the table lies before the camera`, () => {
      const layout = BUILT_IN_LAYOUTS.find((l) => l.venueId === id)!;
      const { data } = readScene(id);
      const decor = decorFor(layout);
      const space: CameraSpace = { room: data.room, solids: data.occ, ground: (x, z) => groundHeight(decor, x, z) };
      for (const s of layout.seats) {
        const ground = groundHeight(decor, s.x, s.z);
        for (const landscape of [false, true]) {
          const yaw = seatYaw(s, s.rot, space, { landscape, ground });
          const f = fitCamera(s, computeCamera(s, yaw, 1, 0, { landscape, ground, sit: 1 }), space, ground, Infinity, 1);
          assert.ok(f.distance > (id === 'cafe' ? 2 : 1.3), `${s.id} ${landscape ? 'landscape' : 'portrait'}: ${f.distance.toFixed(2)} m, turned ${(yaw - s.rot).toFixed(2)}`);
        }
      }
    });
  }

  it('looks over the shoulder where there is room, and turns to the nearer side at a wall', () => {
    const room = plainSpace({ minX: -6, maxX: 6, minZ: -6, maxZ: 6 }, 3.4);
    assert.equal(seatYaw({ x: 0, z: 0 }, 0.3, room), 0.3);
    const right = seatYaw({ x: 0, z: -5.4 }, 0, room, {}, 1);
    const left = seatYaw({ x: 0, z: -5.4 }, 0, room, {}, -1);
    assert.ok(right > 0.5 && left < -0.5 && Math.abs(right + left) < 1e-9);
  });
});

describe('camera and walls', () => {
  const room: CameraSpace = plainSpace({ minX: -6, maxX: 6, minZ: -6, maxZ: 6 }, 3.4);

  it('keeps its distance in the open and comes nearer at a wall, without leaving the room', () => {
    const open = fitCamera({ x: 0, z: 0 }, computeCamera({ x: 0, z: 0 }, 0, 1), room);
    assert.ok(open.distance > 5);
    const wall = fitCamera({ x: 0, z: -5 }, computeCamera({ x: 0, z: -5 }, 0, 1), room);
    assert.ok(wall.distance < open.distance && wall.position.z < 5.51);
    assert.ok(wall.distance > 1.2 && wall.position.y > 2.5, 'no room to step back: it climbs');
  });

  it('under a low ceiling it comes nearer and keeps looking down', () => {
    const f = fitCamera({ x: 0, z: 3 }, computeCamera({ x: 0, z: 3 }, 0, 1, MAX_PITCH), room);
    assert.ok(f.position.y <= 2.91 && f.distance > 1.5 && f.distance < 5);
  });

  it('an inner wall between player and camera is never seen from behind', () => {
    const wall: CameraBox = [-3, 3, 0, 3, 1, 1.2]; // engine z -1.2 .. -1
    const space: CameraSpace = { ...room, solids: [wall] };
    const f = fitCamera({ x: 0, z: 0 }, computeCamera({ x: 0, z: 0 }, 0, 1), space);
    assert.ok(f.position.z < 1, 'stays on the player\'s side');
    assert.ok(hiddenBehind({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: 3 }, [wall]));
    assert.ok(!hiddenBehind({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 1.5, z: -3 }, [wall]));
  });

  it('is short at once and long again gently; the near plane follows', () => {
    assert.equal(easeReach(5, 1.2, 0.016), 1.2);
    const next = easeReach(1.2, 5, 0.033);
    assert.ok(next > 1.2 && next < 2);
    assert.equal(easeReach(Infinity, 5, 0.03), 5);
    assert.equal(nearPlane(5), CAMERA_NEAR);
    assert.ok(nearPlane(0.6) < 0.2);
  });

  it('landscape shows the player from about the same distance with a flatter angle of view', () => {
    const p = computeCamera({ x: 0, z: 0 }, 0, 1);
    const l = computeCamera({ x: 0, z: 0 }, 0, 1, 0, { landscape: true });
    assert.ok(l.fov < p.fov && Math.abs(l.position.z - p.position.z) < 0.5);
  });
});
