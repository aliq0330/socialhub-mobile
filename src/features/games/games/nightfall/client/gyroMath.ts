/**
 * Gyroscope aim maths (pure, no native modules). The phone's rotation rates come in the device's own axes (x to the right of a
 * portrait phone, y to its top, z out of the screen, right-hand rule, rad/s). Which axis is "up" depends on how the phone is held,
 * so the view rates are taken from gravity, not from a screen-orientation flag that can be stale:
 *  - yaw is the rotation about the world's vertical axis (turn the phone to the right → the view turns right);
 *  - pitch is the rotation about the screen's horizontal axis (tilt the top of the phone back → the view goes up).
 */
export type Vec3 = readonly [number, number, number];

/** Unit vector of world-up in device axes, from the accelerometer reading. iOS reads the direction of gravity, Android its reaction. */
export function upFromAccel(a: Vec3, ios: boolean): Vec3 {
  const s = ios ? -1 : 1;
  const x = a[0] * s;
  const y = a[1] * s;
  const z = a[2] * s;
  const n = Math.hypot(x, y, z);
  return n < 0.2 ? [0, 0, 0] : [x / n, y / n, z / n];
}

/**
 * Device axis that points to the right of the screen as the player sees it: held upright, the screen's up is the device axis that
 * gravity points against most. `prev` is kept while the phone lies flat (neither x nor y tells which way is up).
 */
export function screenRight(up: Vec3, prev: Vec3): Vec3 {
  const ax = Math.abs(up[0]);
  const ay = Math.abs(up[1]);
  if (Math.max(ax, ay) < 0.45) return prev;
  if (ax >= ay) return up[0] > 0 ? [0, -1, 0] : [0, 1, 0]; // landscape: x up → right is -y; x down → right is +y
  return up[1] > 0 ? [1, 0, 0] : [-1, 0, 0]; // portrait: y up → right is +x; upside down → -x
}

/** Device rates (already without drift) → view rates: yaw to the left positive, pitch up positive. */
export function gyroToLook(rate: Vec3, up: Vec3, right: Vec3): [number, number] {
  const yaw = rate[0] * up[0] + rate[1] * up[1] + rate[2] * up[2];
  const pitch = rate[0] * right[0] + rate[1] * right[1] + rate[2] * right[2];
  return [yaw, pitch];
}
