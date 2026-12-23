import type * as THREE from 'three';

import type { MapCamera } from '../engine/camera.ts';

/** Gives the three.js camera the view of the map's own camera, in a picture of `w` x `h`. */
export function applyEye(to: THREE.PerspectiveCamera, cam: MapCamera, w: number, h: number): void {
  to.near = Math.max(2.5, cam.d * 0.14);
  to.far = cam.d * 4 + 700;
  // sets the shape of the picture too
  to.setViewOffset(w, h, 0, cam.lift * h, w, h);
  to.position.set(...cam.eye);
  to.lookAt(cam.x, cam.y, cam.z);
  to.updateMatrixWorld();
}
