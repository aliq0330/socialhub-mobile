import * as T from 'three';

import { clamp, damp, smooth, wrapAngle } from '../engine/math.ts';

/**
 * ChaseCamera + CameraEffects: a follow camera fixed to the car. Only the angle around the car, the distance and the height are
 * smoothed, never the position in the world: smoothing the position made the camera fall behind by speed / rate metres (5 to 6 m at
 * top speed). Speed is shown by a slightly wider lens, a lower camera and the speed blur (`post.ts`), not by distance: the car
 * keeps almost the same size on screen. Nitro pushes the camera back a little for a moment, then it settles.
 *
 * Four views (`mode`): `chase`, `close` (near, low, wider lens), `cinematic` (further away, slowly swinging from side to side, longer
 * lens) and `hood` (on the bonnet, tilts and shakes with the car). Changing glides from one to the other.
 */
export const CAMERA_MODES = ['chase', 'close', 'cinematic', 'hood'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export const isCameraMode = (v: unknown): v is CameraMode => (CAMERA_MODES as readonly unknown[]).includes(v);
/** Distance factor, height factor, lens (degrees more), how fast the camera swings behind the car, how far ahead it looks (m). */
const VIEWS: Readonly<Record<CameraMode, { dist: number; height: number; lens: number; follow: number; ahead: number }>> = {
  chase: { dist: 1, height: 1, lens: 0, follow: 7, ahead: 4.2 },
  close: { dist: 0.74, height: 0.8, lens: 7, follow: 9, ahead: 5.5 },
  cinematic: { dist: 1.5, height: 1.02, lens: -9, follow: 3.2, ahead: 2.4 },
  hood: { dist: 0, height: 0, lens: 9, follow: 30, ahead: 30 },
};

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
  mode: CameraMode;
}

export const CHASE = { distance: 5.35, height: 1.72 } as const;
/** Distance behind the car (m): nearly constant; `kick` 0..1 is the nitro push. */
export function chaseDistance(speed: number, kick: number): number {
  return CHASE.distance + 0.35 * clamp(Math.abs(speed) / 62) + 0.4 * kick;
}
/** 0 on a wide screen, 1 on an upright phone: there the lens is wider and the camera further away, or the car fills the width. */
export const upright = (aspect: number): number => clamp((1.2 - aspect) / 0.7);

export function createChaseCamera(cam: T.PerspectiveCamera, baseFov = 58): ChaseCamera {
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
    dist: number = CHASE.distance,
    kick = 0,
    sway = 0,
    ground = 0,
    fresh = true;
  /** The view in use, gliding (`VIEWS`), and how far onto the bonnet (0..1). */
  const v = { ...VIEWS.chase };
  let hood = 0,
    swing = 0;
  const eye = new T.Vector3(),
    eyeLook = new T.Vector3();
  const api: ChaseCamera = {
    intro: 0,
    mode: 'chase',
    shake(a) {
      shakeK = Math.min(1.5, shakeK + a);
    },
    snap() {
      fresh = true;
    },
    update(t, dt, time) {
      const speed = Math.abs(t.speed);
      const k = clamp(speed / 62);
      const tall = upright(cam.aspect);
      const to = VIEWS[api.mode === 'hood' ? 'close' : api.mode];
      for (const key of ['dist', 'height', 'lens', 'follow', 'ahead'] as const) v[key] = fresh ? to[key] : damp(v[key], to[key], 4.5, dt);
      hood = fresh ? (api.mode === 'hood' ? 1 : 0) : damp(hood, api.mode === 'hood' ? 1 : 0, 6, dt);
      swing = damp(swing, api.mode === 'cinematic' ? 0.42 * Math.sin(time * 0.23) + 0.16 * Math.sin(time * 0.61) : 0, 2, dt);
      // Direction the camera sits behind: heading, swung toward the direction of travel in a slide.
      const travel = speed > 4 ? Math.atan2(t.vx, t.vz) : t.heading;
      const want = t.heading + wrapAngle(travel - t.heading) * (t.drifting ? 0.55 : 0.25) + swing;
      yaw = fresh ? want : yaw + wrapAngle(want - yaw) * (1 - Math.exp(-dt * v.follow));
      lift = damp(lift, t.grounded ? 0 : 0.6, 4, dt);
      kick = damp(kick, t.nitroOn ? 1 : 0, t.nitroOn ? 6 : 2.5, dt);
      const wantDist = (chaseDistance(speed, kick) + 1.5 * tall) * v.dist;
      dist = fresh ? wantDist : damp(dist, wantDist, 5, dt);
      ground = fresh ? t.y : damp(ground, t.y, 16, dt);
      const height = (CHASE.height + 0.45 * tall) * v.height - 0.12 * k + lift;
      tmp.set(t.x - Math.sin(yaw) * dist, ground + height, t.z - Math.cos(yaw) * dist);
      if (api.intro > 0) {
        // Countdown flyby: a low orbit from the front of the car, then settle behind it.
        const i = smooth(0, 1, api.intro);
        const a = t.heading + Math.PI * 0.84 * i;
        const orbitR = 6 + 2 * tall;
        // upright the camera stands further away and would look through the barrier: over it
        const low = 0.85 + 1.5 * Math.min(1, tall);
        const orbit = new T.Vector3(t.x - Math.sin(a) * orbitR, t.y + low + (height - low) * (1 - i), t.z - Math.cos(a) * orbitR);
        tmp.lerp(orbit, smooth(0, 0.35, api.intro));
      }
      // The view point moves a little into the bend, so that the car sits towards the outside.
      sway = damp(sway, clamp(t.yawRate * 0.9, -0.8, 0.8), 3, dt);
      const ahead = v.ahead * (1 - api.intro);
      look.set(t.x + Math.sin(t.heading) * ahead + Math.cos(t.heading) * sway, t.y + 0.95 - 0.35 * api.intro, t.z + Math.cos(t.heading) * ahead - Math.sin(t.heading) * sway);
      const inCar = hood * (1 - smooth(0, 0.3, api.intro));
      if (inCar > 0.001) {
        const hx = Math.sin(t.heading),
          hz = Math.cos(t.heading);
        eye.set(t.x + hx * 0.95, t.y + 1.02 + lift * 0.3, t.z + hz * 0.95);
        eyeLook.set(t.x + hx * 30 + hz * sway * 4, t.y + 0.75, t.z + hz * 30 - hx * sway * 4);
        tmp.lerp(eye, inCar);
        look.lerp(eyeLook, inCar);
      }
      // Lean into the bend (roll), a little more in a drift.
      roll = damp(roll, clamp(-t.yawRate * speed * 0.0035 * (t.drifting ? 1.4 : 1), -0.09, 0.09), 5, dt);
      upv.set(-Math.sin(roll) * Math.cos(yaw), Math.cos(roll), Math.sin(roll) * Math.sin(yaw));
      // Shake: small, fast, decaying.
      shakeK *= Math.exp(-dt * 5);
      // A fine rumble at high speed and under nitro (millimetres to a centimetre) on top of the hits.
      const rumble = 0.004 * k * k + 0.012 * kick;
      const sx = Math.sin(time * 71) * 0.12 * shakeK + Math.sin(time * 53) * rumble,
        sy = Math.sin(time * 89 + 1.3) * 0.1 * shakeK + Math.sin(time * 67 + 0.7) * rumble;
      cam.position.set(tmp.x + sx * Math.cos(yaw), tmp.y + sy, tmp.z - sx * Math.sin(yaw));
      m.lookAt(cam.position, look, upv);
      const target = new T.Quaternion().setFromRotationMatrix(m);
      if (fresh) quat.copy(target);
      else quat.slerp(target, 1 - Math.exp(-dt * (22 + 40 * hood)));
      cam.quaternion.copy(quat);
      // Lens: wider with speed, extra kick on nitro.
      const fovWant = baseFov + v.lens + 12 * tall + 8 * k + 6 * kick;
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
