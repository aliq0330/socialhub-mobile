import * as THREE from 'three';

import { zoom } from '../arena/zoom';
import { eyeAt, fitDistance, type Point } from './frame';
import { createOrbit, type OrbitLimits } from './orbit';

/**
 * The camera of a game whose 3D picture fills the whole screen, with the players and buttons lying on top of it. The things that must be seen
 * (`corners`) are fitted into the part of the screen that stays free, and the picture is shifted there.
 */
export interface SeatCamera {
  camera: THREE.PerspectiveCamera;
  orbit: ReturnType<typeof createOrbit>;
  resize(w: number, h: number): void;
  /** Points covered at the top and at the bottom. */
  pad(top: number, bottom: number): void;
  corners: Point[];
  target: Point;
  /** Where the camera sits when nobody turns it. */
  home: number;
  /** A shake after a heavy blow: 0..1, dies by itself. */
  shake: number;
  place(dt: number): boolean;
}

export function createSeatCamera(o: { corners: Point[]; target?: Point; pitch: number; fov?: number; limits?: Partial<OrbitLimits>; intro?: boolean; margin?: number }): SeatCamera {
  const camera = new THREE.PerspectiveCamera(o.fov ?? 32, 1, 0.5, 120);
  const orbit = createOrbit({ yaw: 0, pitch: o.pitch, zoom: 1 }, { yaw: 1.25, pitchMin: 0.28, pitchMax: 1.5, zoomMin: 0.5, zoomMax: 1.25, ...o.limits });
  if (o.intro) Object.assign(orbit.now, { yaw: 0.6, pitch: o.pitch * 0.55, zoom: 1.5 });
  let [w, h, top, bottom] = [1, 1, 0, 0];
  const look = { x: 0, y: 0, z: 0 };
  let far = 0;
  let near = 1;
  let fresh = true;
  let time = 0;
  const seat: SeatCamera = {
    camera, orbit, corners: o.corners, target: o.target ?? { x: 0, y: 0, z: 0 }, home: 0, shake: 0,
    resize(x, y) { [w, h] = [x, y]; fresh = true; },
    pad(a, b) { [top, bottom] = [a, b]; fresh = true; },
    place(dt) {
      time += dt;
      const free = Math.max(h * 0.3, h - top - bottom);
      const fov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * (free / h)) * 360) / Math.PI;
      const want = fitDistance(seat.corners, seat.target, seat.home, orbit.now.pitch, fov, w / free, o.margin ?? 0.03);
      // The table may grow (a chain of dominoes): the camera walks back, it never jumps. A new screen size is taken at once.
      const k = fresh || far === 0 ? 1 : 1 - Math.exp(-dt * 4);
      let more = seat.shake > 0;
      for (const key of ['x', 'y', 'z'] as const) { const d = seat.target[key] - look[key]; if (Math.abs(d) > 0.002) more = true; look[key] += d * k; }
      if (Math.abs(want - far) > 0.002) more = true;
      far += (want - far) * k;
      // the distance chosen in the settings; what hangs in front of the camera (my hand of cards) keeps its place and size
      const chosen = 1 + (zoom() - 1) * 0.6;
      if (Math.abs(chosen - near) > 0.002) more = true;
      near += (chosen - near) * k;
      const e = eyeAt(look, orbit.now.yaw, orbit.now.pitch, far * near * orbit.now.zoom);
      const s = seat.shake * seat.shake * far * 0.006;
      camera.position.set(e.x + Math.sin(time * 61) * s, e.y + Math.sin(time * 47) * s, e.z);
      camera.up.set(-Math.sin(orbit.now.yaw) * Math.sin(orbit.now.pitch), Math.cos(orbit.now.pitch), -Math.cos(orbit.now.yaw) * Math.sin(orbit.now.pitch));
      camera.lookAt(look.x, look.y, look.z);
      seat.shake = Math.max(0, seat.shake - dt * 2.6);
      if (fresh) {
        camera.aspect = w / Math.max(1, h);
        camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h);
        camera.updateProjectionMatrix();
        fresh = false;
      }
      camera.updateMatrixWorld();
      return more;
    },
  };
  return seat;
}
