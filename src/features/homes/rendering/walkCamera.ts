import * as THREE from 'three';

import type { HomeRenderer } from './homeRenderer';

export type Eyes = 'behind' | 'own';

/** The camera of somebody who walks through a home: behind them, pulled in by walls, or through their eyes. */
export class WalkCamera {
  private reach = 3;
  private readonly from = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly at = new THREE.Vector3();

  /** `self` is where the person stands (scene coordinates). Returns true when they are too close to be drawn. */
  update(home: HomeRenderer, self: { x: number; y: number; z: number }, eye: number, view: { yaw: number; pitch: number; zoom: number }, eyes: Eyes, wide: boolean, dt: number): boolean {
    const cam = home.camera;
    // engine yaw: 0 looks towards -z of the scene
    const fx = Math.sin(view.yaw);
    const fz = -Math.cos(view.yaw);
    if (eyes === 'own') {
      const up = -view.pitch * 1.6 + 0.02;
      cam.fov = (wide ? 58 : 72) / Math.max(1, view.zoom);
      cam.position.set(self.x + fx * 0.08, self.y + eye, self.z + fz * 0.08);
      cam.lookAt(this.at.set(self.x + fx * 2, self.y + eye + Math.tan(Math.max(-1.2, Math.min(1.2, up))) * 2, self.z + fz * 2));
      return true;
    }
    cam.fov = wide ? 46 : 62;
    const far = (wide ? 3.9 : 3.5) / Math.max(0.6, view.zoom);
    const rise = 0.28 + view.pitch * 1.35;
    this.from.set(self.x, self.y + eye - 0.05, self.z);
    this.dir.set(-fx, Math.max(-0.35, rise), -fz).normalize();
    const free = home.clear(this.from, this.dir, far);
    // in at once when a wall comes between, out again gently
    this.reach = free < this.reach ? free : Math.min(free, this.reach + dt * 3);
    const d = Math.max(0.12, this.reach);
    cam.position.copy(this.from).addScaledVector(this.dir, d);
    cam.lookAt(this.at.set(self.x + fx * 1.2, self.y + eye - 0.28, self.z + fz * 1.2));
    return d < 0.75;
  }
}
