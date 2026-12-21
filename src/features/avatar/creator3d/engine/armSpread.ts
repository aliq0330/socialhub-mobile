/**
 * Arm clearance for bulky garments (pure, no three.js). A garment may ask for its wearer's upper arms to stand a few degrees further
 * away from the body than the clip has them (`extras.armSpread` of the garment mesh, in degrees, written by the garment studio): the
 * Mixamo clips keep the hands right beside the hips, so they sink into a puffer coat. The rig applies the largest value of the worn
 * garments after the mixer every frame, as an extra turn of `LeftArm` / `RightArm` about the chest's forward axis (so it stays
 * "away from the body" when the torso bends). The left arm is on the model's +x side: it turns by +angle about the forward axis,
 * the right arm by -angle.
 */
export type Vec3 = readonly [number, number, number];
/** x, y, z, w (three.js order). */
export type Quat = readonly [number, number, number, number];

/** The largest spread a garment may ask for (degrees); larger values are clamped. */
export const ARM_SPREAD_MAX_DEG = 15;

/** Reads `extras.armSpread` (three.js puts mesh extras into `userData`): degrees in [0, ARM_SPREAD_MAX_DEG]; anything else reads as 0. */
export function readArmSpread(userData: unknown): number {
  const raw = (userData as { armSpread?: unknown } | null | undefined)?.armSpread;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(ARM_SPREAD_MAX_DEG, raw);
}

/** The spread of a worn outfit: the largest of its garments (0 for none). */
export function outfitArmSpread(values: readonly number[]): number {
  return values.reduce((a, v) => (Number.isFinite(v) && v > a ? Math.min(ARM_SPREAD_MAX_DEG, v) : a), 0);
}

export function quatMultiply(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

export function quatConjugate(q: Quat): Quat {
  return [-q[0], -q[1], -q[2], q[3]];
}

export function quatFromAxisAngle(axis: Vec3, radians: number): Quat {
  const l = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const s = Math.sin(radians / 2) / l;
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(radians / 2)];
}

export function rotateVector(q: Quat, v: Vec3): [number, number, number] {
  const r = quatMultiply(quatMultiply(q, [v[0], v[1], v[2], 0]), quatConjugate(q));
  return [r[0], r[1], r[2]];
}

/**
 * The arm's new local rotation: its world rotation turned by `deg` about `forwardWorld` (+ for the left arm, - for the right), put
 * back into the parent's space: `L' = P^-1 D P L` (`parentWorld` = P, the shoulder's world rotation; `local` = L, the arm's own).
 */
export function spreadArm(local: Quat, parentWorld: Quat, forwardWorld: Vec3, deg: number, side: 'left' | 'right'): Quat {
  if (!deg) return local;
  const d = quatFromAxisAngle(forwardWorld, ((side === 'left' ? 1 : -1) * deg * Math.PI) / 180);
  return quatMultiply(quatMultiply(quatMultiply(quatConjugate(parentWorld), d), parentWorld), local);
}
