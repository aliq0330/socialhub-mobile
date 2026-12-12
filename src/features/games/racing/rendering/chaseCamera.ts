import * as T from 'three';

import { clamp, damp, wrapAngle } from '../engine/math';

/**
 * ChaseCamera + CameraEffects: a follow camera that pulls back and widens its lens with speed, swings out to show a drift,
 * leans into bends, kicks wider while nitro burns, lifts in the air and shakes on hits and landings. Position and orientation
 * are smoothed separately (exponential damping and quaternion slerp), so nothing ever jumps.
 */

export interface CameraTarget {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  vx: number;
  vz: number;
  yawRate: number;
  drifting: boolean;
  nitroOn: boolean;
  grounded: boolean;
}

export interface ChaseCamera {
  update(target: CameraTarget, dt: number, time: number): void;
  /** Adds a shake (0..1+); it decays by itself. */
  shake(amount: number): void;
  /** Jumps to the target without smoothing (start of a race, respawn). */
  snap(): void;
  /** 0 = chase, 1 = start-grid flyby (the camera circles the car during the countdown). */
  intro: number;
}

export function createChaseCamera(cam: T.PerspectiveCamera, baseFov = 62): ChaseCamera {
  const pos = new T.Vector3();
  const look = new T.Vector3();
  const tmp = new T.Vector3();
  const quat = new T.Quaternion();
  const m = new T.Matrix4();
  const upv = new T.Vector3();
  let yaw = 0,
    fov = baseFov,
    shakeK = 0,
    roll = 0,
    lift = 0,
    fresh = true;
  const api: ChaseCamera = {
    intro: 0,
    shake(a) {
      shakeK = Math.min(1.5, shakeK + a);
    },
    snap() {
      fresh = true;
    },
    update(t, dt, time) {
      const speed = Math.abs(t.speed);
      const k = clamp(speed / 62);
      // Direction the camera sits behind: heading, swung toward the direction of travel in a slide.
      const travel = speed > 4 ? Math.atan2(t.vx, t.vz) : t.heading;
      const want = t.heading + wrapAngle(travel - t.heading) * (t.drifting ? 0.55 : 0.25);
      yaw = fresh ? want : yaw + wrapAngle(want - yaw) * (1 - Math.exp(-dt * 6));
      lift = damp(lift, t.grounded ? 0 : 0.8, 4, dt);
      const dist = 6.4 + 2.4 * k;
      const height = 2.0 + 0.55 * k + lift;
      tmp.set(t.x - Math.sin(yaw) * dist, t.y + height, t.z - Math.cos(yaw) * dist);
      if (api.intro > 0) {
        // Countdown flyby: orbit in front of the car, then settle behind it.
        const a = t.heading + Math.PI * (1 - api.intro) + time * 0.25 * api.intro;
        const orbit = new T.Vector3(t.x - Math.sin(a) * 9, t.y + 2.6, t.z - Math.cos(a) * 9);
        tmp.lerp(orbit, api.intro);
      }
      if (fresh) pos.copy(tmp);
      else pos.lerp(tmp, 1 - Math.exp(-dt * 11));
      look.set(t.x + Math.sin(t.heading) * 3.6, t.y + 1.05, t.z + Math.cos(t.heading) * 3.6);
      // Lean into the bend (roll), a little more in a drift.
      roll = damp(roll, clamp(-t.yawRate * speed * 0.0035 * (t.drifting ? 1.4 : 1), -0.09, 0.09), 5, dt);
      upv.set(-Math.sin(roll) * Math.cos(yaw), Math.cos(roll), Math.sin(roll) * Math.sin(yaw));
      // Shake: small, fast, decaying.
      shakeK *= Math.exp(-dt * 5);
      const sx = Math.sin(time * 71) * 0.12 * shakeK,
        sy = Math.sin(time * 89 + 1.3) * 0.1 * shakeK;
      cam.position.set(pos.x + sx, pos.y + sy, pos.z);
      m.lookAt(cam.position, look, upv);
      const target = new T.Quaternion().setFromRotationMatrix(m);
      if (fresh) quat.copy(target);
      else quat.slerp(target, 1 - Math.exp(-dt * 16));
      cam.quaternion.copy(quat);
      // Lens: wider with speed, extra kick on nitro.
      const fovWant = baseFov + 13 * k + (t.nitroOn ? 9 : 0);
      fov = fresh ? fovWant : damp(fov, fovWant, 3.5, dt);
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
      fresh = false;
    },
  };
  return api;
}
