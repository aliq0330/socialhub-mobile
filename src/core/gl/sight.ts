import * as THREE from 'three';

/** What the camera saw in the last picture: who stands outside of it need not move a bone, and on a light level is not sent to the chip at all. */
export interface Sight {
  /** Once with every picture, before anybody is asked for. */
  look(camera: THREE.Camera): void;
  /** Somebody whose feet stand there; `room` (metres) covers a jump, a fall and what the camera turns until the next picture. */
  sees(x: number, y: number, z: number, room?: number): boolean;
}
export function createSight(): Sight {
  const field = new THREE.Frustum();
  const eyes = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  return {
    look(camera) { field.setFromProjectionMatrix(eyes.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); },
    sees(x, y, z, room = 3) { ball.center.set(x, y + 1, z); ball.radius = room; return field.intersectsSphere(ball); },
  };
}
